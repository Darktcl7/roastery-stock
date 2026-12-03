import { initDatabase, db } from './db.js';
import { rawBeanService } from './services/rawBeanService.js';
import { roastingService } from './services/roastingService.js';
import { packingService } from './services/packingService.js';
import { posService } from './services/posService.js';
import { reportService } from './services/reportService.js';
import { cafeTransferService } from './services/cafeTransferService.js';
import { directSaleService } from './services/directSaleService.js';
import { alertService } from './services/alertService.js';

function sendJson(res, code, data) {
  res.statusCode = code;
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, DELETE, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
  res.end(JSON.stringify(data));
}

function parseBody(req) {
  if (req.body) {
    if (typeof req.body === 'string') {
      try { return Promise.resolve(JSON.parse(req.body)); }
      catch (e) { return Promise.reject(new Error('Invalid JSON')); }
    }
    return Promise.resolve(req.body);
  }
  return new Promise((resolve, reject) => {
    let body = '';
    req.on('data', chunk => { body += chunk; });
    req.on('end', () => {
      try { resolve(body ? JSON.parse(body) : {}); }
      catch (e) { reject(new Error('Invalid JSON format')); }
    });
    req.on('error', reject);
  });
}

export async function handleApiRequest(req, res) {
  await initDatabase();

  if (req.method === 'OPTIONS') {
    res.statusCode = 204;
    res.setHeader('Access-Control-Allow-Origin', '*');
    res.setHeader('Access-Control-Allow-Methods', 'GET, POST, DELETE, OPTIONS');
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
    return res.end();
  }

  const url = new URL(req.url, `http://${req.headers.host || 'localhost'}`);
  let pathname = url.pathname;

  // Handle Vercel rewrite or slug mapping
  const queryPath = url.searchParams.get('path');
  const matchedPath = req.headers['x-matched-path'] || req.headers['x-invoke-path'];
  if (pathname === '/api/index.js' || pathname === '/api' || pathname === '/api/') {
    if (queryPath) {
      pathname = queryPath.startsWith('/') ? `/api${queryPath}` : `/api/${queryPath}`;
    } else if (matchedPath) {
      pathname = matchedPath;
    }
  }

  // Ensure pathname starts with /api
  if (!pathname.startsWith('/api')) {
    pathname = `/api${pathname.startsWith('/') ? '' : '/'}${pathname}`;
  }
  // Strip trailing slash
  if (pathname.length > 4 && pathname.endsWith('/')) {
    pathname = pathname.slice(0, -1);
  }

  try {
    if (pathname === '/api/stats' && req.method === 'GET') {
      return sendJson(res, 200, await reportService.getDashboardStats());
    }
    if (pathname === '/api/mutations' && req.method === 'GET') {
      return sendJson(res, 200, await reportService.getMutations(url.searchParams.get('type') || ''));
    }
    if (pathname === '/api/raw-beans' && req.method === 'GET') {
      return sendJson(res, 200, await rawBeanService.getAll());
    }
    if (pathname === '/api/raw-beans/purchases' && req.method === 'GET') {
      return sendJson(res, 200, await rawBeanService.getPurchases());
    }
    if (pathname === '/api/raw-beans/purchase' && req.method === 'POST') {
      const body = await parseBody(req);
      return sendJson(res, 201, await rawBeanService.addPurchase(body));
    }
    if (pathname === '/api/roasted-beans' && req.method === 'GET') {
      return sendJson(res, 200, await roastingService.getRoastedBeans());
    }
    if (pathname === '/api/roasting/logs' && req.method === 'GET') {
      return sendJson(res, 200, await roastingService.getRoastingLogs());
    }
    if (pathname === '/api/roasting' && req.method === 'POST') {
      const body = await parseBody(req);
      return sendJson(res, 201, await roastingService.processRoasting(body));
    }
    if (pathname === '/api/cafe-transfers' && req.method === 'GET') {
      return sendJson(res, 200, await cafeTransferService.getTransfers());
    }
    if (pathname === '/api/cafe-transfers' && req.method === 'POST') {
      const body = await parseBody(req);
      return sendJson(res, 201, await cafeTransferService.transferToCafe(body));
    }
    if (pathname === '/api/products' && req.method === 'GET') {
      return sendJson(res, 200, await packingService.getProducts());
    }
    if (pathname === '/api/products' && req.method === 'POST') {
      const body = await parseBody(req);
      return sendJson(res, 201, await packingService.createProduct(body));
    }
    if (pathname === '/api/packing' && req.method === 'POST') {
      const body = await parseBody(req);
      return sendJson(res, 201, await packingService.processPacking(body));
    }
    if (pathname === '/api/packing/logs' && req.method === 'GET') {
      return sendJson(res, 200, await packingService.getPackingLogs());
    }
    if (pathname === '/api/direct-sales' && req.method === 'GET') {
      return sendJson(res, 200, await directSaleService.getSales());
    }
    if (pathname === '/api/direct-sales' && req.method === 'POST') {
      const body = await parseBody(req);
      return sendJson(res, 201, await directSaleService.createSale(body));
    }
    if (pathname === '/api/pos/logs' && req.method === 'GET') {
      return sendJson(res, 200, await posService.getSalesLogs());
    }
    if (pathname === '/api/pos/unmapped' && req.method === 'GET') {
      return sendJson(res, 200, await posService.getUnmappedItems());
    }
    if ((pathname === '/api/pos/sales' || pathname === '/api/webhook/pos-sales') && req.method === 'POST') {
      const body = await parseBody(req);
      const src = pathname.includes('webhook') ? 'POS Webhook Kasir' : (body.source || 'POS Simulator');
      return sendJson(res, 200, await posService.processWebhookPayload(body, src));
    }

    // Alert & Notifikasi Stok Menipis + Piutang Jatuh Tempo
    if (pathname === '/api/alerts/low-stock' && req.method === 'GET') {
      return sendJson(res, 200, await alertService.checkLowStock());
    }
    if (pathname === '/api/alerts/settings' && req.method === 'GET') {
      return sendJson(res, 200, await alertService.getSettings());
    }
    if (pathname === '/api/alerts/settings' && req.method === 'POST') {
      const body = await parseBody(req);
      return sendJson(res, 200, await alertService.updateSettings(body));
    }
    if (pathname === '/api/alerts/test-email' && req.method === 'POST') {
      return sendJson(res, 200, await alertService.sendTestEmail());
    }

    // Dynamic ID routes (DELETE & Piutang mark-paid)
    const matchRawPurchaseDel = pathname.match(/^\/api\/raw-beans\/purchases\/(\d+)$/);
    if (matchRawPurchaseDel && req.method === 'DELETE') {
      return sendJson(res, 200, await rawBeanService.deletePurchase(matchRawPurchaseDel[1]));
    }
    const matchRawBeanDel = pathname.match(/^\/api\/raw-beans\/(\d+)$/);
    if (matchRawBeanDel && req.method === 'DELETE') {
      return sendJson(res, 200, await rawBeanService.deleteRawBean(matchRawBeanDel[1]));
    }
    const matchRoastLogDel = pathname.match(/^\/api\/roasting\/logs\/(\d+)$/);
    if (matchRoastLogDel && req.method === 'DELETE') {
      return sendJson(res, 200, await roastingService.deleteRoastingLog(matchRoastLogDel[1]));
    }
    const matchRoastedDel = pathname.match(/^\/api\/roasted-beans\/(\d+)$/);
    if (matchRoastedDel && req.method === 'DELETE') {
      return sendJson(res, 200, await roastingService.deleteRoastedBean(matchRoastedDel[1]));
    }
    const matchCafeDel = pathname.match(/^\/api\/cafe-transfers\/(\d+)$/);
    if (matchCafeDel && req.method === 'DELETE') {
      return sendJson(res, 200, await cafeTransferService.deleteTransfer(matchCafeDel[1]));
    }
    const matchPackingLogDel = pathname.match(/^\/api\/packing\/logs\/(\d+)$/);
    if (matchPackingLogDel && req.method === 'DELETE') {
      return sendJson(res, 200, await packingService.deletePackingLog(matchPackingLogDel[1]));
    }
    const matchProductDel = pathname.match(/^\/api\/products\/(\d+)$/);
    if (matchProductDel && req.method === 'DELETE') {
      return sendJson(res, 200, await packingService.deleteProduct(matchProductDel[1]));
    }
    const matchDirectSalePay = pathname.match(/^\/api\/direct-sales\/(\d+)\/pay$/);
    if (matchDirectSalePay && req.method === 'POST') {
      return sendJson(res, 200, await directSaleService.markPaid(matchDirectSalePay[1]));
    }
    const matchDirectSaleDel = pathname.match(/^\/api\/direct-sales\/(\d+)$/);
    if (matchDirectSaleDel && req.method === 'DELETE') {
      return sendJson(res, 200, await directSaleService.deleteSale(matchDirectSaleDel[1]));
    }
    const matchPosLogDel = pathname.match(/^\/api\/pos\/logs\/(\d+)$/);
    if (matchPosLogDel && req.method === 'DELETE') {
      return sendJson(res, 200, await posService.deleteSalesLog(matchPosLogDel[1]));
    }
    const matchMutationDel = pathname.match(/^\/api\/mutations\/(\d+)$/);
    if (matchMutationDel && req.method === 'DELETE') {
      return sendJson(res, 200, await reportService.deleteMutation(matchMutationDel[1]));
    }

    if (pathname === '/api/reset-database' && req.method === 'POST') {
      await db.exec(`
        DELETE FROM direct_sales;
        DELETE FROM cafe_transfers;
        DELETE FROM pos_sales_logs;
        DELETE FROM packing_logs;
        DELETE FROM product_recipes;
        DELETE FROM products;
        DELETE FROM roasting_logs;
        DELETE FROM roasted_beans;
        DELETE FROM raw_bean_purchases;
        DELETE FROM raw_beans;
        DELETE FROM stock_mutations;
      `);
      await db.exec('DELETE FROM sqlite_sequence;').catch(() => {});
      return sendJson(res, 200, { success: true, message: 'Database telah dikosongkan secara total.' });
    }

    return sendJson(res, 404, { error: 'API endpoint not found' });
  } catch (err) {
    console.error('API Error:', err.message);
    return sendJson(res, 400, { error: err.message });
  }
}
