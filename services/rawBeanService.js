import { db } from '../db.js';
import { alertService } from './alertService.js';

export const rawBeanService = {
  async getAll() {
    return await db.query('SELECT * FROM raw_beans ORDER BY nama_kopi ASC');
  },

  async getPurchases() {
    return await db.query(`
      SELECT p.*, r.nama_kopi, r.jenis 
      FROM raw_bean_purchases p
      JOIN raw_beans r ON p.raw_bean_id = r.id
      ORDER BY p.tanggal DESC, p.id DESC
      LIMIT 100
    `);
  },

  async addPurchase({ raw_bean_id, nama_kopi, jenis, origin, berat_gram, harga_total, supplier, catatan, tanggal }) {
    tanggal = tanggal || new Date().toISOString().slice(0, 10);
    berat_gram = parseFloat(berat_gram);
    harga_total = parseFloat(harga_total);

    if (berat_gram <= 0 || harga_total <= 0) {
      throw new Error('Berat dan harga total harus lebih besar dari 0');
    }

    let beanId = raw_bean_id ? parseInt(raw_bean_id) : null;

    if (!beanId) {
      const hpp = harga_total / berat_gram;
      const res = await db.run(`
        INSERT INTO raw_beans (nama_kopi, jenis, origin, stok_gram, hpp_per_gram)
        VALUES (?, ?, ?, ?, ?)
      `, [nama_kopi, jenis || 'Arabika', origin || '', berat_gram, hpp]);
      beanId = Number(res.lastInsertRowid);
    } else {
      const cur = await db.get('SELECT * FROM raw_beans WHERE id = ?', [beanId]);
      if (!cur) throw new Error('Green bean tidak ditemukan');

      const oldStok = cur.stok_gram || 0;
      const oldHpp = cur.hpp_per_gram || 0;
      const newStok = oldStok + berat_gram;
      const newHpp = newStok > 0 ? ((oldStok * oldHpp) + harga_total) / newStok : 0;

      const settings = await alertService.getSettings();
      const thresholdGram = (parseFloat(settings.min_green_bean_kg) || 5.0) * 1000;
      const resetAlertFlag = newStok > thresholdGram ? 0 : (cur.low_stock_alert_sent || 0);

      await db.run(`
        UPDATE raw_beans
        SET stok_gram = ?, hpp_per_gram = ?, low_stock_alert_sent = ?, updated_at = datetime('now', 'localtime')
        WHERE id = ?
      `, [newStok, newHpp, resetAlertFlag, beanId]);
    }

    const harga_per_kg = (harga_total / berat_gram) * 1000;
    const hpp_per_gram = harga_total / berat_gram;

    await db.run(`
      INSERT INTO raw_bean_purchases (raw_bean_id, tanggal, berat_gram, harga_total, harga_per_kg, hpp_per_gram, supplier, catatan)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?)
    `, [beanId, tanggal, berat_gram, harga_total, harga_per_kg, hpp_per_gram, supplier || '', catatan || '']);

    const updated = await db.get('SELECT * FROM raw_beans WHERE id = ?', [beanId]);

    await db.run(`
      INSERT INTO stock_mutations (tipe_barang, barang_id, nama_barang, jenis_mutasi, qty_perubahan, satuan, saldo_akhir, referensi_id, keterangan)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
    `, ['RAW', beanId, updated.nama_kopi, 'MASUK', berat_gram, 'gram', updated.stok_gram, `PO-${Date.now().toString().slice(-6)}`, `Green bean masuk: ${supplier || '-'}`]);

    return { success: true, raw_bean: updated };
  }
};

