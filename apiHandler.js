import { initDatabase, db } from './db.js';
import { rawBeanService } from './services/rawBeanService.js';
import { roastingService } from './services/roastingService.js';
import { packingService } from './services/packingService.js';
import { posService } from './services/posService.js';
import { reportService } from './services/reportService.js';
import { cafeTransferService } from './services/cafeTransferService.js';
import { directSaleService } from './services/directSaleService.js';
import { alertService } from './services/alertService.js';
import { authService, verifyToken } from './services/authService.js';

function sendJson(res, code, data) {
  res.statusCode = code;
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, DELETE, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization');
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

function getAuthUser(req) {
  const header = req.headers.authorization || req.headers.Authorization || '';
  if (!header.startsWith('Bearer ')) return null;
  const token = header.slice(7).trim();
  return verifyToken(token);
}

function isAdmin(user) {
  return user && user.role === 'admin';
}

export async function handleApiRequest(req, res) {
  await initDatabase();
  await authService.ensureDefaultUsers();

  if (req.method === 'OPTIONS') {
    res.statusCode = 204;
    res.setHeader('Access-Control-Allow-Origin', '*');
    res.setHeader('Access-Control-Allow-Methods', 'GET, POST, DELETE, OPTIONS');
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization');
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

  if (!pathname.startsWith('/api')) {
    pathname = `/api${pathname.startsWith('/') ? '' : '/'}${pathname}`;
  }
  if (pathname.length > 4 && pathname.endsWith('/')) {
    pathname = pathname.slice(0, -1);
  }

  try {
    // Public routes: Login & External POS Webhook
    if (pathname === '/api/auth/login' && req.method === 'POST') {
      const body = await parseBody(req);
      return sendJson(res, 200, await authService.login(body.username, body.password));
    }
    if (pathname === '/api/webhook/pos-sales' && req.method === 'POST') {
      const body = await parseBody(req);
      return sendJson(res, 200, await posService.processWebhookPayload(body, 'POS Webhook Kasir'));
    }

    // Require authentication for all other endpoints
    const authUser = getAuthUser(req);
    if (!authUser) {
      return sendJson(res, 401, { error: 'Sesi belum aktif atau sudah berakhir. Silakan login terlebih dahulu.' });
    }

    if (pathname === '/api/auth/me' && req.method === 'GET') {
      return sendJson(res, 200, { user: authUser });
    }
    if (pathname === '/api/auth/change-password' && req.method === 'POST') {
      const body = await parseBody(req);
      return sendJson(res, 200, await authService.changePassword(authUser.id, body.old_password, body.new_password));
    }

    // Admin-only: User Management
    if (pathname === '/api/users' && req.method === 'GET') {
      if (!isAdmin(authUser)) return sendJson(res, 403, { error: 'Akses ditolak: khusus Admin.' });
      return sendJson(res, 200, await authService.listUsers());
    }
    if (pathname === '/api/users' && req.method === 'POST') {
      if (!isAdmin(authUser)) return sendJson(res, 403, { error: 'Akses ditolak: khusus Admin.' });
      const body = await parseBody(req);
      return sendJson(res, 201, await authService.createUser(body));
    }
    const matchUserDel = pathname.match(/^\/api\/users\/(\d+)$/);
    if (matchUserDel && req.method === 'DELETE') {
      if (!isAdmin(authUser)) return sendJson(res, 403, { error: 'Akses ditolak: khusus Admin.' });
      return sendJson(res, 200, await authService.deleteUser(matchUserDel[1], authUser.id));
    }

    // Admin-only: Dashboard, Mutasi, Green Bean CRUD, POS Simulator/Logs, Alerts, Reset DB
    if (pathname === '/api/stats' && req.method === 'GET') {
      if (!isAdmin(authUser)) return sendJson(res, 403, { error: 'Akses Dashboard khusus Admin.' });
      return sendJson(res, 200, await reportService.getDashboardStats());
    }
    if (pathname === '/api/mutations' && req.method === 'GET') {
      if (!isAdmin(authUser)) return sendJson(res, 403, { error: 'Akses Mutasi Stok khusus Admin.' });
      return sendJson(res, 200, await reportService.getMutations(url.searchParams.get('type') || ''));
    }

    // GET /api/raw-beans diizinkan untuk Pegawai (dipakai dropdown modal Roasting)
    if (pathname === '/api/raw-beans' && req.method === 'GET') {
      return sendJson(res, 200, await rawBeanService.getAll());
    }
    if (pathname === '/api/raw-beans/purchases' && req.method === 'GET') {
      if (!isAdmin(authUser)) return sendJson(res, 403, { error: 'Akses Green Bean khusus Admin.' });
      return sendJson(res, 200, await rawBeanService.getPurchases());
    }
    if (pathname === '/api/raw-beans/purchase' && req.method === 'POST') {
      if (!isAdmin(authUser)) return sendJson(res, 403, { error: 'Akses Green Bean khusus Admin.' });
      const body = await parseBody(req);
      return sendJson(res, 201, await rawBeanService.addPurchase(body));
    }

    // Menu 1 Pegawai + Admin: Roasting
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

    // Menu 2 Pegawai + Admin: Bar Cafe
    if (pathname === '/api/cafe-transfers' && req.method === 'GET') {
      return sendJson(res, 200, await cafeTransferService.getTransfers());
    }
    if (pathname === '/api/cafe-transfers' && req.method === 'POST') {
      const body = await parseBody(req);
      return sendJson(res, 201, await cafeTransferService.transferToCafe(body));
    }

    // Menu 3 Pegawai + Admin: Packing (tambah/hapus produk master tetap khusus Admin)
    if (pathname === '/api/products' && req.method === 'GET') {
      return sendJson(res, 200, await packingService.getProducts());
    }
    if (pathname === '/api/products' && req.method === 'POST') {
      if (!isAdmin(authUser)) return sendJson(res, 403, { error: 'Pembuatan produk & resep baru khusus Admin.' });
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

    // Menu 4 Pegawai + Admin: Penjualan Langsung
    if (pathname === '/api/direct-sales' && req.method === 'GET') {
      return sendJson(res, 200, await directSaleService.getSales());
    }
    if (pathname === '/api/direct-sales' && req.method === 'POST') {
      const body = await parseBody(req);
      return sendJson(res, 201, await directSaleService.createSale(body));
    }

    // Admin-only: POS Kasir & Alerts
    if (pathname === '/api/pos/logs' && req.method === 'GET') {
      if (!isAdmin(authUser)) return sendJson(res, 403, { error: 'Akses POS Kasir khusus Admin.' });
      return sendJson(res, 200, await posService.getSalesLogs());
    }
    if (pathname === '/api/pos/unmapped' && req.method === 'GET') {
      if (!isAdmin(authUser)) return sendJson(res, 403, { error: 'Akses POS Kasir khusus Admin.' });
      return sendJson(res, 200, await posService.getUnmappedItems());
    }
    if (pathname === '/api/pos/sales' && req.method === 'POST') {
      if (!isAdmin(authUser)) return sendJson(res, 403, { error: 'Akses POS Simulator khusus Admin.' });
      const body = await parseBody(req);
      return sendJson(res, 200, await posService.processWebhookPayload(body, body.source || 'POS Simulator'));
    }

    if (pathname === '/api/alerts/low-stock' && req.method === 'GET') {
      if (!isAdmin(authUser)) return sendJson(res, 403, { error: 'Akses Peringatan khusus Admin.' });
      return sendJson(res, 200, await alertService.checkLowStock());
    }
    if (pathname === '/api/alerts/settings' && req.method === 'GET') {
      if (!isAdmin(authUser)) return sendJson(res, 403, { error: 'Akses Pengaturan Alert khusus Admin.' });
      return sendJson(res, 200, await alertService.getSettings());
    }
    if (pathname === '/api/alerts/settings' && req.method === 'POST') {
      if (!isAdmin(authUser)) return sendJson(res, 403, { error: 'Akses Pengaturan Alert khusus Admin.' });
      const body = await parseBody(req);
      return sendJson(res, 200, await alertService.updateSettings(body));
    }
    if (pathname === '/api/alerts/test-email' && req.method === 'POST') {
      if (!isAdmin(authUser)) return sendJson(res, 403, { error: 'Akses Tes Email khusus Admin.' });
      return sendJson(res, 200, await alertService.sendTestEmail());
    }

    // Dynamic ID routes
    const matchRawPurchaseDel = pathname.match(/^\/api\/raw-beans\/purchases\/(\d+)$/);
    if (matchRawPurchaseDel && req.method === 'DELETE') {
      if (!isAdmin(authUser)) return sendJson(res, 403, { error: 'Akses Green Bean khusus Admin.' });
      return sendJson(res, 200, await rawBeanService.deletePurchase(matchRawPurchaseDel[1]));
    }
    const matchRawBeanDel = pathname.match(/^\/api\/raw-beans\/(\d+)$/);
    if (matchRawBeanDel && req.method === 'DELETE') {
      if (!isAdmin(authUser)) return sendJson(res, 403, { error: 'Akses Green Bean khusus Admin.' });
      return sendJson(res, 200, await rawBeanService.deleteRawBean(matchRawBeanDel[1]));
    }
    const matchRoastLogDel = pathname.match(/^\/api\/roasting\/logs\/(\d+)$/);
    if (matchRoastLogDel && req.method === 'DELETE') {
      return sendJson(res, 200, await roastingService.deleteRoastingLog(matchRoastLogDel[1]));
    }
    const matchRoastedDel = pathname.match(/^\/api\/roasted-beans\/(\d+)$/);
    if (matchRoastedDel && req.method === 'DELETE') {
      if (!isAdmin(authUser)) return sendJson(res, 403, { error: 'Hapus master biji curah khusus Admin.' });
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
      if (!isAdmin(authUser)) return sendJson(res, 403, { error: 'Hapus produk master khusus Admin.' });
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
      if (!isAdmin(authUser)) return sendJson(res, 403, { error: 'Akses POS Kasir khusus Admin.' });
      return sendJson(res, 200, await posService.deleteSalesLog(matchPosLogDel[1]));
    }
    const matchMutationDel = pathname.match(/^\/api\/mutations\/(\d+)$/);
    if (matchMutationDel && req.method === 'DELETE') {
      if (!isAdmin(authUser)) return sendJson(res, 403, { error: 'Akses Mutasi Stok khusus Admin.' });
      return sendJson(res, 200, await reportService.deleteMutation(matchMutationDel[1]));
    }

    if (pathname === '/api/reset-database' && req.method === 'POST') {
      if (!isAdmin(authUser)) return sendJson(res, 403, { error: 'Reset database khusus Admin.' });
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
