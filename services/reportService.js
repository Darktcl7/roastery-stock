import { db } from '../db.js';

export const reportService = {
  async getDashboardStats() {
    // 1. Green Beans
    const rawStat = (await db.get(`
      SELECT 
        COUNT(*) as total_varietas,
        COALESCE(SUM(stok_gram), 0) as total_gram,
        COALESCE(SUM(stok_gram * hpp_per_gram), 0) as total_nilai
      FROM raw_beans
    `)) || {};

    // 2. Roasted Beans Curah
    const roastedStat = (await db.get(`
      SELECT 
        COUNT(*) as total_varietas,
        COALESCE(SUM(stok_gram), 0) as total_gram,
        COALESCE(SUM(stok_gram * hpp_per_gram), 0) as total_nilai
      FROM roasted_beans
    `)) || {};

    // 3. Finished Products
    const productStat = (await db.get(`
      SELECT 
        COUNT(*) as total_sku,
        COALESCE(SUM(stok_pcs), 0) as total_pcs,
        COALESCE(SUM(stok_pcs * harga_jual), 0) as total_nilai_jual,
        COALESCE(SUM(stok_pcs * hpp_per_pcs), 0) as total_nilai_hpp
      FROM products
    `)) || {};

    // 4. Roasting Shrinkage Stats
    const roastStats = (await db.get(`
      SELECT 
        COUNT(*) as total_batch,
        COALESCE(AVG(persen_susut), 0) as avg_susut,
        COALESCE(SUM(berat_mentah_gram), 0) as total_mentah,
        COALESCE(SUM(berat_matang_gram), 0) as total_matang,
        COALESCE(SUM(berat_susut_gram), 0) as total_susut
      FROM roasting_logs
    `)) || {};

    // 5. Alokasi / Distribusi ke Cafe
    const today = new Date().toISOString().slice(0, 10);
    const cafeAll = (await db.get(`
      SELECT 
        COUNT(*) as total_transfer,
        COALESCE(SUM(berat_gram), 0) as total_gram,
        COALESCE(SUM(total_nilai_modal), 0) as total_modal
      FROM cafe_transfers
    `)) || {};

    const cafeToday = (await db.get(`
      SELECT 
        COUNT(*) as total_transfer,
        COALESCE(SUM(berat_gram), 0) as total_gram,
        COALESCE(SUM(total_nilai_modal), 0) as total_modal
      FROM cafe_transfers
      WHERE tanggal = ?
    `, [today])) || {};

    // 6. Penjualan Langsung Kemasan di Roastery
    const salesAll = (await db.get(`
      SELECT 
        COUNT(*) as total_transaksi,
        COALESCE(SUM(qty_pcs), 0) as total_pcs,
        COALESCE(SUM(total_harga), 0) as total_omset
      FROM direct_sales
    `)) || {};

    const salesToday = (await db.get(`
      SELECT 
        COUNT(*) as total_transaksi,
        COALESCE(SUM(qty_pcs), 0) as total_pcs,
        COALESCE(SUM(total_harga), 0) as total_omset
      FROM direct_sales
      WHERE tanggal = ?
    `, [today])) || {};

    // 7. Biji Matang yang Terpakai untuk Kemasan (Packing)
    const packedTotal = (await db.get(`
      SELECT 
        COALESCE(SUM(total_gram_digunakan), 0) as total_gram
      FROM packing_logs
    `)) || {};

    return {
      raw: {
        total_varietas: rawStat.total_varietas || 0,
        total_kg: parseFloat(((rawStat.total_gram || 0) / 1000).toFixed(2)),
        total_nilai: Math.round(rawStat.total_nilai || 0)
      },
      roasted: {
        total_varietas: roastedStat.total_varietas || 0,
        total_kg: parseFloat(((roastedStat.total_gram || 0) / 1000).toFixed(2)),
        total_nilai: Math.round(roastedStat.total_nilai || 0)
      },
      product: {
        total_sku: productStat.total_sku || 0,
        total_pcs: productStat.total_pcs || 0,
        total_nilai_jual: Math.round(productStat.total_nilai_jual || 0),
        total_nilai_hpp: Math.round(productStat.total_nilai_hpp || 0)
      },
      roasting: {
        total_batch: roastStats.total_batch || 0,
        avg_susut: parseFloat((roastStats.avg_susut || 0).toFixed(2)),
        total_mentah_kg: parseFloat(((roastStats.total_mentah || 0) / 1000).toFixed(2)),
        total_matang_kg: parseFloat(((roastStats.total_matang || 0) / 1000).toFixed(2))
      },
      cafe: {
        total_kg: parseFloat(((cafeAll.total_gram || 0) / 1000).toFixed(2)),
        total_modal: Math.round(cafeAll.total_modal || 0),
        today_kg: parseFloat(((cafeToday.total_gram || 0) / 1000).toFixed(2)),
        today_transfers: cafeToday.total_transfer || 0
      },
      direct_sales: {
        total_transaksi: salesAll.total_transaksi || 0,
        total_pcs: salesAll.total_pcs || 0,
        total_omset: Math.round(salesAll.total_omset || 0),
        today_pcs: salesToday.total_pcs || 0,
        today_omset: Math.round(salesToday.total_omset || 0),
        today_transaksi: salesToday.total_transaksi || 0
      },
      distribution: {
        ke_cafe_kg: parseFloat(((cafeAll.total_gram || 0) / 1000).toFixed(2)),
        ke_kemasan_kg: parseFloat(((packedTotal.total_gram || 0) / 1000).toFixed(2)),
        sisa_curah_kg: parseFloat(((roastedStat.total_gram || 0) / 1000).toFixed(2))
      }
    };
  },

  async getMutations(filterType = '') {
    let query = 'SELECT * FROM stock_mutations';
    const params = [];
    if (filterType) {
      query += ' WHERE tipe_barang = ?';
      params.push(filterType);
    }
    query += ' ORDER BY id DESC LIMIT 150';
    return await db.query(query, params);
  }
};

