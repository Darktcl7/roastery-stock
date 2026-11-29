import { db } from '../db.js';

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

  async createSale({ product_id, qty_pcs, harga_satuan, nama_customer, metode_bayar, kasir, tanggal, catatan }) {
    tanggal = tanggal || new Date().toISOString().slice(0, 10);
    qty_pcs = parseInt(qty_pcs);
    if (!qty_pcs || qty_pcs <= 0) {
      throw new Error('Jumlah kemasan yang dibeli harus lebih dari 0');
    }

    const product = await db.get('SELECT * FROM products WHERE id = ?', [product_id]);
    if (!product) throw new Error('Produk tidak ditemukan');

    if (product.stok_pcs < qty_pcs) {
      throw new Error(`Stok kemasan "${product.nama_produk}" tidak mencukupi!\nTersedia: ${product.stok_pcs} pcs, diminta pembeli: ${qty_pcs} pcs.`);
    }

    const hargaSatuanFinal = harga_satuan ? parseFloat(harga_satuan) : product.harga_jual;
    const total_harga = hargaSatuanFinal * qty_pcs;
    const newStok = product.stok_pcs - qty_pcs;

    await db.run("UPDATE products SET stok_pcs = ?, updated_at = datetime('now', 'localtime') WHERE id = ?", [newStok, product.id]);

    const invoice_no = `INV-DIR-${Date.now().toString().slice(-8)}`;

    await db.run(`
      INSERT INTO direct_sales (invoice_no, tanggal, product_id, sku_pos, nama_produk, qty_pcs, harga_satuan, total_harga, nama_customer, metode_bayar, kasir, catatan)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `, [
      invoice_no,
      tanggal,
      product.id,
      product.sku_pos,
      product.nama_produk,
      qty_pcs,
      hargaSatuanFinal,
      total_harga,
      nama_customer || 'Pelanggan Walk-in',
      metode_bayar || 'Tunai',
      kasir || 'Kasir Roastery',
      catatan || ''
    ]);

    await db.run(`
      INSERT INTO stock_mutations (tipe_barang, barang_id, nama_barang, jenis_mutasi, qty_perubahan, satuan, saldo_akhir, referensi_id, keterangan)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
    `, ['PRODUCT', product.id, product.nama_produk, 'JUAL_LANGSUNG', -qty_pcs, 'pcs', newStok, invoice_no, `Penjualan langsung: ${nama_customer || 'Walk-in'} (${qty_pcs} pcs)`]);

    return {
      success: true,
      invoice_no,
      nama_produk: product.nama_produk,
      qty_pcs,
      harga_satuan: hargaSatuanFinal,
      total_harga,
      sisa_stok: newStok,
      nama_customer: nama_customer || 'Pelanggan Walk-in'
    };
  }
};
