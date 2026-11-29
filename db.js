import { createClient } from '@libsql/client/web';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const isTurso = Boolean(process.env.TURSO_DATABASE_URL);

let client = null;
let localDb = null;

if (isTurso) {
  client = createClient({
    url: process.env.TURSO_DATABASE_URL,
    authToken: process.env.TURSO_AUTH_TOKEN
  });
} else {
  const { DatabaseSync } = await import('node:sqlite');
  const dbPath = path.join(__dirname, 'roastery.db');
  localDb = new DatabaseSync(dbPath);
  localDb.exec(`
    PRAGMA journal_mode = WAL;
    PRAGMA foreign_keys = ON;
  `);
}

export const db = {
  isTurso,

  async query(sql, args = []) {
    if (client) {
      const res = await client.execute({ sql, args });
      return res.rows;
    }
    return localDb.prepare(sql).all(...args);
  },

  async get(sql, args = []) {
    if (client) {
      const res = await client.execute({ sql, args });
      return res.rows[0] || null;
    }
    return localDb.prepare(sql).get(...args) || null;
  },

  async run(sql, args = []) {
    if (client) {
      const res = await client.execute({ sql, args });
      return {
        lastInsertRowid: res.lastInsertRowid ? Number(res.lastInsertRowid) : null,
        rowsAffected: res.rowsAffected
      };
    }
    const res = localDb.prepare(sql).run(...args);
    return {
      lastInsertRowid: res.lastInsertRowid ? Number(res.lastInsertRowid) : null,
      rowsAffected: res.changes
    };
  },

  async exec(sql) {
    if (client) {
      return await client.executeMultiple(sql);
    }
    return localDb.exec(sql);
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
  `);
  initialized = true;
}
