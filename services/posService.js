import { db } from '../db.js';

export const posService = {
  async getSalesLogs() {
    return await db.query(`
      SELECT s.*, p.nama_produk as matched_product_nama
      FROM pos_sales_logs s
      LEFT JOIN products p ON s.product_id = p.id
      ORDER BY s.id DESC
      LIMIT 100
    `);
  },

  async getUnmappedItems() {
    return await db.query(`
      SELECT sku_pos, item_name, COUNT(*) as count_transaksi, SUM(qty) as total_qty, MAX(tanggal) as last_seen
      FROM pos_sales_logs
      WHERE status = 'UNMAPPED'
      GROUP BY sku_pos, item_name
      ORDER BY last_seen DESC
    `);
  },

  // Proses single item sale
  async processSingleItemSale({ order_id, sku_pos, qty, item_name, harga_satuan, source_pos, raw_payload, tanggal }) {
    tanggal = tanggal || new Date().toISOString().replace('T', ' ').slice(0, 19);
    order_id = order_id || `POS-${Date.now().toString().slice(-8)}`;
    sku_pos = (sku_pos || '').trim().toUpperCase();
    qty = parseInt(qty) || 1;
    harga_satuan = parseFloat(harga_satuan) || 0;
    const total_harga = harga_satuan * qty;
    source_pos = source_pos || 'POS Webhook';

    const product = await db.get('SELECT * FROM products WHERE UPPER(sku_pos) = ?', [sku_pos]);

    if (product) {
      const newStok = product.stok_pcs - qty;
      await db.run("UPDATE products SET stok_pcs = ?, updated_at = datetime('now', 'localtime') WHERE id = ?", [newStok, product.id]);

      await db.run(`
        INSERT INTO stock_mutations (tipe_barang, barang_id, nama_barang, jenis_mutasi, qty_perubahan, satuan, saldo_akhir, referensi_id, keterangan)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
      `, ['PRODUCT', product.id, product.nama_produk, 'POS_SALE', -qty, 'pcs', newStok, order_id, `Penjualan POS [${source_pos}]: ${item_name || product.nama_produk} x${qty}`]);

      await db.run(`
        INSERT INTO pos_sales_logs (order_id, tanggal, product_id, sku_pos, item_name, qty, harga_satuan, total_harga, source_pos, status, raw_payload)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `, [order_id, tanggal, product.id, sku_pos, item_name || product.nama_produk, qty, harga_satuan, total_harga, source_pos, 'SUCCESS', raw_payload || '']);

      return {
        success: true,
        status: 'SUCCESS',
        sku_pos,
        nama_produk: product.nama_produk,
        qty_deducted: qty,
        sisa_stok: newStok
      };
    } else {
      // Unmapped item
      await db.run(`
        INSERT INTO pos_sales_logs (order_id, tanggal, product_id, sku_pos, item_name, qty, harga_satuan, total_harga, source_pos, status, raw_payload)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `, [order_id, tanggal, null, sku_pos || 'UNKNOWN-SKU', item_name || 'Item Tanpa Nama', qty, harga_satuan, total_harga, source_pos, 'UNMAPPED', raw_payload || '']);

      return {
        success: false,
        status: 'UNMAPPED',
        sku_pos,
        item_name,
        warning: `SKU '${sku_pos}' belum dipetakan ke produk roastery. Transaksi dicatat tetapi stok belum terpotong otomatis.`
      };
    }
  },

  // Parsing webhook serbaguna (Moka POS, Pawoon, Majoo, custom JSON)
  async processWebhookPayload(body, source = 'POS Webhook') {
    const results = [];
    const rawString = JSON.stringify(body);
    const orderId = body.order_id || body.invoice_no || body.transaction_id || body.id || `POS-${Date.now().toString().slice(-6)}`;
    const orderDate = body.created_at || body.date || body.tanggal || new Date().toISOString().replace('T', ' ').slice(0, 19);

    const items = body.items || body.line_items || body.order_items || body.products || (Array.isArray(body) ? body : [body]);

    for (const item of items) {
      const sku = item.sku || item.item_sku || item.sku_pos || item.code || item.item_code || '';
      const name = item.name || item.item_name || item.title || item.product_name || 'Produk POS';
      const qty = parseInt(item.quantity || item.qty || item.count || 1);
      const price = parseFloat(item.price || item.unit_price || item.harga || 0);

      const res = await this.processSingleItemSale({
        order_id: orderId,
        sku_pos: sku,
        qty,
        item_name: name,
        harga_satuan: price,
        source_pos: source,
        raw_payload: rawString,
        tanggal: orderDate
      });
      results.push(res);
    }

    const successCount = results.filter(r => r.status === 'SUCCESS').length;
    const unmappedCount = results.filter(r => r.status === 'UNMAPPED').length;

    return {
      success: true,
      order_id: orderId,
      total_items: results.length,
      success_count: successCount,
      unmapped_count: unmappedCount,
      details: results
    };
  },

  async deleteSalesLog(id) {
    const logId = parseInt(id);
    const log = await db.get('SELECT * FROM pos_sales_logs WHERE id = ?', [logId]);
    if (!log) throw new Error('Log transaksi POS tidak ditemukan');

    if (log.status === 'SUCCESS' && log.product_id) {
      const product = await db.get('SELECT * FROM products WHERE id = ?', [log.product_id]);
      if (product) {
        const newStok = (product.stok_pcs || 0) + (log.qty || 0);
        await db.run(
          "UPDATE products SET stok_pcs = ?, updated_at = datetime('now', 'localtime') WHERE id = ?",
          [newStok, product.id]
        );
        await db.run(`
          INSERT INTO stock_mutations (tipe_barang, barang_id, nama_barang, jenis_mutasi, qty_perubahan, satuan, saldo_akhir, referensi_id, keterangan)
          VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
        `, ['PRODUCT', product.id, product.nama_produk, 'BATAL_POS_SALE', log.qty || 0, 'pcs', newStok, log.order_id, `Hapus log POS ${log.order_id}`]);
      }
    }

    await db.run('DELETE FROM pos_sales_logs WHERE id = ?', [logId]);
    return { success: true };
  }
};

