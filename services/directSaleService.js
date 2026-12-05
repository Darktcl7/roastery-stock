import { db } from '../db.js';
import { alertService } from './alertService.js';

export const directSaleService = {
  async getSales() {
    return await db.query(`
      SELECT s.*, p.berat_kemasan_gram
      FROM direct_sales s
      JOIN products p ON s.product_id = p.id
      ORDER BY s.tanggal DESC, s.id DESC
      LIMIT 100
    `);
  },

  async createSale({ product_id, qty_pcs, harga_satuan, nama_customer, metode_bayar, jatuh_tempo, kasir, tanggal, catatan }) {
    tanggal = tanggal || new Date().toISOString().slice(0, 10);
    qty_pcs = parseInt(qty_pcs);
    if (!qty_pcs || qty_pcs <= 0) {
      throw new Error('Jumlah kemasan yang dibeli harus lebih dari 0');
    }

    metode_bayar = metode_bayar || 'Tunai';
    const isPiutang = metode_bayar === 'Piutang';
    if (isPiutang && !jatuh_tempo) {
      throw new Error('Tanggal jatuh tempo wajib diisi untuk metode pembayaran Piutang');
    }

    const status_bayar = isPiutang ? 'BELUM_LUNAS' : 'LUNAS';
    const paid_at = isPiutang ? null : tanggal;
    const dueDate = isPiutang ? jatuh_tempo : null;

    const product = await db.get('SELECT * FROM products WHERE id = ?', [product_id]);
    if (!product) throw new Error('Produk tidak ditemukan');

    if (product.stok_pcs < qty_pcs) {
      throw new Error(`Stok kemasan "${product.nama_produk}" tidak mencukupi!\nTersedia: ${product.stok_pcs} pcs, diminta pembeli: ${qty_pcs} pcs.`);
    }

    const hargaSatuanFinal = harga_satuan ? parseFloat(harga_satuan) : product.harga_jual;
    const total_harga = hargaSatuanFinal * qty_pcs;
    const newStok = product.stok_pcs - qty_pcs;
    const invoice_no = `INV-DIR-${Date.now().toString().slice(-8)}`;

    await db.batch([
      {
        sql: "UPDATE products SET stok_pcs = ?, updated_at = datetime('now', 'localtime') WHERE id = ?",
        args: [newStok, product.id]
      },
      {
        sql: `INSERT INTO direct_sales (invoice_no, tanggal, product_id, sku_pos, nama_produk, qty_pcs, harga_satuan, total_harga, nama_customer, metode_bayar, jatuh_tempo, status_bayar, paid_at, kasir, catatan)
              VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        args: [
          invoice_no,
          tanggal,
          product.id,
          product.sku_pos,
          product.nama_produk,
          qty_pcs,
          hargaSatuanFinal,
          total_harga,
          nama_customer || 'Pelanggan Walk-in',
          metode_bayar,
          dueDate,
          status_bayar,
          paid_at,
          kasir || 'Kasir Roastery',
          catatan || ''
        ]
      },
      {
        sql: `INSERT INTO stock_mutations (tipe_barang, barang_id, nama_barang, jenis_mutasi, qty_perubahan, satuan, saldo_akhir, referensi_id, keterangan)
              VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        args: ['PRODUCT', product.id, product.nama_produk, 'JUAL_LANGSUNG', -qty_pcs, 'pcs', newStok, invoice_no, `Penjualan ${isPiutang ? 'Piutang' : 'langsung'}: ${nama_customer || 'Walk-in'} (${qty_pcs} pcs)`]
      }
    ]);

    if (isPiutang && dueDate) {
      const limitStr = new Date(Date.now() + 3 * 86400000).toISOString().slice(0, 10);
      if (dueDate <= limitStr) {
        try {
          await alertService.notifyDueReceivablesEmail();
        } catch (e) {
          console.error('Piutang reminder email error:', e.message);
        }
      }
    }

    return {
      success: true,
      invoice_no,
      nama_produk: product.nama_produk,
      qty_pcs,
      harga_satuan: hargaSatuanFinal,
      total_harga,
      sisa_stok: newStok,
      nama_customer: nama_customer || 'Pelanggan Walk-in',
      metode_bayar,
      jatuh_tempo: dueDate,
      status_bayar
    };
  },

  async markPaid(id) {
    const saleId = parseInt(id);
    const sale = await db.get('SELECT * FROM direct_sales WHERE id = ?', [saleId]);
    if (!sale) throw new Error('Transaksi penjualan tidak ditemukan');
    if (sale.status_bayar === 'LUNAS') return { success: true, message: 'Transaksi sudah lunas' };

    const today = new Date().toISOString().slice(0, 10);
    await db.run(
      "UPDATE direct_sales SET status_bayar = 'LUNAS', paid_at = ? WHERE id = ?",
      [today, saleId]
    );
    return { success: true, invoice_no: sale.invoice_no };
  },

  async deleteSale(id) {
    const saleId = parseInt(id);
    const sale = await db.get('SELECT * FROM direct_sales WHERE id = ?', [saleId]);
    if (!sale) throw new Error('Transaksi penjualan tidak ditemukan');

    const product = await db.get('SELECT * FROM products WHERE id = ?', [sale.product_id]);
    if (product) {
      const newStok = (product.stok_pcs || 0) + sale.qty_pcs;
      await db.run(
        "UPDATE products SET stok_pcs = ?, updated_at = datetime('now', 'localtime') WHERE id = ?",
        [newStok, product.id]
      );
      await db.run(`
        INSERT INTO stock_mutations (tipe_barang, barang_id, nama_barang, jenis_mutasi, qty_perubahan, satuan, saldo_akhir, referensi_id, keterangan)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
      `, ['PRODUCT', product.id, product.nama_produk, 'BATAL_JUAL_LANGSUNG', sale.qty_pcs, 'pcs', newStok, sale.invoice_no, `Hapus penjualan ${sale.invoice_no}`]);
    }

    await db.run('DELETE FROM direct_sales WHERE id = ?', [saleId]);
    return { success: true };
  }
};
