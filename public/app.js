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

    // Trigger Mobile Pop-up / Browser Notification jika ada stok menipis atau piutang jatuh tempo
    checkAndTriggerStockAlerts(alertData);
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

  // Batasi agar pop-up tidak spam setiap detik (interval min 5 menit)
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
          new Notification('⚠️ Pengingat Roastery Stock Master', {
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
  if (!container) return;

  const tab = window.state.activeTab;

  // Update navbar active style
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
      container.innerHTML = Views.renderDashboard(window.state.stats);
      if (typeof Views.initDashboardCharts === 'function') {
        Views.initDashboardCharts(window.state.stats);
      }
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

  try {
    await handler.fn(id);
    Swal.fire({ icon: 'success', title: 'Terhapus!', text: 'Data berhasil dihapus dan stok telah disesuaikan.', timer: 1600, showConfirmButton: false });
    await window.refreshAppData();
  } catch (err) {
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

  try {
    await API.markDirectSalePaid(id);
    Swal.fire({ icon: 'success', title: 'Lunas!', text: `Nota ${invoiceNo} ditandai lunas.`, timer: 1600, showConfirmButton: false });
    await window.refreshAppData();
  } catch (err) {
    Swal.fire({ icon: 'error', title: 'Gagal', text: err.message });
  }
}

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
