// Modal Controllers & Forms
function closeModal() {
  document.getElementById('modal-container').innerHTML = '';
}

const ADMIN_MODALS = ['modal-raw-purchase', 'modal-pos-sim', 'modal-new-product', 'modal-stock-alert', 'modal-alert-settings', 'modal-users'];

function openModal(id, ctx = null) {
  if (ADMIN_MODALS.includes(id) && window.state.user?.role !== 'admin') {
    Swal.fire({ icon: 'warning', title: 'Akses Dibatasi', text: 'Fitur ini hanya dapat diakses oleh Admin.' });
    return;
  }

  const container = document.getElementById('modal-container');
  if (id === 'modal-raw-purchase') {
    container.innerHTML = getRawPurchaseModalHtml();
  } else if (id === 'modal-roasting') {
    container.innerHTML = getRoastingModalHtml();
    initRoastingModalSelects();
  } else if (id === 'modal-cafe-transfer') {
    container.innerHTML = getCafeTransferModalHtml();
    calcCafeTransferPreview();
  } else if (id === 'modal-packing') {
    container.innerHTML = getPackingModalHtml();
    initPackingModalSelects();
  } else if (id === 'modal-direct-sale') {
    container.innerHTML = getDirectSaleModalHtml();
    initDirectSaleSelects();
  } else if (id === 'modal-pos-sim') {
    container.innerHTML = getPosSimModalHtml();
  } else if (id === 'modal-new-product') {
    container.innerHTML = getNewProductModalHtml();
    initNewProductBeanSelects();
  } else if (id === 'modal-stock-alert') {
    container.innerHTML = getStockAlertModalHtml();
  } else if (id === 'modal-alert-settings') {
    container.innerHTML = getAlertSettingsModalHtml();
  } else if (id === 'modal-users') {
    container.innerHTML = getUsersModalHtml();
    loadUsersIntoModal();
  } else if (id === 'modal-change-password') {
    container.innerHTML = getChangePasswordModalHtml();
  }
}

// 1. Modal Green Bean Masuk
function getRawPurchaseModalHtml() {
  const dateStr = new Date().toISOString().slice(0, 10);
  return `
    <div class="modal-backdrop" onclick="if(event.target === this) closeModal()">
      <div class="modal-box p-6">
        <div class="flex justify-between items-center mb-4 pb-2 border-b">
          <h3 class="text-lg font-bold text-stone-900 flex items-center gap-2">
            <i class="fa-solid fa-leaf text-emerald-600"></i> Input Green Bean Masuk
          </h3>
          <button onclick="closeModal()" class="text-stone-400 hover:text-stone-600 text-xl font-bold">&times;</button>
        </div>
        <form onsubmit="submitRawPurchase(event)" class="space-y-4 text-sm">
          <div>
            <label class="block font-medium mb-1">Pilih Jenis Green Bean</label>
            <select id="buy-bean-select" onchange="toggleNewBeanName(this.value)" class="w-full border rounded-lg p-2.5 bg-stone-50">
              <option value="NEW">+ Buat Biji Mentah Baru...</option>
              ${window.state.rawBeans.map(b => `<option value="${b.id}">${b.nama_kopi} (Stok: ${(b.stok_gram/1000).toFixed(1)} Kg)</option>`).join('')}
            </select>
          </div>
          <div id="new-bean-fields" class="space-y-3">
            <div>
              <label class="block font-medium mb-1">Nama Kopi <span class="text-red-500">*</span></label>
              <input type="text" id="buy-name" placeholder="misal: Arabika Bajawa Flores" class="w-full border rounded-lg p-2.5">
            </div>
            <div class="grid grid-cols-2 gap-3">
              <div>
                <label class="block font-medium mb-1">Spesies / Jenis</label>
                <select id="buy-jenis" class="w-full border rounded-lg p-2.5 bg-stone-50">
                  <option value="Arabika">Arabika</option>
                  <option value="Robusta">Robusta</option>
                  <option value="Liberika">Liberika</option>
                </select>
              </div>
              <div>
                <label class="block font-medium mb-1">Origin / Asal Daerah</label>
                <input type="text" id="buy-origin" placeholder="misal: Bajawa, NTT" class="w-full border rounded-lg p-2.5">
              </div>
            </div>
          </div>
          <div class="grid grid-cols-2 gap-3">
            <div>
              <label class="block font-medium mb-1">Berat Masuk <span class="text-red-500">*</span></label>
              <div class="flex">
                <input type="number" step="any" id="buy-weight" placeholder="10" oninput="calcBuyHpp()" required class="w-full border-y border-l rounded-l-lg p-2.5">
                <select id="buy-unit" onchange="calcBuyHpp()" class="border bg-stone-100 rounded-r-lg px-2 text-xs font-semibold">
                  <option value="kg">Kg</option>
                  <option value="gr">Gram</option>
                </select>
              </div>
            </div>
            <div>
              <label class="block font-medium mb-1">Total Harga Beli (Rp) <span class="text-red-500">*</span></label>
              <input type="number" id="buy-price" placeholder="1100000" oninput="calcBuyHpp()" required class="w-full border rounded-lg p-2.5">
            </div>
          </div>
          <!-- Preview HPP -->
          <div class="p-3 bg-emerald-50 border border-emerald-200 rounded-lg text-emerald-800 text-xs flex justify-between items-center">
            <span>Estimasi HPP Beli:</span>
            <span class="font-bold text-sm" id="buy-hpp-preview">Rp 0 / kg (Rp 0 / gr)</span>
          </div>
          <div class="grid grid-cols-2 gap-3">
            <div>
              <label class="block font-medium mb-1">Tanggal Masuk</label>
              <input type="date" id="buy-date" value="${dateStr}" class="w-full border rounded-lg p-2">
            </div>
            <div>
              <label class="block font-medium mb-1">Nama Supplier / Petani</label>
              <input type="text" id="buy-supplier" placeholder="Koperasi / Petani" class="w-full border rounded-lg p-2">
            </div>
          </div>
          <div>
            <label class="block font-medium mb-1">Catatan Tambahan</label>
            <input type="text" id="buy-notes" placeholder="Grade, proses pasca-panen (Full Wash, Natural, Honey)" class="w-full border rounded-lg p-2">
          </div>
          <div class="pt-3 flex justify-end gap-2">
            <button type="button" onclick="closeModal()" class="px-4 py-2 border rounded-lg hover:bg-stone-100 text-stone-600">Batal</button>
            <button type="submit" class="px-5 py-2 bg-emerald-600 hover:bg-emerald-500 text-white font-semibold rounded-lg shadow">Simpan Biji Masuk</button>
          </div>
        </form>
      </div>
    </div>
  `;
}


// 2. Modal Catat Roasting & Susut
function getRoastingModalHtml() {
  const dateStr = new Date().toISOString().slice(0, 10);
  return `
    <div class="modal-backdrop" onclick="if(event.target === this) closeModal()">
      <div class="modal-box p-6">
        <div class="flex justify-between items-center mb-4 pb-2 border-b">
          <h3 class="text-lg font-bold text-stone-900 flex items-center gap-2">
            <i class="fa-solid fa-fire text-amber-600"></i> Catat Batch Roasting & Susut
          </h3>
          <button onclick="closeModal()" class="text-stone-400 hover:text-stone-600 text-xl font-bold">&times;</button>
        </div>
        <form onsubmit="submitRoasting(event)" class="space-y-4 text-sm">
          <div>
            <label class="block font-medium mb-1">Pilih Green Bean (Biji Mentah) <span class="text-red-500">*</span></label>
            <select id="roast-raw-select" required onchange="handleRawSelectChange(this.value)" class="w-full border rounded-lg p-2.5 bg-stone-50">
              <option value="">-- Pilih Green Bean --</option>
              ${window.state.rawBeans.map(b => `<option value="${b.id}" data-stok="${b.stok_gram}">${b.nama_kopi} (${b.jenis}) - Sisa Stok: ${(b.stok_gram/1000).toFixed(2)} Kg</option>`).join('')}
            </select>
          </div>

          <div class="grid grid-cols-2 gap-3">
            <div>
              <label class="block font-medium mb-1">Berat Mentah (Batch Size) <span class="text-red-500">*</span></label>
              <div class="flex">
                <input type="number" step="any" id="roast-raw-weight" placeholder="5000" oninput="calcRoastShrinkage()" required class="w-full border-y border-l rounded-l-lg p-2.5">
                <select id="roast-raw-unit" onchange="calcRoastShrinkage()" class="border bg-stone-100 rounded-r-lg px-2 text-xs font-semibold">
                  <option value="gr">Gram</option>
                  <option value="kg">Kg</option>
                </select>
              </div>
            </div>
            <div>
              <label class="block font-medium mb-1">Berat Matang (Hasil Sangrai) <span class="text-red-500">*</span></label>
              <div class="flex">
                <input type="number" step="any" id="roast-roasted-weight" placeholder="4250" oninput="calcRoastShrinkage()" required class="w-full border-y border-l rounded-l-lg p-2.5">
                <select id="roast-roasted-unit" onchange="calcRoastShrinkage()" class="border bg-stone-100 rounded-r-lg px-2 text-xs font-semibold">
                  <option value="gr">Gram</option>
                  <option value="kg">Kg</option>
                </select>
              </div>
            </div>
          </div>

          <!-- Kalkulator Susut Realtime -->
          <div id="roast-calc-box" class="p-4 bg-amber-50 border border-amber-200 rounded-xl space-y-2">
            <div class="flex justify-between items-center">
              <span class="text-xs text-stone-600 font-medium">Penyusutan (Shrinkage):</span>
              <span id="roast-shrinkage-percent" class="text-base font-bold text-amber-800">0.00%</span>
            </div>
            <div class="flex justify-between items-center text-xs">
              <span class="text-stone-500">Berat Susut Terbuang:</span>
              <span id="roast-shrinkage-gram" class="font-semibold text-stone-700">0 gram</span>
            </div>
            <div class="pt-2 border-t border-amber-200 flex justify-between items-center">
              <span class="text-xs text-stone-600">Status Sangrai:</span>
              <span id="roast-status-badge" class="px-2.5 py-0.5 rounded-full text-xs font-bold bg-stone-200 text-stone-700">Masukkan Angka</span>
            </div>
          </div>

          <div class="grid grid-cols-2 gap-3">
            <div>
              <label class="block font-medium mb-1">Target Biji Matang Curah</label>
              <select id="roast-target-roasted" class="w-full border rounded-lg p-2.5 bg-stone-50">
                <option value="">Otomatis (Sesuai Green Bean)</option>
                ${window.state.roastedBeans.map(b => `<option value="${b.id}">${b.nama_kopi} (Stok: ${(b.stok_gram/1000).toFixed(1)} Kg)</option>`).join('')}
              </select>
            </div>
            <div>
              <label class="block font-medium mb-1">Tingkat Roasting (Profile)</label>
              <select id="roast-level" class="w-full border rounded-lg p-2.5 bg-stone-50">
                <option value="Medium">Medium Roast</option>
                <option value="Medium-Dark" selected>Medium-Dark Roast</option>
                <option value="Dark">Dark Roast</option>
                <option value="Light">Light Roast</option>
              </select>
            </div>
          </div>

          <div class="grid grid-cols-2 gap-3">
            <div>
              <label class="block font-medium mb-1">Operator Roaster</label>
              <input type="text" id="roast-operator" placeholder="Nama Roaster" value="Roaster Roastery" class="w-full border rounded-lg p-2">
            </div>
            <div>
              <label class="block font-medium mb-1">Tanggal Roasting</label>
              <input type="date" id="roast-date" value="${dateStr}" class="w-full border rounded-lg p-2">
            </div>
          </div>

          <div>
            <label class="block font-medium mb-1">Catatan Roasting</label>
            <input type="text" id="roast-notes" placeholder="Agtron / cupping note / airflow" class="w-full border rounded-lg p-2">
          </div>

          <div class="pt-3 flex justify-end gap-2">
            <button type="button" onclick="closeModal()" class="px-4 py-2 border rounded-lg hover:bg-stone-100 text-stone-600">Batal</button>
            <button type="submit" class="px-5 py-2 bg-amber-600 hover:bg-amber-500 text-white font-semibold rounded-lg shadow">Simpan Hasil Roasting</button>
          </div>
        </form>
      </div>
    </div>
  `;
}

// 3. Modal Kemas Produk (Packing & Blending)
function getPackingModalHtml() {
  const dateStr = new Date().toISOString().slice(0, 10);
  return `
    <div class="modal-backdrop" onclick="if(event.target === this) closeModal()">
      <div class="modal-box p-6">
        <div class="flex justify-between items-center mb-4 pb-2 border-b">
          <h3 class="text-lg font-bold text-stone-900 flex items-center gap-2">
            <i class="fa-solid fa-box-open text-indigo-600"></i> Kemas Produk (Packing & Blending)
          </h3>
          <button onclick="closeModal()" class="text-stone-400 hover:text-stone-600 text-xl font-bold">&times;</button>
        </div>
        <form onsubmit="submitPacking(event)" class="space-y-4 text-sm">
          <div>
            <label class="block font-medium mb-1">Pilih Produk Kemasan <span class="text-red-500">*</span></label>
            <select id="pack-product-select" required onchange="handleProductSelectChange(this.value)" class="w-full border rounded-lg p-2.5 bg-stone-50">
              <option value="">-- Pilih Produk Kemasan Siap Jual --</option>
              ${window.state.products.map(p => `
                <option value="${p.id}">
                  [SKU: ${p.sku_pos}] ${p.nama_produk} (${p.berat_kemasan_gram} gr) - Stok: ${p.stok_pcs} pcs
                </option>
              `).join('')}
            </select>
          </div>

          <div>
            <label class="block font-medium mb-1">Jumlah Kemasan yang Dibuat (Pcs) <span class="text-red-500">*</span></label>
            <input type="number" id="pack-qty" min="1" value="10" placeholder="misal: 10" oninput="calcPackingRequirements()" required class="w-full border rounded-lg p-2.5 text-base font-semibold">
          </div>

          <!-- Kalkulator Kebutuhan Biji Curah Realtime -->
          <div id="pack-calc-box" class="p-4 bg-indigo-50 border border-indigo-200 rounded-xl space-y-2">
            <h4 class="text-xs font-bold text-indigo-900 uppercase tracking-wide flex items-center gap-1.5">
              <i class="fa-solid fa-list-check"></i> Kebutuhan Biji Matang Curah (BOM / Resep):
            </h4>
            <div id="pack-recipe-details" class="space-y-1.5 text-xs">
              <p class="text-stone-500 italic">Pilih produk kemasan di atas untuk melihat rincian pemotongan curah.</p>
            </div>
          </div>

          <div class="grid grid-cols-2 gap-3">
            <div>
              <label class="block font-medium mb-1">Operator Packing</label>
              <input type="text" id="pack-operator" placeholder="Nama Operator" value="Tim Packing" class="w-full border rounded-lg p-2">
            </div>
            <div>
              <label class="block font-medium mb-1">Tanggal Packing</label>
              <input type="date" id="pack-date" value="${dateStr}" class="w-full border rounded-lg p-2">
            </div>
          </div>

          <div>
            <label class="block font-medium mb-1">Catatan Tambahan</label>
            <input type="text" id="pack-notes" placeholder="No Batch Kemasan / Kadaluarsa" class="w-full border rounded-lg p-2">
          </div>

          <div class="pt-3 flex justify-end gap-2">
            <button type="button" onclick="closeModal()" class="px-4 py-2 border rounded-lg hover:bg-stone-100 text-stone-600">Batal</button>
            <button type="submit" id="btn-submit-packing" class="px-5 py-2 bg-indigo-600 hover:bg-indigo-500 text-white font-semibold rounded-lg shadow">Eksekusi Kemas & Potong Stok</button>
          </div>
        </form>
      </div>
    </div>
  `;
}



// 4. Modal POS Simulator
function getPosSimModalHtml() {
  return `
    <div class="modal-backdrop" onclick="if(event.target === this) closeModal()">
      <div class="modal-box p-6 max-w-xl">
        <div class="flex justify-between items-center mb-4 pb-2 border-b">
          <h3 class="text-lg font-bold text-stone-900 flex items-center gap-2">
            <i class="fa-solid fa-cash-register text-rose-600"></i> Simulator Transaksi Kasir POS
          </h3>
          <button onclick="closeModal()" class="text-stone-400 hover:text-stone-600 text-xl font-bold">&times;</button>
        </div>
        <p class="text-xs text-stone-500 mb-4">
          Gunakan simulator ini untuk menguji apakah sistem roastery Anda otomatis membaca dan memotong stok saat ada transaksi di kasir POS (Moka, Majoo, Pawoon, dll).
        </p>

        <!-- Tombol Preset Cepat -->
        <div class="mb-5 space-y-2">
          <label class="block text-xs font-bold text-stone-700 uppercase tracking-wider">Pilih Skenario Penjualan Cepat:</label>
          <div class="grid grid-cols-1 sm:grid-cols-2 gap-2">
            <button onclick="setPosSimPreset('blend1kg')" class="p-2.5 text-left border rounded-lg hover:border-rose-400 hover:bg-rose-50/50 transition">
              <div class="font-bold text-xs text-rose-800">🛒 Jual 2x House Blend 1 Kg</div>
              <div class="text-[11px] text-stone-500">SKU: HB-1000 • Qty: 2 pcs</div>
            </button>
            <button onclick="setPosSimPreset('arabica200g')" class="p-2.5 text-left border rounded-lg hover:border-rose-400 hover:bg-rose-50/50 transition">
              <div class="font-bold text-xs text-rose-800">🛒 Jual 3x Single Origin 200g</div>
              <div class="text-[11px] text-stone-500">SKU: AR-200 • Qty: 3 pcs</div>
            </button>
            <button onclick="setPosSimPreset('mixed')" class="p-2.5 text-left border rounded-lg hover:border-rose-400 hover:bg-rose-50/50 transition">
              <div class="font-bold text-xs text-rose-800">🛒 Multi-Item (1 Blend + 2 SO)</div>
              <div class="text-[11px] text-stone-500">1x HB-1000 & 2x AR-200</div>
            </button>
            <button onclick="setPosSimPreset('unknown')" class="p-2.5 text-left border rounded-lg hover:border-amber-400 hover:bg-amber-50/50 transition">
              <div class="font-bold text-xs text-amber-800">⚠️ Uji SKU Belum Terdaftar</div>
              <div class="text-[11px] text-stone-500">Tes peringatan Unmapped SKU</div>
            </button>
          </div>
        </div>

        <form onsubmit="submitPosSimPayload(event)" class="space-y-4 text-sm">
          <div>
            <label class="block font-medium mb-1 flex justify-between">
              <span>Payload Data JSON Kasir (Webhook Format):</span>
              <span class="text-xs text-stone-400">Dapat diedit manual</span>
            </label>
            <textarea id="pos-sim-payload" rows="7" class="w-full font-mono text-xs border rounded-lg p-2.5 bg-stone-900 text-emerald-400 focus:outline-none"></textarea>
          </div>
          <div class="pt-2 flex justify-end gap-2">
            <button type="button" onclick="closeModal()" class="px-4 py-2 border rounded-lg hover:bg-stone-100 text-stone-600">Tutup</button>
            <button type="submit" class="px-5 py-2 bg-rose-600 hover:bg-rose-500 text-white font-semibold rounded-lg shadow flex items-center gap-2">
              <i class="fa-solid fa-paper-plane"></i> Kirim Transaksi Kasir
            </button>
          </div>
        </form>
      </div>
    </div>
  `;
}


// 5. Modal Tambah Produk Baru & Resep Blending (BOM)
function getNewProductModalHtml() {
  return `
    <div class="modal-backdrop" onclick="if(event.target === this) closeModal()">
      <div class="modal-box p-6 max-w-xl">
        <div class="flex justify-between items-center mb-4 pb-2 border-b">
          <h3 class="text-lg font-bold text-stone-900 flex items-center gap-2">
            <i class="fa-solid fa-plus-circle text-amber-600"></i> Buat Produk Baru & Resep Blending
          </h3>
          <button onclick="closeModal()" class="text-stone-400 hover:text-stone-600 text-xl font-bold">&times;</button>
        </div>
        <form onsubmit="submitNewProduct(event)" class="space-y-4 text-sm">
          <div class="grid grid-cols-2 gap-3">
            <div>
              <label class="block font-medium mb-1">Kode SKU POS <span class="text-red-500">*</span></label>
              <input type="text" id="prod-sku" placeholder="misal: HB-1000 atau AR-200" required class="w-full border rounded-lg p-2.5 font-mono uppercase">
              <span class="text-[11px] text-stone-400">Harus sama persis dengan SKU di POS kasir</span>
            </div>
            <div>
              <label class="block font-medium mb-1">Nama Produk Kemasan <span class="text-red-500">*</span></label>
              <input type="text" id="prod-name" placeholder="misal: House Blend 1 Kg" required class="w-full border rounded-lg p-2.5">
            </div>
          </div>

          <div class="grid grid-cols-3 gap-3">
            <div>
              <label class="block font-medium mb-1">Kategori</label>
              <select id="prod-cat" class="w-full border rounded-lg p-2.5 bg-stone-50">
                <option value="Blend Kemasan">Blend Kemasan</option>
                <option value="Single Origin Kemasan">Single Origin Kemasan</option>
                <option value="Drip Bag / Sachet">Drip Bag / Sachet</option>
              </select>
            </div>
            <div>
              <label class="block font-medium mb-1">Netto (Gram) <span class="text-red-500">*</span></label>
              <input type="number" id="prod-weight" placeholder="1000" value="1000" required class="w-full border rounded-lg p-2.5">
            </div>
            <div>
              <label class="block font-medium mb-1">Harga Jual POS (Rp)</label>
              <input type="number" id="prod-price" placeholder="165000" required class="w-full border rounded-lg p-2.5">
            </div>
          </div>

          <div>
            <label class="block font-medium mb-1">Biaya Kemasan & Label per Pcs (Rp)</label>
            <input type="number" id="prod-pack-cost" placeholder="5000" value="5000" class="w-full border rounded-lg p-2.5">
          </div>

          <!-- Bagian Resep Blending -->
          <div class="p-3 bg-stone-50 border rounded-xl space-y-3">
            <div class="flex justify-between items-center">
              <label class="text-xs font-bold text-stone-700 uppercase tracking-wider">Komposisi Biji Matang Curah (Resep):</label>
              <button type="button" onclick="addRecipeRow()" class="text-xs text-amber-700 font-semibold hover:underline flex items-center gap-1">
                <i class="fa-solid fa-plus"></i> Tambah Biji Lain
              </button>
            </div>
            <div id="recipe-rows-container" class="space-y-2">
              <!-- Dinamis diisi -->
            </div>
          </div>

          <div class="pt-3 flex justify-end gap-2">
            <button type="button" onclick="closeModal()" class="px-4 py-2 border rounded-lg hover:bg-stone-100 text-stone-600">Batal</button>
            <button type="submit" class="px-5 py-2 bg-amber-600 hover:bg-amber-500 text-white font-semibold rounded-lg shadow">Simpan Produk & Resep</button>
          </div>
        </form>
      </div>
    </div>
  `;
}


// ==================== CALCULATION & INTERACTIVE HANDLERS ====================

function toggleNewBeanName(val) {
  const fields = document.getElementById('new-bean-fields');
  if (fields) {
    fields.style.display = val === 'NEW' ? 'block' : 'none';
  }
}

function calcBuyHpp() {
  const w = parseFloat(document.getElementById('buy-weight')?.value) || 0;
  const unit = document.getElementById('buy-unit')?.value || 'kg';
  const price = parseFloat(document.getElementById('buy-price')?.value) || 0;
  const gram = unit === 'kg' ? w * 1000 : w;

  const preview = document.getElementById('buy-hpp-preview');
  if (!preview) return;

  if (gram > 0 && price > 0) {
    const hppKg = (price / gram) * 1000;
    const hppGr = price / gram;
    preview.innerText = `${formatRp(hppKg)} / kg (${formatRp(hppGr)} / gr)`;
  } else {
    preview.innerText = 'Rp 0 / kg (Rp 0 / gr)';
  }
}

function initRoastingModalSelects() {
  calcRoastShrinkage();
}

function handleRawSelectChange(id) {
  calcRoastShrinkage();
}

function calcRoastShrinkage() {
  const rawW = parseFloat(document.getElementById('roast-raw-weight')?.value) || 0;
  const rawUnit = document.getElementById('roast-raw-unit')?.value || 'gr';
  const roastedW = parseFloat(document.getElementById('roast-roasted-weight')?.value) || 0;
  const roastedUnit = document.getElementById('roast-roasted-unit')?.value || 'gr';

  const rawGr = rawUnit === 'kg' ? rawW * 1000 : rawW;
  const roastedGr = roastedUnit === 'kg' ? roastedW * 1000 : roastedW;

  const pctEl = document.getElementById('roast-shrinkage-percent');
  const gramEl = document.getElementById('roast-shrinkage-gram');
  const badgeEl = document.getElementById('roast-status-badge');
  if (!pctEl || !gramEl || !badgeEl) return;

  if (rawGr > 0 && roastedGr > 0 && roastedGr < rawGr) {
    const susutGr = rawGr - roastedGr;
    const pct = (susutGr / rawGr) * 100;
    pctEl.innerText = `${pct.toFixed(2)}%`;
    gramEl.innerText = `${susutGr.toLocaleString('id-ID')} gram (${(susutGr / 1000).toFixed(2)} Kg)`;

    if (pct >= 13 && pct <= 18) {
      badgeEl.className = 'px-2.5 py-0.5 rounded-full text-xs font-bold badge-shrinkage-normal';
      badgeEl.innerText = 'Susut Normal (Ideal 13% - 18%)';
    } else if (pct < 13) {
      badgeEl.className = 'px-2.5 py-0.5 rounded-full text-xs font-bold badge-shrinkage-low';
      badgeEl.innerText = 'Susut Rendah (< 13% Kurang Matang)';
    } else {
      badgeEl.className = 'px-2.5 py-0.5 rounded-full text-xs font-bold badge-shrinkage-high';
      badgeEl.innerText = 'Susut Tinggi (> 18% Terlalu Dark/Kering)';
    }
  } else if (rawGr > 0 && roastedGr >= rawGr) {
    pctEl.innerText = '0.00%';
    gramEl.innerText = '0 gram';
    badgeEl.className = 'px-2.5 py-0.5 rounded-full text-xs font-bold badge-shrinkage-high';
    badgeEl.innerText = 'Error: Berat Matang melebihi Biji Mentah';
  } else {
    pctEl.innerText = '0.00%';
    gramEl.innerText = '0 gram';
    badgeEl.className = 'px-2.5 py-0.5 rounded-full text-xs font-bold bg-stone-200 text-stone-700';
    badgeEl.innerText = 'Masukkan Berat';
  }
}

function initPackingModalSelects() {
  const sel = document.getElementById('pack-product-select');
  if (sel && sel.options.length > 1) {
    sel.selectedIndex = 1;
    handleProductSelectChange(sel.value);
  }
}

function handleProductSelectChange(productId) {
  calcPackingRequirements();
}

function calcPackingRequirements() {
  const prodId = parseInt(document.getElementById('pack-product-select')?.value);
  const qty = parseInt(document.getElementById('pack-qty')?.value) || 0;
  const container = document.getElementById('pack-recipe-details');
  const submitBtn = document.getElementById('btn-submit-packing');
  if (!container) return;

  if (!prodId) {
    container.innerHTML = '<p class="text-stone-500 italic">Pilih produk kemasan terlebih dahulu.</p>';
    return;
  }

  const product = window.state.products.find(p => p.id === prodId);
  if (!product || !product.recipes || product.recipes.length === 0) {
    container.innerHTML = '<p class="text-amber-600 font-medium">Produk ini belum memiliki resep takaran curah.</p>';
    return;
  }

  let allSufficient = true;
  let html = '';

  product.recipes.forEach(r => {
    const butuh = r.takaran_gram * qty;
    // Cari stok curah live
    const rb = window.state.roastedBeans.find(b => b.id === r.roasted_bean_id);
    const stokTersedia = rb ? rb.stok_gram : 0;
    const cukup = stokTersedia >= butuh;
    if (!cukup) allSufficient = false;

    html += `
      <div class="flex items-center justify-between p-2 rounded-lg ${cukup ? 'bg-white border border-stone-200' : 'bg-red-50 border border-red-200'}">
        <div>
          <span class="font-bold text-stone-800">${r.nama_kopi}</span>
          <span class="text-[11px] text-stone-500 ml-1">(${r.persen_blend}% • ${r.takaran_gram}g/pcs)</span>
        </div>
        <div class="text-right">
          <div class="font-bold ${cukup ? 'text-indigo-800' : 'text-red-700'}">
            Dibutuhkan: ${formatKg(butuh)}
          </div>
          <div class="text-[11px] ${cukup ? 'text-emerald-600' : 'text-red-500'}">
            Stok Curah: ${formatKg(stokTersedia)} ${cukup ? '✅ Cukup' : '❌ KURANG'}
          </div>
        </div>
      </div>
    `;
  });

  container.innerHTML = html;
  if (submitBtn) {
    submitBtn.disabled = !allSufficient;
    submitBtn.className = allSufficient 
      ? 'px-5 py-2 bg-indigo-600 hover:bg-indigo-500 text-white font-semibold rounded-lg shadow'
      : 'px-5 py-2 bg-stone-300 text-stone-500 font-semibold rounded-lg cursor-not-allowed';
  }
}


// ==================== POS SIMULATOR PRESETS ====================
function setPosSimPreset(type) {
  const ta = document.getElementById('pos-sim-payload');
  if (!ta) return;

  const now = new Date().toISOString().replace('T', ' ').slice(0, 19);
  const inv = `INV-POS-${Math.floor(100000 + Math.random() * 900000)}`;

  if (type === 'blend1kg') {
    ta.value = JSON.stringify({
      order_id: inv,
      created_at: now,
      source: 'Moka POS Kasir',
      items: [{ sku: 'HB-1000', name: 'House Blend 1 Kg', qty: 2, price: 165000 }]
    }, null, 2);
  } else if (type === 'arabica200g') {
    ta.value = JSON.stringify({
      order_id: inv,
      created_at: now,
      source: 'Majoo POS',
      items: [{ sku: 'AR-200', name: 'Single Origin Arabika 200 gr', qty: 3, price: 55000 }]
    }, null, 2);
  } else if (type === 'mixed') {
    ta.value = JSON.stringify({
      order_id: inv,
      created_at: now,
      source: 'Pawoon POS Kasir',
      items: [
        { sku: 'HB-1000', name: 'House Blend 1 Kg', qty: 1, price: 165000 },
        { sku: 'AR-200', name: 'Single Origin Arabika 200 gr', qty: 2, price: 55000 }
      ]
    }, null, 2);
  } else if (type === 'unknown') {
    ta.value = JSON.stringify({
      order_id: inv,
      created_at: now,
      source: 'POS Kasir Online',
      items: [{ sku: 'TUMBLER-SS', name: 'Tumbler Stainless Roastery', qty: 1, price: 120000 }]
    }, null, 2);
  }
}

// ==================== DYNAMIC RECIPE ROWS FOR NEW PRODUCT ====================
function initNewProductBeanSelects() {
  const container = document.getElementById('recipe-rows-container');
  if (!container) return;
  container.innerHTML = '';
  addRecipeRow();
}

function addRecipeRow() {
  const container = document.getElementById('recipe-rows-container');
  if (!container) return;
  const rowId = `recipe-row-${Date.now()}-${Math.random().toString().slice(2, 6)}`;
  const div = document.createElement('div');
  div.id = rowId;
  div.className = 'grid grid-cols-12 gap-2 items-center';
  div.innerHTML = `
    <div class="col-span-6">
      <select class="recipe-roasted-id w-full border rounded-lg p-2 text-xs bg-white">
        ${window.state.roastedBeans.map(b => `<option value="${b.id}">${b.nama_kopi} (${b.jenis})</option>`).join('')}
      </select>
    </div>
    <div class="col-span-3">
      <input type="number" placeholder="Takaran gr" class="recipe-gram w-full border rounded-lg p-2 text-xs" required>
    </div>
    <div class="col-span-2">
      <input type="number" placeholder="%" class="recipe-percent w-full border rounded-lg p-2 text-xs">
    </div>
    <div class="col-span-1 text-center">
      <button type="button" onclick="document.getElementById('${rowId}').remove()" class="text-red-500 hover:text-red-700 text-sm">
        <i class="fa-solid fa-trash"></i>
      </button>
    </div>
  `;
  container.appendChild(div);
}


// ==================== FORM SUBMITTERS (PART 1) ====================
async function withSubmitLock(e, fn, loadingText = 'Menyimpan data...') {
  e.preventDefault();
  const form = e.target;
  const btn = form?.querySelector('button[type="submit"]');
  if (btn && btn.disabled) return;
  const origHtml = btn ? btn.innerHTML : '';
  if (btn) {
    btn.disabled = true;
    btn.innerHTML = '<i class="fa-solid fa-spinner fa-spin mr-1"></i> Menyimpan...';
  }
  if (typeof window.showGlobalLoading === 'function') {
    window.showGlobalLoading(loadingText);
  }
  try {
    await fn();
  } finally {
    if (typeof window.hideGlobalLoading === 'function') {
      window.hideGlobalLoading();
    }
    if (btn && document.body.contains(btn)) {
      btn.disabled = false;
      btn.innerHTML = origHtml;
    }
  }
}

async function submitRawPurchase(e) {
  return withSubmitLock(e, async () => {
    try {
      const beanSelect = document.getElementById('buy-bean-select').value;
      const isNew = beanSelect === 'NEW';
      const raw_bean_id = isNew ? null : beanSelect;
      const nama_kopi = document.getElementById('buy-name')?.value;
      const jenis = document.getElementById('buy-jenis')?.value;
      const origin = document.getElementById('buy-origin')?.value;
      const weightVal = parseFloat(document.getElementById('buy-weight').value);
      const unit = document.getElementById('buy-unit').value;
      const berat_gram = unit === 'kg' ? weightVal * 1000 : weightVal;
      const harga_total = parseFloat(document.getElementById('buy-price').value);
      const tanggal = document.getElementById('buy-date').value;
      const supplier = document.getElementById('buy-supplier').value;
      const catatan = document.getElementById('buy-notes').value;

      await API.savePurchase({ raw_bean_id, nama_kopi, jenis, origin, berat_gram, harga_total, tanggal, supplier, catatan });
      closeModal();
      Swal.fire({ icon: 'success', title: 'Berhasil!', text: 'Stok Green Bean berhasil dicatat.', timer: 1400, showConfirmButton: false });
      window.refreshAppData(true);
    } catch (err) {
      Swal.fire({ icon: 'error', title: 'Gagal', text: err.message });
    }
  });
}

async function submitRoasting(e) {
  return withSubmitLock(e, async () => {
    try {
      const raw_bean_id = parseInt(document.getElementById('roast-raw-select').value);
      const rawW = parseFloat(document.getElementById('roast-raw-weight').value);
      const rawUnit = document.getElementById('roast-raw-unit').value;
      const berat_mentah_gram = rawUnit === 'kg' ? rawW * 1000 : rawW;

      const roastedW = parseFloat(document.getElementById('roast-roasted-weight').value);
      const roastedUnit = document.getElementById('roast-roasted-unit').value;
      const berat_matang_gram = roastedUnit === 'kg' ? roastedW * 1000 : roastedW;

      const targetVal = document.getElementById('roast-target-roasted').value;
      const roasted_bean_id = targetVal ? parseInt(targetVal) : null;
      const roast_level = document.getElementById('roast-level').value;
      const operator = document.getElementById('roast-operator').value;
      const tanggal = document.getElementById('roast-date').value;
      const catatan = document.getElementById('roast-notes').value;

      const res = await API.saveRoasting({ raw_bean_id, roasted_bean_id, berat_mentah_gram, berat_matang_gram, roast_level, operator, tanggal, catatan });
      closeModal();
      const emailAlertHtml = res.email_alert?.sent
        ? `<p class="text-emerald-700 font-semibold mt-1"><i class="fa-solid fa-envelope-circle-check mr-1"></i> Email stok menipis dikirim ke <strong>${res.email_alert.to}</strong></p>`
        : (res.email_alert?.triggered && res.email_alert?.reason
          ? `<p class="text-amber-700 text-xs mt-1"><i class="fa-solid fa-circle-info mr-1"></i> Email otomatis belum terkirim: ${res.email_alert.reason}</p>`
          : '');

      Swal.fire({
        icon: 'success',
        title: 'Batch Sangrai Berhasil!',
        html: `
          <div class="text-left text-sm space-y-1">
            <p><strong>Batch:</strong> ${res.batch_no}</p>
            <p><strong>Susut Aktual:</strong> ${res.persen_susut}% (${res.berat_susut_gram} gr)</p>
            <p><strong>Status:</strong> ${res.status_susut}</p>
            <p><strong>Stok Curah Ditambah:</strong> +${res.berat_matang_gram} gr</p>
            ${emailAlertHtml}
          </div>
        `
      });
      window.refreshAppData(true);
    } catch (err) {
      Swal.fire({ icon: 'error', title: 'Gagal Sangrai', text: err.message });
    }
  });
}

async function submitPacking(e) {
  return withSubmitLock(e, async () => {
    try {
      const product_id = parseInt(document.getElementById('pack-product-select').value);
      const qty_pcs = parseInt(document.getElementById('pack-qty').value);
      const operator = document.getElementById('pack-operator').value;
      const tanggal = document.getElementById('pack-date').value;
      const catatan = document.getElementById('pack-notes').value;

      const res = await API.savePacking({ product_id, qty_pcs, operator, tanggal, catatan });
      closeModal();
      Swal.fire({
        icon: 'success',
        title: 'Kemas Produk Selesai!',
        html: `
          <div class="text-left text-sm space-y-1">
            <p><strong>Batch:</strong> ${res.batch_no}</p>
            <p><strong>Produk:</strong> ${res.nama_produk}</p>
            <p><strong>Jumlah Jadi:</strong> +${res.qty_pcs} bungkus</p>
            <p><strong>Curah Terpotong:</strong> ${(res.total_gram_digunakan/1000).toFixed(2)} Kg</p>
          </div>
        `
      });
      window.refreshAppData(true);
    } catch (err) {
      Swal.fire({ icon: 'error', title: 'Gagal Packing', text: err.message });
    }
  });
}


// ==================== FORM SUBMITTERS (PART 2) ====================
async function submitPosSimPayload(e) {
  return withSubmitLock(e, async () => {
    try {
      const raw = document.getElementById('pos-sim-payload').value;
      const body = JSON.parse(raw);
      const res = await API.sendPosSale(body);
      closeModal();

      if (res.unmapped_count > 0 && res.success_count === 0) {
        Swal.fire({
          icon: 'warning',
          title: 'Peringatan SKU Kasir!',
          text: `Terdapat ${res.unmapped_count} item dari POS yang SKU-nya belum terdaftar di produk roastery.`
        });
      } else {
        Swal.fire({
          icon: 'success',
          title: 'Penjualan POS Sukses!',
          html: `
            <div class="text-left text-sm space-y-1">
              <p><strong>Order ID:</strong> ${res.order_id}</p>
              <p><strong>Berhasil Potong Stok:</strong> ${res.success_count} item</p>
              ${res.unmapped_count > 0 ? `<p class="text-amber-600 font-bold">⚠️ Belum Dipetakan: ${res.unmapped_count} item</p>` : ''}
            </div>
          `
        });
      }
      window.refreshAppData(true);
    } catch (err) {
      Swal.fire({ icon: 'error', title: 'Format POS Salah', text: err.message });
    }
  });
}

async function submitNewProduct(e) {
  return withSubmitLock(e, async () => {
    try {
      const sku_pos = document.getElementById('prod-sku').value;
      const nama_produk = document.getElementById('prod-name').value;
      const kategori = document.getElementById('prod-cat').value;
      const berat_kemasan_gram = parseFloat(document.getElementById('prod-weight').value);
      const harga_jual = parseFloat(document.getElementById('prod-price').value);
      const biaya_kemasan = parseFloat(document.getElementById('prod-pack-cost').value);

      const rows = document.querySelectorAll('#recipe-rows-container > div');
      const recipes = [];
      rows.forEach(r => {
        const beanId = r.querySelector('.recipe-roasted-id').value;
        const gram = parseFloat(r.querySelector('.recipe-gram').value) || 0;
        const pct = parseFloat(r.querySelector('.recipe-percent').value) || 0;
        if (beanId && gram > 0) {
          recipes.push({ roasted_bean_id: beanId, takaran_gram: gram, persen_blend: pct });
        }
      });

      if (recipes.length === 0) {
        throw new Error('Minimal harus ada 1 biji matang curah dalam resep!');
      }

      await API.saveProduct({ sku_pos, nama_produk, kategori, berat_kemasan_gram, harga_jual, biaya_kemasan, recipes });
      closeModal();
      Swal.fire({ icon: 'success', title: 'Produk Terdaftar!', text: `SKU ${sku_pos} siap digunakan untuk sinkronisasi POS.` });
      window.refreshAppData(true);
    } catch (err) {
      Swal.fire({ icon: 'error', title: 'Gagal Tambah Produk', text: err.message });
    }
  });
}


// ==================== MODAL ALOKASI KE CAFE ====================
function getCafeTransferModalHtml() {
  const dateStr = new Date().toISOString().slice(0, 10);
  return `
    <div class="modal-backdrop" onclick="if(event.target === this) closeModal()">
      <div class="modal-box p-6">
        <div class="flex justify-between items-center mb-4 pb-2 border-b">
          <h3 class="text-lg font-bold text-stone-900 flex items-center gap-2">
            <i class="fa-solid fa-mug-saucer text-orange-600"></i> Alokasi Biji Matang ke Bar Cafe
          </h3>
          <button onclick="closeModal()" class="text-stone-400 hover:text-stone-600 text-xl font-bold">&times;</button>
        </div>
        <p class="text-xs text-stone-500 mb-4">
          Catat pengiriman biji kopi matang (Roasted Bean Curah) dari roastery untuk kebutuhan seduh di cafe/kedai.
        </p>
        <form onsubmit="submitCafeTransfer(event)" class="space-y-4 text-sm">
          <div>
            <label class="block font-medium mb-1">Pilih Roasted Bean Curah <span class="text-red-500">*</span></label>
            <select id="cafe-bean-select" required onchange="calcCafeTransferPreview()" class="w-full border rounded-lg p-2.5 bg-stone-50">
              <option value="">-- Pilih Biji Matang Curah --</option>
              ${window.state.roastedBeans.map(b => `
                <option value="${b.id}" data-stok="${b.stok_gram}" data-hpp="${b.hpp_per_gram || 0}">
                  ${b.nama_kopi} (${b.jenis}) - Stok: ${(b.stok_gram / 1000).toFixed(2)} Kg
                </option>
              `).join('')}
            </select>
          </div>

          <div class="grid grid-cols-2 gap-3">
            <div>
              <label class="block font-medium mb-1">Jumlah Diambil <span class="text-red-500">*</span></label>
              <div class="flex">
                <input type="number" step="any" id="cafe-weight" placeholder="2" oninput="calcCafeTransferPreview()" required class="w-full border-y border-l rounded-l-lg p-2.5 font-bold">
                <select id="cafe-unit" onchange="calcCafeTransferPreview()" class="border bg-stone-100 rounded-r-lg px-2 text-xs font-semibold">
                  <option value="kg">Kg</option>
                  <option value="gr">Gram</option>
                </select>
              </div>
            </div>
            <div>
              <label class="block font-medium mb-1">Tujuan Stasiun Bar</label>
              <select id="cafe-bar" class="w-full border rounded-lg p-2.5 bg-stone-50">
                <option value="Bar Espresso Utama">Bar Espresso Utama</option>
                <option value="Manual Brew Bar (Filter)">Manual Brew Bar (Filter)</option>
                <option value="Cold Brew / Dapur">Cold Brew / Dapur</option>
                <option value="Bar Cabang Lain">Bar Cabang Lain</option>
              </select>
            </div>
          </div>

          <!-- Preview Pengurangan Stok & Nilai Modal -->
          <div id="cafe-preview-box" class="p-3 bg-orange-50 border border-orange-200 rounded-xl space-y-1.5 text-xs">
            <div class="flex justify-between items-center text-orange-950">
              <span>Sisa Stok Curah Nanti:</span>
              <span id="cafe-sisa-stok" class="font-bold">-</span>
            </div>
            <div class="flex justify-between items-center text-orange-900 border-t border-orange-200 pt-1">
              <span>Nilai Modal Alokasi ke Cafe:</span>
              <span id="cafe-nilai-modal" class="font-bold text-sm text-orange-800">Rp 0</span>
            </div>
          </div>

          <div class="grid grid-cols-2 gap-3">
            <div>
              <label class="block font-medium mb-1">Barista Penerima</label>
              <input type="text" id="cafe-barista" placeholder="Nama Barista" value="Barista Cafe" class="w-full border rounded-lg p-2">
            </div>
            <div>
              <label class="block font-medium mb-1">Operator Roaster</label>
              <input type="text" id="cafe-operator" placeholder="Roaster" value="Tim Roastery" class="w-full border rounded-lg p-2">
            </div>
          </div>

          <div class="grid grid-cols-2 gap-3">
            <div>
              <label class="block font-medium mb-1">Tanggal Kirim</label>
              <input type="date" id="cafe-date" value="${dateStr}" class="w-full border rounded-lg p-2">
            </div>
            <div>
              <label class="block font-medium mb-1">Catatan</label>
              <input type="text" id="cafe-notes" placeholder="e.g. batch morning rush" class="w-full border rounded-lg p-2">
            </div>
          </div>

          <div class="pt-3 flex justify-end gap-2">
            <button type="button" onclick="closeModal()" class="px-4 py-2 border rounded-lg hover:bg-stone-100 text-stone-600">Batal</button>
            <button type="submit" id="btn-submit-cafe" class="px-5 py-2 bg-orange-600 hover:bg-orange-500 text-white font-semibold rounded-lg shadow">Kirim Biji ke Cafe</button>
          </div>
        </form>
      </div>
    </div>
  `;
}

function calcCafeTransferPreview() {
  const sel = document.getElementById('cafe-bean-select');
  const w = parseFloat(document.getElementById('cafe-weight')?.value) || 0;
  const unit = document.getElementById('cafe-unit')?.value || 'kg';
  const gram = unit === 'kg' ? w * 1000 : w;

  const sisaEl = document.getElementById('cafe-sisa-stok');
  const modalEl = document.getElementById('cafe-nilai-modal');
  const btn = document.getElementById('btn-submit-cafe');
  if (!sisaEl || !modalEl) return;

  if (!sel || !sel.value) {
    sisaEl.innerText = '-';
    modalEl.innerText = 'Rp 0';
    return;
  }

  const opt = sel.options[sel.selectedIndex];
  const stok = parseFloat(opt.getAttribute('data-stok')) || 0;
  const hpp = parseFloat(opt.getAttribute('data-hpp')) || 0;

  const sisa = stok - gram;
  const modal = gram * hpp;

  if (gram > 0) {
    if (sisa >= 0) {
      sisaEl.innerHTML = `<span class="text-emerald-700 font-bold">${formatKg(sisa)}</span> (Cukup ✅)`;
      if (btn) btn.disabled = false;
    } else {
      sisaEl.innerHTML = `<span class="text-red-600 font-bold">${formatKg(sisa)}</span> (Stok Kurang ❌)`;
      if (btn) btn.disabled = true;
    }
    modalEl.innerText = formatRp(modal);
  } else {
    sisaEl.innerText = formatKg(stok);
    modalEl.innerText = 'Rp 0';
  }
}

async function submitCafeTransfer(e) {
  return withSubmitLock(e, async () => {
    try {
      const roasted_bean_id = parseInt(document.getElementById('cafe-bean-select').value);
      const weightVal = parseFloat(document.getElementById('cafe-weight').value);
      const unit = document.getElementById('cafe-unit').value;
      const berat_gram = unit === 'kg' ? weightVal * 1000 : weightVal;
      const tujuan_bar = document.getElementById('cafe-bar').value;
      const barista_penerima = document.getElementById('cafe-barista').value;
      const operator = document.getElementById('cafe-operator').value;
      const tanggal = document.getElementById('cafe-date').value;
      const catatan = document.getElementById('cafe-notes').value;

      const res = await API.saveCafeTransfer({ roasted_bean_id, berat_gram, tujuan_bar, barista_penerima, operator, tanggal, catatan });
      closeModal();
      Swal.fire({
        icon: 'success',
        title: 'Biji Terkirim ke Cafe!',
        html: `
          <div class="text-left text-sm space-y-1">
            <p><strong>No. Transfer:</strong> ${res.transfer_no}</p>
            <p><strong>Biji Kopi:</strong> ${res.nama_kopi}</p>
            <p><strong>Berat Dikirim:</strong> ${formatKg(res.berat_gram)}</p>
            <p><strong>Tujuan:</strong> ${res.tujuan_bar}</p>
            <p><strong>Nilai Modal:</strong> ${formatRp(res.total_nilai_modal)}</p>
          </div>
        `
      });
      window.refreshAppData(true);
    } catch (err) {
      Swal.fire({ icon: 'error', title: 'Gagal Alokasi', text: err.message });
    }
  });
}


// ==================== MODAL PENJUALAN LANGSUNG KEMASAN ====================
function getDirectSaleModalHtml() {
  const dateStr = new Date().toISOString().slice(0, 10);
  return `
    <div class="modal-backdrop" onclick="if(event.target === this) closeModal()">
      <div class="modal-box p-6">
        <div class="flex justify-between items-center mb-4 pb-2 border-b">
          <h3 class="text-lg font-bold text-stone-900 flex items-center gap-2">
            <i class="fa-solid fa-cart-shopping text-teal-600"></i> Transaksi Penjualan Langsung di Roastery
          </h3>
          <button onclick="closeModal()" class="text-stone-400 hover:text-stone-600 text-xl font-bold">&times;</button>
        </div>
        <p class="text-xs text-stone-500 mb-4">
          Catat transaksi saat ada customer / mitra datang langsung membeli produk kemasan kopi.
        </p>
        <form onsubmit="submitDirectSale(event)" class="space-y-4 text-sm">
          <div>
            <label class="block font-medium mb-1">Pilih Produk Kemasan <span class="text-red-500">*</span></label>
            <select id="sale-product-select" required onchange="handleDirectSaleProductChange()" class="w-full border rounded-lg p-2.5 bg-stone-50">
              <option value="">-- Pilih Produk Kemasan Siap Jual --</option>
              ${window.state.products.map(p => `
                <option value="${p.id}" data-stok="${p.stok_pcs}" data-harga="${p.harga_jual}">
                  [SKU: ${p.sku_pos}] ${p.nama_produk} (${p.berat_kemasan_gram} gr) - Stok: ${p.stok_pcs} pcs
                </option>
              `).join('')}
            </select>
          </div>

          <div class="grid grid-cols-2 gap-3">
            <div>
              <label class="block font-medium mb-1">Jumlah Beli (Pcs) <span class="text-red-500">*</span></label>
              <input type="number" id="sale-qty" min="1" value="1" oninput="calcDirectSaleTotal()" required class="w-full border rounded-lg p-2.5 font-bold text-base">
            </div>
            <div>
              <label class="block font-medium mb-1">Harga Satuan (Rp) <span class="text-red-500">*</span></label>
              <input type="number" id="sale-price" placeholder="0" oninput="calcDirectSaleTotal()" required class="w-full border rounded-lg p-2.5">
            </div>
          </div>

          <!-- Total Ringkasan Bayar -->
          <div class="p-3 bg-teal-50 border border-teal-200 rounded-xl space-y-1.5 text-xs">
            <div class="flex justify-between items-center text-teal-950">
              <span>Sisa Stok Kemasan Nanti:</span>
              <span id="sale-sisa-stok" class="font-bold">-</span>
            </div>
            <div class="flex justify-between items-center text-teal-900 border-t border-teal-200 pt-1">
              <span class="font-semibold">Total Pembayaran Customer:</span>
              <span id="sale-total-preview" class="font-extrabold text-base text-teal-800">Rp 0</span>
            </div>
          </div>

          <div class="grid grid-cols-2 gap-3">
            <div>
              <label class="block font-medium mb-1">Nama Customer</label>
              <input type="text" id="sale-customer" placeholder="Walk-in / Nama" value="Pelanggan Walk-in" class="w-full border rounded-lg p-2">
            </div>
            <div>
              <label class="block font-medium mb-1">Metode Pembayaran</label>
              <select id="sale-payment" onchange="toggleDueDateField(this.value)" class="w-full border rounded-lg p-2.5 bg-stone-50">
                <option value="Tunai">Tunai / Cash</option>
                <option value="QRIS">QRIS</option>
                <option value="Transfer Bank">Transfer Bank</option>
                <option value="Debit">Kartu Debit</option>
                <option value="Piutang">Piutang (Tempo)</option>
              </select>
            </div>
          </div>

          <div id="sale-due-date-wrapper" class="hidden p-3 bg-amber-50 border border-amber-200 rounded-xl space-y-1.5">
            <label class="block font-bold text-xs text-amber-900">
              <i class="fa-solid fa-calendar-day mr-1"></i> Tanggal Jatuh Tempo Piutang <span class="text-red-500">*</span>
            </label>
            <input type="date" id="sale-due-date" value="${new Date(Date.now() + 7 * 86400000).toISOString().slice(0, 10)}" class="w-full border border-amber-300 rounded-lg p-2 bg-white font-semibold">
            <p class="text-[11px] text-amber-700">Sistem akan memunculkan pengingat &amp; mengirim email saat mendekati (H-3) atau lewat jatuh tempo.</p>
          </div>

          <div class="grid grid-cols-2 gap-3">
            <div>
              <label class="block font-medium mb-1">Nama Kasir</label>
              <input type="text" id="sale-kasir" placeholder="Kasir" value="Tim Roastery" class="w-full border rounded-lg p-2">
            </div>
            <div>
              <label class="block font-medium mb-1">Tanggal Transaksi</label>
              <input type="date" id="sale-date" value="${dateStr}" class="w-full border rounded-lg p-2">
            </div>
          </div>

          <div>
            <label class="block font-medium mb-1">Catatan</label>
            <input type="text" id="sale-notes" placeholder="Catatan transaksi..." class="w-full border rounded-lg p-2">
          </div>

          <div class="pt-3 flex justify-end gap-2">
            <button type="button" onclick="closeModal()" class="px-4 py-2 border rounded-lg hover:bg-stone-100 text-stone-600">Batal</button>
            <button type="submit" id="btn-submit-sale" class="px-5 py-2 bg-teal-600 hover:bg-teal-500 text-white font-semibold rounded-lg shadow">Simpan & Potong Stok</button>
          </div>
        </form>
      </div>
    </div>
  `;
}


function initDirectSaleSelects() {
  const sel = document.getElementById('sale-product-select');
  if (sel && sel.options.length > 1) {
    sel.selectedIndex = 1;
    handleDirectSaleProductChange();
  }
}

function handleDirectSaleProductChange() {
  const sel = document.getElementById('sale-product-select');
  const priceInput = document.getElementById('sale-price');
  if (!sel || !sel.value) return;

  const opt = sel.options[sel.selectedIndex];
  const harga = parseFloat(opt.getAttribute('data-harga')) || 0;
  if (priceInput) priceInput.value = harga;

  calcDirectSaleTotal();
}

function calcDirectSaleTotal() {
  const sel = document.getElementById('sale-product-select');
  const qty = parseInt(document.getElementById('sale-qty')?.value) || 0;
  const price = parseFloat(document.getElementById('sale-price')?.value) || 0;

  const sisaEl = document.getElementById('sale-sisa-stok');
  const totalEl = document.getElementById('sale-total-preview');
  const btn = document.getElementById('btn-submit-sale');
  if (!sisaEl || !totalEl) return;

  if (!sel || !sel.value) {
    sisaEl.innerText = '-';
    totalEl.innerText = 'Rp 0';
    return;
  }

  const opt = sel.options[sel.selectedIndex];
  const stok = parseInt(opt.getAttribute('data-stok')) || 0;
  const sisa = stok - qty;
  const total = qty * price;

  if (qty > 0) {
    if (sisa >= 0) {
      sisaEl.innerHTML = `<span class="text-emerald-700 font-bold">${sisa} pcs</span> (Tersedia ✅)`;
      if (btn) btn.disabled = false;
    } else {
      sisaEl.innerHTML = `<span class="text-red-600 font-bold">${sisa} pcs</span> (Stok Kurang ❌)`;
      if (btn) btn.disabled = true;
    }
    totalEl.innerText = formatRp(total);
  } else {
    sisaEl.innerText = `${stok} pcs`;
    totalEl.innerText = 'Rp 0';
  }
}

function toggleDueDateField(method) {
  const wrap = document.getElementById('sale-due-date-wrapper');
  const input = document.getElementById('sale-due-date');
  if (!wrap) return;
  const isPiutang = method === 'Piutang';
  wrap.classList.toggle('hidden', !isPiutang);
  if (input) input.required = isPiutang;
}

async function submitDirectSale(e) {
  return withSubmitLock(e, async () => {
    try {
      const product_id = parseInt(document.getElementById('sale-product-select').value);
      const qty_pcs = parseInt(document.getElementById('sale-qty').value);
      const harga_satuan = parseFloat(document.getElementById('sale-price').value);
      const nama_customer = document.getElementById('sale-customer').value;
      const metode_bayar = document.getElementById('sale-payment').value;
      const jatuh_tempo = metode_bayar === 'Piutang' ? document.getElementById('sale-due-date').value : null;
      const kasir = document.getElementById('sale-kasir').value;
      const tanggal = document.getElementById('sale-date').value;
      const catatan = document.getElementById('sale-notes').value;

      const res = await API.saveDirectSale({ product_id, qty_pcs, harga_satuan, nama_customer, metode_bayar, jatuh_tempo, kasir, tanggal, catatan });
      closeModal();
      Swal.fire({
        icon: 'success',
        title: 'Penjualan Berhasil!',
        html: `
          <div class="text-left text-sm space-y-1">
            <p><strong>Nota:</strong> ${res.invoice_no}</p>
            <p><strong>Customer:</strong> ${res.nama_customer}</p>
            <p><strong>Produk:</strong> ${res.nama_produk}</p>
            <p><strong>Jumlah:</strong> ${res.qty_pcs} pcs</p>
            <p><strong>Total Bayar:</strong> ${formatRp(res.total_harga)}</p>
            <p><strong>Metode:</strong> ${res.metode_bayar}${res.jatuh_tempo ? ` (Jatuh Tempo: ${res.jatuh_tempo})` : ''}</p>
            <p><strong>Sisa Stok Kemasan:</strong> ${res.sisa_stok} pcs</p>
          </div>
        `
      });
      window.refreshAppData(true);
    } catch (err) {
      Swal.fire({ icon: 'error', title: 'Gagal Transaksi', text: err.message });
    }
  });
}

// ==================== MODAL POP-UP PERINGATAN STOK MENIPIS & PIUTANG ====================
function getStockAlertModalHtml() {
  const alertData = window.state.alertData || {};
  const lowList = alertData.low_beans || [];
  const dueList = alertData.due_receivables || [];
  const allUnpaid = alertData.all_unpaid_receivables || [];
  const settings = alertData.settings || {};
  const wa = settings.whatsapp_number ? settings.whatsapp_number.replace(/[^0-9]/g, '') : '';
  const email = settings.alert_email || '';

  let waMsg = `*PERINGATAN JA'O COFFEE LAB AND ROASTERY*%0A`;
  if (lowList.length > 0) {
    waMsg += `%0A*Stok Green Bean Menipis (&le; ${settings.min_green_bean_kg || 5} Kg):*%0A`;
    lowList.forEach((b, idx) => {
      waMsg += `${idx + 1}. *${encodeURIComponent(b.nama_kopi)}* (${b.jenis}) - Sisa: *${b.stok_kg} Kg*%0A`;
    });
  }
  if (dueList.length > 0) {
    waMsg += `%0A*Piutang Jatuh Tempo / H-3:*%0A`;
    dueList.forEach((p, idx) => {
      const st = p.days_diff < 0 ? `Lewat ${Math.abs(p.days_diff)} hr` : (p.days_diff === 0 ? 'Hari Ini' : `H-${p.days_diff}`);
      waMsg += `${idx + 1}. ${encodeURIComponent(p.nama_customer)} (${p.invoice_no}) - Rp ${(p.total_harga || 0).toLocaleString('id-ID')} [${st}]%0A`;
    });
  }

  const waLink = wa ? `https://wa.me/${wa}?text=${waMsg}` : `https://wa.me/?text=${waMsg}`;
  const mailLink = `mailto:${email}?subject=${encodeURIComponent('Peringatan Stok & Jatuh Tempo Piutang Roastery')}&body=${waMsg.replace(/%0A/g, '%0D%0A')}`;

  return `
    <div class="modal-backdrop" onclick="if(event.target === this) closeModal()">
      <div class="modal-box p-6 border-2 ${alertData.count > 0 ? 'border-red-500' : 'border-emerald-500'} max-w-xl">
        <div class="flex justify-between items-center mb-4 pb-2 border-b">
          <h3 class="text-lg font-bold ${alertData.count > 0 ? 'text-red-600' : 'text-emerald-700'} flex items-center gap-2">
            <i class="fa-solid ${alertData.count > 0 ? 'fa-triangle-exclamation animate-bounce' : 'fa-circle-check'}"></i>
            Pusat Peringatan & Pengingat
          </h3>
          <button onclick="closeModal()" class="text-stone-400 hover:text-stone-600 text-xl font-bold">&times;</button>
        </div>

        <div class="space-y-4 max-h-[60vh] overflow-y-auto pr-1">
          <!-- 1. Stok Green Bean Menipis -->
          <div>
            <h4 class="text-xs font-bold uppercase tracking-wider text-stone-700 mb-2 flex items-center gap-1.5">
              <i class="fa-solid fa-leaf text-emerald-600"></i> Stok Green Bean Menipis (&le; ${settings.min_green_bean_kg || 5} Kg)
            </h4>
            ${lowList.length === 0
              ? `<div class="p-3 bg-emerald-50 border border-emerald-200 rounded-xl text-xs text-emerald-800">Semua stok green bean masih aman di atas batas minimum.</div>`
              : `<div class="space-y-2">${lowList.map(b => `
                  <div class="p-3 bg-red-50 border border-red-200 rounded-xl flex items-center justify-between">
                    <div>
                      <h5 class="font-bold text-sm text-stone-900">${b.nama_kopi}</h5>
                      <p class="text-xs text-stone-500">${b.jenis} • Origin: ${b.origin || '-'}</p>
                    </div>
                    <div class="text-right">
                      <span class="text-base font-black text-red-600">${b.stok_kg} Kg</span>
                      <p class="text-[10px] text-red-500 font-semibold">&le; ${b.threshold_kg} Kg</p>
                    </div>
                  </div>
                `).join('')}</div>`}
          </div>

          <!-- 2. Pengingat Piutang Jatuh Tempo -->
          <div>
            <h4 class="text-xs font-bold uppercase tracking-wider text-stone-700 mb-2 flex items-center gap-1.5">
              <i class="fa-solid fa-clock text-orange-600"></i> Pengingat Piutang Jatuh Tempo (${allUnpaid.length} Nota Belum Lunas)
            </h4>
            ${allUnpaid.length === 0
              ? `<div class="p-3 bg-emerald-50 border border-emerald-200 rounded-xl text-xs text-emerald-800">Tidak ada piutang yang belum lunas.</div>`
              : `<div class="space-y-2">${allUnpaid.map(p => {
                  const badge = p.days_diff < 0
                    ? `<span class="px-2 py-0.5 rounded-full text-[10px] font-bold bg-red-600 text-white">Lewat ${Math.abs(p.days_diff)} hari</span>`
                    : (p.days_diff === 0
                      ? `<span class="px-2 py-0.5 rounded-full text-[10px] font-bold bg-orange-600 text-white">Jatuh Tempo Hari Ini</span>`
                      : (p.days_diff <= 3
                        ? `<span class="px-2 py-0.5 rounded-full text-[10px] font-bold bg-amber-500 text-white">H-${p.days_diff}</span>`
                        : `<span class="px-2 py-0.5 rounded-full text-[10px] font-bold bg-stone-200 text-stone-700">${p.days_diff} hari lagi</span>`));
                  return `
                    <div class="p-3 ${p.days_diff <= 3 ? 'bg-orange-50 border-orange-300' : 'bg-stone-50 border-stone-200'} border rounded-xl flex items-center justify-between gap-2">
                      <div>
                        <div class="flex items-center gap-2 flex-wrap">
                          <span class="font-bold text-sm text-stone-900">${p.nama_customer}</span>
                          ${badge}
                        </div>
                        <p class="text-[11px] text-stone-600">${p.invoice_no} • ${p.nama_produk} (${p.qty_pcs} pcs) • Tempo: <strong>${p.jatuh_tempo || '-'}</strong></p>
                      </div>
                      <div class="text-right flex flex-col items-end gap-1">
                        <span class="font-black text-sm text-stone-900">${formatRp(p.total_harga)}</span>
                        <button type="button" onclick="closeModal(); markSaleAsPaid(${p.id}, '${p.invoice_no}')" class="px-2 py-0.5 bg-emerald-600 hover:bg-emerald-500 text-white rounded text-[10px] font-bold">
                          Tandai Lunas
                        </button>
                      </div>
                    </div>
                  `;
                }).join('')}</div>`}
          </div>
        </div>

        <div class="space-y-2 pt-3 mt-3 border-t border-stone-200">
          <label class="block text-xs font-bold text-stone-700 uppercase">Kirim Ringkasan Peringatan:</label>
          <div class="grid grid-cols-2 gap-2">
            <a href="${waLink}" target="_blank" class="p-2.5 bg-emerald-600 hover:bg-emerald-500 text-white font-bold rounded-lg text-xs flex items-center justify-center gap-1.5 shadow">
              <i class="fa-brands fa-whatsapp text-sm"></i> Kirim WhatsApp
            </a>
            <a href="${mailLink}" class="p-2.5 bg-stone-800 hover:bg-stone-700 text-white font-bold rounded-lg text-xs flex items-center justify-center gap-1.5 shadow">
              <i class="fa-solid fa-envelope text-sm"></i> Kirim Email
            </a>
          </div>
        </div>

        <div class="pt-4 flex justify-between items-center">
          <button type="button" onclick="closeModal(); openModal('modal-alert-settings')" class="text-xs text-stone-500 hover:text-stone-800 underline">
            <i class="fa-solid fa-gear"></i> Atur Batas Kg, Email &amp; WA
          </button>
          <button type="button" onclick="closeModal()" class="px-4 py-2 bg-stone-200 hover:bg-stone-300 text-stone-800 font-semibold rounded-lg text-xs">
            Tutup
          </button>
        </div>
      </div>
    </div>
  `;
}

// ==================== MODAL PENGATURAN NOTIFIKASI ====================
function getAlertSettingsModalHtml() {
  const alertData = window.state.alertData || {};
  const settings = alertData.settings || {};

  return `
    <div class="modal-backdrop" onclick="if(event.target === this) closeModal()">
      <div class="modal-box p-6">
        <div class="flex justify-between items-center mb-4 pb-2 border-b">
          <h3 class="text-lg font-bold text-stone-900 flex items-center gap-2">
            <i class="fa-solid fa-bell text-amber-600"></i> Pengaturan Notifikasi & Alert
          </h3>
          <button onclick="closeModal()" class="text-stone-400 hover:text-stone-600 text-xl font-bold">&times;</button>
        </div>

        <form onsubmit="submitAlertSettings(event)" class="space-y-4 text-sm">
          <div>
            <label class="block font-medium mb-1">Batas Minimum Stok Green Bean (Kg) <span class="text-red-500">*</span></label>
            <input type="number" step="0.5" id="alert-min-kg" value="${settings.min_green_bean_kg || 5.0}" required class="w-full border rounded-lg p-2.5 font-bold">
            <p class="text-[11px] text-stone-400 mt-1">Sistem otomatis memunculkan peringatan jika stok biji mentah &le; nilai ini.</p>
          </div>

          <div>
            <label class="block font-medium mb-1">Nomor WhatsApp Pengelola (Format: 628xxx)</label>
            <input type="text" id="alert-wa" placeholder="contoh: 6281234567890" value="${settings.whatsapp_number || ''}" class="w-full border rounded-lg p-2.5 font-mono">
            <p class="text-[11px] text-stone-400 mt-1">Gunakan format internasional tanpa tanda + (misal 62812...)</p>
          </div>

          <div>
            <label class="block font-medium mb-1">Email Penerima Peringatan (Gmail)</label>
            <input type="email" id="alert-email" placeholder="owner@gmail.com" value="${settings.alert_email || ''}" class="w-full border rounded-lg p-2.5">
            <div class="mt-2 p-2.5 rounded-lg border text-[11px] flex items-center justify-between gap-2 ${settings.email_configured ? 'bg-emerald-50 border-emerald-200 text-emerald-800' : 'bg-amber-50 border-amber-200 text-amber-800'}">
              <div>
                ${settings.email_configured
                  ? `<span><i class="fa-solid fa-circle-check mr-1"></i> Gmail Pengirim Aktif: <strong>${settings.sender_email}</strong></span>`
                  : `<span><i class="fa-solid fa-triangle-exclamation mr-1"></i> Server belum diset <code>GMAIL_USER</code> &amp; <code>GMAIL_APP_PASSWORD</code></span>`}
              </div>
              <button type="button" onclick="testSendAlertEmail()" class="px-2.5 py-1 bg-stone-800 hover:bg-stone-700 text-white rounded font-bold whitespace-nowrap">
                Tes Email
              </button>
            </div>
          </div>

          <div class="p-3 bg-stone-50 border rounded-lg flex items-center justify-between">
            <div>
              <span class="font-bold text-stone-800 text-xs block">Push Notifikasi di Layar HP</span>
              <span class="text-[11px] text-stone-500">Izin browser push notification</span>
            </div>
            <button type="button" onclick="requestBrowserNotificationPermission()" class="px-2.5 py-1.5 bg-amber-600 hover:bg-amber-500 text-white rounded text-xs font-bold">
              Aktifkan Izin
            </button>
          </div>

          <div class="pt-3 flex justify-end gap-2">
            <button type="button" onclick="closeModal()" class="px-4 py-2 border rounded-lg hover:bg-stone-100 text-stone-600">Batal</button>
            <button type="submit" class="px-5 py-2 bg-amber-600 hover:bg-amber-500 text-white font-semibold rounded-lg shadow">Simpan Pengaturan</button>
          </div>
        </form>
      </div>
    </div>
  `;
}

async function requestBrowserNotificationPermission() {
  if (!('Notification' in window)) {
    Swal.fire('Info', 'Browser ini belum mendukung Push Notification.', 'info');
    return;
  }
  const perm = await Notification.requestPermission();
  if (perm === 'granted') {
    Swal.fire('Aktif!', 'Izin notifikasi browser di smartphone/laptop berhasil diaktifkan!', 'success');
  } else {
    Swal.fire('Ditolak', 'Izin notifikasi belum diizinkan oleh browser Anda.', 'warning');
  }
}

async function submitAlertSettings(e) {
  return withSubmitLock(e, async () => {
    try {
      const min_green_bean_kg = parseFloat(document.getElementById('alert-min-kg').value);
      const whatsapp_number = document.getElementById('alert-wa').value;
      const alert_email = document.getElementById('alert-email').value;

      await API.saveAlertSettings({ min_green_bean_kg, whatsapp_number, alert_email, enable_browser_push: 1 });
      closeModal();
      Swal.fire({ icon: 'success', title: 'Tersimpan!', text: 'Batas alert dan kontak notifikasi berhasil diperbarui.', timer: 1400, showConfirmButton: false });
      window.refreshAppData(true);
    } catch (err) {
      Swal.fire({ icon: 'error', title: 'Gagal', text: err.message });
    }
  });
}

async function testSendAlertEmail() {
  window.showGlobalLoading('Mengirim email tes...');
  try {
    const min_green_bean_kg = parseFloat(document.getElementById('alert-min-kg').value);
    const whatsapp_number = document.getElementById('alert-wa').value;
    const alert_email = document.getElementById('alert-email').value;
    await API.saveAlertSettings({ min_green_bean_kg, whatsapp_number, alert_email, enable_browser_push: 1 });

    const res = await API.testAlertEmail();
    await window.refreshAppData();
    window.hideGlobalLoading();
    Swal.fire({ icon: 'success', title: 'Email Tes Terkirim!', text: `Cek inbox/spam di ${res.to}` });
  } catch (err) {
    window.hideGlobalLoading();
    Swal.fire({ icon: 'error', title: 'Gagal Kirim Email', text: err.message });
  } finally {
    window.hideGlobalLoading();
  }
}

// ==================== MODAL KELOLA AKUN & HAK AKSES (ADMIN) ====================
function getUsersModalHtml() {
  return `
    <div class="modal-backdrop" onclick="if(event.target === this) closeModal()">
      <div class="modal-box p-6 max-w-xl">
        <div class="flex justify-between items-center mb-4 pb-2 border-b">
          <h3 class="text-lg font-bold text-stone-900 flex items-center gap-2">
            <i class="fa-solid fa-users-gear text-sky-600"></i> Kelola Akun &amp; Hak Akses
          </h3>
          <button onclick="closeModal()" class="text-stone-400 hover:text-stone-600 text-xl font-bold">&times;</button>
        </div>

        <form onsubmit="submitCreateUser(event)" class="p-4 bg-stone-50 border rounded-xl space-y-3 text-xs mb-4">
          <div class="font-bold text-stone-700 uppercase tracking-wider">Tambah Akun Baru</div>
          <div class="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            <input type="text" id="new-user-username" placeholder="Username (min 3 huruf)" required class="border rounded-lg p-2 bg-white">
            <input type="text" id="new-user-name" placeholder="Nama Lengkap" required class="border rounded-lg p-2 bg-white">
            <input type="password" id="new-user-password" placeholder="Password (min 4 karakter)" required class="border rounded-lg p-2 bg-white">
            <select id="new-user-role" class="border rounded-lg p-2 bg-white font-semibold">
              <option value="pegawai">Pegawai (Roasting, Bar Cafe, Packing, Penjualan)</option>
              <option value="admin">Admin (Akses Semua Menu)</option>
            </select>
          </div>
          <div class="flex justify-end">
            <button type="submit" class="px-4 py-2 bg-sky-600 hover:bg-sky-500 text-white font-bold rounded-lg shadow">
              <i class="fa-solid fa-user-plus mr-1"></i> Tambah Akun
            </button>
          </div>
        </form>

        <div>
          <h4 class="text-xs font-bold text-stone-700 uppercase tracking-wider mb-2">Daftar Akun Terdaftar</h4>
          <div id="users-list-container" class="space-y-2 max-h-60 overflow-y-auto text-xs">
            <p class="text-stone-400 italic">Memuat daftar akun...</p>
          </div>
        </div>

        <div class="pt-4 flex justify-end">
          <button type="button" onclick="closeModal()" class="px-4 py-2 bg-stone-200 hover:bg-stone-300 text-stone-800 font-semibold rounded-lg text-xs">Tutup</button>
        </div>
      </div>
    </div>
  `;
}

async function loadUsersIntoModal() {
  const container = document.getElementById('users-list-container');
  if (!container) return;
  try {
    const users = await API.getUsers();
    window.state.users = users;
    container.innerHTML = users.map(u => {
      const isMe = window.state.user?.id === u.id;
      const badge = u.role === 'admin'
        ? '<span class="px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-100 text-emerald-800">ADMIN</span>'
        : '<span class="px-2 py-0.5 rounded-full text-[10px] font-bold bg-sky-100 text-sky-800">PEGAWAI</span>';
      return `
        <div class="p-3 bg-white border rounded-xl flex items-center justify-between gap-2">
          <div>
            <div class="flex items-center gap-2">
              <span class="font-bold text-stone-900">${u.nama_lengkap}</span>
              ${badge}
              ${isMe ? '<span class="text-[10px] text-amber-700 font-semibold">(Sedang Login)</span>' : ''}
            </div>
            <div class="text-[11px] text-stone-500 font-mono">Username: ${u.username}</div>
          </div>
          ${!isMe ? `
            <button type="button" onclick="deleteUserAccount(${u.id}, '${u.username}')" class="px-2.5 py-1.5 rounded-lg bg-red-50 hover:bg-red-600 text-red-600 hover:text-white transition" title="Hapus Akun">
              <i class="fa-solid fa-trash"></i>
            </button>
          ` : ''}
        </div>
      `;
    }).join('');
  } catch (err) {
    container.innerHTML = `<p class="text-red-600">${err.message}</p>`;
  }
}

async function submitCreateUser(e) {
  e.preventDefault();
  window.showGlobalLoading('Menambahkan akun...');
  try {
    const username = document.getElementById('new-user-username').value;
    const nama_lengkap = document.getElementById('new-user-name').value;
    const password = document.getElementById('new-user-password').value;
    const role = document.getElementById('new-user-role').value;
    await API.createUser({ username, nama_lengkap, password, role });
    document.getElementById('new-user-username').value = '';
    document.getElementById('new-user-name').value = '';
    document.getElementById('new-user-password').value = '';
    await loadUsersIntoModal();
    window.hideGlobalLoading();
    Swal.fire({ icon: 'success', title: 'Akun Ditambahkan!', timer: 1400, showConfirmButton: false });
  } catch (err) {
    window.hideGlobalLoading();
    Swal.fire({ icon: 'error', title: 'Gagal', text: err.message });
  } finally {
    window.hideGlobalLoading();
  }
}

async function deleteUserAccount(id, username) {
  const res = await Swal.fire({
    title: `Hapus Akun "${username}"?`,
    icon: 'warning',
    showCancelButton: true,
    confirmButtonColor: '#dc2626',
    confirmButtonText: 'Ya, Hapus',
    cancelButtonText: 'Batal'
  });
  if (!res.isConfirmed) return;
  window.showGlobalLoading('Menghapus akun...');
  try {
    await API.deleteUser(id);
    await loadUsersIntoModal();
  } catch (err) {
    window.hideGlobalLoading();
    Swal.fire({ icon: 'error', title: 'Gagal', text: err.message });
  } finally {
    window.hideGlobalLoading();
  }
}

// ==================== MODAL GANTI PASSWORD ====================
function getChangePasswordModalHtml() {
  return `
    <div class="modal-backdrop" onclick="if(event.target === this) closeModal()">
      <div class="modal-box p-6">
        <div class="flex justify-between items-center mb-4 pb-2 border-b">
          <h3 class="text-lg font-bold text-stone-900 flex items-center gap-2">
            <i class="fa-solid fa-key text-amber-600"></i> Ganti Password Akun
          </h3>
          <button onclick="closeModal()" class="text-stone-400 hover:text-stone-600 text-xl font-bold">&times;</button>
        </div>
        <form onsubmit="submitChangePassword(event)" class="space-y-4 text-sm">
          <div>
            <label class="block font-medium mb-1">Password Lama</label>
            <input type="password" id="cp-old" required class="w-full border rounded-lg p-2.5">
          </div>
          <div>
            <label class="block font-medium mb-1">Password Baru (min 4 karakter)</label>
            <input type="password" id="cp-new" required minlength="4" class="w-full border rounded-lg p-2.5">
          </div>
          <div class="pt-2 flex justify-end gap-2">
            <button type="button" onclick="closeModal()" class="px-4 py-2 border rounded-lg hover:bg-stone-100 text-stone-600">Batal</button>
            <button type="submit" class="px-5 py-2 bg-amber-600 hover:bg-amber-500 text-white font-semibold rounded-lg shadow">Simpan Password</button>
          </div>
        </form>
      </div>
    </div>
  `;
}

async function submitChangePassword(e) {
  e.preventDefault();
  window.showGlobalLoading('Memperbarui password...');
  try {
    const old_password = document.getElementById('cp-old').value;
    const new_password = document.getElementById('cp-new').value;
    await API.changePassword({ old_password, new_password });
    window.hideGlobalLoading();
    Swal.fire({ icon: 'success', title: 'Password Diperbarui!', timer: 1600, showConfirmButton: false });
    closeModal();
  } catch (err) {
    window.hideGlobalLoading();
    Swal.fire({ icon: 'error', title: 'Gagal', text: err.message });
  } finally {
    window.hideGlobalLoading();
  }
}



