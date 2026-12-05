import { db } from '../db.js';
import { alertService } from './alertService.js';

export const roastingService = {
  async getRoastedBeans() {
    return await db.query('SELECT * FROM roasted_beans ORDER BY nama_kopi ASC');
  },

  async getRoastingLogs() {
    return await db.query(`
      SELECT l.*, raw.nama_kopi as nama_raw, rst.nama_kopi as nama_roasted
      FROM roasting_logs l
      JOIN raw_beans raw ON l.raw_bean_id = raw.id
      JOIN roasted_beans rst ON l.roasted_bean_id = rst.id
      ORDER BY l.tanggal DESC, l.id DESC
      LIMIT 100
    `);
  },

  async processRoasting({ raw_bean_id, roasted_bean_id, berat_mentah_gram, berat_matang_gram, roast_level, operator, catatan, tanggal }) {
    tanggal = tanggal || new Date().toISOString().slice(0, 10);
    berat_mentah_gram = parseFloat(berat_mentah_gram);
    berat_matang_gram = parseFloat(berat_matang_gram);

    if (berat_mentah_gram <= 0 || berat_matang_gram <= 0) {
      throw new Error('Berat mentah dan berat matang harus lebih besar dari 0');
    }
    if (berat_matang_gram >= berat_mentah_gram) {
      throw new Error('Berat matang tidak boleh melebihi atau sama dengan berat mentah (harus ada penyusutan)');
    }

    const [rawBean, selectedRoasted, settings] = await Promise.all([
      db.get('SELECT * FROM raw_beans WHERE id = ?', [raw_bean_id]),
      roasted_bean_id ? db.get('SELECT * FROM roasted_beans WHERE id = ?', [roasted_bean_id]) : Promise.resolve(null),
      alertService.getSettings()
    ]);

    if (!rawBean) throw new Error('Green bean tidak ditemukan');
    if (rawBean.stok_gram < berat_mentah_gram) {
      throw new Error(`Stok green bean ${rawBean.nama_kopi} tidak mencukupi! Tersedia: ${(rawBean.stok_gram / 1000).toFixed(2)} Kg, dibutuhkan: ${(berat_mentah_gram / 1000).toFixed(2)} Kg`);
    }

    let roastedBean = selectedRoasted;
    if (!roastedBean) {
      const defaultName = `Roasted ${rawBean.nama_kopi}`;
      const found = await db.get('SELECT * FROM roasted_beans WHERE nama_kopi = ?', [defaultName]);
      if (found) {
        roastedBean = found;
      } else {
        const createRes = await db.run(`
          INSERT INTO roasted_beans (nama_kopi, jenis, stok_gram, hpp_per_gram)
          VALUES (?, ?, ?, ?)
        `, [defaultName, rawBean.jenis, 0, 0]);
        roastedBean = { id: Number(createRes.lastInsertRowid), nama_kopi: defaultName, jenis: rawBean.jenis, stok_gram: 0, hpp_per_gram: 0 };
      }
    }

    const berat_susut_gram = berat_mentah_gram - berat_matang_gram;
    const persen_susut = ((berat_susut_gram) / berat_mentah_gram) * 100;

    const rawHpp = rawBean.hpp_per_gram || 0;
    const totalCostMentah = berat_mentah_gram * rawHpp;
    const hpp_matang_batch = berat_matang_gram > 0 ? (totalCostMentah / berat_matang_gram) : 0;

    const oldRoastedStok = roastedBean.stok_gram || 0;
    const oldRoastedHpp = roastedBean.hpp_per_gram || 0;
    const newRoastedStok = oldRoastedStok + berat_matang_gram;
    const newRoastedHpp = newRoastedStok > 0
      ? ((oldRoastedStok * oldRoastedHpp) + (berat_matang_gram * hpp_matang_batch)) / newRoastedStok
      : hpp_matang_batch;

    const newRawStok = rawBean.stok_gram - berat_mentah_gram;
    const batch_no = `ROAST-${Date.now().toString().slice(-8)}`;

    await db.batch([
      {
        sql: "UPDATE raw_beans SET stok_gram = ?, updated_at = datetime('now', 'localtime') WHERE id = ?",
        args: [newRawStok, rawBean.id]
      },
      {
        sql: "UPDATE roasted_beans SET stok_gram = ?, hpp_per_gram = ?, updated_at = datetime('now', 'localtime') WHERE id = ?",
        args: [newRoastedStok, newRoastedHpp, roastedBean.id]
      },
      {
        sql: `INSERT INTO roasting_logs (batch_no, tanggal, raw_bean_id, roasted_bean_id, berat_mentah_gram, berat_matang_gram, berat_susut_gram, persen_susut, roast_level, operator, catatan, hpp_matang_per_gram)
              VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        args: [
          batch_no,
          tanggal,
          rawBean.id,
          roastedBean.id,
          berat_mentah_gram,
          berat_matang_gram,
          berat_susut_gram,
          parseFloat(persen_susut.toFixed(2)),
          roast_level || 'Medium-Dark',
          operator || 'Operator Roastery',
          catatan || '',
          parseFloat(hpp_matang_batch.toFixed(2))
        ]
      },
      {
        sql: `INSERT INTO stock_mutations (tipe_barang, barang_id, nama_barang, jenis_mutasi, qty_perubahan, satuan, saldo_akhir, referensi_id, keterangan)
              VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        args: ['RAW', rawBean.id, rawBean.nama_kopi, 'ROASTING_OUT', -berat_mentah_gram, 'gram', newRawStok, batch_no, `Batch sangrai susut ${persen_susut.toFixed(1)}%`]
      },
      {
        sql: `INSERT INTO stock_mutations (tipe_barang, barang_id, nama_barang, jenis_mutasi, qty_perubahan, satuan, saldo_akhir, referensi_id, keterangan)
              VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        args: ['ROASTED', roastedBean.id, roastedBean.nama_kopi, 'ROASTING_IN', berat_matang_gram, 'gram', newRoastedStok, batch_no, `Hasil sangrai batch ${batch_no}`]
      }
    ]);

    let status_susut = 'Normal (Ideal 13%-18%)';
    if (persen_susut < 13) status_susut = 'Rendah (<13% Kurang Matang)';
    else if (persen_susut > 18) status_susut = 'Tinggi (>18% Terlalu Kering/Dark)';

    const thresholdGram = (parseFloat(settings.min_green_bean_kg) || 5.0) * 1000;
    let email_alert = { triggered: false };
    if (newRawStok <= thresholdGram && !rawBean.low_stock_alert_sent) {
      try {
        email_alert = await alertService.sendLowStockEmail({
          bean: { ...rawBean, stok_gram: newRawStok },
          settings
        });
        if (email_alert.sent) {
          await db.run('UPDATE raw_beans SET low_stock_alert_sent = 1 WHERE id = ?', [rawBean.id]);
        }
      } catch (alertErr) {
        console.error('Low stock email alert error:', alertErr.message);
        email_alert = { triggered: true, sent: false, reason: alertErr.message };
      }
    }

    return {
      success: true,
      batch_no,
      berat_mentah_gram,
      berat_matang_gram,
      berat_susut_gram,
      persen_susut: parseFloat(persen_susut.toFixed(2)),
      status_susut,
      raw_bean_nama: rawBean.nama_kopi,
      roasted_bean_nama: roastedBean.nama_kopi,
      hpp_matang_batch: parseFloat(hpp_matang_batch.toFixed(2)),
      email_alert
    };
  },

  async deleteRoastingLog(id) {
    const logId = parseInt(id);
    const log = await db.get('SELECT * FROM roasting_logs WHERE id = ?', [logId]);
    if (!log) throw new Error('Riwayat batch roasting tidak ditemukan');

    const rawBean = await db.get('SELECT * FROM raw_beans WHERE id = ?', [log.raw_bean_id]);
    const roastedBean = await db.get('SELECT * FROM roasted_beans WHERE id = ?', [log.roasted_bean_id]);
    if (!rawBean || !roastedBean) throw new Error('Data biji terkait tidak ditemukan');

    if ((roastedBean.stok_gram || 0) < log.berat_matang_gram) {
      throw new Error(
        `Tidak dapat menghapus batch ${log.batch_no} karena sebagian biji matang (${roastedBean.nama_kopi}) sudah terpakai untuk packing atau dikirim ke cafe.`
      );
    }

    const newRawStok = (rawBean.stok_gram || 0) + log.berat_mentah_gram;
    const settings = await alertService.getSettings();
    const thresholdGram = (parseFloat(settings.min_green_bean_kg) || 5.0) * 1000;
    const resetAlert = newRawStok > thresholdGram ? 0 : (rawBean.low_stock_alert_sent || 0);

    await db.run(
      "UPDATE raw_beans SET stok_gram = ?, low_stock_alert_sent = ?, updated_at = datetime('now', 'localtime') WHERE id = ?",
      [newRawStok, resetAlert, rawBean.id]
    );

    const oldRoastedStok = roastedBean.stok_gram || 0;
    const oldRoastedHpp = roastedBean.hpp_per_gram || 0;
    const newRoastedStok = Math.max(0, oldRoastedStok - log.berat_matang_gram);
    const newRoastedHpp = newRoastedStok > 0
      ? Math.max(0, ((oldRoastedStok * oldRoastedHpp) - (log.berat_matang_gram * (log.hpp_matang_per_gram || 0))) / newRoastedStok)
      : 0;

    await db.run(
      "UPDATE roasted_beans SET stok_gram = ?, hpp_per_gram = ?, updated_at = datetime('now', 'localtime') WHERE id = ?",
      [newRoastedStok, newRoastedHpp, roastedBean.id]
    );

    await db.run('DELETE FROM roasting_logs WHERE id = ?', [logId]);

    await db.run(`
      INSERT INTO stock_mutations (tipe_barang, barang_id, nama_barang, jenis_mutasi, qty_perubahan, satuan, saldo_akhir, referensi_id, keterangan)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
    `, ['RAW', rawBean.id, rawBean.nama_kopi, 'BATAL_ROASTING_OUT', log.berat_mentah_gram, 'gram', newRawStok, log.batch_no, `Hapus batch roasting ${log.batch_no}`]);

    await db.run(`
      INSERT INTO stock_mutations (tipe_barang, barang_id, nama_barang, jenis_mutasi, qty_perubahan, satuan, saldo_akhir, referensi_id, keterangan)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
    `, ['ROASTED', roastedBean.id, roastedBean.nama_kopi, 'BATAL_ROASTING_IN', -log.berat_matang_gram, 'gram', newRoastedStok, log.batch_no, `Hapus batch roasting ${log.batch_no}`]);

    return { success: true };
  },

  async deleteRoastedBean(id) {
    const beanId = parseInt(id);
    const roasted = await db.get('SELECT * FROM roasted_beans WHERE id = ?', [beanId]);
    if (!roasted) throw new Error('Biji matang curah tidak ditemukan');

    const roastRef = await db.get('SELECT COUNT(*) as total FROM roasting_logs WHERE roasted_bean_id = ?', [beanId]);
    const recipeRef = await db.get('SELECT COUNT(*) as total FROM product_recipes WHERE roasted_bean_id = ?', [beanId]);
    const cafeRef = await db.get('SELECT COUNT(*) as total FROM cafe_transfers WHERE roasted_bean_id = ?', [beanId]);

    if ((roastRef?.total || 0) > 0 || (recipeRef?.total || 0) > 0 || (cafeRef?.total || 0) > 0) {
      throw new Error('Tidak dapat menghapus biji matang curah yang masih terhubung dengan log roasting, resep produk, atau transfer cafe.');
    }

    await db.run('DELETE FROM roasted_beans WHERE id = ?', [beanId]);
    return { success: true };
  }
};

