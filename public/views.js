// Views Renderer (Dashboard + Charts, Raw, Roasting, Cafe, Packing, Direct Sales + Piutang, POS, Mutations)
const Views = {
  _charts: {},
  _activeChartKey: 'stock',

  _destroyCharts() {
    Object.values(this._charts).forEach(ch => {
      try { ch.destroy(); } catch (e) {}
    });
    this._charts = {};
  },

  _shortLabel(str, maxLen = 14) {
    const text = String(str || '').trim();
    return text.length > maxLen ? `${text.slice(0, maxLen - 1)}…` : text;
  },

  _compactRp(v) {
    const n = Number(v) || 0;
    if (n >= 1000000) return `Rp ${(n / 1000000).toFixed(1).replace('.0', '')}jt`;
    if (n >= 1000) return `Rp ${Math.round(n / 1000)}rb`;
    return `Rp ${n}`;
  },

  switchDashboardChart(chartKey) {
    this._activeChartKey = chartKey || 'stock';
    this.initDashboardCharts(window.state.stats);
  },

  initDashboardCharts(stats) {
    this._destroyCharts();
    if (typeof Chart === 'undefined') return;

    const canvas = document.getElementById('dashboard-main-chart');
    if (!canvas) return;

    const isMobile = window.innerWidth < 640;
    const key = this._activeChartKey || 'stock';

    // Update active button styling (rapi 2x2 grid di mobile, pill inline di desktop)
    document.querySelectorAll('.dash-chart-btn').forEach(btn => {
      const isSelected = btn.getAttribute('data-chart') === key;
      btn.className = isSelected
        ? 'dash-chart-btn px-2.5 py-2 sm:py-1.5 rounded-lg text-[11px] sm:text-xs font-bold bg-amber-600 text-white shadow text-center truncate transition'
        : 'dash-chart-btn px-2.5 py-2 sm:py-1.5 rounded-lg text-[11px] sm:text-xs font-semibold bg-stone-100 hover:bg-stone-200 text-stone-700 text-center truncate transition';
    });

    const s = stats || {};
    const details = s.details || {};
    const rawBeans = details.raw_beans || [];
    const roastedBeans = details.roasted_beans || [];
    const soldByProduct = details.sold_by_product || [];
    const dailySales = details.daily_sales || [];
    const dist = s.distribution || {};

    const tickFont = { size: isMobile ? 10 : 11 };
    const baseLineStyle = {
      pointBorderColor: '#ffffff',
      pointBorderWidth: 2,
      pointRadius: isMobile ? 4 : 5,
      pointHoverRadius: 7,
      borderWidth: 2.5,
      tension: 0.35,
      fill: true
    };

    if (key === 'stock') {
      const fullLabels = [
        ...rawBeans.map(b => `Mentah: ${b.nama_kopi}`),
        ...roastedBeans.map(b => `Curah: ${b.nama_kopi}`)
      ];
      const shortLabels = fullLabels.map(lbl => this._shortLabel(lbl, isMobile ? 15 : 22));
      const dataKg = [
        ...rawBeans.map(b => Number(((b.stok_gram || 0) / 1000).toFixed(2))),
        ...roastedBeans.map(b => Number(((b.stok_gram || 0) / 1000).toFixed(2)))
      ];
      const colors = [
        ...rawBeans.map(() => 'rgba(16, 185, 129, 0.95)'),
        ...roastedBeans.map(() => 'rgba(217, 119, 6, 0.95)')
      ];

      this._charts.main = new Chart(canvas, {
        type: 'line',
        data: {
          labels: shortLabels.length ? shortLabels : ['Belum ada data'],
          datasets: [{
            ...baseLineStyle,
            label: 'Sisa Stok (Kg)',
            data: dataKg.length ? dataKg : [0],
            borderColor: '#d97706',
            backgroundColor: 'rgba(217, 119, 6, 0.12)',
            pointBackgroundColor: colors.length ? colors : ['rgba(168,162,158,0.8)']
          }]
        },
        options: {
          responsive: true,
          maintainAspectRatio: false,
          interaction: { mode: 'index', intersect: false },
          layout: { padding: { left: 2, right: 8, top: 6, bottom: 2 } },
          plugins: {
            legend: { display: false },
            tooltip: {
              callbacks: {
                title: items => {
                  const idx = items[0]?.dataIndex ?? 0;
                  return fullLabels[idx] || items[0]?.label || '';
                },
                label: ctx => ` ${ctx.parsed.y} Kg`
              }
            }
          },
          scales: {
            x: { ticks: { font: tickFont, maxRotation: isMobile ? 35 : 20, minRotation: 0 } },
            y: { beginAtZero: true, ticks: { font: tickFont, callback: v => `${v} Kg` } }
          }
        }
      });
    } else if (key === 'daily_sales') {
      const fullDates = dailySales.map(d => d.tanggal);
      const shortDates = fullDates.map(d => (isMobile ? d.slice(5) : d));
      this._charts.main = new Chart(canvas, {
        type: 'line',
        data: {
          labels: shortDates.length ? shortDates : ['Belum ada data'],
          datasets: [
            {
              ...baseLineStyle,
              label: isMobile ? 'Direct' : 'Penjualan Langsung (Rp)',
              data: dailySales.length ? dailySales.map(d => d.direct_omset) : [0],
              borderColor: '#0d9488',
              backgroundColor: 'rgba(13, 148, 136, 0.12)',
              pointBackgroundColor: '#0d9488'
            },
            {
              ...baseLineStyle,
              label: isMobile ? 'POS' : 'POS Kasir (Rp)',
              data: dailySales.length ? dailySales.map(d => d.pos_omset) : [0],
              borderColor: '#e11d48',
              backgroundColor: 'rgba(225, 29, 72, 0.10)',
              pointBackgroundColor: '#e11d48'
            }
          ]
        },
        options: {
          responsive: true,
          maintainAspectRatio: false,
          interaction: { mode: 'index', intersect: false },
          layout: { padding: { left: 0, right: 6, top: 6, bottom: 2 } },
          plugins: {
            legend: { position: 'bottom', labels: { boxWidth: 12, font: tickFont } },
            tooltip: {
              callbacks: {
                title: items => fullDates[items[0]?.dataIndex ?? 0] || items[0]?.label || '',
                label: ctx => ` ${ctx.dataset.label}: ${formatRp(ctx.parsed.y)}`
              }
            }
          },
          scales: {
            x: { ticks: { font: tickFont, maxRotation: 0 } },
            y: {
              beginAtZero: true,
              ticks: { font: tickFont, callback: v => this._compactRp(v) }
            }
          }
        }
      });
    } else if (key === 'sold_products') {
      const fullNames = soldByProduct.map(p => p.nama_produk);
      const shortNames = fullNames.map(n => this._shortLabel(n, isMobile ? 14 : 26));
      this._charts.main = new Chart(canvas, {
        type: 'line',
        data: {
          labels: shortNames.length ? shortNames : ['Belum ada data'],
          datasets: [{
            ...baseLineStyle,
            label: 'Total Terjual (Pcs)',
            data: soldByProduct.length ? soldByProduct.map(p => p.total_pcs) : [0],
            borderColor: '#4f46e5',
            backgroundColor: 'rgba(79, 70, 229, 0.12)',
            pointBackgroundColor: '#4f46e5'
          }]
        },
        options: {
          responsive: true,
          maintainAspectRatio: false,
          interaction: { mode: 'index', intersect: false },
          layout: { padding: { left: 2, right: 8, top: 6, bottom: 2 } },
          plugins: {
            legend: { display: false },
            tooltip: {
              callbacks: {
                title: items => fullNames[items[0]?.dataIndex ?? 0] || items[0]?.label || '',
                label: ctx => ` Terjual: ${ctx.parsed.y} pcs`
              }
            }
          },
          scales: {
            x: { ticks: { font: tickFont, maxRotation: isMobile ? 35 : 20, minRotation: 0 } },
            y: { beginAtZero: true, ticks: { precision: 0, font: tickFont, callback: v => `${v} pcs` } }
          }
        }
      });
    } else if (key === 'roasted_dist') {
      this._charts.main = new Chart(canvas, {
        type: 'doughnut',
        data: {
          labels: isMobile
            ? ['Ke Bar Cafe', 'Packing', 'Sisa Curah']
            : ['Kirim ke Bar Cafe (Kg)', 'Dipakai Packing (Kg)', 'Sisa Curah Gudang (Kg)'],
          datasets: [{
            data: [dist.ke_cafe_kg || 0, dist.ke_kemasan_kg || 0, dist.sisa_curah_kg || 0],
            backgroundColor: ['rgba(234, 88, 12, 0.85)', 'rgba(79, 70, 229, 0.85)', 'rgba(245, 158, 11, 0.85)'],
            borderWidth: 2
          }]
        },
        options: {
          responsive: true,
          maintainAspectRatio: false,
          plugins: {
            legend: { position: 'bottom', labels: { boxWidth: 12, padding: isMobile ? 10 : 16, font: tickFont } },
            tooltip: {
              callbacks: {
                label: ctx => ` ${ctx.label}: ${ctx.parsed} Kg`
              }
            }
          }
        }
      });
    }
  },

  renderDashboard(stats) {
    const s = stats || {};
    const raw = s.raw || {};
    const roasted = s.roasted || {};
    const prod = s.product || {};
    const cafe = s.cafe || {};
    const sales = s.direct_sales || {};
    const pos = s.pos_sales || {};
    const combined = s.combined_sales || {};
    const recv = s.receivables || {};
    const roast = s.roasting || {};
    const dist = s.distribution || {};
    const details = s.details || {};
    const rawList = details.raw_beans || [];
    const roastedList = details.roasted_beans || [];
    const prodList = details.products || [];
    const soldList = details.sold_by_product || [];
    const alertData = window.state.alertData || {};
    const dueList = alertData.due_receivables || [];

    return `
      <div class="space-y-5">
        <div class="card-roastery p-5 bg-gradient-to-r from-stone-900 via-stone-800 to-amber-950 text-white shadow-lg">
          <div class="flex flex-col md:flex-row items-start md:items-center justify-between gap-4">
            <div class="flex items-center gap-3.5">
              <div class="px-2.5 py-1.5 rounded-xl bg-stone-950/80 border border-amber-500/30 flex-shrink-0">
                <img src="logo.png" alt="Logo Roastery" class="h-8 w-auto object-contain">
              </div>
              <div>
                <h2 class="text-base font-bold flex items-center gap-2">
                  Alur Biji: Roastery ➔ Bar Cafe & Kemasan
                </h2>
                <p class="text-xs text-stone-300 mt-0.5">Green Bean ➔ Sangrai (~${roast.avg_susut || 0}% Susut) ➔ Curah dibagi ke <strong>Bar Cafe</strong> &amp; <strong>Kemasan Jual</strong></p>
              </div>
            </div>
            <div class="flex items-center gap-1.5 text-xs flex-wrap">
              <span class="px-2 py-0.5 rounded bg-emerald-500/20 text-emerald-300 border border-emerald-500/30">Mentah: ${raw.total_kg || 0} Kg</span>
              <span>➔</span>
              <span class="px-2 py-0.5 rounded bg-amber-500/20 text-amber-300 border border-amber-500/30">Curah: ${roasted.total_kg || 0} Kg</span>
              <span>➔</span>
              <span class="px-2 py-0.5 rounded bg-orange-500/20 text-orange-300 border border-orange-500/30">Bar Cafe: ${dist.ke_cafe_kg || 0} Kg</span>
              <span>&amp;</span>
              <span class="px-2 py-0.5 rounded bg-indigo-500/20 text-indigo-300 border border-indigo-500/30">Kemasan: ${prod.total_pcs || 0} pcs</span>
            </div>
          </div>
        </div>

        <!-- 4 Kartu KPI Utama -->
        <div class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <div class="card-roastery p-4 border-l-4 border-l-emerald-500">
            <p class="text-xs font-semibold uppercase text-stone-500">1. Sisa Green Bean</p>
            <h3 class="text-2xl font-black text-stone-900 mt-1">${raw.total_kg || 0} <span class="text-xs font-normal">Kg</span></h3>
            <p class="text-xs text-stone-500 mt-1">${raw.total_varietas || 0} Varietas Biji Mentah</p>
            <div class="mt-3 pt-2 border-t text-xs flex justify-between">
              <span>Modal Aset:</span>
              <span class="font-bold text-emerald-700">${formatRp(raw.total_nilai)}</span>
            </div>
          </div>

          <div class="card-roastery p-4 border-l-4 border-l-amber-500">
            <p class="text-xs font-semibold uppercase text-stone-500">2. Sisa Roasted Curah</p>
            <h3 class="text-2xl font-black text-stone-900 mt-1">${roasted.total_kg || 0} <span class="text-xs font-normal">Kg</span></h3>
            <p class="text-xs text-stone-500 mt-1">Rata-rata Susut: <span class="font-bold text-amber-700">${roast.avg_susut || 0}%</span> • Ke Cafe: <strong>${cafe.total_kg || 0} Kg</strong></p>
            <div class="mt-3 pt-2 border-t text-xs flex justify-between">
              <span>Nilai Curah:</span>
              <span class="font-bold text-amber-700">${formatRp(roasted.total_nilai)}</span>
            </div>
          </div>

          <div class="card-roastery p-4 border-l-4 border-l-indigo-500">
            <p class="text-xs font-semibold uppercase text-stone-500">3. Sisa Kemasan Siap Jual</p>
            <h3 class="text-2xl font-black text-indigo-700 mt-1">${prod.total_pcs || 0} <span class="text-xs font-normal text-stone-500">Pcs</span></h3>
            <p class="text-xs text-stone-500 mt-1">${prod.total_sku || 0} Produk SKU Terdaftar</p>
            <div class="mt-3 pt-2 border-t text-xs flex justify-between">
              <span>Nilai Etalase:</span>
              <span class="font-bold text-indigo-800">${formatRp(prod.total_nilai_jual)}</span>
            </div>
          </div>

          <div class="card-roastery p-4 border-l-4 border-l-teal-500">
            <p class="text-xs font-semibold uppercase text-stone-500">4. Total Terjual (Semua)</p>
            <h3 class="text-2xl font-black text-teal-700 mt-1">${combined.total_pcs || 0} <span class="text-xs font-normal text-stone-500">Pcs</span></h3>
            <p class="text-xs text-stone-500 mt-1">Direct: <strong>${sales.total_pcs || 0}</strong> • POS: <strong>${pos.total_pcs || 0}</strong></p>
            <div class="mt-3 pt-2 border-t text-xs flex justify-between">
              <span>Total Omset:</span>
              <span class="font-bold text-teal-800">${formatRp(combined.total_omset)}</span>
            </div>
            ${(recv.total_nota_belum_lunas || 0) > 0 ? `
              <div class="mt-1 text-[11px] flex justify-between text-orange-700 font-semibold">
                <span>Piutang Belum Lunas (${recv.total_nota_belum_lunas}):</span>
                <span>${formatRp(recv.total_belum_lunas_rp)}</span>
              </div>
            ` : ''}
          </div>
        </div>

        <!-- Alert Banner Real-time Stok Green Bean Menipis -->
        ${(alertData.has_alert) ? `
          <div class="p-3.5 bg-red-50 border-2 border-red-300 rounded-xl text-red-900 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-2 shadow-sm">
            <div class="flex items-center gap-2.5">
              <div class="w-8 h-8 rounded-lg bg-red-600 text-white flex items-center justify-center flex-shrink-0">
                <i class="fa-solid fa-triangle-exclamation"></i>
              </div>
              <div>
                <h4 class="font-bold text-xs sm:text-sm text-red-700">Peringatan: ${alertData.low_bean_count || alertData.low_beans.length} Stok Green Bean Menipis!</h4>
                <p class="text-[11px] text-red-600">Ada biji mentah &le; ${alertData.settings?.min_green_bean_kg || 5} Kg. Segera hubungi supplier.</p>
              </div>
            </div>
            <button onclick="openModal('modal-stock-alert')" class="px-3 py-1.5 bg-red-600 hover:bg-red-500 text-white rounded-lg text-xs font-bold whitespace-nowrap shadow">
              <i class="fa-solid fa-bell mr-1"></i> Lihat Detail &amp; Kirim
            </button>
          </div>
        ` : ''}

        <!-- Alert Banner Pengingat Piutang Jatuh Tempo / H-3 -->
        ${dueList.length > 0 ? `
          <div class="p-3.5 bg-orange-50 border-2 border-orange-300 rounded-xl text-orange-950 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-2 shadow-sm">
            <div class="flex items-center gap-2.5">
              <div class="w-8 h-8 rounded-lg bg-orange-600 text-white flex items-center justify-center flex-shrink-0">
                <i class="fa-solid fa-clock"></i>
              </div>
              <div>
                <h4 class="font-bold text-xs sm:text-sm text-orange-800">Pengingat Piutang Jatuh Tempo: ${dueList.length} Nota</h4>
                <p class="text-[11px] text-orange-700">
                  ${dueList.slice(0, 2).map(p => `<strong>${p.nama_customer}</strong> (${formatRp(p.total_harga)}, tempo ${p.jatuh_tempo})`).join(' • ')}
                </p>
              </div>
            </div>
            <button onclick="openModal('modal-stock-alert')" class="px-3 py-1.5 bg-orange-600 hover:bg-orange-500 text-white rounded-lg text-xs font-bold whitespace-nowrap shadow">
              <i class="fa-solid fa-file-invoice-dollar mr-1"></i> Cek &amp; Lunasi Piutang
            </button>
          </div>
        ` : ''}

        <!-- Aksi Cepat -->
        <div class="grid grid-cols-2 sm:grid-cols-4 gap-3">
          <div onclick="openModal('modal-raw-purchase')" class="card-roastery p-3.5 hover:border-emerald-500 transition cursor-pointer text-center">
            <div class="w-9 h-9 mx-auto rounded-lg bg-emerald-100 text-emerald-700 flex items-center justify-center text-base mb-1.5"><i class="fa-solid fa-leaf"></i></div>
            <h4 class="font-bold text-xs text-stone-900">+ Biji Masuk</h4>
            <p class="text-[10px] text-stone-500">Green bean</p>
          </div>
          <div onclick="openModal('modal-roasting')" class="card-roastery p-3.5 hover:border-amber-500 transition cursor-pointer text-center">
            <div class="w-9 h-9 mx-auto rounded-lg bg-amber-100 text-amber-700 flex items-center justify-center text-base mb-1.5"><i class="fa-solid fa-fire"></i></div>
            <h4 class="font-bold text-xs text-stone-900">+ Catat Sangrai</h4>
            <p class="text-[10px] text-stone-500">Susut otomatis</p>
          </div>
          <div onclick="openModal('modal-cafe-transfer')" class="card-roastery p-3.5 hover:border-orange-500 transition cursor-pointer text-center">
            <div class="w-9 h-9 mx-auto rounded-lg bg-orange-100 text-orange-700 flex items-center justify-center text-base mb-1.5"><i class="fa-solid fa-mug-saucer"></i></div>
            <h4 class="font-bold text-xs text-stone-900">+ Kirim ke Cafe</h4>
            <p class="text-[10px] text-stone-500">Bar espresso/seduh</p>
          </div>
          <div onclick="openModal('modal-direct-sale')" class="card-roastery p-3.5 hover:border-teal-500 transition cursor-pointer text-center">
            <div class="w-9 h-9 mx-auto rounded-lg bg-teal-100 text-teal-700 flex items-center justify-center text-base mb-1.5"><i class="fa-solid fa-cart-shopping"></i></div>
            <h4 class="font-bold text-xs text-stone-900">+ Jual Produk</h4>
            <p class="text-[10px] text-stone-500">Tunai / Piutang</p>
          </div>
        </div>

        <!-- GRAFIK VISUAL GABUNGAN (FULL-WIDTH + PILIHAN GRAFIK RAPI DI MOBILE) -->
        <div class="card-roastery p-4 sm:p-5">
          <div class="flex flex-col lg:flex-row lg:items-center justify-between gap-3 mb-3">
            <h3 class="text-sm font-bold text-stone-900 flex items-center gap-2">
              <i class="fa-solid fa-chart-line text-amber-600"></i> Grafik Analitik
            </h3>
            <div class="grid grid-cols-2 lg:flex lg:flex-wrap gap-1.5 w-full lg:w-auto">
              <button type="button" data-chart="stock" onclick="Views.switchDashboardChart('stock')" class="dash-chart-btn px-2.5 py-2 sm:py-1.5 rounded-lg text-[11px] sm:text-xs font-bold bg-amber-600 text-white shadow text-center truncate">
                Stok Biji
              </button>
              <button type="button" data-chart="daily_sales" onclick="Views.switchDashboardChart('daily_sales')" class="dash-chart-btn px-2.5 py-2 sm:py-1.5 rounded-lg text-[11px] sm:text-xs font-semibold bg-stone-100 hover:bg-stone-200 text-stone-700 text-center truncate">
                Omset Harian
              </button>
              <button type="button" data-chart="sold_products" onclick="Views.switchDashboardChart('sold_products')" class="dash-chart-btn px-2.5 py-2 sm:py-1.5 rounded-lg text-[11px] sm:text-xs font-semibold bg-stone-100 hover:bg-stone-200 text-stone-700 text-center truncate">
                Produk Terjual
              </button>
              <button type="button" data-chart="roasted_dist" onclick="Views.switchDashboardChart('roasted_dist')" class="dash-chart-btn px-2.5 py-2 sm:py-1.5 rounded-lg text-[11px] sm:text-xs font-semibold bg-stone-100 hover:bg-stone-200 text-stone-700 text-center truncate">
                Distribusi Curah
              </button>
            </div>
          </div>
          <div class="h-64 sm:h-80 w-full">
            <canvas id="dashboard-main-chart"></canvas>
          </div>
        </div>

        <!-- RINCIAN DETAIL LENGKAP -->
        <div class="grid grid-cols-1 lg:grid-cols-2 gap-4">
          <!-- 1. Detail Sisa Green Bean -->
          <div class="card-roastery p-4">
            <div class="flex items-center justify-between mb-3">
              <h3 class="text-sm font-bold text-stone-900 flex items-center gap-1.5">
                <i class="fa-solid fa-leaf text-emerald-600"></i> Detail Sisa Green Bean
              </h3>
              <button onclick="switchTab('raw')" class="text-xs text-emerald-700 font-semibold hover:underline">Kelola &rarr;</button>
            </div>
            <div class="overflow-x-auto">
              <table class="w-full text-left text-xs">
                <thead class="bg-stone-100 text-[11px] text-stone-500 uppercase">
                  <tr>
                    <th class="py-2 px-2.5">Nama Kopi</th>
                    <th class="py-2 px-2.5">Jenis / Origin</th>
                    <th class="py-2 px-2.5 text-right">Sisa Stok</th>
                    <th class="py-2 px-2.5 text-right">Nilai Aset</th>
                  </tr>
                </thead>
                <tbody class="divide-y divide-stone-100">
                  ${rawList.length === 0 ? '<tr><td colspan="4" class="py-4 text-center text-stone-400">Belum ada green bean</td></tr>' : rawList.map(b => `
                    <tr>
                      <td class="py-2 px-2.5 font-bold text-stone-900">${b.nama_kopi}</td>
                      <td class="py-2 px-2.5 text-stone-500">${b.jenis}${b.origin ? ` • ${b.origin}` : ''}</td>
                      <td class="py-2 px-2.5 text-right font-bold text-emerald-700">${formatKg(b.stok_gram)}</td>
                      <td class="py-2 px-2.5 text-right font-semibold">${formatRp((b.stok_gram || 0) * (b.hpp_per_gram || 0))}</td>
                    </tr>
                  `).join('')}
                </tbody>
              </table>
            </div>
          </div>

          <!-- 2. Detail Sisa Roasted Curah -->
          <div class="card-roastery p-4">
            <div class="flex items-center justify-between mb-3">
              <h3 class="text-sm font-bold text-stone-900 flex items-center gap-1.5">
                <i class="fa-solid fa-fire text-amber-600"></i> Detail Sisa Roasted Curah
              </h3>
              <button onclick="switchTab('roasted')" class="text-xs text-amber-700 font-semibold hover:underline">Kelola &rarr;</button>
            </div>
            <div class="overflow-x-auto">
              <table class="w-full text-left text-xs">
                <thead class="bg-stone-100 text-[11px] text-stone-500 uppercase">
                  <tr>
                    <th class="py-2 px-2.5">Nama Kopi Curah</th>
                    <th class="py-2 px-2.5">Jenis</th>
                    <th class="py-2 px-2.5 text-right">Sisa Stok</th>
                    <th class="py-2 px-2.5 text-right">Nilai Curah</th>
                  </tr>
                </thead>
                <tbody class="divide-y divide-stone-100">
                  ${roastedList.length === 0 ? '<tr><td colspan="4" class="py-4 text-center text-stone-400">Belum ada roasted curah</td></tr>' : roastedList.map(b => `
                    <tr>
                      <td class="py-2 px-2.5 font-bold text-stone-900">${b.nama_kopi}</td>
                      <td class="py-2 px-2.5 text-stone-500">${b.jenis}</td>
                      <td class="py-2 px-2.5 text-right font-bold text-amber-700">${formatKg(b.stok_gram)}</td>
                      <td class="py-2 px-2.5 text-right font-semibold">${formatRp((b.stok_gram || 0) * (b.hpp_per_gram || 0))}</td>
                    </tr>
                  `).join('')}
                </tbody>
              </table>
            </div>
          </div>

          <!-- 3. Detail Sisa Kemasan Jadi -->
          <div class="card-roastery p-4">
            <div class="flex items-center justify-between mb-3">
              <h3 class="text-sm font-bold text-stone-900 flex items-center gap-1.5">
                <i class="fa-solid fa-boxes-stacked text-indigo-600"></i> Detail Sisa Kemasan Siap Jual
              </h3>
              <button onclick="switchTab('packing')" class="text-xs text-indigo-700 font-semibold hover:underline">Kelola &rarr;</button>
            </div>
            <div class="overflow-x-auto">
              <table class="w-full text-left text-xs">
                <thead class="bg-stone-100 text-[11px] text-stone-500 uppercase">
                  <tr>
                    <th class="py-2 px-2.5">SKU / Produk</th>
                    <th class="py-2 px-2.5 text-right">Netto</th>
                    <th class="py-2 px-2.5 text-right">Sisa Stok</th>
                    <th class="py-2 px-2.5 text-right">Harga Jual</th>
                  </tr>
                </thead>
                <tbody class="divide-y divide-stone-100">
                  ${prodList.length === 0 ? '<tr><td colspan="4" class="py-4 text-center text-stone-400">Belum ada produk kemasan</td></tr>' : prodList.map(p => `
                    <tr>
                      <td class="py-2 px-2.5">
                        <span class="font-mono text-[10px] px-1.5 py-0.5 rounded bg-indigo-50 text-indigo-800">${p.sku_pos}</span>
                        <span class="font-bold text-stone-900 ml-1">${p.nama_produk}</span>
                      </td>
                      <td class="py-2 px-2.5 text-right text-stone-500">${p.berat_kemasan_gram} gr</td>
                      <td class="py-2 px-2.5 text-right font-extrabold ${p.stok_pcs > 5 ? 'text-indigo-700' : 'text-red-600'}">${p.stok_pcs} pcs</td>
                      <td class="py-2 px-2.5 text-right font-semibold">${formatRp(p.harga_jual)}</td>
                    </tr>
                  `).join('')}
                </tbody>
              </table>
            </div>
          </div>

          <!-- 4. Detail Total Terjual Semua Channel -->
          <div class="card-roastery p-4">
            <div class="flex items-center justify-between mb-3">
              <h3 class="text-sm font-bold text-stone-900 flex items-center gap-1.5">
                <i class="fa-solid fa-cart-shopping text-teal-600"></i> Detail Total Terjual (Direct + POS)
              </h3>
              <button onclick="switchTab('sales')" class="text-xs text-teal-700 font-semibold hover:underline">Riwayat &rarr;</button>
            </div>
            <div class="overflow-x-auto">
              <table class="w-full text-left text-xs">
                <thead class="bg-stone-100 text-[11px] text-stone-500 uppercase">
                  <tr>
                    <th class="py-2 px-2.5">Produk</th>
                    <th class="py-2 px-2.5 text-right">Direct</th>
                    <th class="py-2 px-2.5 text-right">POS</th>
                    <th class="py-2 px-2.5 text-right">Total Pcs</th>
                    <th class="py-2 px-2.5 text-right">Total Omset</th>
                  </tr>
                </thead>
                <tbody class="divide-y divide-stone-100">
                  ${soldList.length === 0 ? '<tr><td colspan="5" class="py-4 text-center text-stone-400">Belum ada penjualan</td></tr>' : soldList.map(item => `
                    <tr>
                      <td class="py-2 px-2.5 font-bold text-stone-900">${item.nama_produk}</td>
                      <td class="py-2 px-2.5 text-right text-teal-700 font-semibold">${item.direct_pcs} pcs</td>
                      <td class="py-2 px-2.5 text-right text-rose-700 font-semibold">${item.pos_pcs} pcs</td>
                      <td class="py-2 px-2.5 text-right font-black text-stone-900">${item.total_pcs} pcs</td>
                      <td class="py-2 px-2.5 text-right font-bold text-emerald-700">${formatRp(item.total_omset)}</td>
                    </tr>
                  `).join('')}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      </div>
    `;
  },

  renderRawBeans(rawBeans, purchases) {
    const list = rawBeans || [];
    const logs = purchases || [];

    return `
      <div class="space-y-6">
        <div class="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h2 class="text-xl font-bold text-stone-900 flex items-center gap-2">
              <i class="fa-solid fa-leaf text-emerald-600"></i> Gudang Green Bean (Bahan Baku Mentah)
            </h2>
            <p class="text-xs text-stone-500">Stok biji mentah disimpan presisi dalam gram untuk kalkulasi susut sangrai</p>
          </div>
          <button onclick="openModal('modal-raw-purchase')" class="bg-emerald-600 hover:bg-emerald-500 text-white font-semibold text-xs sm:text-sm px-4 py-2.5 rounded-lg shadow flex items-center gap-2">
            <i class="fa-solid fa-plus-circle"></i> + Input Green Bean Masuk
          </button>
        </div>

        <div class="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          ${list.map(b => `
            <div class="card-roastery p-5 border-t-4 border-t-emerald-600">
              <div class="flex justify-between items-start gap-2">
                <div>
                  <span class="px-2 py-0.5 rounded text-[10px] font-bold uppercase ${b.jenis === 'Arabika' ? 'bg-amber-100 text-amber-800' : 'bg-stone-200 text-stone-800'}">
                    ${b.jenis}
                  </span>
                  <h3 class="text-lg font-bold text-stone-900 mt-1">${b.nama_kopi}</h3>
                  <p class="text-xs text-stone-500"><i class="fa-solid fa-location-dot mr-1"></i>${b.origin || 'Origin -'}</p>
                </div>
                <div class="text-right">
                  <div class="text-2xl font-black text-emerald-700">${(b.stok_gram / 1000).toFixed(2)} <span class="text-xs font-semibold text-stone-500">Kg</span></div>
                  <div class="text-xs text-stone-400">${b.stok_gram.toLocaleString('id-ID')} gram</div>
                </div>
              </div>
              <div class="mt-4 pt-3 border-t flex items-center justify-between text-xs gap-2">
                <div>
                  <span class="text-stone-500">HPP / Kg:</span>
                  <p class="font-bold text-stone-800">${formatRp((b.hpp_per_gram || 0) * 1000)}</p>
                </div>
                <div>
                  <span class="text-stone-500">HPP / Gram:</span>
                  <p class="font-bold text-stone-800">${formatRp(b.hpp_per_gram || 0)}</p>
                </div>
                <button onclick="deleteRecord('raw_bean', ${b.id}, 'Green Bean ${b.nama_kopi.replace(/'/g, '')}')" class="px-2.5 py-1.5 rounded-lg bg-red-50 hover:bg-red-600 text-red-600 hover:text-white transition" title="Hapus Master Green Bean">
                  <i class="fa-solid fa-trash"></i>
                </button>
              </div>
            </div>
          `).join('')}
        </div>

        <div class="card-roastery p-5">
          <h3 class="text-sm font-bold text-stone-800 mb-3 flex items-center gap-2">
            <i class="fa-solid fa-clock-rotate-left text-stone-500"></i> Riwayat Pembelian Green Bean
          </h3>
          <div class="overflow-x-auto">
            <table class="w-full text-left text-xs text-stone-700">
              <thead class="bg-stone-100 uppercase text-[11px] text-stone-500 border-b">
                <tr>
                  <th class="py-2.5 px-3">Tanggal</th>
                  <th class="py-2.5 px-3">Nama Green Bean</th>
                  <th class="py-2.5 px-3">Berat Masuk</th>
                  <th class="py-2.5 px-3">Total Harga</th>
                  <th class="py-2.5 px-3">HPP / Kg</th>
                  <th class="py-2.5 px-3">Supplier</th>
                  <th class="py-2.5 px-3 text-center">Aksi</th>
                </tr>
              </thead>
              <tbody class="divide-y divide-stone-100">
                ${logs.length === 0 ? '<tr><td colspan="7" class="py-4 text-center text-stone-400">Belum ada data</td></tr>' : logs.map(p => `
                  <tr class="hover:bg-stone-50">
                    <td class="py-2.5 px-3 whitespace-nowrap font-medium">${formatDateTime(p.tanggal)}</td>
                    <td class="py-2.5 px-3 font-bold text-stone-900">${p.nama_kopi}</td>
                    <td class="py-2.5 px-3 font-semibold text-emerald-700">${formatKg(p.berat_gram)}</td>
                    <td class="py-2.5 px-3 font-bold">${formatRp(p.harga_total)}</td>
                    <td class="py-2.5 px-3 text-stone-600">${formatRp(p.harga_per_kg)}/kg</td>
                    <td class="py-2.5 px-3">${p.supplier || '-'}</td>
                    <td class="py-2.5 px-3 text-center">
                      <button onclick="deleteRecord('purchase', ${p.id}, 'Pembelian ${p.nama_kopi.replace(/'/g, '')}')" class="px-2 py-1 rounded bg-red-50 hover:bg-red-600 text-red-600 hover:text-white transition" title="Hapus Pembelian">
                        <i class="fa-solid fa-trash"></i>
                      </button>
                    </td>
                  </tr>
                `).join('')}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    `;
  },

  renderRoasting(roastedBeans, roastLogs) {
    const list = roastedBeans || [];
    const logs = roastLogs || [];

    return `
      <div class="space-y-6">
        <div class="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h2 class="text-xl font-bold text-stone-900 flex items-center gap-2">
              <i class="fa-solid fa-fire text-amber-600"></i> Produksi Roasting & Susut Sangrai
            </h2>
            <p class="text-xs text-stone-500">Hitung persentase susut aktual otomatis dan potong stok Green Bean</p>
          </div>
          <button onclick="openModal('modal-roasting')" class="bg-amber-600 hover:bg-amber-500 text-white font-semibold text-xs sm:text-sm px-4 py-2.5 rounded-lg shadow flex items-center gap-2">
            <i class="fa-solid fa-fire-burner"></i> + Catat Batch Roasting
          </button>
        </div>

        <div>
          <h3 class="text-xs font-bold uppercase text-stone-500 tracking-wider mb-2">Stok Biji Matang Curah (Roasted Bean)</h3>
          <div class="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            ${list.map(b => `
              <div class="card-roastery p-5 border-t-4 border-t-amber-600">
                <div class="flex justify-between items-start">
                  <div>
                    <span class="px-2 py-0.5 rounded text-[10px] font-bold uppercase ${b.jenis === 'Arabika' ? 'bg-amber-100 text-amber-800' : 'bg-stone-200 text-stone-800'}">
                      ${b.jenis}
                    </span>
                    <h3 class="text-lg font-bold text-stone-900 mt-1">${b.nama_kopi}</h3>
                    <p class="text-xs text-stone-500">Siap untuk Blending & Packing</p>
                  </div>
                  <div class="text-right">
                    <div class="text-2xl font-black text-amber-700">${(b.stok_gram / 1000).toFixed(2)} <span class="text-xs font-semibold text-stone-500">Kg</span></div>
                    <div class="text-xs text-stone-400">${b.stok_gram.toLocaleString('id-ID')} gram</div>
                  </div>
                </div>
                <div class="mt-4 pt-3 border-t text-xs flex justify-between items-center gap-2">
                  <div>
                    <span class="text-stone-500 block">HPP Curah:</span>
                    <span class="font-bold text-stone-800">${formatRp(b.hpp_per_gram || 0)}/gr (${formatRp((b.hpp_per_gram || 0) * 1000)}/kg)</span>
                  </div>
                  ${window.state.user?.role === 'admin' ? `
                    <button onclick="deleteRecord('roasted_bean', ${b.id}, 'Roasted ${b.nama_kopi.replace(/'/g, '')}')" class="px-2.5 py-1.5 rounded-lg bg-red-50 hover:bg-red-600 text-red-600 hover:text-white transition" title="Hapus Master Biji Curah">
                      <i class="fa-solid fa-trash"></i>
                    </button>
                  ` : ''}
                </div>
              </div>
            `).join('')}
          </div>
        </div>

        <div class="card-roastery p-5">
          <h3 class="text-sm font-bold text-stone-800 mb-3 flex items-center gap-2">
            <i class="fa-solid fa-list-ol text-stone-500"></i> Riwayat Batch Roasting & Pengukuran Susut
          </h3>
          <div class="overflow-x-auto">
            <table class="w-full text-left text-xs text-stone-700">
              <thead class="bg-stone-100 uppercase text-[11px] text-stone-500 border-b">
                <tr>
                  <th class="py-2.5 px-3">No. Batch</th>
                  <th class="py-2.5 px-3">Tanggal</th>
                  <th class="py-2.5 px-3">Green Bean</th>
                  <th class="py-2.5 px-3">Mentah</th>
                  <th class="py-2.5 px-3">Matang</th>
                  <th class="py-2.5 px-3">Susut (gr / %)</th>
                  <th class="py-2.5 px-3">Status Sangrai</th>
                  <th class="py-2.5 px-3">Roaster</th>
                  <th class="py-2.5 px-3 text-center">Aksi</th>
                </tr>
              </thead>
              <tbody class="divide-y divide-stone-100">
                ${logs.length === 0 ? '<tr><td colspan="9" class="py-4 text-center text-stone-400">Belum ada batch roasting</td></tr>' : logs.map(l => {
                  let badgeClass = 'badge-shrinkage-normal';
                  if (l.persen_susut < 13) badgeClass = 'badge-shrinkage-low';
                  else if (l.persen_susut > 18) badgeClass = 'badge-shrinkage-high';

                  return `
                    <tr class="hover:bg-stone-50">
                      <td class="py-2.5 px-3 font-mono font-bold text-stone-800">${l.batch_no}</td>
                      <td class="py-2.5 px-3 whitespace-nowrap">${formatDateTime(l.tanggal)}</td>
                      <td class="py-2.5 px-3 font-bold">${l.nama_raw}</td>
                      <td class="py-2.5 px-3 font-semibold text-stone-600">${l.berat_mentah_gram.toLocaleString('id-ID')} gr</td>
                      <td class="py-2.5 px-3 font-bold text-amber-800">${l.berat_matang_gram.toLocaleString('id-ID')} gr</td>
                      <td class="py-2.5 px-3 font-bold text-stone-800">
                        -${l.berat_susut_gram.toLocaleString('id-ID')} gr
                        <span class="text-xs text-amber-700">(${l.persen_susut}%)</span>
                      </td>
                      <td class="py-2.5 px-3">
                        <span class="px-2 py-0.5 rounded-full text-[10px] font-bold ${badgeClass}">
                          ${l.persen_susut}% ${l.persen_susut >= 13 && l.persen_susut <= 18 ? 'Normal' : (l.persen_susut < 13 ? 'Rendah' : 'Tinggi')}
                        </span>
                      </td>
                      <td class="py-2.5 px-3">${l.operator || '-'}</td>
                      <td class="py-2.5 px-3 text-center">
                        <button onclick="deleteRecord('roasting', ${l.id}, 'Batch ${l.batch_no}')" class="px-2 py-1 rounded bg-red-50 hover:bg-red-600 text-red-600 hover:text-white transition" title="Hapus Batch Roasting">
                          <i class="fa-solid fa-trash"></i>
                        </button>
                      </td>
                    </tr>
                  `;
                }).join('')}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    `;
  },

  renderCafeTransfers(cafeTransfers, roastedBeans) {
    const list = cafeTransfers || [];
    const roasted = roastedBeans || [];

    const totalGram = list.reduce((acc, c) => acc + (c.berat_gram || 0), 0);
    const totalModal = list.reduce((acc, c) => acc + (c.total_nilai_modal || 0), 0);

    return `
      <div class="space-y-6">
        <div class="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h2 class="text-xl font-bold text-stone-900 flex items-center gap-2">
              <i class="fa-solid fa-mug-saucer text-orange-600"></i> Alokasi Biji Matang ke Bar Cafe
            </h2>
            <p class="text-xs text-stone-500">Pencatatan distribusi biji kopi matang curah dari roastery untuk kebutuhan seduh di cafe</p>
          </div>
          <button onclick="openModal('modal-cafe-transfer')" class="bg-orange-600 hover:bg-orange-500 text-white font-semibold text-xs sm:text-sm px-4 py-2.5 rounded-lg shadow flex items-center gap-2">
            <i class="fa-solid fa-plus-circle"></i> + Kirim Biji ke Cafe
          </button>
        </div>

        <div class="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <div class="card-roastery p-4 border-l-4 border-l-orange-500">
            <p class="text-xs font-semibold uppercase text-stone-500">Total Biji Terkirim ke Cafe</p>
            <h3 class="text-2xl font-black text-orange-700 mt-1">${(totalGram / 1000).toFixed(2)} <span class="text-xs font-normal text-stone-500">Kg</span></h3>
            <p class="text-xs text-stone-500 mt-1">${list.length} kali pengiriman</p>
          </div>
          <div class="card-roastery p-4 border-l-4 border-l-stone-700">
            <p class="text-xs font-semibold uppercase text-stone-500">Total Nilai Modal Alokasi</p>
            <h3 class="text-2xl font-black text-stone-900 mt-1">${formatRp(totalModal)}</h3>
            <p class="text-xs text-stone-500 mt-1">Biaya bahan baku ke operasional cafe</p>
          </div>
          <div class="card-roastery p-4 border-l-4 border-l-amber-500">
            <p class="text-xs font-semibold uppercase text-stone-500">Sisa Stok Curah di Roastery</p>
            <h3 class="text-2xl font-black text-amber-700 mt-1">
              ${(roasted.reduce((acc, r) => acc + (r.stok_gram || 0), 0) / 1000).toFixed(2)} <span class="text-xs font-normal text-stone-500">Kg</span>
            </h3>
            <p class="text-xs text-stone-500 mt-1">Tersedia untuk cafe &amp; kemasan</p>
          </div>
        </div>

        <div class="card-roastery p-5">
          <h3 class="text-sm font-bold text-stone-800 mb-3 flex items-center gap-2">
            <i class="fa-solid fa-list text-stone-500"></i> Riwayat Pengiriman Biji ke Bar Cafe
          </h3>
          <div class="overflow-x-auto">
            <table class="w-full text-left text-xs text-stone-700">
              <thead class="bg-stone-100 uppercase text-[11px] text-stone-500 border-b">
                <tr>
                  <th class="py-2.5 px-3">No. Transfer</th>
                  <th class="py-2.5 px-3">Tanggal</th>
                  <th class="py-2.5 px-3">Biji Kopi Matang</th>
                  <th class="py-2.5 px-3">Jumlah Kirim</th>
                  <th class="py-2.5 px-3">Stasiun Bar</th>
                  <th class="py-2.5 px-3">Barista Penerima</th>
                  <th class="py-2.5 px-3">Modal Alokasi</th>
                  <th class="py-2.5 px-3">Catatan</th>
                  <th class="py-2.5 px-3 text-center">Aksi</th>
                </tr>
              </thead>
              <tbody class="divide-y divide-stone-100">
                ${list.length === 0 ? '<tr><td colspan="9" class="py-4 text-center text-stone-400">Belum ada pengiriman ke cafe</td></tr>' : list.map(c => `
                  <tr class="hover:bg-stone-50">
                    <td class="py-2.5 px-3 font-mono font-bold text-stone-800">${c.transfer_no}</td>
                    <td class="py-2.5 px-3 whitespace-nowrap">${formatDateTime(c.tanggal)}</td>
                    <td class="py-2.5 px-3 font-bold text-stone-900">${c.nama_kopi}</td>
                    <td class="py-2.5 px-3 font-extrabold text-orange-700">${formatKg(c.berat_gram)}</td>
                    <td class="py-2.5 px-3"><span class="px-2 py-0.5 rounded bg-orange-100 text-orange-800 font-semibold">${c.tujuan_bar}</span></td>
                    <td class="py-2.5 px-3">${c.barista_penerima || '-'}</td>
                    <td class="py-2.5 px-3 font-bold text-stone-800">${formatRp(c.total_nilai_modal)}</td>
                    <td class="py-2.5 px-3 text-stone-500">${c.catatan || '-'}</td>
                    <td class="py-2.5 px-3 text-center">
                      <button onclick="deleteRecord('cafe_transfer', ${c.id}, 'Transfer ${c.transfer_no}')" class="px-2 py-1 rounded bg-red-50 hover:bg-red-600 text-red-600 hover:text-white transition" title="Hapus Pengiriman Cafe">
                        <i class="fa-solid fa-trash"></i>
                      </button>
                    </td>
                  </tr>
                `).join('')}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    `;
  },

  renderPacking(products, packingLogs) {
    const list = products || [];
    const logs = packingLogs || [];

    return `
      <div class="space-y-6">
        <div class="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h2 class="text-xl font-bold text-stone-900 flex items-center gap-2">
              <i class="fa-solid fa-boxes-stacked text-indigo-600"></i> Area Packing & Resep Blending (BOM)
            </h2>
            <p class="text-xs text-stone-500">Kemas produk siap jual, potong stok biji matang curah otomatis sesuai takaran resep</p>
          </div>
          <div class="flex items-center gap-2">
            ${window.state.user?.role === 'admin' ? `
              <button onclick="openModal('modal-new-product')" class="bg-stone-800 hover:bg-stone-700 text-white font-semibold text-xs sm:text-sm px-3.5 py-2.5 rounded-lg shadow flex items-center gap-1.5">
                <i class="fa-solid fa-plus"></i> + Resep Baru
              </button>
            ` : ''}
            <button onclick="openModal('modal-packing')" class="bg-indigo-600 hover:bg-indigo-500 text-white font-semibold text-xs sm:text-sm px-4 py-2.5 rounded-lg shadow flex items-center gap-2">
              <i class="fa-solid fa-box-open"></i> Kemas Produk (Packing)
            </button>
          </div>
        </div>

        <!-- Daftar Katalog Produk & Resep -->
        <div class="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          ${list.map(p => `
            <div class="card-roastery p-5 border-t-4 border-t-indigo-600 flex flex-col justify-between">
              <div>
                <div class="flex justify-between items-start">
                  <div>
                    <span class="px-2 py-0.5 rounded text-[10px] font-mono font-bold bg-indigo-100 text-indigo-800 border border-indigo-200">
                      SKU: ${p.sku_pos}
                    </span>
                    <h3 class="text-base font-bold text-stone-900 mt-1">${p.nama_produk}</h3>
                    <p class="text-xs text-stone-500">Netto: ${p.berat_kemasan_gram} gr / kemasan</p>
                  </div>
                  <div class="text-right">
                    <div class="text-2xl font-black text-indigo-700">${p.stok_pcs} <span class="text-xs font-semibold text-stone-500">Pcs</span></div>
                    <span class="text-[10px] px-2 py-0.5 rounded-full font-bold ${p.stok_pcs > 5 ? 'bg-emerald-100 text-emerald-800' : 'bg-red-100 text-red-800'}">
                      ${p.stok_pcs > 5 ? 'Stok Cukup' : 'Stok Menipis'}
                    </span>
                  </div>
                </div>

                <!-- Resep Komposisi Curah -->
                <div class="mt-3 p-2.5 bg-stone-50 border rounded-lg text-xs space-y-1">
                  <span class="font-bold text-[10px] text-stone-500 uppercase tracking-wider block">Resep Tiap Bungkus:</span>
                  ${p.recipes && p.recipes.length > 0 ? p.recipes.map(r => `
                    <div class="flex justify-between text-stone-700">
                      <span>• ${r.nama_kopi} (${r.persen_blend}%):</span>
                      <span class="font-bold">${r.takaran_gram} gr</span>
                    </div>
                  `).join('') : '<p class="text-stone-400 italic">Belum ada resep</p>'}
                </div>
              </div>

              <div class="mt-4 pt-3 border-t flex items-center justify-between gap-2 text-xs">
                <div>
                  <span class="text-stone-500">Harga Jual POS:</span>
                  <p class="font-bold text-stone-900">${formatRp(p.harga_jual)}</p>
                </div>
                <div>
                  <span class="text-stone-500">Estimasi HPP:</span>
                  <p class="font-bold text-emerald-700">${formatRp(p.hpp_per_pcs)}</p>
                </div>
                ${window.state.user?.role === 'admin' ? `
                  <button onclick="deleteRecord('product', ${p.id}, 'Produk ${p.sku_pos}')" class="px-2.5 py-1.5 rounded-lg bg-red-50 hover:bg-red-600 text-red-600 hover:text-white transition" title="Hapus Produk & Resep">
                    <i class="fa-solid fa-trash"></i>
                  </button>
                ` : ''}
              </div>
            </div>
          `).join('')}
        </div>

        <!-- Riwayat Packing -->
        <div class="card-roastery p-5">
          <h3 class="text-sm font-bold text-stone-800 mb-3 flex items-center gap-2">
            <i class="fa-solid fa-clock-rotate-left text-stone-500"></i> Riwayat Produksi Kemasan & Blending
          </h3>
          <div class="overflow-x-auto">
            <table class="w-full text-left text-xs text-stone-700">
              <thead class="bg-stone-100 uppercase text-[11px] text-stone-500 border-b">
                <tr>
                  <th class="py-2.5 px-3">No. Batch</th>
                  <th class="py-2.5 px-3">Tanggal</th>
                  <th class="py-2.5 px-3">Produk Kemasan</th>
                  <th class="py-2.5 px-3">Jumlah Jadi</th>
                  <th class="py-2.5 px-3">Curah Terpakai</th>
                  <th class="py-2.5 px-3">Operator</th>
                  <th class="py-2.5 px-3">Catatan</th>
                  <th class="py-2.5 px-3 text-center">Aksi</th>
                </tr>
              </thead>
              <tbody class="divide-y divide-stone-100">
                ${logs.length === 0 ? '<tr><td colspan="8" class="py-4 text-center text-stone-400">Belum ada riwayat kemas</td></tr>' : logs.map(pk => `
                  <tr class="hover:bg-stone-50">
                    <td class="py-2.5 px-3 font-mono font-bold text-stone-800">${pk.batch_no}</td>
                    <td class="py-2.5 px-3 whitespace-nowrap">${formatDateTime(pk.tanggal)}</td>
                    <td class="py-2.5 px-3 font-bold text-stone-900">[${pk.sku_pos}] ${pk.nama_produk}</td>
                    <td class="py-2.5 px-3 font-extrabold text-indigo-700">+${pk.qty_pcs} pcs</td>
                    <td class="py-2.5 px-3 font-semibold text-stone-600">${formatKg(pk.total_gram_digunakan)}</td>
                    <td class="py-2.5 px-3">${pk.operator || '-'}</td>
                    <td class="py-2.5 px-3 text-stone-500">${pk.catatan || '-'}</td>
                    <td class="py-2.5 px-3 text-center">
                      <button onclick="deleteRecord('packing', ${pk.id}, 'Packing ${pk.batch_no}')" class="px-2 py-1 rounded bg-red-50 hover:bg-red-600 text-red-600 hover:text-white transition" title="Hapus Riwayat Packing">
                        <i class="fa-solid fa-trash"></i>
                      </button>
                    </td>
                  </tr>
                `).join('')}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    `;
  },

  renderDirectSales(directSales, products) {
    const list = directSales || [];
    const prods = products || [];

    const totalPcs = list.reduce((acc, s) => acc + (s.qty_pcs || 0), 0);
    const totalOmset = list.reduce((acc, s) => acc + (s.total_harga || 0), 0);
    const unpaidList = list.filter(s => s.metode_bayar === 'Piutang' && s.status_bayar === 'BELUM_LUNAS');
    const totalPiutangRp = unpaidList.reduce((acc, s) => acc + (s.total_harga || 0), 0);
    const todayStr = new Date().toISOString().slice(0, 10);

    return `
      <div class="space-y-6">
        <div class="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h2 class="text-xl font-bold text-stone-900 flex items-center gap-2">
              <i class="fa-solid fa-cart-shopping text-teal-600"></i> Penjualan Langsung & Piutang Roastery
            </h2>
            <p class="text-xs text-stone-500">Pencatatan transaksi tunai, transfer, QRIS, serta piutang pelanggan dengan jatuh tempo</p>
          </div>
          <button onclick="openModal('modal-direct-sale')" class="bg-teal-600 hover:bg-teal-500 text-white font-semibold text-xs sm:text-sm px-4 py-2.5 rounded-lg shadow flex items-center gap-2">
            <i class="fa-solid fa-plus-circle"></i> + Transaksi Jual Baru
          </button>
        </div>

        <div class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <div class="card-roastery p-4 border-l-4 border-l-teal-500">
            <p class="text-xs font-semibold uppercase text-stone-500">Total Kemasan Terjual</p>
            <h3 class="text-2xl font-black text-teal-700 mt-1">${totalPcs} <span class="text-xs font-normal text-stone-500">Pcs</span></h3>
            <p class="text-xs text-stone-500 mt-1">${list.length} transaksi penjualan</p>
          </div>
          <div class="card-roastery p-4 border-l-4 border-l-emerald-600">
            <p class="text-xs font-semibold uppercase text-stone-500">Total Omset Penjualan</p>
            <h3 class="text-2xl font-black text-stone-900 mt-1">${formatRp(totalOmset)}</h3>
            <p class="text-xs text-stone-500 mt-1">Pendapatan penjualan langsung</p>
          </div>
          <div class="card-roastery p-4 border-l-4 border-l-orange-500">
            <p class="text-xs font-semibold uppercase text-stone-500">Piutang Belum Lunas</p>
            <h3 class="text-2xl font-black text-orange-700 mt-1">${formatRp(totalPiutangRp)}</h3>
            <p class="text-xs text-stone-500 mt-1">${unpaidList.length} nota menunggu pelunasan</p>
          </div>
          <div class="card-roastery p-4 border-l-4 border-l-indigo-500">
            <p class="text-xs font-semibold uppercase text-stone-500">Sisa Kemasan Siap Jual</p>
            <h3 class="text-2xl font-black text-indigo-700 mt-1">
              ${prods.reduce((acc, p) => acc + (p.stok_pcs || 0), 0)} <span class="text-xs font-normal text-stone-500">Pcs</span>
            </h3>
            <p class="text-xs text-stone-500 mt-1">Stok etalase roastery</p>
          </div>
        </div>

        <div class="card-roastery p-5">
          <h3 class="text-sm font-bold text-stone-800 mb-3 flex items-center gap-2">
            <i class="fa-solid fa-receipt text-stone-500"></i> Riwayat Transaksi Penjualan Langsung
          </h3>
          <div class="overflow-x-auto">
            <table class="w-full text-left text-xs text-stone-700">
              <thead class="bg-stone-100 uppercase text-[11px] text-stone-500 border-b">
                <tr>
                  <th class="py-2.5 px-3">No. Nota</th>
                  <th class="py-2.5 px-3">Tanggal</th>
                  <th class="py-2.5 px-3">Customer</th>
                  <th class="py-2.5 px-3">Produk Kemasan</th>
                  <th class="py-2.5 px-3">Qty</th>
                  <th class="py-2.5 px-3">Total Bayar</th>
                  <th class="py-2.5 px-3">Metode &amp; Jatuh Tempo</th>
                  <th class="py-2.5 px-3">Status</th>
                  <th class="py-2.5 px-3 text-center">Aksi</th>
                </tr>
              </thead>
              <tbody class="divide-y divide-stone-100">
                ${list.length === 0 ? '<tr><td colspan="9" class="py-4 text-center text-stone-400">Belum ada transaksi penjualan</td></tr>' : list.map(s => {
                  const isUnpaid = s.metode_bayar === 'Piutang' && s.status_bayar === 'BELUM_LUNAS';
                  const isOverdue = isUnpaid && s.jatuh_tempo && s.jatuh_tempo < todayStr;
                  const statusBadge = isUnpaid
                    ? (isOverdue
                      ? '<span class="px-2 py-0.5 rounded-full text-[10px] font-bold bg-red-100 text-red-800 border border-red-300">Lewat Jatuh Tempo</span>'
                      : '<span class="px-2 py-0.5 rounded-full text-[10px] font-bold bg-orange-100 text-orange-800 border border-orange-300">Belum Lunas</span>')
                    : '<span class="px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-100 text-emerald-800">Lunas</span>';

                  return `
                    <tr class="hover:bg-stone-50">
                      <td class="py-2.5 px-3 font-mono font-bold text-stone-800">${s.invoice_no}</td>
                      <td class="py-2.5 px-3 whitespace-nowrap">${formatDateTime(s.tanggal)}</td>
                      <td class="py-2.5 px-3 font-semibold text-stone-900">${s.nama_customer}</td>
                      <td class="py-2.5 px-3 font-bold text-teal-800">${s.nama_produk}</td>
                      <td class="py-2.5 px-3 font-extrabold text-stone-800">${s.qty_pcs} pcs</td>
                      <td class="py-2.5 px-3 font-bold text-emerald-700">${formatRp(s.total_harga)}</td>
                      <td class="py-2.5 px-3">
                        <span class="px-2 py-0.5 rounded font-semibold ${s.metode_bayar === 'Piutang' ? 'bg-orange-100 text-orange-900' : 'bg-stone-100'}">${s.metode_bayar}</span>
                        ${s.jatuh_tempo ? `<div class="text-[10px] text-stone-500 mt-0.5">Tempo: <strong>${s.jatuh_tempo}</strong></div>` : ''}
                      </td>
                      <td class="py-2.5 px-3">${statusBadge}</td>
                      <td class="py-2.5 px-3 text-center whitespace-nowrap">
                        ${isUnpaid ? `
                          <button onclick="markSaleAsPaid(${s.id}, '${s.invoice_no}')" class="px-2 py-1 mr-1 rounded bg-emerald-600 hover:bg-emerald-500 text-white text-[10px] font-bold transition" title="Tandai Lunas">
                            Lunasi
                          </button>
                        ` : ''}
                        <button onclick="deleteRecord('direct_sale', ${s.id}, 'Nota ${s.invoice_no}')" class="px-2 py-1 rounded bg-red-50 hover:bg-red-600 text-red-600 hover:text-white transition" title="Hapus Transaksi">
                          <i class="fa-solid fa-trash"></i>
                        </button>
                      </td>
                    </tr>
                  `;
                }).join('')}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    `;
  },

  renderPos(salesLogs, unmapped) {
    const logs = salesLogs || [];
    const unmappedItems = unmapped || [];
    const webhookUrl = `${window.location.origin}/api/webhook/pos-sales`;

    return `
      <div class="space-y-6">
        <div class="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h2 class="text-xl font-bold text-stone-900 flex items-center gap-2">
              <i class="fa-solid fa-cash-register text-rose-600"></i> Integrasi Otomatis Data Penjualan POS
            </h2>
            <p class="text-xs text-stone-500">Membaca transaksi kasir POS secara otomatis dan memotong stok produk jadi real-time</p>
          </div>
          <button onclick="openModal('modal-pos-sim')" class="bg-rose-600 hover:bg-rose-500 text-white font-semibold text-xs sm:text-sm px-4 py-2.5 rounded-lg shadow flex items-center gap-2">
            <i class="fa-solid fa-play"></i> Buka Simulator Kasir POS
          </button>
        </div>

        <!-- Info Webhook POS Kasir -->
        <div class="card-roastery p-4 bg-stone-900 text-stone-100 flex flex-col md:flex-row items-start md:items-center justify-between gap-3">
          <div>
            <div class="text-xs font-bold text-amber-400 uppercase tracking-wide flex items-center gap-1.5">
              <i class="fa-solid fa-plug"></i> Webhook Endpoint URL untuk Kasir POS (Moka, Majoo, Pawoon, dll):
            </div>
            <div class="mt-1 font-mono text-xs bg-stone-950 p-2 rounded text-emerald-400 border border-stone-800 select-all">
              POST ${webhookUrl}
            </div>
            <p class="text-[11px] text-stone-400 mt-1">
              Kasir mengirim payload JSON berisi <code>sku</code> dan <code>quantity</code>, sistem otomatis mencocokkan kode SKU.
            </p>
          </div>
          <button onclick="navigator.clipboard.writeText('${webhookUrl}'); Swal.fire({title:'Disalin!', icon:'success', timer:1000, showConfirmButton:false})" class="text-xs px-3 py-1.5 bg-stone-700 hover:bg-stone-600 rounded font-semibold text-white whitespace-nowrap">
            <i class="fa-solid fa-copy mr-1"></i> Salin URL
          </button>
        </div>

        ${unmappedItems.length > 0 ? `
          <div class="p-4 bg-amber-50 border border-amber-300 rounded-xl space-y-2">
            <h4 class="text-xs font-bold text-amber-900 uppercase tracking-wider flex items-center gap-2">
              <i class="fa-solid fa-triangle-exclamation text-amber-600"></i> Peringatan SKU Kasir Belum Terdaftar (${unmappedItems.length} SKU)
            </h4>
            <div class="space-y-1.5">
              ${unmappedItems.map(u => `
                <div class="flex items-center justify-between bg-white p-2.5 rounded-lg border border-amber-200 text-xs">
                  <div>
                    <span class="font-mono font-bold text-amber-900">[SKU: ${u.sku_pos}]</span>
                    <span class="text-stone-700 ml-1 font-medium">${u.item_name}</span>
                    <span class="text-stone-400 text-[11px] ml-2">Terjual di kasir: ${u.total_qty} pcs</span>
                  </div>
                  <button onclick="openModal('modal-new-product')" class="px-2.5 py-1 bg-amber-600 hover:bg-amber-500 text-white rounded text-[11px] font-bold">
                    Daftarkan Resep &amp; SKU
                  </button>
                </div>
              `).join('')}
            </div>
          </div>
        ` : ''}

        <!-- Riwayat Transaksi POS -->
        <div class="card-roastery p-5">
          <h3 class="text-sm font-bold text-stone-800 mb-3 flex items-center gap-2">
            <i class="fa-solid fa-receipt text-stone-500"></i> Log Transaksi Terbaca dari POS
          </h3>
          <div class="overflow-x-auto">
            <table class="w-full text-left text-xs text-stone-700">
              <thead class="bg-stone-100 uppercase text-[11px] text-stone-500 border-b">
                <tr>
                  <th class="py-2.5 px-3">No. Struk / Order</th>
                  <th class="py-2.5 px-3">Waktu</th>
                  <th class="py-2.5 px-3">SKU Kasir</th>
                  <th class="py-2.5 px-3">Nama Item</th>
                  <th class="py-2.5 px-3">Qty</th>
                  <th class="py-2.5 px-3">Total Penjualan</th>
                  <th class="py-2.5 px-3">Sumber POS</th>
                  <th class="py-2.5 px-3">Status Stok</th>
                  <th class="py-2.5 px-3 text-center">Aksi</th>
                </tr>
              </thead>
              <tbody class="divide-y divide-stone-100">
                ${logs.length === 0 ? '<tr><td colspan="9" class="py-4 text-center text-stone-400">Belum ada transaksi POS</td></tr>' : logs.map(s => `
                  <tr class="hover:bg-stone-50">
                    <td class="py-2.5 px-3 font-mono font-bold text-stone-900">${s.order_id}</td>
                    <td class="py-2.5 px-3 whitespace-nowrap">${formatDateTime(s.tanggal)}</td>
                    <td class="py-2.5 px-3 font-mono font-bold">${s.sku_pos}</td>
                    <td class="py-2.5 px-3 font-medium">${s.item_name}</td>
                    <td class="py-2.5 px-3 font-bold text-rose-700">-${s.qty} pcs</td>
                    <td class="py-2.5 px-3 font-bold">${formatRp(s.total_harga)}</td>
                    <td class="py-2.5 px-3 text-stone-500">${s.source_pos}</td>
                    <td class="py-2.5 px-3">
                      <span class="px-2 py-0.5 rounded-full text-[10px] font-bold ${s.status === 'SUCCESS' ? 'bg-emerald-100 text-emerald-800 border border-emerald-300' : 'bg-amber-100 text-amber-800 border border-amber-300'}">
                        ${s.status === 'SUCCESS' ? '✅ Terpotong Otomatis' : '⚠️ SKU Belum Terdaftar'}
                      </span>
                    </td>
                    <td class="py-2.5 px-3 text-center">
                      <button onclick="deleteRecord('pos_log', ${s.id}, 'Log POS ${s.order_id}')" class="px-2 py-1 rounded bg-red-50 hover:bg-red-600 text-red-600 hover:text-white transition" title="Hapus Log POS">
                        <i class="fa-solid fa-trash"></i>
                      </button>
                    </td>
                  </tr>
                `).join('')}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    `;
  },

  renderMutations(mutations, activeFilter = '') {
    const list = mutations || [];

    return `
      <div class="space-y-6">
        <div class="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h2 class="text-xl font-bold text-stone-900 flex items-center gap-2">
              <i class="fa-solid fa-clock-rotate-left text-sky-600"></i> Kartu Stok & Audit Trail Mutasi
            </h2>
            <p class="text-xs text-stone-500">Pencatatan lengkap mutasi barang masuk, roasting keluar/masuk, packing, dan penjualan kasir POS</p>
          </div>
          <!-- Filter Buttons -->
          <div class="flex items-center gap-1.5 bg-stone-200 p-1 rounded-lg text-xs font-semibold">
            <button onclick="filterMutations('')" class="px-3 py-1.5 rounded-md ${activeFilter === '' ? 'bg-white shadow text-stone-900' : 'text-stone-600 hover:text-stone-900'}">Semua</button>
            <button onclick="filterMutations('RAW')" class="px-3 py-1.5 rounded-md ${activeFilter === 'RAW' ? 'bg-emerald-600 text-white shadow' : 'text-stone-600 hover:text-stone-900'}">Green Bean</button>
            <button onclick="filterMutations('ROASTED')" class="px-3 py-1.5 rounded-md ${activeFilter === 'ROASTED' ? 'bg-amber-600 text-white shadow' : 'text-stone-600 hover:text-stone-900'}">Roasted Curah</button>
            <button onclick="filterMutations('PRODUCT')" class="px-3 py-1.5 rounded-md ${activeFilter === 'PRODUCT' ? 'bg-indigo-600 text-white shadow' : 'text-stone-600 hover:text-stone-900'}">Kemasan Jadi</button>
          </div>
        </div>

        <div class="card-roastery p-5">
          <div class="overflow-x-auto">
            <table class="w-full text-left text-xs text-stone-700">
              <thead class="bg-stone-100 uppercase text-[11px] text-stone-500 border-b">
                <tr>
                  <th class="py-2.5 px-3">Waktu</th>
                  <th class="py-2.5 px-3">Tipe</th>
                  <th class="py-2.5 px-3">Nama Barang</th>
                  <th class="py-2.5 px-3">Aktivitas Mutasi</th>
                  <th class="py-2.5 px-3">Jumlah Perubahan</th>
                  <th class="py-2.5 px-3">Saldo Akhir</th>
                  <th class="py-2.5 px-3">Referensi</th>
                  <th class="py-2.5 px-3">Keterangan</th>
                  <th class="py-2.5 px-3 text-center">Aksi</th>
                </tr>
              </thead>
              <tbody class="divide-y divide-stone-100">
                ${list.length === 0 ? '<tr><td colspan="9" class="py-4 text-center text-stone-400">Belum ada mutasi stok</td></tr>' : list.map(m => {
                  const isPos = m.qty_perubahan > 0;
                  return `
                    <tr class="hover:bg-stone-50">
                      <td class="py-2.5 px-3 whitespace-nowrap">${formatDateTime(m.created_at)}</td>
                      <td class="py-2.5 px-3">
                        <span class="px-2 py-0.5 rounded text-[10px] font-bold ${
                          m.tipe_barang === 'RAW' ? 'bg-emerald-100 text-emerald-800' :
                          (m.tipe_barang === 'ROASTED' ? 'bg-amber-100 text-amber-800' : 'bg-indigo-100 text-indigo-800')
                        }">
                          ${m.tipe_barang}
                        </span>
                      </td>
                      <td class="py-2.5 px-3 font-bold text-stone-900">${m.nama_barang}</td>
                      <td class="py-2.5 px-3 font-semibold text-stone-600">${m.jenis_mutasi}</td>
                      <td class="py-2.5 px-3 font-bold ${isPos ? 'text-emerald-600' : 'text-rose-600'}">
                        ${isPos ? '+' : ''}${m.satuan === 'gram' ? formatKg(m.qty_perubahan) : `${m.qty_perubahan} pcs`}
                      </td>
                      <td class="py-2.5 px-3 font-extrabold text-stone-800">
                        ${m.satuan === 'gram' ? formatKg(m.saldo_akhir) : `${m.saldo_akhir} pcs`}
                      </td>
                      <td class="py-2.5 px-3 font-mono text-stone-500">${m.referensi_id || '-'}</td>
                      <td class="py-2.5 px-3 text-stone-500">${m.keterangan || '-'}</td>
                      <td class="py-2.5 px-3 text-center">
                        <button onclick="deleteRecord('mutation', ${m.id}, 'Mutasi #${m.id}')" class="px-2 py-1 rounded bg-red-50 hover:bg-red-600 text-red-600 hover:text-white transition" title="Hapus Catatan Mutasi">
                          <i class="fa-solid fa-trash"></i>
                        </button>
                      </td>
                    </tr>
                  `;
                }).join('')}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    `;
  }
};
