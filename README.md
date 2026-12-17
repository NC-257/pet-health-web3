# Aplikasi Web3 Pencatatan Riwayat Kesehatan Binatang Peliharaan

Tugas Akhir — **Nicholas Chandra (C11220003)**
Program Studi Teknik Elektro, Fakultas Teknologi Industri, Universitas Kristen Petra
Dosen Pembimbing: Petrus Santoso, S.T., M.Sc.

Aplikasi Web3 berbasis *smart contract* untuk mencatat riwayat kesehatan binatang
peliharaan. Data rekam medis disimpan pada blockchain, sedangkan dokumen hasil
laboratorium disimpan pada jaringan IPFS dan direferensikan melalui CID.

---

## Teknologi

| Komponen | Teknologi |
|---|---|
| Smart contract | Solidity 0.8.24 |
| Kerangka kerja | Hardhat 2.22 |
| Blockchain | Ganache (EVM lokal, chain ID 1337) |
| Autentikasi | MetaMask |
| Komunikasi frontend | web3.js 4.x |
| Penyimpanan dokumen | IPFS melalui Pinata |

## Struktur Proyek

```
contracts/PetHealthRecord.sol     Smart contract utama
test/PetHealthRecord.test.js      Unit test enam skenario Tabel 1.1
scripts/deploy.js                 Deploy dan pendaftaran peran
scripts/seed.js                   Data contoh untuk demonstrasi
scripts/test-ipfs.js              Uji unggah dokumen ke IPFS
frontend/                         Antarmuka aplikasi Web3
docs/arsitektur.md                Rancangan teknis sistem
docs/akun-ganache.md              Pemetaan akun dan peran pengguna
```

## Cara Menjalankan

### 1. Persiapan

```bash
npm install
cp .env.example .env     # lalu isi private key dari Ganache
```

### 2. Jalankan Ganache

Buka terminal tersendiri dan biarkan tetap berjalan:

```bash
ganache --port 7545 --chain.chainId 1337 --wallet.deterministic --wallet.totalAccounts 5
```

Flag `--wallet.deterministic` wajib digunakan agar alamat akun tidak berubah
setiap kali Ganache dinyalakan ulang.

### 3. Compile dan Uji Smart Contract

```bash
npx hardhat compile
npx hardhat test
```

### 4. Deploy ke Ganache

```bash
npx hardhat run scripts/deploy.js --network ganache
```

Script ini sekaligus mendaftarkan peran dokter hewan dan pemilik, serta
menuliskan alamat contract dan ABI ke folder `frontend/`.

Untuk mengisi data contoh bagi keperluan demonstrasi:

```bash
npx hardhat run scripts/seed.js --network ganache
```

### 5. Jalankan Frontend

```bash
npx http-server frontend -p 5173
```

Lalu buka `http://localhost:5173` pada peramban yang telah memasang MetaMask.

Frontend harus diakses melalui server HTTP, bukan dengan membuka berkas
`index.html` secara langsung, karena aplikasi memuat `contract-abi.json`
menggunakan `fetch`.

### 6. Konfigurasi MetaMask

| Isian | Nilai |
|---|---|
| Network name | Ganache Local |
| New RPC URL | `http://127.0.0.1:7545` |
| Chain ID | `1337` |
| Currency symbol | ETH |

Import akun index 1 (Dokter Hewan A) dan index 3 (Pemilik Hewan A) menggunakan
private key dari Ganache. Rincian pemetaan akun ada pada `docs/akun-ganache.md`.

### 7. Unggah Dokumen ke IPFS

Isi `PINATA_JWT` pada `.env` untuk pengujian melalui script, dan pada konstanta
`PINATA_JWT` di `frontend/app.js` untuk pengunggahan melalui antarmuka.

```bash
node scripts/test-ipfs.js
```

---

## Peran Pengguna

| Peran | Hak Akses |
|---|---|
| Admin (deployer) | Mendaftarkan dokter hewan dan pemilik |
| Dokter Hewan | Registrasi hewan, menambah rekam medis, melihat seluruh riwayat |
| Pemilik | Hanya melihat riwayat hewan miliknya sendiri |

## Sifat Immutability

Smart contract **tidak menyediakan fungsi untuk mengubah maupun menghapus**
rekam medis yang telah tersimpan. Setiap kunjungan pemeriksaan menghasilkan satu
`MedicalRecord` baru yang ditambahkan ke akhir array, sehingga riwayat
sebelumnya tetap utuh dan dapat ditelusuri secara kronologis.

Pembuktian sifat ini terdapat pada `test/PetHealthRecord.test.js`, yang disusun
mengikuti enam skenario pengujian pada Tabel 1.1 proposal:

| Skenario | Pengujian |
|---|---|
| Record awal | Rekam medis berhasil tersimpan beserta transaction hash |
| Percobaan mengubah record | Fungsi pengubah tidak tersedia, data lama tidak berubah |
| Percobaan menghapus record | Fungsi penghapus tidak tersedia, record tetap ada |
| Pencatatan baru | Record baru tersimpan tanpa mengubah record lama |
| Verifikasi histori | Seluruh record tersusun kronologis dan dapat ditelusuri |
| Verifikasi transaksi | Transaction hash, alamat pengirim, dan timestamp tercatat |

## Keamanan

Berkas `.env` berisi private key dan **tidak** ikut ter-commit. Verifikasi
dengan:

```bash
git check-ignore -v .env
```

Catatan: konstanta `PINATA_JWT` pada `frontend/app.js` dapat dibaca siapa pun
yang membuka halaman. Hal ini masih dapat diterima untuk pengujian pada jaringan
lokal, tetapi pada aplikasi produksi proses unggah harus dipindahkan ke sisi
server.
