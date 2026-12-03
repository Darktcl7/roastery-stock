// API Client & Formatters
const API = {
  async req(endpoint, method = 'GET', body = null) {
    const opts = {
      method,
      headers: { 'Content-Type': 'application/json' }
    };
    if (body) opts.body = JSON.stringify(body);
    const res = await fetch(endpoint, opts);
    const text = await res.text();
    let data;
    try {
      data = JSON.parse(text);
    } catch (e) {
      console.error('Server returned non-JSON:', text);
      throw new Error(`Server Error (${res.status}): Terjadi kendala rute atau serverless belum aktif.`);
    }
    if (!res.ok) throw new Error(data.error || 'Terjadi kesalahan pada server');
    return data;
  },

  getStats: () => API.req('/api/stats'),
  getMutations: (type = '') => API.req(`/api/mutations?type=${type}`),
  
  getRawBeans: () => API.req('/api/raw-beans'),
  getPurchases: () => API.req('/api/raw-beans/purchases'),
  savePurchase: (data) => API.req('/api/raw-beans/purchase', 'POST', data),
  deletePurchase: (id) => API.req(`/api/raw-beans/purchases/${id}`, 'DELETE'),
  deleteRawBean: (id) => API.req(`/api/raw-beans/${id}`, 'DELETE'),

  getRoastedBeans: () => API.req('/api/roasted-beans'),
  getRoastLogs: () => API.req('/api/roasting/logs'),
  saveRoasting: (data) => API.req('/api/roasting', 'POST', data),
  deleteRoastingLog: (id) => API.req(`/api/roasting/logs/${id}`, 'DELETE'),
  deleteRoastedBean: (id) => API.req(`/api/roasted-beans/${id}`, 'DELETE'),

  getProducts: () => API.req('/api/products'),
  saveProduct: (data) => API.req('/api/products', 'POST', data),
  deleteProduct: (id) => API.req(`/api/products/${id}`, 'DELETE'),
  savePacking: (data) => API.req('/api/packing', 'POST', data),
  getPackingLogs: () => API.req('/api/packing/logs'),
  deletePackingLog: (id) => API.req(`/api/packing/logs/${id}`, 'DELETE'),

  getPosLogs: () => API.req('/api/pos/logs'),
  getUnmappedPos: () => API.req('/api/pos/unmapped'),
  sendPosSale: (data) => API.req('/api/pos/sales', 'POST', data),
  deletePosLog: (id) => API.req(`/api/pos/logs/${id}`, 'DELETE'),

  getCafeTransfers: () => API.req('/api/cafe-transfers'),
  saveCafeTransfer: (data) => API.req('/api/cafe-transfers', 'POST', data),
  deleteCafeTransfer: (id) => API.req(`/api/cafe-transfers/${id}`, 'DELETE'),

  getDirectSales: () => API.req('/api/direct-sales'),
  saveDirectSale: (data) => API.req('/api/direct-sales', 'POST', data),
  markDirectSalePaid: (id) => API.req(`/api/direct-sales/${id}/pay`, 'POST', {}),
  deleteDirectSale: (id) => API.req(`/api/direct-sales/${id}`, 'DELETE'),

  deleteMutation: (id) => API.req(`/api/mutations/${id}`, 'DELETE'),

  getAlerts: () => API.req('/api/alerts/low-stock'),
  getAlertSettings: () => API.req('/api/alerts/settings'),
  saveAlertSettings: (data) => API.req('/api/alerts/settings', 'POST', data),
  testAlertEmail: () => API.req('/api/alerts/test-email', 'POST', {}),

  resetDatabase: () => API.req('/api/reset-database', 'POST', {})
};

function formatRp(val) {
  return new Intl.NumberFormat('id-ID', {
    style: 'currency',
    currency: 'IDR',
    maximumFractionDigits: 0
  }).format(val || 0);
}

function formatKg(gram) {
  const g = parseFloat(gram) || 0;
  if (g >= 1000) {
    return `${(g / 1000).toLocaleString('id-ID', { maximumFractionDigits: 2 })} Kg (${g.toLocaleString('id-ID')} gr)`;
  }
  return `${g.toLocaleString('id-ID')} gr`;
}

function formatDateTime(str) {
  if (!str) return '-';
  const d = new Date(str);
  return isNaN(d.getTime()) ? str : d.toLocaleString('id-ID', { dateStyle: 'medium', timeStyle: 'short' });
}
