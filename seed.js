import { db } from './db.js';

export function seedDefaultDataIfEmpty() {
  const countStmt = db.prepare('SELECT COUNT(*) as total FROM raw_beans');
  const count = countStmt.get();

  if (count.total === 0) {
    console.log('🌱 Menyiapkan data awal roastery...');

    // 1. Raw Beans
    const insertRaw = db.prepare(`
      INSERT INTO raw_beans (nama_kopi, jenis, origin, stok_gram, hpp_per_gram)
      VALUES (?, ?, ?, ?, ?)
    `);
    const rawArabika = insertRaw.run('Arabika Bajawa Flores', 'Arabika', 'Bajawa, NTT', 25000, 110);
    const rawRobusta = insertRaw.run('Robusta Manggarai', 'Robusta', 'Manggarai, Flores', 30000, 65);

    // Initial purchases
    const insertPurchase = db.prepare(`
      INSERT INTO raw_bean_purchases (raw_bean_id, tanggal, berat_gram, harga_total, harga_per_kg, hpp_per_gram, supplier, catatan)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?)
    `);
    insertPurchase.run(Number(rawArabika.lastInsertRowid), '2026-11-20', 25000, 2750000, 110000, 110, 'Koperasi Tani Bajawa', 'Grade 1 Specialty Wet Hulled');
    insertPurchase.run(Number(rawRobusta.lastInsertRowid), '2026-11-22', 30000, 1950000, 65000, 65, 'Petani Manggarai', 'Natural Process Fine Robusta');

    // Mutations
    const insertMutation = db.prepare(`
      INSERT INTO stock_mutations (tipe_barang, barang_id, nama_barang, jenis_mutasi, qty_perubahan, satuan, saldo_akhir, referensi_id, keterangan)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);
    insertMutation.run('RAW', Number(rawArabika.lastInsertRowid), 'Arabika Bajawa Flores', 'MASUK', 25000, 'gram', 25000, 'PO-001', 'Stok Awal Pembelian');
    insertMutation.run('RAW', Number(rawRobusta.lastInsertRowid), 'Robusta Manggarai', 'MASUK', 30000, 'gram', 30000, 'PO-002', 'Stok Awal Pembelian');

    // 2. Roasted Beans Curah
    const insertRoasted = db.prepare(`
      INSERT INTO roasted_beans (nama_kopi, jenis, stok_gram, hpp_per_gram)
      VALUES (?, ?, ?, ?)
    `);
    const roastedArabika = insertRoasted.run('Roasted Arabika Bajawa', 'Arabika', 12000, 129.4);
    const roastedRobusta = insertRoasted.run('Roasted Robusta Manggarai', 'Robusta', 15000, 76.5);

    insertMutation.run('ROASTED', Number(roastedArabika.lastInsertRowid), 'Roasted Arabika Bajawa', 'ROASTING_IN', 12000, 'gram', 12000, 'BATCH-001', 'Stok Awal Curah Matang');
    insertMutation.run('ROASTED', Number(roastedRobusta.lastInsertRowid), 'Roasted Robusta Manggarai', 'ROASTING_IN', 15000, 'gram', 15000, 'BATCH-002', 'Stok Awal Curah Matang');

    // Sample Roasting Log
    const insertRoastLog = db.prepare(`
      INSERT INTO roasting_logs (batch_no, tanggal, raw_bean_id, roasted_bean_id, berat_mentah_gram, berat_matang_gram, berat_susut_gram, persen_susut, roast_level, operator, catatan, hpp_matang_per_gram)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);
    insertRoastLog.run('ROAST-20261125-01', '2026-11-25', Number(rawArabika.lastInsertRowid), Number(roastedArabika.lastInsertRowid), 5000, 4250, 750, 15.0, 'Medium-Dark', 'Barista Budi', 'Profil Roasting Batch Standard (Susut Ideal 15%)', 129.41);

    // 3. Finished Products
    const insertProduct = db.prepare(`
      INSERT INTO products (sku_pos, nama_produk, kategori, berat_kemasan_gram, stok_pcs, harga_jual, biaya_kemasan, hpp_per_pcs)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?)
    `);
    const prod1 = insertProduct.run('HB-1000', 'House Blend 1 Kg', 'Blend Kemasan', 1000, 15, 165000, 5000, 97370);
    const prod2 = insertProduct.run('AR-200', 'Single Origin Arabika 200 gr', 'Single Origin Kemasan', 200, 25, 55000, 3000, 28880);
    const prod3 = insertProduct.run('HB-200', 'House Blend 200 gr', 'Blend Kemasan', 200, 20, 45000, 3000, 21474);

    insertMutation.run('PRODUCT', Number(prod1.lastInsertRowid), 'House Blend 1 Kg', 'PACKING_IN', 15, 'pcs', 15, 'PACK-001', 'Stok Awal Kemasan');
    insertMutation.run('PRODUCT', Number(prod2.lastInsertRowid), 'Single Origin Arabika 200 gr', 'PACKING_IN', 25, 'pcs', 25, 'PACK-002', 'Stok Awal Kemasan');
    insertMutation.run('PRODUCT', Number(prod3.lastInsertRowid), 'House Blend 200 gr', 'PACKING_IN', 20, 'pcs', 20, 'PACK-003', 'Stok Awal Kemasan');

    // 4. Recipes
    const insertRecipe = db.prepare(`
      INSERT INTO product_recipes (product_id, roasted_bean_id, takaran_gram, persen_blend)
      VALUES (?, ?, ?, ?)
    `);
    // HB-1000: 700g Robusta (70%), 300g Arabika (30%)
    insertRecipe.run(Number(prod1.lastInsertRowid), Number(roastedRobusta.lastInsertRowid), 700, 70);
    insertRecipe.run(Number(prod1.lastInsertRowid), Number(roastedArabika.lastInsertRowid), 300, 30);

    // AR-200: 200g Arabika (100%)
    insertRecipe.run(Number(prod2.lastInsertRowid), Number(roastedArabika.lastInsertRowid), 200, 100);

    // HB-200: 140g Robusta (70%), 60g Arabika (30%)
    insertRecipe.run(Number(prod3.lastInsertRowid), Number(roastedRobusta.lastInsertRowid), 140, 70);
    insertRecipe.run(Number(prod3.lastInsertRowid), Number(roastedArabika.lastInsertRowid), 60, 30);

    // 5. Sample POS Sales
    const insertPosLog = db.prepare(`
      INSERT INTO pos_sales_logs (order_id, tanggal, product_id, sku_pos, item_name, qty, harga_satuan, total_harga, source_pos, status)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);
    insertPosLog.run('INV-POS-1001', '2026-11-27 10:15', Number(prod1.lastInsertRowid), 'HB-1000', 'House Blend 1 Kg', 2, 165000, 330000, 'POS Webhook', 'SUCCESS');
    insertPosLog.run('INV-POS-1002', '2026-11-27 14:30', Number(prod2.lastInsertRowid), 'AR-200', 'Single Origin Arabika 200 gr', 3, 55000, 165000, 'POS Webhook', 'SUCCESS');

    console.log('✅ Inisialisasi data default roastery selesai!');
  }
}
