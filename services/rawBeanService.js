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
    let finalNama = nama_kopi;
    let finalStok = berat_gram;
    const batchOps = [];

    if (!beanId) {
      const hpp = harga_total / berat_gram;
      const res = await db.run(`
        INSERT INTO raw_beans (nama_kopi, jenis, origin, stok_gram, hpp_per_gram)
        VALUES (?, ?, ?, ?, ?)
      `, [nama_kopi, jenis || 'Arabika', origin || '', berat_gram, hpp]);
      beanId = Number(res.lastInsertRowid);
    } else {
      const [cur, settings] = await Promise.all([
        db.get('SELECT * FROM raw_beans WHERE id = ?', [beanId]),
        alertService.getSettings()
      ]);
      if (!cur) throw new Error('Green bean tidak ditemukan');

      finalNama = cur.nama_kopi;
      const oldStok = cur.stok_gram || 0;
      const oldHpp = cur.hpp_per_gram || 0;
      const newStok = oldStok + berat_gram;
      const newHpp = newStok > 0 ? ((oldStok * oldHpp) + harga_total) / newStok : 0;
      finalStok = newStok;

      const thresholdGram = (parseFloat(settings.min_green_bean_kg) || 5.0) * 1000;
      const resetAlertFlag = newStok > thresholdGram ? 0 : (cur.low_stock_alert_sent || 0);

      batchOps.push({
        sql: `UPDATE raw_beans SET stok_gram = ?, hpp_per_gram = ?, low_stock_alert_sent = ?, updated_at = datetime('now', 'localtime') WHERE id = ?`,
        args: [newStok, newHpp, resetAlertFlag, beanId]
      });
    }

    const harga_per_kg = (harga_total / berat_gram) * 1000;
    const hpp_per_gram = harga_total / berat_gram;

    batchOps.push(
      {
        sql: `INSERT INTO raw_bean_purchases (raw_bean_id, tanggal, berat_gram, harga_total, harga_per_kg, hpp_per_gram, supplier, catatan) VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
        args: [beanId, tanggal, berat_gram, harga_total, harga_per_kg, hpp_per_gram, supplier || '', catatan || '']
      },
      {
        sql: `INSERT INTO stock_mutations (tipe_barang, barang_id, nama_barang, jenis_mutasi, qty_perubahan, satuan, saldo_akhir, referensi_id, keterangan) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        args: ['RAW', beanId, finalNama, 'MASUK', berat_gram, 'gram', finalStok, `PO-${Date.now().toString().slice(-6)}`, `Green bean masuk: ${supplier || '-'}`]
      }
    );

    await db.batch(batchOps);
    return { success: true, raw_bean: { id: beanId, nama_kopi: finalNama, stok_gram: finalStok } };
  },

  async deletePurchase(id) {
    const purchaseId = parseInt(id);
    const purchase = await db.get('SELECT * FROM raw_bean_purchases WHERE id = ?', [purchaseId]);
    if (!purchase) throw new Error('Riwayat pembelian tidak ditemukan');

    const rawBean = await db.get('SELECT * FROM raw_beans WHERE id = ?', [purchase.raw_bean_id]);
    if (!rawBean) throw new Error('Green bean terkait tidak ditemukan');

    if ((rawBean.stok_gram || 0) < purchase.berat_gram) {
      throw new Error(
        `Tidak dapat menghapus pembelian ini karena sebagian stok (${rawBean.nama_kopi}) sudah terpakai roasting! ` +
        `Sisa stok saat ini: ${(rawBean.stok_gram / 1000).toFixed(2)} Kg, berat pembelian: ${(purchase.berat_gram / 1000).toFixed(2)} Kg.`
      );
    }

    const oldStok = rawBean.stok_gram || 0;
    const oldHpp = rawBean.hpp_per_gram || 0;
    const newStok = Math.max(0, oldStok - purchase.berat_gram);
    const newHpp = newStok > 0
      ? Math.max(0, ((oldStok * oldHpp) - purchase.harga_total) / newStok)
      : 0;

    const settings = await alertService.getSettings();
    const thresholdGram = (parseFloat(settings.min_green_bean_kg) || 5.0) * 1000;
    const alertFlag = newStok > thresholdGram ? 0 : (rawBean.low_stock_alert_sent || 0);

    await db.run(`
      UPDATE raw_beans
      SET stok_gram = ?, hpp_per_gram = ?, low_stock_alert_sent = ?, updated_at = datetime('now', 'localtime')
      WHERE id = ?
    `, [newStok, newHpp, alertFlag, rawBean.id]);

    await db.run('DELETE FROM raw_bean_purchases WHERE id = ?', [purchaseId]);

    await db.run(`
      INSERT INTO stock_mutations (tipe_barang, barang_id, nama_barang, jenis_mutasi, qty_perubahan, satuan, saldo_akhir, referensi_id, keterangan)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
    `, ['RAW', rawBean.id, rawBean.nama_kopi, 'BATAL_MASUK', -purchase.berat_gram, 'gram', newStok, `DEL-PO-${purchaseId}`, `Hapus input pembelian #${purchaseId}`]);

    return { success: true };
  },

  async deleteRawBean(id) {
    const beanId = parseInt(id);
    const rawBean = await db.get('SELECT * FROM raw_beans WHERE id = ?', [beanId]);
    if (!rawBean) throw new Error('Green bean tidak ditemukan');

    const purchaseRef = await db.get('SELECT COUNT(*) as total FROM raw_bean_purchases WHERE raw_bean_id = ?', [beanId]);
    const roastRef = await db.get('SELECT COUNT(*) as total FROM roasting_logs WHERE raw_bean_id = ?', [beanId]);

    if ((purchaseRef?.total || 0) > 0 || (roastRef?.total || 0) > 0) {
      throw new Error('Tidak dapat menghapus master green bean yang masih memiliki riwayat pembelian atau roasting. Hapus riwayat terkait terlebih dahulu.');
    }

    await db.run('DELETE FROM raw_beans WHERE id = ?', [beanId]);
    return { success: true };
  }
};

