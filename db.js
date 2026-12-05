import { createClient } from '@libsql/client/web';

const TURSO_URL = process.env.TURSO_DATABASE_URL || 'libsql://roastery-db-darktcl7.aws-ap-southeast-1.turso.io';
const TURSO_TOKEN = process.env.TURSO_AUTH_TOKEN || 'eyJhbGciOiJFZERTQSIsInR5cCI6IkpXVCJ9.eyJhIjoicnciLCJpYXQiOjE3OTU5MjcxMzEsImlkIjoiMDFhMjIyNzktZmQwMS03MDFhLTk3ZGQtZjgxOGI3NTI4NmE2Iiwia2lkIjoidXZ1dXRoalAwSFlmMndMR0JXTllyVUllNHI1WHFiYURBSURseGh1RGRMZyIsInJpZCI6IjZjNjEwM2Q5LWU1ZDYtNGMyOS05NDg0LThhYmYyMDdmMWQxZSJ9.cezFJJ3SaMrYcGnDTDcGK5UxDigCev_qZBnPcciBvciPhw3KxkA7A4uljCgG-Lu4_O_WZieVQnTw8dbIMytNBw';

const isTurso = Boolean(TURSO_URL);

let client = null;
let localDb = null;

function getClient() {
  if (client) return client;
  if (isTurso) {
    client = createClient({
      url: TURSO_URL,
      authToken: TURSO_TOKEN
    });
    return client;
  }
  return null;
}

async function getLocalDb() {
  if (localDb) return localDb;
  if (process.env.VERCEL) {
    throw new Error('TURSO_DATABASE_URL belum dikonfigurasi untuk environment Vercel.');
  }
  const sqliteSpecifier = 'node:' + 'sqlite';
  const { DatabaseSync } = await import(sqliteSpecifier);
  const path = await import('node:path');
  localDb = new DatabaseSync(path.join(process.cwd(), 'roastery.db'));
  return localDb;
}

export const db = {
  isTurso,

  async query(sql, args = []) {
    const c = getClient();
    if (c) {
      const res = await c.execute({ sql, args });
      return res.rows;
    }
    const sqlite = await getLocalDb();
    return sqlite.prepare(sql).all(...args);
  },

  async get(sql, args = []) {
    const c = getClient();
    if (c) {
      const res = await c.execute({ sql, args });
      return res.rows[0] || null;
    }
    const sqlite = await getLocalDb();
    return sqlite.prepare(sql).get(...args) || null;
  },

  async run(sql, args = []) {
    const c = getClient();
    if (c) {
      const res = await c.execute({ sql, args });
      return {
        lastInsertRowid: res.lastInsertRowid ? Number(res.lastInsertRowid) : null,
        rowsAffected: res.rowsAffected
      };
    }
    const sqlite = await getLocalDb();
    const res = sqlite.prepare(sql).run(...args);
    return {
      lastInsertRowid: res.lastInsertRowid ? Number(res.lastInsertRowid) : null,
      rowsAffected: res.changes
    };
  },

  async exec(sql) {
    const c = getClient();
    if (c) {
      return await c.executeMultiple(sql);
    }
    const sqlite = await getLocalDb();
    return sqlite.exec(sql);
  },

  async batch(statements = []) {
    if (!statements || statements.length === 0) return [];
    const c = getClient();
    if (c) {
      return await c.batch(
        statements.map(s => ({ sql: s.sql, args: s.args || [] })),
        'write'
      );
    }
    const sqlite = await getLocalDb();
    sqlite.exec('BEGIN');
    try {
      const results = statements.map(s => sqlite.prepare(s.sql).run(...(s.args || [])));
      sqlite.exec('COMMIT');
      return results;
    } catch (err) {
      try { sqlite.exec('ROLLBACK'); } catch (e) {}
      throw err;
    }
  }
};


let initialized = false;

export async function initDatabase() {
  if (initialized) return;

  await db.exec(`
    CREATE TABLE IF NOT EXISTS raw_beans (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      nama_kopi TEXT NOT NULL,
      jenis TEXT NOT NULL,
      origin TEXT,
      stok_gram REAL NOT NULL DEFAULT 0,
      hpp_per_gram REAL NOT NULL DEFAULT 0,
      low_stock_alert_sent INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL DEFAULT (datetime('now', 'localtime')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now', 'localtime'))
    );

    CREATE TABLE IF NOT EXISTS raw_bean_purchases (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      raw_bean_id INTEGER NOT NULL,
      tanggal TEXT NOT NULL,
      berat_gram REAL NOT NULL,
      harga_total REAL NOT NULL,
      harga_per_kg REAL NOT NULL,
      hpp_per_gram REAL NOT NULL,
      supplier TEXT,
      catatan TEXT,
      created_at TEXT NOT NULL DEFAULT (datetime('now', 'localtime')),
      FOREIGN KEY (raw_bean_id) REFERENCES raw_beans(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS roasted_beans (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      nama_kopi TEXT NOT NULL,
      jenis TEXT NOT NULL,
      stok_gram REAL NOT NULL DEFAULT 0,
      hpp_per_gram REAL NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL DEFAULT (datetime('now', 'localtime')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now', 'localtime'))
    );

    CREATE TABLE IF NOT EXISTS roasting_logs (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      batch_no TEXT NOT NULL,
      tanggal TEXT NOT NULL,
      raw_bean_id INTEGER NOT NULL,
      roasted_bean_id INTEGER NOT NULL,
      berat_mentah_gram REAL NOT NULL,
      berat_matang_gram REAL NOT NULL,
      berat_susut_gram REAL NOT NULL,
      persen_susut REAL NOT NULL,
      roast_level TEXT DEFAULT 'Medium-Dark',
      operator TEXT,
      catatan TEXT,
      hpp_matang_per_gram REAL NOT NULL,
      created_at TEXT NOT NULL DEFAULT (datetime('now', 'localtime')),
      FOREIGN KEY (raw_bean_id) REFERENCES raw_beans(id) ON DELETE CASCADE,
      FOREIGN KEY (roasted_bean_id) REFERENCES roasted_beans(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS products (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      sku_pos TEXT UNIQUE NOT NULL,
      nama_produk TEXT NOT NULL,
      kategori TEXT DEFAULT 'Kemasan Kopi',
      berat_kemasan_gram REAL NOT NULL,
      stok_pcs INTEGER NOT NULL DEFAULT 0,
      harga_jual REAL NOT NULL DEFAULT 0,
      biaya_kemasan REAL NOT NULL DEFAULT 0,
      hpp_per_pcs REAL NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL DEFAULT (datetime('now', 'localtime')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now', 'localtime'))
    );

    CREATE TABLE IF NOT EXISTS product_recipes (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      product_id INTEGER NOT NULL,
      roasted_bean_id INTEGER NOT NULL,
      takaran_gram REAL NOT NULL,
      persen_blend REAL NOT NULL,
      FOREIGN KEY (product_id) REFERENCES products(id) ON DELETE CASCADE,
      FOREIGN KEY (roasted_bean_id) REFERENCES roasted_beans(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS packing_logs (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      batch_no TEXT NOT NULL,
      tanggal TEXT NOT NULL,
      product_id INTEGER NOT NULL,
      qty_pcs INTEGER NOT NULL,
      total_gram_digunakan REAL NOT NULL,
      rincian_bahan TEXT NOT NULL,
      operator TEXT,
      catatan TEXT,
      created_at TEXT NOT NULL DEFAULT (datetime('now', 'localtime')),
      FOREIGN KEY (product_id) REFERENCES products(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS pos_sales_logs (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      order_id TEXT NOT NULL,
      tanggal TEXT NOT NULL,
      product_id INTEGER,
      sku_pos TEXT NOT NULL,
      item_name TEXT NOT NULL,
      qty INTEGER NOT NULL,
      harga_satuan REAL NOT NULL DEFAULT 0,
      total_harga REAL NOT NULL DEFAULT 0,
      source_pos TEXT NOT NULL DEFAULT 'Webhook',
      status TEXT NOT NULL DEFAULT 'SUCCESS',
      raw_payload TEXT,
      created_at TEXT NOT NULL DEFAULT (datetime('now', 'localtime'))
    );

    CREATE TABLE IF NOT EXISTS stock_mutations (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      tipe_barang TEXT NOT NULL,
      barang_id INTEGER NOT NULL,
      nama_barang TEXT NOT NULL,
      jenis_mutasi TEXT NOT NULL,
      qty_perubahan REAL NOT NULL,
      satuan TEXT NOT NULL,
      saldo_akhir REAL NOT NULL,
      referensi_id TEXT,
      keterangan TEXT,
      created_at TEXT NOT NULL DEFAULT (datetime('now', 'localtime'))
    );

    -- 6. Transfer / Alokasi Biji Matang ke Bar Cafe
    CREATE TABLE IF NOT EXISTS cafe_transfers (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      transfer_no TEXT NOT NULL,
      tanggal TEXT NOT NULL,
      roasted_bean_id INTEGER NOT NULL,
      berat_gram REAL NOT NULL,
      tujuan_bar TEXT DEFAULT 'Bar Espresso',
      barista_penerima TEXT,
      operator TEXT,
      hpp_per_gram REAL NOT NULL DEFAULT 0,
      total_nilai_modal REAL NOT NULL DEFAULT 0,
      catatan TEXT,
      created_at TEXT NOT NULL DEFAULT (datetime('now', 'localtime')),
      FOREIGN KEY (roasted_bean_id) REFERENCES roasted_beans(id) ON DELETE CASCADE
    );

    -- 7. Penjualan Langsung Kemasan ke Pelanggan di Roastery
    CREATE TABLE IF NOT EXISTS direct_sales (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      invoice_no TEXT NOT NULL,
      tanggal TEXT NOT NULL,
      product_id INTEGER NOT NULL,
      sku_pos TEXT NOT NULL,
      nama_produk TEXT NOT NULL,
      qty_pcs INTEGER NOT NULL,
      harga_satuan REAL NOT NULL,
      total_harga REAL NOT NULL,
      nama_customer TEXT DEFAULT 'Pelanggan Walk-in',
      metode_bayar TEXT DEFAULT 'Tunai',
      jatuh_tempo TEXT,
      status_bayar TEXT NOT NULL DEFAULT 'LUNAS',
      paid_at TEXT,
      piutang_alert_sent INTEGER NOT NULL DEFAULT 0,
      kasir TEXT,
      catatan TEXT,
      created_at TEXT NOT NULL DEFAULT (datetime('now', 'localtime')),
      FOREIGN KEY (product_id) REFERENCES products(id) ON DELETE CASCADE
    );

    -- 8. Pengaturan Alert & Kontak Notifikasi Roastery
    CREATE TABLE IF NOT EXISTS alert_settings (
      id INTEGER PRIMARY KEY DEFAULT 1,
      min_green_bean_kg REAL NOT NULL DEFAULT 5.0,
      whatsapp_number TEXT DEFAULT '',
      alert_email TEXT DEFAULT '',
      enable_browser_push INTEGER NOT NULL DEFAULT 1,
      updated_at TEXT NOT NULL DEFAULT (datetime('now', 'localtime'))
    );

    INSERT OR IGNORE INTO alert_settings (id, min_green_bean_kg, whatsapp_number, alert_email, enable_browser_push)
    VALUES (1, 5.0, '', '', 1);

    CREATE TABLE IF NOT EXISTS users (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      username TEXT UNIQUE NOT NULL,
      nama_lengkap TEXT NOT NULL,
      password_hash TEXT NOT NULL,
      role TEXT NOT NULL DEFAULT 'pegawai',
      is_active INTEGER NOT NULL DEFAULT 1,
      created_at TEXT NOT NULL DEFAULT (datetime('now', 'localtime'))
    );
  `);

  const rawCols = await db.query('PRAGMA table_info(raw_beans)');
  if (!rawCols.some(c => c.name === 'low_stock_alert_sent')) {
    await db.run('ALTER TABLE raw_beans ADD COLUMN low_stock_alert_sent INTEGER NOT NULL DEFAULT 0');
  }

  const saleCols = await db.query('PRAGMA table_info(direct_sales)');
  if (!saleCols.some(c => c.name === 'jatuh_tempo')) {
    await db.run('ALTER TABLE direct_sales ADD COLUMN jatuh_tempo TEXT');
  }
  if (!saleCols.some(c => c.name === 'status_bayar')) {
    await db.run("ALTER TABLE direct_sales ADD COLUMN status_bayar TEXT NOT NULL DEFAULT 'LUNAS'");
  }
  if (!saleCols.some(c => c.name === 'paid_at')) {
    await db.run('ALTER TABLE direct_sales ADD COLUMN paid_at TEXT');
  }
  if (!saleCols.some(c => c.name === 'piutang_alert_sent')) {
    await db.run('ALTER TABLE direct_sales ADD COLUMN piutang_alert_sent INTEGER NOT NULL DEFAULT 0');
  }

  initialized = true;
}
