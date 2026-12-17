# Perancangan Arsitektur Teknis

Dokumen ini menurunkan Gambar 1.1 pada proposal menjadi rancangan teknis yang
dipakai dalam implementasi.

Nicholas Chandra (C11220003) — Program Studi Teknik Elektro, Universitas Kristen Petra

---

## 1. Komponen Sistem

| Lapisan | Teknologi | Peran |
|---|---|---|
| Antarmuka | HTML, CSS, JavaScript | UI dokter hewan dan pemilik binatang peliharaan |
| Komunikasi | web3.js 4.x | Penghubung frontend dengan smart contract |
| Autentikasi | MetaMask | Identitas digital dan penandatanganan transaksi |
| Logika bisnis | Solidity 0.8.24 | Registrasi, pencatatan rekam medis, hak akses |
| Penyimpanan transaksi | Ganache (EVM lokal, chainId 1337) | Menyimpan data rekam medis secara permanen |
| Penyimpanan dokumen | IPFS melalui Pinata | Menyimpan file hasil laboratorium |

## 2. Alur Data

```
Dokter Hewan                                   Pemilik Binatang Peliharaan
     |                                                      |
     |  (1) connect wallet                                  |  (1) connect wallet
     v                                                      v
+--------------------------------------------------------------+
|                  Frontend Aplikasi Web3                      |
|            (index.html + app.js + web3.js)                   |
+--------------------------------------------------------------+
     |                                               ^
     | (2) upload file lab                           | (6) tampilkan riwayat
     v                                               |
+------------------+                                 |
|  IPFS (Pinata)   |  --(3) kembalikan CID-->        |
+------------------+                                 |
     |                                               |
     | (4) kirim transaksi berisi data rekam medis + CID
     v                                               |
+--------------------------------------------------------------+
|            Smart Contract PetHealthRecord.sol                |
|   registerPet | addMedicalRecord | getMedicalRecord | role   |
+--------------------------------------------------------------+
     |
     | (5) simpan permanen, hasilkan transaction hash
     v
+--------------------------------------------------------------+
|                  Blockchain Ganache (EVM lokal)              |
+--------------------------------------------------------------+
```

Catatan: file asli tetap berada di IPFS. Blockchain hanya menyimpan CID-nya,
sehingga integritas dokumen dapat diverifikasi tanpa membebani penyimpanan
blockchain.

## 3. Keputusan Perancangan

### 3.1 Penyimpanan Data Anamnesis

**Keputusan: seluruh data anamnesis disimpan langsung di blockchain (on-chain),
bukan sebagai CID di IPFS.**

Dasar keputusan ada pada batasan masalah nomor 5 di proposal, yang menyatakan
bahwa data yang disimpan pada blockchain meliputi identitas binatang peliharaan,
data anamnesis (riwayat penyakit, riwayat pengobatan, kondisi urinasi, kondisi
defekasi, keluhan utama, lama keluhan, dan lingkungan pemeliharaan), hasil
pemeriksaan, diagnosis, tindakan medis, informasi dokter pemeriksa, waktu
pemeriksaan, serta CID dokumen laboratorium.

Konsekuensi teknis:

- Tujuh field teks anamnesis membuat biaya gas penulisan relatif tinggi. Hal ini
  tidak menjadi kendala karena batasan masalah nomor 2 menetapkan Ganache sebagai
  jaringan pengembangan, dan biaya transaksi pada Ganache adalah nol.
- Pengujian immutability menjadi lebih kuat, karena isi anamnesis dapat dibaca
  langsung dari blockchain dan dibandingkan sebelum maupun sesudah percobaan
  perubahan.
- Yang disimpan di IPFS hanyalah dokumen hasil laboratorium, sesuai Gambar 1.2.

### 3.2 Sifat Append-Only

Smart contract **tidak memiliki fungsi `updateRecord` maupun `deleteRecord`**.
Ketiadaan kedua fungsi inilah yang menjadi bukti sifat immutability pada
skenario "Percobaan mengubah record" dan "Percobaan menghapus record" di
Tabel 1.1. Setiap kunjungan pemeriksaan menghasilkan satu `MedicalRecord` baru
yang ditambahkan ke array, sesuai batasan masalah nomor 6.

### 3.3 Mekanisme Hak Akses

Sesuai batasan masalah nomor 7, sistem memiliki dua peran utama ditambah satu
peran administratif:

| Peran | Hak |
|---|---|
| Admin (deployer) | Mendaftarkan dokter hewan dan pemilik |
| Dokter Hewan | Registrasi hewan, menambah rekam medis, melihat seluruh riwayat |
| Pemilik | Hanya melihat riwayat hewan miliknya sendiri |

Penentuan peran dilakukan berdasarkan wallet address melalui `mapping(address => Role)`.

### 3.4 Skema Penamaan Dokumen IPFS

File hasil laboratorium diunggah dengan nama `lab_{petId}_{recordId}_{namaAsli}`
melalui metadata Pinata, sehingga dokumen dapat ditelusuri kembali ke rekam medis
yang merujuknya. CID yang dikembalikan Pinata disimpan pada field
`cidLaboratorium` di dalam struct `MedicalRecord`.

Verifikasi integritas dilakukan dengan membandingkan CID yang tersimpan pada
blockchain dengan CID dokumen yang diambil kembali dari gateway IPFS.

## 4. Struktur Direktori

```
pet-health-web3/
├── contracts/
│   ├── PetHealthRecord.sol     Smart contract utama
│   └── Hello.sol               Contract uji validasi environment
├── test/
│   └── PetHealthRecord.test.js Unit test skenario Tabel 1.1
├── scripts/
│   ├── deploy.js               Deploy PetHealthRecord ke Ganache
│   ├── deploy-hello.js         Deploy contract uji
│   ├── seed.js                 Isi data contoh untuk demonstrasi
│   └── test-ipfs.js            Uji upload dokumen ke IPFS
├── frontend/
│   ├── index.html              Antarmuka aplikasi Web3
│   ├── app.js                  Logika web3.js dan IPFS
│   ├── style.css               Gaya tampilan
│   └── contract-address.json   Alamat contract hasil deploy
└── docs/
    ├── arsitektur.md           Dokumen ini
    └── akun-ganache.md         Pemetaan akun dan peran
```

## 5. Pemetaan ke Pengujian Sistem

| Butir Pengujian (Bab 1.6.3) | Komponen yang Diuji |
|---|---|
| a. Fungsi smart contract | `test/PetHealthRecord.test.js` |
| b. Komunikasi Web3 dengan blockchain | `frontend/app.js` |
| c. Autentikasi dan hak akses | Modifier `onlyVet`, `onlyAuthorized` |
| d. Integritas dan immutability | Tidak adanya fungsi update dan delete |
| e. Integrasi IPFS dan verifikasi CID | `scripts/test-ipfs.js`, `frontend/app.js` |
