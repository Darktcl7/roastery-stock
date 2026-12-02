// Main Application Logic & State Controller
window.state = {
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
  alertData: { count: 0, has_alert: false, low_beans: [], settings: {} }
};

async function loadAllData() {
  try {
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
      API.getAlerts().catch(() => ({ count: 0, has_alert: false, low_beans: [], settings: {} })),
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

    // Trigger Mobile Pop-up / Browser Notification jika ada stok menipis
    checkAndTriggerStockAlerts(alertData);
  } catch (err) {
    console.error('Gagal memuat data:', err);
  }
}

let lastAlertCheckTime = 0;
function checkAndTriggerStockAlerts(alertData) {
  if (!alertData || !alertData.has_alert || alertData.low_beans.length === 0) {
    updateNotificationBadge(0);
    return;
  }

  updateNotificationBadge(alertData.count);

  // Batasi agar pop-up tidak spam setiap detik (interval min 5 menit)
  const now = Date.now();
  if (now - lastAlertCheckTime > 300000) {
    lastAlertCheckTime = now;
    
    // Web Notification API (Browser push notification di HP)
    if ('Notification' in window && Notification.permission === 'granted') {
      try {
        new Notification('⚠️ Peringatan Stok Green Bean Menipis!', {
          body: `Ada ${alertData.count} jenis biji mentah berada di bawah batas minimum ${alertData.settings.min_green_bean_kg || 5} Kg!`,
          icon: 'https://cdn-icons-png.flaticon.com/512/561/561611.png'
        });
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
  if (!container) return;

  const tab = window.state.activeTab;

  // Update navbar active style
  document.querySelectorAll('.nav-tab').forEach(el => el.classList.remove('active'));
  const activeBtn = document.getElementById(`tab-btn-${tab}`);
  if (activeBtn) activeBtn.classList.add('active');

  switch (tab) {
    case 'dashboard':
      container.innerHTML = Views.renderDashboard(window.state.stats);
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
      container.innerHTML = Views.renderDashboard(window.state.stats);
  }
}

async function switchTab(tabName) {
  window.state.activeTab = tabName;
  renderActiveView();
}

async function filterMutations(type) {
  window.state.mutationFilter = type;
  try {
    window.state.mutations = await API.getMutations(type);
    renderActiveView();
  } catch (err) {
    console.error(err);
  }
}

window.refreshAppData = async function() {
  await loadAllData();
  renderActiveView();
};

async function confirmResetDatabase() {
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
    try {
      await API.resetDatabase();
      await Swal.fire('Bersih!', 'Database roastery berhasil dikosongkan untuk input dari awal.', 'success');
      await window.refreshAppData();
    } catch (e) {
      Swal.fire('Gagal', e.message, 'error');
    }
  }
}


// Initial boot
document.addEventListener('DOMContentLoaded', async () => {
  await window.refreshAppData();
});
