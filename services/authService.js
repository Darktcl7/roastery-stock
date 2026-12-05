import crypto from 'node:crypto';
import { db } from '../db.js';

const AUTH_SECRET = process.env.AUTH_SECRET || 'roastery-stock-master-hmac-secret-2026';
const TOKEN_TTL_MS = 7 * 24 * 60 * 60 * 1000;

export function hashPassword(password) {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(String(password), salt, 32).toString('hex');
  return `${salt}:${derived}`;
}

export function verifyPassword(password, storedHash) {
  if (!storedHash || !storedHash.includes(':')) return false;
  const [salt, keyHex] = storedHash.split(':');
  const keyBuf = Buffer.from(keyHex, 'hex');
  const derivedBuf = crypto.scryptSync(String(password), salt, 32);
  if (keyBuf.length !== derivedBuf.length) return false;
  return crypto.timingSafeEqual(keyBuf, derivedBuf);
}

function signToken(payload) {
  const data = Buffer.from(JSON.stringify(payload)).toString('base64url');
  const sig = crypto.createHmac('sha256', AUTH_SECRET).update(data).digest('base64url');
  return `${data}.${sig}`;
}

export function verifyToken(token) {
  if (!token || typeof token !== 'string' || !token.includes('.')) return null;
  const [data, sig] = token.split('.');
  const expectedSig = crypto.createHmac('sha256', AUTH_SECRET).update(data).digest('base64url');
  const sigBuf = Buffer.from(sig);
  const expBuf = Buffer.from(expectedSig);
  if (sigBuf.length !== expBuf.length || !crypto.timingSafeEqual(sigBuf, expBuf)) return null;
  try {
    const payload = JSON.parse(Buffer.from(data, 'base64url').toString('utf8'));
    if (!payload.exp || Date.now() > payload.exp) return null;
    return payload;
  } catch (e) {
    return null;
  }
}

let defaultUsersEnsured = false;

export const authService = {
  async ensureDefaultUsers() {
    if (defaultUsersEnsured) return;
    const count = await db.get('SELECT COUNT(*) as total FROM users');
    if ((count?.total || 0) === 0) {
      await db.batch([
        {
          sql: 'INSERT INTO users (username, nama_lengkap, password_hash, role, is_active) VALUES (?, ?, ?, ?, 1)',
          args: ['admin', 'Administrator', hashPassword('admin123'), 'admin']
        },
        {
          sql: 'INSERT INTO users (username, nama_lengkap, password_hash, role, is_active) VALUES (?, ?, ?, ?, 1)',
          args: ['pegawai', 'Pegawai Roastery', hashPassword('pegawai123'), 'pegawai']
        }
      ]);
    }
    defaultUsersEnsured = true;
  },

  async login(username, password) {
    await this.ensureDefaultUsers();
    const cleanUser = (username || '').trim().toLowerCase();
    if (!cleanUser || !password) {
      throw new Error('Username dan password wajib diisi');
    }

    const user = await db.get('SELECT * FROM users WHERE LOWER(username) = ? AND is_active = 1', [cleanUser]);
    if (!user || !verifyPassword(password, user.password_hash)) {
      throw new Error('Username atau password salah');
    }

    const tokenPayload = {
      id: user.id,
      username: user.username,
      nama_lengkap: user.nama_lengkap,
      role: user.role,
      exp: Date.now() + TOKEN_TTL_MS
    };

    return {
      token: signToken(tokenPayload),
      user: {
        id: user.id,
        username: user.username,
        nama_lengkap: user.nama_lengkap,
        role: user.role
      }
    };
  },

  async listUsers() {
    return await db.query('SELECT id, username, nama_lengkap, role, is_active, created_at FROM users ORDER BY role ASC, username ASC');
  },

  async createUser({ username, nama_lengkap, password, role }) {
    const cleanUser = (username || '').trim().toLowerCase();
    if (!cleanUser || cleanUser.length < 3) throw new Error('Username minimal 3 karakter');
    if (!password || password.length < 4) throw new Error('Password minimal 4 karakter');
    const cleanRole = role === 'admin' ? 'admin' : 'pegawai';

    const existing = await db.get('SELECT id FROM users WHERE LOWER(username) = ?', [cleanUser]);
    if (existing) throw new Error(`Username "${cleanUser}" sudah digunakan`);

    const res = await db.run(
      'INSERT INTO users (username, nama_lengkap, password_hash, role, is_active) VALUES (?, ?, ?, ?, 1)',
      [cleanUser, (nama_lengkap || cleanUser).trim(), hashPassword(password), cleanRole]
    );
    return {
      success: true,
      user: {
        id: Number(res.lastInsertRowid),
        username: cleanUser,
        nama_lengkap: (nama_lengkap || cleanUser).trim(),
        role: cleanRole
      }
    };
  },

  async deleteUser(id, currentUserId) {
    const targetId = parseInt(id);
    if (targetId === parseInt(currentUserId)) {
      throw new Error('Tidak dapat menghapus akun yang sedang digunakan login');
    }
    const user = await db.get('SELECT * FROM users WHERE id = ?', [targetId]);
    if (!user) throw new Error('Akun tidak ditemukan');

    if (user.role === 'admin') {
      const adminCount = await db.get("SELECT COUNT(*) as total FROM users WHERE role = 'admin' AND is_active = 1");
      if ((adminCount?.total || 0) <= 1) {
        throw new Error('Minimal harus ada 1 akun Admin yang tersisa');
      }
    }

    await db.run('DELETE FROM users WHERE id = ?', [targetId]);
    return { success: true };
  },

  async changePassword(userId, oldPassword, newPassword) {
    if (!newPassword || newPassword.length < 4) {
      throw new Error('Password baru minimal 4 karakter');
    }
    const user = await db.get('SELECT * FROM users WHERE id = ?', [userId]);
    if (!user) throw new Error('Akun tidak ditemukan');
    if (!verifyPassword(oldPassword, user.password_hash)) {
      throw new Error('Password lama tidak sesuai');
    }

    await db.run('UPDATE users SET password_hash = ? WHERE id = ?', [hashPassword(newPassword), userId]);
    return { success: true };
  }
};
