import { db } from '../db.js';

export const cafeTransferService = {
  async getTransfers() {
    return await db.query(`
      SELECT c.*, rb.nama_kopi, rb.jenis
      FROM cafe_transfers c
      JOIN roasted_beans rb ON c.roasted_bean_id = rb.id
      ORDER BY c.tanggal DESC, c.id DESC
      LIMIT 100
    `);
  },

  async transferToCafe({ roasted_bean_id, berat_gram, tujuan_bar, barista_penerima, operator, tanggal, catatan }) {
    tanggal = tanggal || new Date().toISOString().slice(0, 10);
    berat_gram = parseFloat(berat_gram);
    if (!berat_gram || berat_gram <= 0) {
      throw new Error('Berat biji yang dialokasikan ke cafe harus lebih besar dari 0');
    }

    const roastedBean = await db.get('SELECT * FROM roasted_beans WHERE id = ?', [roasted_bean_id]);
    if (!roastedBean) throw new Error('Biji matang curah tidak ditemukan');

    if (roastedBean.stok_gram < berat_gram) {
      throw new Error(`Stok curah ${roastedBean.nama_kopi} tidak mencukupi!\nTersedia: ${(roastedBean.stok_gram / 1000).toFixed(2)} Kg (${roastedBean.stok_gram} gr), diminta: ${(berat_gram / 1000).toFixed(2)} Kg (${berat_gram} gr).`);
    }

    const newStok = roastedBean.stok_gram - berat_gram;
    const transfer_no = `CAFE-${Date.now().toString().slice(-8)}`;
    const hpp_per_gram = roastedBean.hpp_per_gram || 0;
    const total_nilai_modal = berat_gram * hpp_per_gram;

    await db.batch([
      {
        sql: "UPDATE roasted_beans SET stok_gram = ?, updated_at = datetime('now', 'localtime') WHERE id = ?",
        args: [newStok, roastedBean.id]
      },
      {
        sql: `INSERT INTO cafe_transfers (transfer_no, tanggal, roasted_bean_id, berat_gram, tujuan_bar, barista_penerima, operator, hpp_per_gram, total_nilai_modal, catatan)
              VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        args: [
          transfer_no,
          tanggal,
          roastedBean.id,
          berat_gram,
          tujuan_bar || 'Bar Espresso',
          barista_penerima || 'Barista Cafe',
          operator || 'Operator Roastery',
          hpp_per_gram,
          total_nilai_modal,
          catatan || ''
        ]
      },
      {
        sql: `INSERT INTO stock_mutations (tipe_barang, barang_id, nama_barang, jenis_mutasi, qty_perubahan, satuan, saldo_akhir, referensi_id, keterangan)
              VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        args: ['ROASTED', roastedBean.id, roastedBean.nama_kopi, 'TRANSFER_CAFE', -berat_gram, 'gram', newStok, transfer_no, `Alokasi ke Cafe (${tujuan_bar || 'Bar Espresso'})`]
      }
    ]);

    return {
      success: true,
      transfer_no,
      nama_kopi: roastedBean.nama_kopi,
      berat_gram,
      sisa_stok_curah: newStok,
      tujuan_bar: tujuan_bar || 'Bar Espresso',
      total_nilai_modal
    };
  },

  async deleteTransfer(id) {
    const transferId = parseInt(id);
    const transfer = await db.get('SELECT * FROM cafe_transfers WHERE id = ?', [transferId]);
    if (!transfer) throw new Error('Riwayat transfer cafe tidak ditemukan');

    const roastedBean = await db.get('SELECT * FROM roasted_beans WHERE id = ?', [transfer.roasted_bean_id]);
    if (!roastedBean) throw new Error('Biji matang curah terkait tidak ditemukan');

    const newStok = (roastedBean.stok_gram || 0) + transfer.berat_gram;
    await db.run(
      "UPDATE roasted_beans SET stok_gram = ?, updated_at = datetime('now', 'localtime') WHERE id = ?",
      [newStok, roastedBean.id]
    );

    await db.run('DELETE FROM cafe_transfers WHERE id = ?', [transferId]);

    await db.run(`
      INSERT INTO stock_mutations (tipe_barang, barang_id, nama_barang, jenis_mutasi, qty_perubahan, satuan, saldo_akhir, referensi_id, keterangan)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
    `, ['ROASTED', roastedBean.id, roastedBean.nama_kopi, 'BATAL_TRANSFER_CAFE', transfer.berat_gram, 'gram', newStok, transfer.transfer_no, `Hapus alokasi cafe ${transfer.transfer_no}`]);

    return { success: true };
  }
};

