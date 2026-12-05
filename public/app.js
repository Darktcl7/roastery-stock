// Main Application Logic & State Controller (with Admin / Pegawai RBAC)
const PEGAWAI_TABS = ['roasted', 'cafe', 'packing', 'sales'];

window.state = {
  user: null,
  users: [],
  activeTab: 'dashboard',
  stats: {},
  rawBeans: [],
  purchases: [],
  roastedBeans: [],
  roastLogs: [],
  products: [],
  packingLogs: [],
  cafeTransfers: [],
  directSales: [],
  posLogs: [],
  unmappedPos: [],
  mutations: [],
  mutationFilter: '',
  alertData: {
    count: 0,
    low_bean_count: 0,
    has_alert: false,
    has_any_alert: false,
    low_beans: [],
    due_receivables: [],
    all_unpaid_receivables: [],
    due_receivable_count: 0,
    total_unpaid_receivable_rp: 0,
    settings: {}
  }
};

function isCurrentUserAdmin() {
  return window.state.user?.role === 'admin';
}

window.showGlobalLoading = function(text = 'Memproses data...') {
  const overlay = document.getElementById('global-loading-overlay');
  const textEl = document.getElementById('global-loading-text');
  if (textEl) textEl.innerText = text;
  if (overlay) overlay.classList.remove('hidden');
};

window.hideGlobalLoading = function() {
  const overlay = document.getElementById('global-loading-overlay');
  if (overlay) overlay.classList.add('hidden');
};

window.showLoginScreen = function() {
  window.state.user = null;
  document.getElementById('login-screen')?.classList.remove('hidden');
  document.getElementById('app-shell')?.classList.add('hidden');
  document.getElementById('modal-container').innerHTML = '';
};

function showAppShell(user) {
  window.state.user = user;
  document.getElementById('login-screen')?.classList.add('hidden');
  document.getElementById('app-shell')?.classList.remove('hidden');

  const roleBadge = document.getElementById('user-role-badge');
  const greeting = document.getElementById('user-greeting');
  if (roleBadge) {
    roleBadge.innerText = user.role === 'admin' ? 'ADMIN' : 'PEGAWAI';
    roleBadge.className = user.role === 'admin'
      ? 'text-[10px] font-bold px-1.5 py-0.5 rounded bg-emerald-500/20 text-emerald-300 border border-emerald-500/40'
      : 'text-[10px] font-bold px-1.5 py-0.5 rounded bg-sky-500/20 text-sky-300 border border-sky-500/40';
  }
  if (greeting) {
    greeting.innerText = `Login: ${user.nama_lengkap} (${user.username})`;
  }

  applyRoleAccess();
}

function applyRoleAccess() {
  const admin = isCurrentUserAdmin();
  document.querySelectorAll('[data-role="admin"]').forEach(el => {
    if (admin) el.classList.remove('hidden');
    else el.classList.add('hidden');
  });

  if (!admin && !PEGAWAI_TABS.includes(window.state.activeTab)) {
    window.state.activeTab = 'roasted';
  }
}

async function handleLogin(e) {
  e.preventDefault();
  const username = document.getElementById('login-username')?.value || '';
  const password = document.getElementById('login-password')?.value || '';
  const errEl = document.getElementById('login-error');
  const btn = document.getElementById('btn-login-submit');
  if (errEl) errEl.classList.add('hidden');
  if (btn) btn.disabled = true;
  window.showGlobalLoading('Masuk ke Ja\'o Coffee...');

  try {
    const res = await API.login(username, password);
    API.setToken(res.token);
    window.state.activeTab = res.user.role === 'admin' ? 'dashboard' : 'roasted';
    showAppShell(res.user);
    await window.refreshAppData();
  } catch (err) {
    if (errEl) {
      errEl.innerText = err.message;
      errEl.classList.remove('hidden');
    }
  } finally {
    window.hideGlobalLoading();
    if (btn) btn.disabled = false;
  }
}

function logout() {
  API.setToken('');
  window.showLoginScreen();
  const pw = document.getElementById('login-password');
  if (pw) pw.value = '';
}

async function loadAllData() {
  if (!window.state.user) return;
  try {
    const admin = isCurrentUserAdmin();

    if (admin) {
      const [stats, rawBeans, purchases, roastedBeans, roastLogs, products, packingLogs, cafeTransfers, directSales, posLogs, unmappedPos, alertData, mutations] = await Promise.all([
        API.getStats(),
        API.getRawBeans(),
        API.getPurchases(),
        API.getRoastedBeans(),
        API.getRoastLogs(),
        API.getProducts(),
        API.getPackingLogs(),
        API.getCafeTransfers(),
        API.getDirectSales(),
        API.getPosLogs().catch(() => []),
        API.getUnmappedPos().catch(() => []),
        API.getAlerts().catch(() => ({ count: 0, has_alert: false, has_any_alert: false, low_beans: [], due_receivables: [], all_unpaid_receivables: [], settings: {} })),
        API.getMutations(window.state.mutationFilter)
      ]);

      window.state.stats = stats;
      window.state.rawBeans = rawBeans;
      window.state.purchases = purchases;
      window.state.roastedBeans = roastedBeans;
      window.state.roastLogs = roastLogs;
      window.state.products = products;
      window.state.packingLogs = packingLogs;
      window.state.cafeTransfers = cafeTransfers;
      window.state.directSales = directSales;
      window.state.posLogs = posLogs;
      window.state.unmappedPos = unmappedPos;
      window.state.alertData = alertData;
      window.state.mutations = mutations;

      checkAndTriggerStockAlerts(alertData);
    } else {
      const [rawBeans, roastedBeans, roastLogs, products, packingLogs, cafeTransfers, directSales] = await Promise.all([
        API.getRawBeans(),
        API.getRoastedBeans(),
        API.getRoastLogs(),
        API.getProducts(),
        API.getPackingLogs(),
        API.getCafeTransfers(),
        API.getDirectSales()
      ]);

      window.state.rawBeans = rawBeans;
      window.state.roastedBeans = roastedBeans;
      window.state.roastLogs = roastLogs;
      window.state.products = products;
      window.state.packingLogs = packingLogs;
      window.state.cafeTransfers = cafeTransfers;
      window.state.directSales = directSales;
    }
  } catch (err) {
    console.error('Gagal memuat data:', err);
  }
}

let lastAlertCheckTime = 0;
function checkAndTriggerStockAlerts(alertData) {
  const totalCount = alertData?.count || 0;
  if (!alertData || totalCount === 0) {
    updateNotificationBadge(0);
    return;
  }

  updateNotificationBadge(totalCount);

  const now = Date.now();
  if (now - lastAlertCheckTime > 300000) {
    lastAlertCheckTime = now;

    if ('Notification' in window && Notification.permission === 'granted') {
      try {
        const parts = [];
        if ((alertData.low_beans || []).length > 0) {
          parts.push(`${alertData.low_beans.length} green bean menipis (<= ${alertData.settings?.min_green_bean_kg || 5} Kg)`);
        }
        if ((alertData.due_receivables || []).length > 0) {
          parts.push(`${alertData.due_receivables.length} piutang jatuh tempo / H-3`);
        }
        if (parts.length > 0) {
          new Notification("⏰ Pengingat Ja'o Coffee Lab and Roastery", {
            body: parts.join(' & '),
            icon: 'favicon.png'
          });
        }
      } catch (e) {}
    }
  }
}

function updateNotificationBadge(count) {
  const badges = document.querySelectorAll('.alert-count-badge');
  badges.forEach(b => {
    if (count > 0) {
      b.classList.remove('hidden');
      b.innerText = count;
    } else {
      b.classList.add('hidden');
    }
  });
}

function renderActiveView() {
  const container = document.getElementById('main-content');
  if (!container || !window.state.user) return;

  if (!isCurrentUserAdmin() && !PEGAWAI_TABS.includes(window.state.activeTab)) {
    window.state.activeTab = 'roasted';
  }
  const tab = window.state.activeTab;

  document.querySelectorAll('.nav-tab').forEach(el => el.classList.remove('active'));
  const activeBtn = document.getElementById(`tab-btn-${tab}`);
  if (activeBtn) activeBtn.classList.add('active');

  switch (tab) {
    case 'dashboard':
      container.innerHTML = Views.renderDashboard(window.state.stats);
      if (typeof Views.initDashboardCharts === 'function') {
        Views.initDashboardCharts(window.state.stats);
      }
      break;
    case 'raw':
      container.innerHTML = Views.renderRawBeans(window.state.rawBeans, window.state.purchases);
      break;
    case 'roasted':
      container.innerHTML = Views.renderRoasting(window.state.roastedBeans, window.state.roastLogs);
      break;
    case 'cafe':
      container.innerHTML = Views.renderCafeTransfers(window.state.cafeTransfers, window.state.roastedBeans);
      break;
    case 'packing':
      container.innerHTML = Views.renderPacking(window.state.products, window.state.packingLogs);
      break;
    case 'sales':
      container.innerHTML = Views.renderDirectSales(window.state.directSales, window.state.products);
      break;
    case 'pos':
      container.innerHTML = Views.renderPos(window.state.posLogs, window.state.unmappedPos);
      break;
    case 'mutations':
      container.innerHTML = Views.renderMutations(window.state.mutations, window.state.mutationFilter);
      break;
    default:
      container.innerHTML = Views.renderRoasting(window.state.roastedBeans, window.state.roastLogs);
  }
}

async function switchTab(tabName) {
  if (!isCurrentUserAdmin() && !PEGAWAI_TABS.includes(tabName)) {
    Swal.fire({ icon: 'warning', title: 'Akses Dibatasi', text: 'Menu tersebut hanya dapat diakses oleh Admin.' });
    return;
  }
  window.state.activeTab = tabName;
  renderActiveView();
}

async function filterMutations(type) {
  if (!isCurrentUserAdmin()) return;
  window.state.mutationFilter = type;
  window.showGlobalLoading('Memuat riwayat mutasi...');
  try {
    window.state.mutations = await API.getMutations(type);
    renderActiveView();
  } catch (err) {
    console.error(err);
  } finally {
    window.hideGlobalLoading();
  }
}

window.refreshActiveTabData = async function() {
  if (!window.state.user) return;
  const tab = window.state.activeTab;
  const admin = isCurrentUserAdmin();

  try {
    if (tab === 'dashboard' && admin) {
      const [stats, alertData] = await Promise.all([
        API.getStats(),
        API.getAlerts().catch(() => window.state.alertData)
      ]);
      window.state.stats = stats;
      window.state.alertData = alertData;
      checkAndTriggerStockAlerts(alertData);
    } else if (tab === 'raw' && admin) {
      const [rawBeans, purchases] = await Promise.all([API.getRawBeans(), API.getPurchases()]);
      window.state.rawBeans = rawBeans;
      window.state.purchases = purchases;
    } else if (tab === 'roasted') {
      const [rawBeans, roastedBeans, roastLogs] = await Promise.all([
        API.getRawBeans(),
        API.getRoastedBeans(),
        API.getRoastLogs()
      ]);
      window.state.rawBeans = rawBeans;
      window.state.roastedBeans = roastedBeans;
      window.state.roastLogs = roastLogs;
    } else if (tab === 'cafe') {
      const [cafeTransfers, roastedBeans] = await Promise.all([
        API.getCafeTransfers(),
        API.getRoastedBeans()
      ]);
      window.state.cafeTransfers = cafeTransfers;
      window.state.roastedBeans = roastedBeans;
    } else if (tab === 'packing') {
      const [products, packingLogs, roastedBeans] = await Promise.all([
        API.getProducts(),
        API.getPackingLogs(),
        API.getRoastedBeans()
      ]);
      window.state.products = products;
      window.state.packingLogs = packingLogs;
      window.state.roastedBeans = roastedBeans;
    } else if (tab === 'sales') {
      const [directSales, products] = await Promise.all([
        API.getDirectSales(),
        API.getProducts()
      ]);
      window.state.directSales = directSales;
      window.state.products = products;
    } else if (tab === 'pos' && admin) {
      const [posLogs, unmappedPos, products] = await Promise.all([
        API.getPosLogs().catch(() => []),
        API.getUnmappedPos().catch(() => []),
        API.getProducts()
      ]);
      window.state.posLogs = posLogs;
      window.state.unmappedPos = unmappedPos;
      window.state.products = products;
    } else if (tab === 'mutations' && admin) {
      window.state.mutations = await API.getMutations(window.state.mutationFilter);
    }
    renderActiveView();
  } catch (err) {
    console.error('Gagal memperbarui tab aktif:', err);
  }
};

window.refreshAppData = async function(fast = false) {
  if (fast) {
    await window.refreshActiveTabData();
    setTimeout(() => { loadAllData(); }, 50);
    return;
  }
  await loadAllData();
  renderActiveView();
};

const DELETE_HANDLERS = {
  purchase: { fn: id => API.deletePurchase(id), note: 'Stok green bean akan dikurangi kembali sesuai pembelian ini.' },
  raw_bean: { fn: id => API.deleteRawBean(id), note: 'Master green bean akan dihapus permanen.' },
  roasting: { fn: id => API.deleteRoastingLog(id), note: 'Stok green bean akan dikembalikan dan stok biji matang curah akan dikurangi kembali.' },
  roasted_bean: { fn: id => API.deleteRoastedBean(id), note: 'Master biji matang curah akan dihapus permanen.' },
  cafe_transfer: { fn: id => API.deleteCafeTransfer(id), note: 'Stok biji matang curah di roastery akan dikembalikan.' },
  packing: { fn: id => API.deletePackingLog(id), note: 'Stok kemasan jadi akan dikurangi dan stok biji matang curah akan dikembalikan.' },
  product: { fn: id => API.deleteProduct(id), note: 'Produk dan resepnya akan dihapus permanen.' },
  direct_sale: { fn: id => API.deleteDirectSale(id), note: 'Stok produk kemasan akan dikembalikan.' },
  pos_log: { fn: id => API.deletePosLog(id), note: 'Jika transaksi berstatus SUCCESS, stok produk kemasan akan dikembalikan.' },
  mutation: { fn: id => API.deleteMutation(id), note: 'Hanya menghapus baris catatan mutasi (tidak mengubah saldo stok saat ini).' }
};

async function deleteRecord(type, id, label = '') {
  const handler = DELETE_HANDLERS[type];
  if (!handler) return;

  const result = await Swal.fire({
    title: `Hapus ${label || 'Data'}?`,
    text: handler.note,
    icon: 'warning',
    showCancelButton: true,
    confirmButtonColor: '#dc2626',
    cancelButtonColor: '#6b7280',
    confirmButtonText: 'Ya, Hapus!',
    cancelButtonText: 'Batal'
  });

  if (!result.isConfirmed) return;

  window.showGlobalLoading('Menghapus data & menyesuaikan stok...');
  try {
    await handler.fn(id);
    window.hideGlobalLoading();
    Swal.fire({ icon: 'success', title: 'Terhapus!', text: 'Data berhasil dihapus dan stok telah disesuaikan.', timer: 1400, showConfirmButton: false });
    window.refreshAppData(true);
  } catch (err) {
    window.hideGlobalLoading();
    Swal.fire({ icon: 'error', title: 'Tidak Dapat Dihapus', text: err.message });
  }
}

async function markSaleAsPaid(id, invoiceNo = '') {
  const result = await Swal.fire({
    title: `Tandai Lunas ${invoiceNo}?`,
    text: 'Status piutang akan diubah menjadi LUNAS hari ini.',
    icon: 'question',
    showCancelButton: true,
    confirmButtonColor: '#059669',
    cancelButtonColor: '#6b7280',
    confirmButtonText: 'Ya, Sudah Lunas',
    cancelButtonText: 'Batal'
  });

  if (!result.isConfirmed) return;

  window.showGlobalLoading('Menandai piutang lunas...');
  try {
    await API.markDirectSalePaid(id);
    window.hideGlobalLoading();
    Swal.fire({ icon: 'success', title: 'Lunas!', text: `Nota ${invoiceNo} ditandai lunas.`, timer: 1400, showConfirmButton: false });
    window.refreshAppData(true);
  } catch (err) {
    window.hideGlobalLoading();
    Swal.fire({ icon: 'error', title: 'Gagal', text: err.message });
  }
}

async function confirmResetDatabase() {
  if (!isCurrentUserAdmin()) return;
  const result = await Swal.fire({
    title: 'Kosongkan Semua Data?',
    text: 'Semua data stok biji mentah, curah, kemasan, riwayat sangrai, dan penjualan akan dihapus dari nol.',
    icon: 'warning',
    showCancelButton: true,
    confirmButtonColor: '#dc2626',
    cancelButtonColor: '#6b7280',
    confirmButtonText: 'Ya, Kosongkan!',
    cancelButtonText: 'Batal'
  });

  if (result.isConfirmed) {
    window.showGlobalLoading('Mengosongkan database...');
    try {
      await API.resetDatabase();
      window.hideGlobalLoading();
      await Swal.fire('Bersih!', 'Database roastery berhasil dikosongkan untuk input dari awal.', 'success');
      await window.refreshAppData();
    } catch (e) {
      window.hideGlobalLoading();
      Swal.fire('Gagal', e.message, 'error');
    }
  }
}

// Initial boot: check saved token
document.addEventListener('DOMContentLoaded', async () => {
  const token = API.getToken();
  if (!token) {
    window.showLoginScreen();
    return;
  }
  window.showGlobalLoading('Memuat data Ja\'o Coffee...');
  try {
    const res = await API.getMe();
    window.state.activeTab = res.user.role === 'admin' ? 'dashboard' : 'roasted';
    showAppShell(res.user);
    await window.refreshAppData();
  } catch (e) {
    window.showLoginScreen();
  } finally {
    window.hideGlobalLoading();
  }
});
