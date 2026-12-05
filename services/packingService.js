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

    const [product, recipes] = await Promise.all([
      db.get('SELECT * FROM products WHERE id = ?', [product_id]),
      db.query(`
        SELECT r.*, rb.nama_kopi, rb.stok_gram
        FROM product_recipes r
        JOIN roasted_beans rb ON r.roasted_bean_id = rb.id
        WHERE r.product_id = ?
      `, [product_id])
    ]);
    if (!product) throw new Error('Produk tidak ditemukan');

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
    const batchOps = [];

    for (const r of reqs) {
      const sisa = r.stokLama - r.butuhGram;
      batchOps.push(
        {
          sql: "UPDATE roasted_beans SET stok_gram = ?, updated_at = datetime('now', 'localtime') WHERE id = ?",
          args: [sisa, r.roasted_bean_id]
        },
        {
          sql: `INSERT INTO stock_mutations (tipe_barang, barang_id, nama_barang, jenis_mutasi, qty_perubahan, satuan, saldo_akhir, referensi_id, keterangan)
                VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
          args: ['ROASTED', r.roasted_bean_id, r.nama, 'PACKING_OUT', -r.butuhGram, 'gram', sisa, batch_no, `Packing ${qty_pcs} pcs ${product.nama_produk}`]
        }
      );
    }

    const newStok = product.stok_pcs + qty_pcs;
    const rincianBahan = JSON.stringify(reqs.map(r => ({ roasted_bean_id: r.roasted_bean_id, nama: r.nama, gram: r.butuhGram, persen: r.persen })));

    batchOps.push(
      {
        sql: "UPDATE products SET stok_pcs = ?, updated_at = datetime('now', 'localtime') WHERE id = ?",
        args: [newStok, product.id]
      },
      {
        sql: `INSERT INTO stock_mutations (tipe_barang, barang_id, nama_barang, jenis_mutasi, qty_perubahan, satuan, saldo_akhir, referensi_id, keterangan)
              VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        args: ['PRODUCT', product.id, product.nama_produk, 'PACKING_IN', qty_pcs, 'pcs', newStok, batch_no, `Hasil kemas ${qty_pcs} pcs kemasan`]
      },
      {
        sql: `INSERT INTO packing_logs (batch_no, tanggal, product_id, qty_pcs, total_gram_digunakan, rincian_bahan, operator, catatan)
              VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
        args: [batch_no, tanggal, product.id, qty_pcs, totalGram, rincianBahan, operator || 'Operator Roastery', catatan || '']
      }
    );

    await db.batch(batchOps);

    return {
      success: true,
      batch_no,
      nama_produk: product.nama_produk,
      qty_pcs,
      total_gram_digunakan: totalGram,
      stok_sekarang: newStok,
      rincian_bahan: reqs
    };
  },

  async deletePackingLog(id) {
    const logId = parseInt(id);
    const log = await db.get('SELECT * FROM packing_logs WHERE id = ?', [logId]);
    if (!log) throw new Error('Riwayat packing tidak ditemukan');

    const product = await db.get('SELECT * FROM products WHERE id = ?', [log.product_id]);
    if (!product) throw new Error('Produk terkait tidak ditemukan');

    if ((product.stok_pcs || 0) < log.qty_pcs) {
      throw new Error(
        `Tidak dapat menghapus batch packing ${log.batch_no} karena sebagian kemasan sudah terjual. ` +
        `Stok kemasan tersisa: ${product.stok_pcs} pcs, jumlah packing: ${log.qty_pcs} pcs.`
      );
    }

    let items = [];
    try {
      const parsed = JSON.parse(log.rincian_bahan || '[]');
      if (Array.isArray(parsed)) items = parsed;
    } catch (e) {}

    for (const item of items) {
      let rb = null;
      if (item.roasted_bean_id) {
        rb = await db.get('SELECT * FROM roasted_beans WHERE id = ?', [item.roasted_bean_id]);
      } else if (item.nama) {
        rb = await db.get('SELECT * FROM roasted_beans WHERE nama_kopi = ?', [item.nama]);
      }
      if (rb) {
        const restored = (rb.stok_gram || 0) + (parseFloat(item.gram) || 0);
        await db.run(
          "UPDATE roasted_beans SET stok_gram = ?, updated_at = datetime('now', 'localtime') WHERE id = ?",
          [restored, rb.id]
        );
        await db.run(`
          INSERT INTO stock_mutations (tipe_barang, barang_id, nama_barang, jenis_mutasi, qty_perubahan, satuan, saldo_akhir, referensi_id, keterangan)
          VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
        `, ['ROASTED', rb.id, rb.nama_kopi, 'BATAL_PACKING_OUT', parseFloat(item.gram) || 0, 'gram', restored, log.batch_no, `Hapus packing ${log.batch_no}`]);
      }
    }

    const newStokPcs = Math.max(0, (product.stok_pcs || 0) - log.qty_pcs);
    await db.run(
      "UPDATE products SET stok_pcs = ?, updated_at = datetime('now', 'localtime') WHERE id = ?",
      [newStokPcs, product.id]
    );

    await db.run(`
      INSERT INTO stock_mutations (tipe_barang, barang_id, nama_barang, jenis_mutasi, qty_perubahan, satuan, saldo_akhir, referensi_id, keterangan)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
    `, ['PRODUCT', product.id, product.nama_produk, 'BATAL_PACKING_IN', -log.qty_pcs, 'pcs', newStokPcs, log.batch_no, `Hapus packing ${log.batch_no}`]);

    await db.run('DELETE FROM packing_logs WHERE id = ?', [logId]);
    return { success: true };
  },

  async deleteProduct(id) {
    const productId = parseInt(id);
    const product = await db.get('SELECT * FROM products WHERE id = ?', [productId]);
    if (!product) throw new Error('Produk tidak ditemukan');

    const packRef = await db.get('SELECT COUNT(*) as total FROM packing_logs WHERE product_id = ?', [productId]);
    const saleRef = await db.get('SELECT COUNT(*) as total FROM direct_sales WHERE product_id = ?', [productId]);
    const posRef = await db.get('SELECT COUNT(*) as total FROM pos_sales_logs WHERE product_id = ?', [productId]);

    if ((packRef?.total || 0) > 0 || (saleRef?.total || 0) > 0 || (posRef?.total || 0) > 0) {
      throw new Error('Tidak dapat menghapus produk yang masih memiliki riwayat packing atau penjualan. Hapus riwayat terkait terlebih dahulu.');
    }

    await db.run('DELETE FROM product_recipes WHERE product_id = ?', [productId]);
    await db.run('DELETE FROM products WHERE id = ?', [productId]);
    return { success: true };
  }
};
