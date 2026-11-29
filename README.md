# Roastery Stock Master ☕

Sistem Manajemen Stok Roastery Kopi, Perhitungan Susut Sangrai (Roasting Shrinkage), Blending Resep (BOM), dan Sinkronisasi Penjualan POS Otomatis.

Proyek ini disimpan di: `D:\Project AI\roustery`

---

## 🌟 Fitur Utama & Logika Alur Kerja

### 1. Tahap 1: Green Bean Masuk (Bahan Baku Mentah)
- Input mudah dalam satuan **Kg** atau **Gram** (otomatis disimpan dalam satuan gram di database SQLite untuk kepresisian blending).
- Otomatis menghitung **HPP Beli per Kg** dan **HPP per gram**.
- Weighted average HPP otomatis jika ada pembelian biji kopi yang sama di harga berbeda.

### 2. Tahap 2: Proses Roasting & Kalkulasi Susut (Shrinkage)
- Operator hanya memasukkan:
  1. Pilih Green Bean (misal: *Arabika Bajawa Flores*)
  2. Berat Mentah / Batch Size (misal: *5.000 gram*)
  3. Berat Matang Aktual (misal: *4.250 gram*)
- **Otomasi Sistem:**
  - Potong stok Green Bean sebesar `5.000 gr`.
  - Hitung persentase susut aktual secara otomatis: `((5000 - 4250) / 5000) * 100% = 15.00%`.
  - Indikator Visual:
    - `13% - 18%`: **Normal (Ideal Sangrai)**
    - `< 13%`: **Rendah (Kurang Matang / Kadar Air Tinggi)**
    - `> 18%`: **Tinggi (Terlalu Kering / Dark Roast)**
  - Menghitung HPP Biji Matang per gram dari total modal green bean dibagi berat matang.
  - Tambah stok biji matang curah (+4.250 gr).

### 3. Tahap 3: Packing & Blending (Bill of Materials / Resep)
- **House Blend 1 Kg** (SKU: `HB-1000`): 70% Robusta (700g) + 30% Arabika (300g)
- **Single Origin Arabika 200 gr** (SKU: `AR-200`): 100% Arabika (200g)
- **House Blend 200 gr** (SKU: `HB-200`): 70% Robusta (140g) + 30% Arabika (60g)
- Saat operator klik "Kemas 10 Bungkus Blend 1 Kg":
  - Sistem otomatis mengecek ketersediaan stok curah di gudang.
  - Otomatis memotong 7.000 gr Robusta Curah dan 3.000 gr Arabika Curah.
  - Menambahkan stok kemasan jadi +10 pcs.

### 4. Tahap 4: Integrasi Otomatis POS (Point of Sale)
- **Webhook Endpoint**: `POST http://localhost:3000/api/webhook/pos-sales`
- Kasir menjual produk di POS (Moka, Majoo, Pawoon, Olsera, dll).
- Webhook kasir mengirimkan payload JSON ke endpoint sistem roastery.
- Sistem otomatis mencocokkan kode `sku` kasir dengan produk roastery dan memotong `stok_pcs`.
- **Peringatan Unmapped SKU**: Jika ada barang baru di POS yang belum terdaftar SKU-nya di roastery, sistem memberi peringatan agar tidak terjadi selisih stok diam-diam.
- **Simulator Kasir POS Interaktif**: Dilengkapi dengan simulator visual langsung di antarmuka web untuk menguji skenario penjualan tanpa perlu kasir fisik.

### 5. Kartu Stok & Audit Trail Mutasi Terpadu
- Setiap transaksi (Masuk, Roasting Out, Roasting In, Packing Out, Packing In, POS Sale) tercatat dengan timestamp, jenis mutasi, jumlah (+/-), dan saldo akhir.

---

## 🚀 Cara Menjalankan Aplikasi

1. **Jalankan via File Batch (Paling Mudah):**
   - Buka folder `D:\Project AI\roustery` di File Explorer.
   - Klik ganda file `start.bat`.
   - Browser akan otomatis terbuka ke `http://localhost:3000`.

2. **Atau jalankan via Terminal / PowerShell:**
   ```bash
   cd "D:\Project AI\roustery"
   node server.js
   ```

Aplikasi berjalan menggunakan modul bawaan Node.js dan SQLite native (`node:sqlite`), tanpa perlu install dependency tambahan yang berat atau rumit!

---

## 🔌 Format Integrasi Webhook POS

Kirim HTTP POST ke `http://localhost:3000/api/webhook/pos-sales` dengan format JSON:

```json
{
  "order_id": "INV-20261128-001",
  "source": "Moka POS",
  "items": [
    {
      "sku": "HB-1000",
      "name": "House Blend 1 Kg",
      "qty": 2,
      "price": 165000
    },
    {
      "sku": "AR-200",
      "name": "Single Origin Arabika 200 gr",
      "qty": 3,
      "price": 55000
    }
  ]
}
```
Hasil: Stok produk `HB-1000` berkurang 2 pcs dan `AR-200` berkurang 3 pcs secara otomatis.
