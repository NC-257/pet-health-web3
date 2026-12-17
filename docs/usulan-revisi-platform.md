# Usulan Revisi: Platform Aplikasi Menjadi Android

Dokumen ringkas untuk dibawa saat konsultasi dengan dosen pembimbing.

Nicholas Chandra (C11220003) — 23 November 2026

---

## 1. Yang Diusulkan Berubah

Aplikasi yang akan diuji dibangun sebagai **aplikasi Android** menggunakan
Android Studio, menggantikan rencana semula berupa aplikasi web yang diakses
melalui peramban.

## 2. Bagian Proposal yang Terpengaruh

| Bagian | Isi Sekarang | Usulan |
|---|---|---|
| Bab 2.7 | MetaMask sebagai ekstensi peramban untuk autentikasi | Wallet native di dalam aplikasi Android; private key disimpan melalui Android Keystore |
| Bab 2.8 | Web3.js sebagai media komunikasi frontend dengan blockchain | **Tidak berubah.** Web3.js tetap dipakai di dalam WebView |
| Bab 2 (tambahan) | — | Perlu sub bab baru: pengembangan Android dan pustaka web3j |
| Bab 1.6.3 butir c | Pengujian autentikasi menggunakan MetaMask | Pengujian autentikasi menggunakan wallet native |
| Pembiayaan butir 1 | Domain + Hosting Aplikasi | Tidak lagi diperlukan; diganti perangkat Android untuk pengujian |
| Jadwal | 10 tahapan | Perlu tambahan tahapan pembangunan aplikasi Android |

**Yang tidak berubah:** judul, rumusan masalah, seluruh batasan masalah, smart
contract, struktur data, Ganache sebagai jaringan, IPFS sebagai penyimpanan
dokumen, serta keenam skenario pengujian immutability pada Tabel 1.1.

## 3. Alasan Teknis Pemilihan Rancangan

Ekstensi MetaMask tidak tersedia pada Android. Tersedia tiga pilihan:

| Pilihan | Keterangan |
|---|---|
| WebView + wallet native (**dipilih**) | Web3.js tetap dipakai sehingga Bab 2.8 utuh. Peran MetaMask digantikan kelas Kotlin yang menyediakan `window.ethereum` dan menandatangani transaksi dengan web3j |
| Native penuh + web3j | Web3.js hilang sepenuhnya, sehingga Bab 2.8 ikut gugur. Pengerjaan ulang antarmuka dari nol |
| WalletConnect ke MetaMask mobile | MetaMask tetap dipakai, tetapi memerlukan relay server dan akun WalletConnect Cloud, serta menambah titik kegagalan pada waktu yang tersisa |

Pilihan pertama diambil karena menjaga sebanyak mungkin isi proposal tetap
berlaku, sekaligus menghasilkan aplikasi Android yang dapat diuji langsung oleh
dokter hewan dan pemilik binatang peliharaan pada perangkat mereka.

## 4. Keterbatasan yang Perlu Dicatat pada Laporan

1. Private key dimasukkan secara manual ke dalam aplikasi. Layak untuk
   lingkungan pengujian, tetapi bukan praktik yang aman untuk aplikasi
   sungguhan. Perlu masuk bagian Saran, dengan WalletConnect sebagai
   pengembangan lanjutan.
2. JWT Pinata ikut terbundel ke dalam APK dan dapat dibaca melalui pembongkaran
   berkas aplikasi. Pada aplikasi sungguhan, proses unggah perlu dipindahkan ke
   sisi server.
3. Aplikasi hanya dapat menghubungi Ganache pada jaringan lokal yang sama,
   sehingga pengujian oleh responden harus dilakukan pada satu jaringan Wi-Fi
   bersama laptop pengembang.

## 5. Pertanyaan untuk Dosen Pembimbing

1. Apakah perubahan platform ini disetujui, dan apakah proposal perlu direvisi
   secara resmi atau cukup dijelaskan pada laporan akhir?
2. Apakah pendekatan WebView dengan wallet native dapat diterima, ataukah
   diharapkan aplikasi native penuh tanpa WebView?
3. Dengan sisa waktu menuju 18 Desember 2026, apakah ruang lingkup pengujian
   perlu dipersempit, misalnya jumlah responden survei dikurangi?

## 6. Status Pengerjaan per 23 November 2026

| Komponen | Kode | Terverifikasi |
|---|---|---|
| Smart contract | Selesai | **Belum pernah di-compile** |
| Unit test 6 skenario Tabel 1.1 | Selesai | **Belum pernah dijalankan** |
| Frontend web3.js | Selesai | Belum |
| Aplikasi Android | Selesai | **Belum pernah di-build** |
| Pengujian sistem | Belum | — |
| Laporan, video, jurnal | Belum | — |

Progres kode tertulis 76 persen, tetapi progres yang benar-benar terverifikasi
baru 25 persen. Angka kedua inilah yang lebih jujur menggambarkan keadaan.
