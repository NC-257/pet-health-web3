# Pemetaan Akun Ganache dan Peran Pengguna

Jaringan pengembangan dijalankan dengan perintah berikut agar akun yang
dihasilkan selalu sama setiap kali Ganache dinyalakan ulang:

```bash
ganache --port 7545 --chain.chainId 1337 --wallet.deterministic --wallet.totalAccounts 5
```

Flag `--wallet.deterministic` bersifat wajib. Tanpa flag tersebut, alamat dan
private key berubah setiap kali Ganache di-restart, sehingga konfigurasi
MetaMask dan file `.env` harus disiapkan ulang.

## Pembagian Peran

| Index | Variabel di `.env` | Peran dalam Sistem | Hak Akses |
|---|---|---|---|
| 0 | `DEPLOYER_PK` | Admin / deployer contract | Mendaftarkan dokter hewan dan pemilik |
| 1 | `VET_A_PK` | Dokter Hewan A | Registrasi hewan, menambah dan melihat rekam medis |
| 2 | `VET_B_PK` | Dokter Hewan B | Registrasi hewan, menambah dan melihat rekam medis |
| 3 | `OWNER_A_PK` | Pemilik Hewan A | Melihat riwayat hewan miliknya sendiri |
| 4 | `OWNER_B_PK` | Pemilik Hewan B | Melihat riwayat hewan miliknya sendiri |

Pembagian ini dipakai langsung pada pengujian hak akses (Bab 1.6.3 butir c).
Pemilik B digunakan sebagai pembanding negatif: akun tersebut harus ditolak
ketika mencoba membaca rekam medis hewan milik Pemilik A.

## Konfigurasi MetaMask

Jaringan kustom yang perlu ditambahkan pada MetaMask:

| Isian | Nilai |
|---|---|
| Network name | Ganache Local |
| New RPC URL | `http://127.0.0.1:7545` |
| Chain ID | `1337` |
| Currency symbol | ETH |

Akun yang perlu di-import untuk demonstrasi minimal adalah index 1 (Dokter
Hewan A) dan index 3 (Pemilik Hewan A). Beri nama kedua akun tersebut di
MetaMask agar tidak tertukar saat pengujian.

## Catatan Operasional

Setiap kali Ganache di-restart, nonce akun pada MetaMask menjadi tidak sinkron
dan transaksi akan gagal. Penyelesaiannya ada pada MetaMask melalui
Settings → Advanced → Clear activity tab data.

## Keamanan

File `.env` berisi private key dan **tidak boleh** ikut ter-commit. Hal ini
sudah dicegah melalui `.gitignore` dan dapat diverifikasi dengan:

```bash
git check-ignore -v .env
```
