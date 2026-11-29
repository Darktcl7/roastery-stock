import { db } from '../db.js';

export const packingService = {
  async getProducts() {
    const products = await db.query('SELECT * FROM products ORDER BY nama_produk ASC');
    const recipes = await db.query(`
      SELECT r.*, rb.nama_kopi, rb.jenis, rb.stok_gram as stok_curah_tersedia, rb.hpp_per_gram
      FROM product_recipes r
      JOIN roasted_beans rb ON r.roasted_bean_id = rb.id
    `);

    return products.map(p => ({
      ...p,
      recipes: recipes.filter(r => r.product_id === p.id)
    }));
  },

  async getPackingLogs() {
    return await db.query(`
      SELECT p.*, prod.nama_produk, prod.sku_pos
      FROM packing_logs p
      JOIN products prod ON p.product_id = prod.id
      ORDER BY p.tanggal DESC, p.id DESC
      LIMIT 100
    `);
  },

  async createProduct({ sku_pos, nama_produk, kategori, berat_kemasan_gram, harga_jual, biaya_kemasan, recipes }) {
    sku_pos = (sku_pos || '').trim().toUpperCase();
    if (!sku_pos) throw new Error('SKU POS wajib diisi');
    if (!nama_produk) throw new Error('Nama produk wajib diisi');
    berat_kemasan_gram = parseFloat(berat_kemasan_gram) || 0;
    harga_jual = parseFloat(harga_jual) || 0;
    biaya_kemasan = parseFloat(biaya_kemasan) || 0;

    const existing = await db.get('SELECT * FROM products WHERE sku_pos = ?', [sku_pos]);
    if (existing) throw new Error(`SKU ${sku_pos} sudah terdaftar (${existing.nama_produk})`);

    let hppBiji = 0;
    if (Array.isArray(recipes)) {
      for (const item of recipes) {
        const rb = await db.get('SELECT hpp_per_gram FROM roasted_beans WHERE id = ?', [item.roasted_bean_id]);
        const hpp = rb ? rb.hpp_per_gram : 0;
        hppBiji += (parseFloat(item.takaran_gram) || 0) * hpp;
      }
    }
    const hpp_per_pcs = hppBiji + biaya_kemasan;

    const res = await db.run(`
      INSERT INTO products (sku_pos, nama_produk, kategori, berat_kemasan_gram, stok_pcs, harga_jual, biaya_kemasan, hpp_per_pcs)
      VALUES (?, ?, ?, ?, 0, ?, ?, ?)
    `, [sku_pos, nama_produk, kategori || 'Kemasan Kopi', berat_kemasan_gram, harga_jual, biaya_kemasan, hpp_per_pcs]);

    const productId = Number(res.lastInsertRowid);

    if (Array.isArray(recipes) && recipes.length > 0) {
      for (const item of recipes) {
        await db.run(`
          INSERT INTO product_recipes (product_id, roasted_bean_id, takaran_gram, persen_blend)
          VALUES (?, ?, ?, ?)
        `, [productId, parseInt(item.roasted_bean_id), parseFloat(item.takaran_gram), parseFloat(item.persen_blend || 0)]);
      }
    }

    return { success: true, product_id: productId };
  },

  async processPacking({ product_id, qty_pcs, operator, catatan, tanggal }) {
    tanggal = tanggal || new Date().toISOString().slice(0, 10);
    qty_pcs = parseInt(qty_pcs);
    if (!qty_pcs || qty_pcs <= 0) throw new Error('Jumlah bungkus (qty) harus > 0');

    const product = await db.get('SELECT * FROM products WHERE id = ?', [product_id]);
    if (!product) throw new Error('Produk tidak ditemukan');

    const recipes = await db.query(`
      SELECT r.*, rb.nama_kopi, rb.stok_gram
      FROM product_recipes r
      JOIN roasted_beans rb ON r.roasted_bean_id = rb.id
      WHERE r.product_id = ?
    `, [product_id]);

    if (!recipes || recipes.length === 0) {
      throw new Error(`Produk "${product.nama_produk}" belum memiliki resep komposisi.`);
    }

    const reqs = [];
    let totalGram = 0;

    for (const item of recipes) {
      const butuh = item.takaran_gram * qty_pcs;
      totalGram += butuh;
      if (item.stok_gram < butuh) {
        throw new Error(
          `Stok curah ${item.nama_kopi} kurang!\n` +
          `Dibutuhkan: ${(butuh / 1000).toFixed(2)} Kg, tersedia: ${(item.stok_gram / 1000).toFixed(2)} Kg.`
        );
      }
      reqs.push({
        roasted_bean_id: item.roasted_bean_id,
        nama: item.nama_kopi,
        butuhGram: butuh,
        stokLama: item.stok_gram,
        persen: item.persen_blend
      });
    }

    const batch_no = `PACK-${Date.now().toString().slice(-8)}`;

    for (const r of reqs) {
      const sisa = r.stokLama - r.butuhGram;
      await db.run("UPDATE roasted_beans SET stok_gram = ?, updated_at = datetime('now', 'localtime') WHERE id = ?", [sisa, r.roasted_bean_id]);

      await db.run(`
        INSERT INTO stock_mutations (tipe_barang, barang_id, nama_barang, jenis_mutasi, qty_perubahan, satuan, saldo_akhir, referensi_id, keterangan)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
      `, ['ROASTED', r.roasted_bean_id, r.nama, 'PACKING_OUT', -r.butuhGram, 'gram', sisa, batch_no, `Packing ${qty_pcs} pcs ${product.nama_produk}`]);
    }

    const newStok = product.stok_pcs + qty_pcs;
    await db.run("UPDATE products SET stok_pcs = ?, updated_at = datetime('now', 'localtime') WHERE id = ?", [newStok, product.id]);

    await db.run(`
      INSERT INTO stock_mutations (tipe_barang, barang_id, nama_barang, jenis_mutasi, qty_perubahan, satuan, saldo_akhir, referensi_id, keterangan)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
    `, ['PRODUCT', product.id, product.nama_produk, 'PACKING_IN', qty_pcs, 'pcs', newStok, batch_no, `Hasil kemas ${qty_pcs} pcs kemasan`]);

    const rincianBahan = JSON.stringify(reqs.map(r => ({ nama: r.nama, gram: r.butuhGram, persen: r.persen })));
    await db.run(`
      INSERT INTO packing_logs (batch_no, tanggal, product_id, qty_pcs, total_gram_digunakan, rincian_bahan, operator, catatan)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?)
    `, [batch_no, tanggal, product.id, qty_pcs, totalGram, rincianBahan, operator || 'Operator Roastery', catatan || '']);

    return {
      success: true,
      batch_no,
      nama_produk: product.nama_produk,
      qty_pcs,
      total_gram_digunakan: totalGram,
      stok_sekarang: newStok,
      rincian_bahan: reqs
    };
  }
};

