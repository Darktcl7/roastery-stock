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
  mutationFilter: ''
};

async function loadAllData() {
  try {
    const [stats, rawBeans, purchases, roastedBeans, roastLogs, products, packingLogs, cafeTransfers, directSales, mutations] = await Promise.all([
      API.getStats(),
      API.getRawBeans(),
      API.getPurchases(),
      API.getRoastedBeans(),
      API.getRoastLogs(),
      API.getProducts(),
      API.getPackingLogs(),
      API.getCafeTransfers(),
      API.getDirectSales(),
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
    window.state.mutations = mutations;
  } catch (err) {
    console.error('Gagal memuat data:', err);
  }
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
