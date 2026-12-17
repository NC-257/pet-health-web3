# Aplikasi Android — Rekam Medis Binatang Peliharaan

Versi Android dari aplikasi Web3 pencatatan riwayat kesehatan binatang
peliharaan. Dibangun dengan Android Studio, Kotlin, dan pustaka web3j.

Tugas Akhir — **Nicholas Chandra (C11220003)**
Program Studi Teknik Elektro, Universitas Kristen Petra

---

## Rancangan

Aplikasi ini **bukan** sekadar pembungkus halaman web. Bagian yang berjalan
secara native adalah bagian yang menggantikan peran MetaMask:

| Lapisan | Berjalan di | Berkas |
|---|---|---|
| Antarmuka pencatatan | WebView, HTML + web3.js | `frontend/` pada Web Server laptop |
| Penyedia Web3 (pengganti MetaMask) | Kotlin native | `EthereumBridge.kt` |
| Penandatanganan transaksi | Kotlin native, web3j | `EthereumBridge.kt` |
| Penyimpanan private key | Android Keystore | `WalletManager.kt` |
| Klien JSON-RPC ke Ganache | Kotlin native, OkHttp | `RpcClient.kt` |
| Pengaturan koneksi | Kotlin native, Material 3 | `SettingsActivity.kt` |

Berkas antarmuka **tidak disalin ke dalam APK**. WebView memuatnya dari Web
Server yang sama dengan yang dipakai aplikasi versi web, sehingga pada
keseluruhan sistem hanya ada satu salinan `index.html`, `app.js`, `style.css`,
dan `dataset-klinis.js`, yaitu yang ada di folder `frontend/`.

Alasan rancangan ini: ekstensi MetaMask tidak tersedia di Android. Peran
MetaMask — menyimpan identitas, menandatangani transaksi, dan menyediakan objek
`window.ethereum` — diambil alih oleh kode Kotlin. Dengan begitu **library
web3.js tetap dipakai** sesuai Bab 2.8 proposal, dan berkas `app.js` berjalan
tanpa perubahan logika.

### Alur satu transaksi

```
app.js  ──web3.js──>  window.ethereum        (android-provider.js)
                            │
                            │ JSON-RPC
                            v
                      EthereumBridge.kt      (Kotlin, thread terpisah)
                            │
         ┌──────────────────┴──────────────────┐
         │                                     │
  eth_sendTransaction                  metode lainnya
         │                                     │
  tanda tangan web3j                    diteruskan apa adanya
  (private key lokal)                          │
         │                                     │
         └──────────> RpcClient.kt <───────────┘
                            │
                            v
                   Ganache (http://10.0.2.2:7545)

Halaman antarmuka sendiri datang dari jalur yang terpisah:

  WebView  ──HTTP──>  Web Server laptop (http://10.0.2.2:8080/index.html)
```

Private key tidak pernah dikirim ke jaringan. Yang dikirim ke node hanyalah
transaksi yang sudah ditandatangani melalui `eth_sendRawTransaction`.

---

## Cara Menjalankan

### 1. Siapkan blockchain dan smart contract lebih dulu

Dari folder induk proyek, bukan folder ini:

```bash
# Terminal 1 — biarkan berjalan
ganache --port 7545 --chain.chainId 1337 --wallet.deterministic --wallet.totalAccounts 5

# Terminal 2
npm install
npx hardhat compile
npx hardhat test
npx hardhat run scripts/deploy.js --network ganache
npx hardhat run scripts/seed.js --network ganache
```

Catat **alamat contract** dari keluaran perintah deploy.

### 2. Jalankan Web Server untuk folder `frontend`

Aplikasi Android memuat antarmukanya dari sini, sama seperti versi web. Dari
folder induk proyek:

```bash
# Terminal 3 — biarkan berjalan
npx serve frontend -l 8080
```

Tidak ada berkas yang perlu disalin. `contract-abi.json` dan
`contract-address.json` dibaca langsung dari Web Server ini, sehingga hasil
deploy terbaru otomatis terpakai di kedua aplikasi.

Pastikan Web Server mendengarkan pada semua antarmuka jaringan, bukan hanya
`localhost`, agar dapat dihubungi dari ponsel. `npx serve` sudah melakukannya
secara bawaan.

### 3. Buka proyek di Android Studio

Buka folder `android/` sebagai proyek, lalu tunggu Gradle Sync selesai.
Gradle akan mengunduh dependency pada proses sync pertama, sehingga komputer
perlu terhubung internet.

Berkas `gradle-wrapper.jar` sengaja tidak disertakan karena berupa berkas biner.
Android Studio akan membuatnya sendiri saat sync. Bila ingin memakai `./gradlew`
dari terminal, jalankan lebih dulu:

```bash
gradle wrapper --gradle-version 8.7
```

### 4. Jalankan aplikasi

Jalankan pada emulator Android (API 26 ke atas) atau perangkat fisik.

### 5. Isi pengaturan koneksi

Buka menu titik tiga → **Pengaturan**, lalu isi:

| Isian | Nilai |
|---|---|
| Alamat Web Server | `http://10.0.2.2:8080` untuk emulator |
| Alamat RPC Ganache | `http://10.0.2.2:7545` untuk emulator |
| Alamat Smart Contract | **Kosongkan.** Diambil otomatis dari Web Server |
| Private Key | Private key akun Ganache sesuai peran yang ingin diuji |

Isian Alamat Smart Contract hanya diisi bila ingin menunjuk contract lain
tanpa menyentuh Web Server. Bila dikosongkan, alamat diambil dari
`contract-address.json` pada Web Server, sehingga tidak perlu diketik ulang
setiap kali deploy ulang.

Gunakan akun index 1 untuk menguji sebagai dokter hewan, atau index 3 untuk
menguji sebagai pemilik. Rinciannya ada pada `docs/akun-ganache.md`.

Tekan **Simpan dan Hubungkan**, lalu tekan tombol **Hubungkan Wallet** pada
halaman aplikasi.

---

## Catatan Penting

**Alamat pada perangkat fisik.** Nilai `10.0.2.2` hanya berlaku pada emulator,
yang memetakannya ke `localhost` komputer host. Pada perangkat fisik, **kedua**
isian alamat perlu diganti dengan alamat IP LAN laptop, misalnya
`http://192.168.1.10:8080` dan `http://192.168.1.10:7545`. Laptop dan perangkat
harus berada pada jaringan Wi-Fi yang sama, dan Ganache perlu dijalankan dengan
`--host 0.0.0.0` agar dapat diakses dari luar laptop.

Pada Wi-Fi kampus yang mengisolasi antarperangkat, cara yang lebih dapat
diandalkan adalah menghubungkan ponsel ke laptop dengan kabel USB lalu
menjalankan:

```bash
adb reverse tcp:8080 tcp:8080
adb reverse tcp:7545 tcp:7545
```

Setelah itu kedua isian diisi `http://127.0.0.1:8080` dan
`http://127.0.0.1:7545`.

**Aplikasi memerlukan Web Server laptop.** Karena antarmuka tidak lagi ikut
dibungkus ke dalam APK, aplikasi menampilkan halaman penjelasan bila Web Server
tidak dapat dihubungi. Jalankan Web Server lebih dahulu, lalu pilih menu
**Muat Ulang**.

**web3.js.** Berkas `frontend/web3.min.js` sudah disertakan, sehingga aplikasi
berjalan tanpa koneksi internet. Bila berkas itu hilang, halaman otomatis
mengambilnya dari CDN sebagai cadangan.

**Private key di dalam aplikasi.** Private key disimpan terenkripsi melalui
Android Keystore dan tidak pernah dikirim ke jaringan. Meski begitu, pendekatan
memasukkan private key secara langsung hanya layak untuk lingkungan pengujian.
Pada aplikasi sungguhan, identitas sebaiknya ditangani melalui WalletConnect ke
aplikasi MetaMask mobile. Hal ini perlu disebutkan pada bagian Saran laporan.

**JWT Pinata.** Konstanta `PINATA_JWT` pada `frontend/app.js` dapat dibaca siapa
pun yang membuka halaman pada Web Server. Untuk pengujian Tugas Akhir hal ini
masih dapat diterima, tetapi perlu dicatat sebagai keterbatasan.

---

## Status Pengujian

| Tahapan | Status |
|---|---|
| Gradle Sync | **Belum pernah dijalankan** |
| Build APK | **Belum pernah dijalankan** |
| Uji pada emulator | **Belum pernah dijalankan** |
| Uji pada perangkat fisik | **Belum pernah dijalankan** |

Seluruh kode pada folder ini ditulis tanpa pernah di-compile, karena lingkungan
tempat kode disusun tidak memiliki Android SDK. Yang sudah diperiksa hanyalah
keabsahan struktur XML, kesesuaian seluruh rujukan `R.string`, `R.id`, dan View
Binding terhadap berkas resource, serta sintaks berkas JavaScript.

Galat compile pada percobaan build pertama adalah hal yang wajar terjadi.
