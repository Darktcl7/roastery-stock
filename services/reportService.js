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

    // 7. Penjualan POS Kasir (SUCCESS)
    const posAll = (await db.get(`
      SELECT
        COUNT(*) as total_transaksi,
        COALESCE(SUM(qty), 0) as total_pcs,
        COALESCE(SUM(total_harga), 0) as total_omset
      FROM pos_sales_logs
      WHERE status = 'SUCCESS'
    `)) || {};

    const posToday = (await db.get(`
      SELECT
        COUNT(*) as total_transaksi,
        COALESCE(SUM(qty), 0) as total_pcs,
        COALESCE(SUM(total_harga), 0) as total_omset
      FROM pos_sales_logs
      WHERE status = 'SUCCESS' AND substr(tanggal, 1, 10) = ?
    `, [today])) || {};

    const posUnmapped = (await db.get(`
      SELECT COUNT(*) as total FROM pos_sales_logs WHERE status = 'UNMAPPED'
    `)) || {};

    // 8. Ringkasan Piutang Belum Lunas
    const piutangAll = (await db.get(`
      SELECT
        COUNT(*) as total_nota,
        COALESCE(SUM(total_harga), 0) as total_rp,
        COALESCE(SUM(CASE WHEN jatuh_tempo < ? THEN 1 ELSE 0 END), 0) as overdue_count,
        COALESCE(SUM(CASE WHEN jatuh_tempo >= ? AND jatuh_tempo <= date(?, '+3 days') THEN 1 ELSE 0 END), 0) as due_soon_count
      FROM direct_sales
      WHERE metode_bayar = 'Piutang' AND status_bayar = 'BELUM_LUNAS'
    `, [today, today, today])) || {};

    // 9. Biji Matang yang Terpakai untuk Kemasan (Packing)
    const packedTotal = (await db.get(`
      SELECT 
        COALESCE(SUM(total_gram_digunakan), 0) as total_gram
      FROM packing_logs
    `)) || {};

    // 10. Detail Lengkap Stok & Penjualan per Produk / Hari
    const rawBeansList = await db.query('SELECT id, nama_kopi, jenis, origin, stok_gram, hpp_per_gram FROM raw_beans ORDER BY stok_gram DESC, nama_kopi ASC');
    const roastedBeansList = await db.query('SELECT id, nama_kopi, jenis, stok_gram, hpp_per_gram FROM roasted_beans ORDER BY stok_gram DESC, nama_kopi ASC');
    const productsList = await db.query('SELECT id, sku_pos, nama_produk, kategori, berat_kemasan_gram, stok_pcs, harga_jual, hpp_per_pcs FROM products ORDER BY nama_produk ASC');

    const soldDirectByProd = await db.query(`
      SELECT
        product_id,
        sku_pos,
        nama_produk,
        COALESCE(SUM(qty_pcs), 0) as direct_pcs,
        COALESCE(SUM(total_harga), 0) as direct_omset
      FROM direct_sales
      GROUP BY product_id, sku_pos, nama_produk
    `);

    const soldPosByProd = await db.query(`
      SELECT
        product_id,
        sku_pos,
        item_name as nama_produk,
        COALESCE(SUM(qty), 0) as pos_pcs,
        COALESCE(SUM(total_harga), 0) as pos_omset
      FROM pos_sales_logs
      WHERE status = 'SUCCESS'
      GROUP BY product_id, sku_pos, item_name
    `);

    const soldMap = new Map();
    for (const row of soldDirectByProd) {
      const key = row.sku_pos || String(row.product_id || row.nama_produk);
      soldMap.set(key, {
        sku_pos: row.sku_pos,
        nama_produk: row.nama_produk,
        direct_pcs: row.direct_pcs || 0,
        direct_omset: Math.round(row.direct_omset || 0),
        pos_pcs: 0,
        pos_omset: 0
      });
    }
    for (const row of soldPosByProd) {
      const key = row.sku_pos || String(row.product_id || row.nama_produk);
      const existing = soldMap.get(key) || {
        sku_pos: row.sku_pos,
        nama_produk: row.nama_produk,
        direct_pcs: 0,
        direct_omset: 0,
        pos_pcs: 0,
        pos_omset: 0
      };
      existing.pos_pcs += row.pos_pcs || 0;
      existing.pos_omset += Math.round(row.pos_omset || 0);
      soldMap.set(key, existing);
    }
    const soldByProduct = Array.from(soldMap.values()).map(item => ({
      ...item,
      total_pcs: item.direct_pcs + item.pos_pcs,
      total_omset: item.direct_omset + item.pos_omset
    })).sort((a, b) => b.total_pcs - a.total_pcs);

    const dailyDirect = await db.query(`
      SELECT substr(tanggal, 1, 10) as tgl, COALESCE(SUM(qty_pcs), 0) as pcs, COALESCE(SUM(total_harga), 0) as omset
      FROM direct_sales
      GROUP BY substr(tanggal, 1, 10)
      ORDER BY tgl DESC
      LIMIT 14
    `);
    const dailyPos = await db.query(`
      SELECT substr(tanggal, 1, 10) as tgl, COALESCE(SUM(qty), 0) as pcs, COALESCE(SUM(total_harga), 0) as omset
      FROM pos_sales_logs
      WHERE status = 'SUCCESS'
      GROUP BY substr(tanggal, 1, 10)
      ORDER BY tgl DESC
      LIMIT 14
    `);

    const dailyMap = new Map();
    for (const d of dailyDirect) {
      dailyMap.set(d.tgl, { tanggal: d.tgl, direct_pcs: d.pcs || 0, direct_omset: Math.round(d.omset || 0), pos_pcs: 0, pos_omset: 0 });
    }
    for (const p of dailyPos) {
      const cur = dailyMap.get(p.tgl) || { tanggal: p.tgl, direct_pcs: 0, direct_omset: 0, pos_pcs: 0, pos_omset: 0 };
      cur.pos_pcs += p.pcs || 0;
      cur.pos_omset += Math.round(p.omset || 0);
      dailyMap.set(p.tgl, cur);
    }
    const dailySales = Array.from(dailyMap.values())
      .sort((a, b) => a.tanggal.localeCompare(b.tanggal))
      .slice(-10)
      .map(d => ({
        ...d,
        total_pcs: d.direct_pcs + d.pos_pcs,
        total_omset: d.direct_omset + d.pos_omset
      }));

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
      pos_sales: {
        total_transaksi: posAll.total_transaksi || 0,
        total_pcs: posAll.total_pcs || 0,
        total_omset: Math.round(posAll.total_omset || 0),
        today_pcs: posToday.total_pcs || 0,
        today_omset: Math.round(posToday.total_omset || 0),
        unmapped_count: posUnmapped.total || 0
      },
      combined_sales: {
        total_pcs: (salesAll.total_pcs || 0) + (posAll.total_pcs || 0),
        total_omset: Math.round((salesAll.total_omset || 0) + (posAll.total_omset || 0)),
        today_pcs: (salesToday.total_pcs || 0) + (posToday.total_pcs || 0),
        today_omset: Math.round((salesToday.total_omset || 0) + (posToday.total_omset || 0))
      },
      receivables: {
        total_nota_belum_lunas: piutangAll.total_nota || 0,
        total_belum_lunas_rp: Math.round(piutangAll.total_rp || 0),
        overdue_count: piutangAll.overdue_count || 0,
        due_soon_count: piutangAll.due_soon_count || 0
      },
      distribution: {
        ke_cafe_kg: parseFloat(((cafeAll.total_gram || 0) / 1000).toFixed(2)),
        ke_kemasan_kg: parseFloat(((packedTotal.total_gram || 0) / 1000).toFixed(2)),
        sisa_curah_kg: parseFloat(((roastedStat.total_gram || 0) / 1000).toFixed(2))
      },
      details: {
        raw_beans: rawBeansList,
        roasted_beans: roastedBeansList,
        products: productsList,
        sold_by_product: soldByProduct,
        daily_sales: dailySales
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
  },

  async deleteMutation(id) {
    const mutId = parseInt(id);
    const existing = await db.get('SELECT id FROM stock_mutations WHERE id = ?', [mutId]);
    if (!existing) throw new Error('Catatan mutasi tidak ditemukan');
    await db.run('DELETE FROM stock_mutations WHERE id = ?', [mutId]);
    return { success: true };
  }
};
