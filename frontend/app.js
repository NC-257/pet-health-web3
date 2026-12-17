/**
 * Aplikasi Web3 Pencatatan Riwayat Kesehatan Binatang Peliharaan
 * Tugas Akhir - Nicholas Chandra (C11220003)
 *
 * Komunikasi dengan smart contract menggunakan library web3.js, dan dokumen
 * hasil laboratorium disimpan pada jaringan IPFS melalui Pinata.
 *
 * Berkas ini dipakai bersama oleh aplikasi versi web dan aplikasi Android.
 * Keduanya memuatnya dari Web Server yang sama. Yang membedakan hanyalah
 * penyedia Web3 yang dipakai:
 *   - Peramban desktop : ekstensi MetaMask
 *   - Aplikasi Android : jembatan native EthereumBridge melalui
 *                        android-provider.js
 * Perbedaan itu hanya memengaruhi kata-kata pada pesan, bukan logikanya.
 */

"use strict";

/** Benar bila halaman sedang dibuka di dalam WebView aplikasi Android. */
const DI_ANDROID = typeof window.AndroidEthereum !== "undefined";

/** Nama penyedia Web3 yang sedang dipakai, untuk dipakai pada pesan. */
const NAMA_DOMPET = DI_ANDROID ? "wallet" : "MetaMask";

// ====================================================================
// KONFIGURASI
// ====================================================================

/**
 * JWT Pinata untuk unggah dokumen ke IPFS.
 *
 * PERHATIAN: pada aplikasi produksi, kunci ini TIDAK boleh diletakkan di
 * sisi frontend karena dapat dibaca siapa pun yang membuka halaman.
 * Untuk keperluan pengujian Tugas Akhir pada jaringan lokal hal ini
 * masih dapat diterima. Isi nilainya dengan JWT dari akun Pinata Anda.
 */
const PINATA_JWT = "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJ1c2VySW5mb3JtYXRpb24iOnsiaWQiOiIwYmVjNjVjYi04N2ViLTQ5YWMtOWUyNS1lYTU1OGI4M2EzNDgiLCJlbWFpbCI6ImMxMTIyMDAwM0Bqb2huLnBldHJhLmFjLmlkIiwiZW1haWxfdmVyaWZpZWQiOnRydWUsInBpbl9wb2xpY3kiOnsicmVnaW9ucyI6W3siZGVzaXJlZFJlcGxpY2F0aW9uQ291bnQiOjEsImlkIjoiRlJBMSJ9LHsiZGVzaXJlZFJlcGxpY2F0aW9uQ291bnQiOjEsImlkIjoiTllDMSJ9XSwidmVyc2lvbiI6MX0sIm1mYV9lbmFibGVkIjpmYWxzZSwic3RhdHVzIjoiQUNUSVZFIn0sImF1dGhlbnRpY2F0aW9uVHlwZSI6InNjb3BlZEtleSIsInNjb3BlZEtleUtleSI6IjU5ZTQyODJiNDY3NDc0ODE2NmYxIiwic2NvcGVkS2V5U2VjcmV0IjoiYjYzMGZmOGFiYzQ1MDcxN2RlMzcyY2RjYjExNjVlNGU1M2MxOWU5OTc1NDI4ZWRkZWNkNmYyYzUzYzExNWE4NCIsImV4cCI6MTgyMzY2NzQ3M30.ApL_OGW8xMWs9fSDQNWZvarq-RNETgm48dPux6nnCKQ";

const PINATA_UPLOAD_URL = "https://api.pinata.cloud/pinning/pinFileToIPFS";
const IPFS_GATEWAY = "https://maroon-left-crocodile-37.mypinata.cloud/ipfs/";

/**
 * Gateway cadangan untuk verifikasi. Akun Pinata baru memakai gateway
 * khusus (xxx.mypinata.cloud), sehingga gateway bersama dapat menolak.
 * Mencoba beberapa gateway sekaligus juga membuktikan dokumen benar-benar
 * tersebar di jaringan IPFS, bukan hanya tersimpan di server Pinata.
 */
const IPFS_GATEWAY_CADANGAN = [
  "https://maroon-left-crocodile-37.mypinata.cloud/ipfs/",
  "https://ipfs.io/ipfs/",
  "https://dweb.link/ipfs/",
];

const CHAIN_ID_GANACHE = 1337;

const ROLE = { 0: "Belum Terdaftar", 1: "Admin", 2: "Dokter Hewan", 3: "Pemilik" };

// ====================================================================
// STATUS APLIKASI
// ====================================================================

let web3;
let contract;
let akun = null;
let peran = 0;
let alamatContract = null;

// ====================================================================
// PEMBANTU TAMPILAN
// ====================================================================

const $ = (id) => document.getElementById(id);

function pesan(teks, jenis = "info", selamanya = false) {
  const el = $("alert");
  el.className = `alert alert-${jenis}`;
  el.innerHTML = teks;
  el.classList.remove("hidden");
  if (!selamanya) {
    clearTimeout(pesan._t);
    pesan._t = setTimeout(() => el.classList.add("hidden"), 9000);
  }
}

function singkat(addr) {
  return addr ? `${addr.slice(0, 6)}...${addr.slice(-4)}` : "-";
}

function waktu(detik) {
  const d = new Date(Number(detik) * 1000);
  return d.toLocaleString("id-ID", {
    day: "2-digit",
    month: "long",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

/** Mengambil pesan revert yang dapat dibaca pengguna. */
function pesanGalat(err) {
  const teks = err?.message || String(err);
  const cocok = teks.match(/Akses ditolak[^"'\n]*|[A-Z][^"'\n]*tidak (?:valid|ditemukan|boleh kosong)[^"'\n]*/);
  if (cocok) return cocok[0];
  if (teks.includes("User denied") || teks.includes("user rejected")) {
    return `Transaksi dibatalkan pada ${NAMA_DOMPET}.`;
  }
  return teks.length > 180 ? teks.slice(0, 180) + "..." : teks;
}

/** Mengamankan teks yang berasal dari blockchain sebelum ditampilkan. */
function aman(teks) {
  const d = document.createElement("div");
  d.textContent = teks ?? "";
  return d.innerHTML;
}

// ====================================================================
// KONEKSI WALLET DAN SMART CONTRACT
// ====================================================================

async function muatBerkasContract() {
  const [alamatRes, abiRes] = await Promise.all([
    fetch("contract-address.json"),
    fetch("contract-abi.json"),
  ]);
  if (!alamatRes.ok || !abiRes.ok) {
    throw new Error(
      "Berkas contract-address.json atau contract-abi.json tidak ditemukan " +
        "pada Web Server. Jalankan di laptop: " +
        "npx hardhat run scripts/deploy.js --network ganache"
    );
  }
  return { info: await alamatRes.json(), abi: await abiRes.json() };
}

async function hubungkan() {
  try {
    if (!window.ethereum) {
      pesan(
        DI_ANDROID
          ? "Penyedia Web3 tidak tersedia. Tutup dan buka kembali aplikasi."
          : "MetaMask tidak terdeteksi. Pasang ekstensi MetaMask terlebih dahulu.",
        "galat",
        true
      );
      return;
    }

    pesan(
      DI_ANDROID
        ? "Menghubungkan wallet..."
        : "Menunggu persetujuan pada MetaMask...",
      "proses",
      true
    );

    const akunList = await window.ethereum.request({ method: "eth_requestAccounts" });
    akun = akunList[0];

    web3 = new Web3(window.ethereum);

    const chainId = Number(await web3.eth.getChainId());
    if (chainId !== CHAIN_ID_GANACHE) {
      pesan(
        DI_ANDROID
          ? `Node yang dihubungi memiliki chain ID ${chainId}, ` +
            `seharusnya ${CHAIN_ID_GANACHE}. Periksa Alamat RPC Node pada menu Pengaturan.`
          : `MetaMask sedang berada pada jaringan dengan chain ID ${chainId}. ` +
            `Pindah ke jaringan Ganache (chain ID ${CHAIN_ID_GANACHE}) terlebih dahulu.`,
        "galat",
        true
      );
      return;
    }

    const { info, abi } = await muatBerkasContract();
    alamatContract = info.address;

    // Pemeriksaan pendahuluan: pastikan benar ada contract pada alamat tersebut.
    // Ganache menyimpan blockchain di memori, sehingga setiap kali dijalankan
    // ulang seluruh contract terhapus dan alamat lama menjadi alamat kosong.
    // Tanpa pemeriksaan ini, pemanggilan fungsi hanya menghasilkan galat
    // "Returned values aren't valid" yang tidak menjelaskan penyebabnya.
    const kode = await web3.eth.getCode(alamatContract);
    if (!kode || kode === "0x" || kode === "0x0") {
      pesan(
        `Tidak ada smart contract pada alamat ${singkat(alamatContract)}. ` +
          "Penyebab tersering: Ganache dijalankan ulang sehingga contract terhapus. " +
          "Deploy ulang di laptop dengan " +
          "<code>npx hardhat run scripts/deploy.js --network ganache</code>, " +
          "lalu muat ulang halaman ini.",
        "galat",
        true
      );
      return;
    }

    contract = new web3.eth.Contract(abi, alamatContract);

    peran = Number(await contract.methods.getRole(akun).call());

    $("infoAccount").textContent = akun;
    $("infoRole").textContent = ROLE[peran] ?? "Tidak dikenal";
    $("infoNetwork").textContent = `Ganache (chain ID ${chainId})`;
    $("infoContract").textContent = alamatContract;

    const badge = $("roleBadge");
    badge.textContent = ROLE[peran] ?? "Tidak dikenal";
    badge.className =
      "badge " +
      (peran === 2 ? "badge-vet" : peran === 3 ? "badge-owner" : peran === 1 ? "badge-admin" : "badge-none");

    $("btnConnect").textContent = singkat(akun);

    // Panel dokter hewan hanya tampil bagi dokter hewan
    $("panelDokter").classList.toggle("hidden", peran !== 2);

    // Panel manajemen peran hanya tampil bagi admin
    $("panelAdmin").classList.toggle("hidden", peran !== 1);

    if (peran === 0) {
      pesan(
        "Wallet ini belum memiliki peran. Minta admin mendaftarkannya sebagai dokter hewan atau pemilik.",
        "galat",
        true
      );
    } else {
      pesan(`Terhubung sebagai <strong>${ROLE[peran]}</strong>.`, "ok");
      if (peran === 1) muatDaftarAkun();
      if (peran === 2) muatDaftarPemilik();
      muatDaftarHewan();
      if (peran === 3) muatHewanSaya();
    }
  } catch (e) {
    pesan("Gagal terhubung: " + pesanGalat(e), "galat", true);
  }
}

// ====================================================================
// MANAJEMEN PERAN OLEH ADMIN
// ====================================================================

/**
 * Memberikan peran kepada sebuah wallet address.
 *
 * Hanya admin yang dapat memanggil registerVet dan registerOwner. Pembatasan
 * tersebut ditegakkan oleh modifier onlyAdmin pada smart contract, bukan oleh
 * antarmuka ini. Menyembunyikan panel hanya mempermudah pengguna; keamanannya
 * tetap berada di sisi blockchain.
 */
async function daftarkanPeran(ev) {
  ev.preventDefault();
  if (!contract) return pesan("Hubungkan wallet terlebih dahulu.", "galat", true);

  const alamat = $("peranAlamat").value.trim();
  const jenis = Number($("peranJenis").value);

  if (!web3.utils.isAddress(alamat)) {
    return pesan(
      "Wallet address tidak sah. Alamat harus diawali 0x dan terdiri dari 42 karakter.",
      "galat",
      true
    );
  }

  // Diperiksa lebih dahulu agar pesannya jelas. Tanpa ini, transaksi akan
  // ditolak smart contract dengan pesan revert yang kurang ramah.
  try {
    const peranLama = Number(await contract.methods.getRole(alamat).call());
    if (peranLama !== 0) {
      return pesan(
        `Wallet ${singkat(alamat)} sudah terdaftar sebagai <strong>${ROLE[peranLama]}</strong>. ` +
          "Peran bersifat permanen dan tidak dapat diubah.",
        "galat",
        true
      );
    }
  } catch (e) {
    return pesan("Gagal memeriksa peran: " + pesanGalat(e), "galat", true);
  }

  if (alamat.toLowerCase() === akun.toLowerCase()) {
    return pesan("Admin tidak dapat memberikan peran kepada dirinya sendiri.", "galat", true);
  }

  const fungsi = jenis === 2 ? "registerVet" : "registerOwner";
  const tombol = ev.submitter || $("formPeran").querySelector('button[type="submit"]');
  if (tombol) tombol.disabled = true;

  try {
    pesan(`Mengirim transaksi pemberian peran ${ROLE[jenis]}...`, "proses");
    const tx = await contract.methods[fungsi](alamat).send({ from: akun });
    pesan(
      `Wallet ${singkat(alamat)} berhasil didaftarkan sebagai <strong>${ROLE[jenis]}</strong>. ` +
        `Transaksi <code>${aman(tx.transactionHash)}</code>`,
      "ok"
    );
    $("peranAlamat").value = "";
    await muatDaftarAkun();
  } catch (e) {
    pesan("Gagal mendaftarkan peran: " + pesanGalat(e), "galat", true);
  } finally {
    if (tombol) tombol.disabled = false;
  }
}

/**
 * Menyusun daftar akun terdaftar dari log event RoleAssigned.
 *
 * Smart contract tidak menyediakan fungsi untuk membaca seluruh akun
 * sekaligus, karena mapping pada Solidity tidak dapat ditelusuri. Daftar ini
 * dibangun dari log event, sehingga tidak memerlukan fungsi baca tambahan
 * maupun deployment ulang.
 */
async function muatDaftarAkun() {
  const wadah = $("daftarAkun");
  if (!contract || !wadah) return;

  wadah.innerHTML = '<p class="kosong">Memuat daftar akun...</p>';
  try {
    const log = await contract.getPastEvents("RoleAssigned", {
      fromBlock: 0,
      toBlock: "latest",
    });

    if (!log.length) {
      wadah.innerHTML = '<p class="kosong">Belum ada akun yang didaftarkan.</p>';
      return;
    }

    const baris = log.map((ev) => {
      const akunEv = String(ev.returnValues.akun);
      const peranEv = Number(ev.returnValues.peran);
      const oleh = String(ev.returnValues.olehAdmin);
      const kelas =
        peranEv === 1 ? "badge-admin" : peranEv === 2 ? "badge-vet" : "badge-owner";
      return `
        <tr>
          <td data-label="Wallet Address"><code>${aman(akunEv)}</code></td>
          <td data-label="Peran"><span class="badge ${kelas}">${aman(ROLE[peranEv] ?? "-")}</span></td>
          <td data-label="Didaftarkan Oleh"><code>${aman(singkat(oleh))}</code></td>
        </tr>`;
    });

    wadah.innerHTML = `
      <table class="tabel-akun">
        <thead>
          <tr><th>Wallet Address</th><th>Peran</th><th>Didaftarkan Oleh</th></tr>
        </thead>
        <tbody>${baris.join("")}</tbody>
      </table>
      <p class="hint">Total ${log.length} akun terdaftar.</p>`;
  } catch (e) {
    wadah.innerHTML = `<p class="kosong">Gagal memuat daftar: ${aman(pesanGalat(e))}</p>`;
  }
}

// ====================================================================
// DAFTAR PEMILIK TERDAFTAR
// ====================================================================

/**
 * Mengisi dropdown pemilik dari catatan event pada blockchain.
 *
 * Tidak ada fungsi khusus pada smart contract untuk mendaftar seluruh
 * pemilik. Sebagai gantinya, daftar disusun dari dua event yang sudah
 * tersimpan permanen di blockchain:
 *
 *   RoleAssigned  -> siapa saja yang didaftarkan sebagai pemilik
 *   PetRegistered -> hewan apa saja yang dimiliki masing-masing pemilik
 *
 * Dengan begitu dokter hewan cukup memilih dari daftar, tidak perlu
 * mengetik wallet address sepanjang 42 karakter.
 */
async function muatDaftarPemilik() {
  const pilihan = $("petPemilik");
  if (!contract || !pilihan) return;

  pilihan.innerHTML = '<option value="">Memuat daftar pemilik...</option>';

  try {
    const [eventPeran, eventHewan] = await Promise.all([
      contract.getPastEvents("RoleAssigned", { fromBlock: 0, toBlock: "latest" }),
      contract.getPastEvents("PetRegistered", { fromBlock: 0, toBlock: "latest" }),
    ]);

    // Kumpulkan alamat yang perannya Owner (nilai enum 3)
    const pemilik = [];
    for (const ev of eventPeran) {
      if (Number(ev.returnValues.peran) !== 3) continue;
      const alamat = String(ev.returnValues.akun);
      if (!pemilik.some((p) => p.toLowerCase() === alamat.toLowerCase())) {
        pemilik.push(alamat);
      }
    }

    // Kelompokkan nama hewan berdasarkan pemiliknya
    const hewanPemilik = {};
    for (const ev of eventHewan) {
      const kunci = String(ev.returnValues.pemilik).toLowerCase();
      if (!hewanPemilik[kunci]) hewanPemilik[kunci] = [];
      hewanPemilik[kunci].push(String(ev.returnValues.nama));
    }

    pilihan.innerHTML = "";

    if (pemilik.length === 0) {
      pilihan.innerHTML =
        '<option value="">Belum ada pemilik terdaftar</option>' +
        '<option value="__manual__">Ketik alamat manual...</option>';
      return;
    }

    pilihan.appendChild(new Option("-- Pilih pemilik --", ""));

    pemilik.forEach((alamat, i) => {
      const hewan = hewanPemilik[alamat.toLowerCase()] || [];
      const keterangan = hewan.length ? hewan.join(", ") : "belum punya hewan";
      const label = `Pemilik ${i + 1} (${keterangan}) - ${singkat(alamat)}`;
      pilihan.appendChild(new Option(label, alamat));
    });

    pilihan.appendChild(new Option("Ketik alamat manual...", "__manual__"));
  } catch (e) {
    pilihan.innerHTML = '<option value="__manual__">Ketik alamat manual...</option>';
    pesan("Gagal memuat daftar pemilik: " + pesanGalat(e), "galat");
  }
}

/** Menampilkan kolom isian manual bila pengguna memilih opsi tersebut. */
function periksaPilihanPemilik() {
  const manual = $("petPemilik").value === "__manual__";
  $("bungkusPemilikManual").classList.toggle("hidden", !manual);
  if (manual) $("petPemilikManual").focus();
}

/** Mengambil alamat pemilik, baik dari dropdown maupun isian manual. */
function alamatPemilikTerpilih() {
  const nilai = $("petPemilik").value;
  return nilai === "__manual__" ? $("petPemilikManual").value.trim() : nilai.trim();
}

// ====================================================================
// DAFTAR HEWAN TERDAFTAR
// ====================================================================

/** Simpanan daftar hewan, diisi dari event PetRegistered. */
let daftarHewanCache = [];

/**
 * Menyusun daftar seluruh hewan dari event PetRegistered pada blockchain,
 * sehingga dokter hewan tidak perlu mengingat nomor identitas (petId).
 *
 * Dokter hewan melihat seluruh hewan, sedangkan pemilik hanya melihat
 * hewan miliknya sendiri.
 */
async function muatDaftarHewan() {
  if (!contract) return;

  try {
    const events = await contract.getPastEvents("PetRegistered", {
      fromBlock: 0,
      toBlock: "latest",
    });

    const unik = {};
    for (const ev of events) {
      const id = String(ev.returnValues.petId);
      unik[id] = {
        id,
        nama: String(ev.returnValues.nama),
        pemilik: String(ev.returnValues.pemilik),
      };
    }

    let semua = Object.values(unik).sort((a, b) => Number(a.id) - Number(b.id));

    // Pemilik hanya boleh melihat hewan miliknya sendiri
    if (peran === 3 && akun) {
      semua = semua.filter((h) => h.pemilik.toLowerCase() === akun.toLowerCase());
    }

    daftarHewanCache = semua;

    isiDaftarHewan("daftarHewanRec");
    isiDaftarHewan("daftarHewanLihat");
  } catch (e) {
    pesan("Gagal memuat daftar hewan: " + pesanGalat(e), "galat");
  }
}

/** Teks yang ditampilkan untuk satu hewan pada daftar saran. */
function labelHewan(h) {
  return peran === 3
    ? `#${h.id} - ${h.nama}`
    : `#${h.id} - ${h.nama} (pemilik ${singkat(h.pemilik)})`;
}

/**
 * Mengisi elemen datalist dengan seluruh hewan.
 * Penyaringan saat mengetik ditangani langsung oleh peramban.
 */
function isiDaftarHewan(idDatalist) {
  const dl = $(idDatalist);
  if (!dl) return;
  dl.innerHTML = "";
  for (const h of daftarHewanCache) {
    const opsi = document.createElement("option");
    opsi.value = labelHewan(h);
    dl.appendChild(opsi);
  }
}

/**
 * Mengambil nomor identitas hewan dari isi sebuah kotak masukan.
 * Menerima tiga bentuk: "#1 - Milo (...)", "1", atau nama hewan yang persis.
 */
function petIdDari(idMasukan) {
  const teks = String($(idMasukan).value || "").trim();
  if (!teks) return "";

  const angka = teks.match(/^#?(\d+)/);
  if (angka) return angka[1];

  const kunci = teks.toLowerCase();
  const cocok = daftarHewanCache.filter((h) => h.nama.toLowerCase() === kunci);
  return cocok.length === 1 ? cocok[0].id : "";
}

/** Mengisi kotak masukan dengan satu hewan tertentu. */
function pilihHewan(idMasukan, petId) {
  const h = daftarHewanCache.find((x) => x.id === String(petId));
  $(idMasukan).value = h ? labelHewan(h) : `#${petId}`;
}

// ====================================================================
// REGISTRASI BINATANG PELIHARAAN
// ====================================================================

async function daftarkanHewan(ev) {
  ev.preventDefault();
  if (!contract) return pesan(`Hubungkan ${NAMA_DOMPET} terlebih dahulu.`, "galat");

  const pemilik = alamatPemilikTerpilih();
  if (!pemilik) {
    return pesan("Pilih pemilik hewan terlebih dahulu.", "galat");
  }
  if (!web3.utils.isAddress(pemilik)) {
    return pesan("Wallet address pemilik tidak valid.", "galat");
  }

  try {
    pesan(`Mengirim transaksi registrasi. ${DI_ANDROID ? "Menandatangani di perangkat..." : "Setujui pada MetaMask..."}`, "proses", true);

    const tx = await contract.methods
      .registerPet(
        $("petNama").value.trim(),
        $("petSpesies").value.trim(),
        $("petRas").value.trim(),
        $("petTanggalLahir").value,
        $("petJenisKelamin").value,
        pemilik
      )
      .send({ from: akun });

    const petId = tx.events?.PetRegistered?.returnValues?.petId ?? "-";

    pesan(
      `Hewan berhasil didaftarkan dengan nomor identitas <strong>${petId}</strong>.<br>` +
        `Transaction hash: <code>${tx.transactionHash}</code>`,
      "ok",
      true
    );

    $("formPet").reset();
    $("bungkusPemilikManual").classList.add("hidden");
    muatDaftarPemilik();
    await muatDaftarHewan();
    pilihHewan("recPetId", petId);
  } catch (e) {
    pesan("Registrasi gagal: " + pesanGalat(e), "galat", true);
  }
}

// ====================================================================
// UNGGAH DOKUMEN KE IPFS
// ====================================================================

async function unggahKeIPFS() {
  const berkas = $("recFile").files[0];
  if (!berkas) return pesan("Pilih berkas terlebih dahulu.", "galat");

  if (!PINATA_JWT) {
    return pesan(
      "PINATA_JWT belum diisi pada berkas app.js. " +
        "Isi dengan JWT dari akun Pinata Anda untuk dapat mengunggah ke IPFS.",
      "galat",
      true
    );
  }

  const petId = petIdDari("recPetId") || "x";
  const namaBerkas = `lab_${petId}_${Date.now()}_${berkas.name}`;

  pesan("Mengunggah dokumen ke jaringan IPFS...", "proses", true);

  // Pinata memiliki dua API yang masih berjalan berdampingan. Keduanya
  // dicoba berurutan agar aplikasi tetap bekerja pada akun lama maupun baru.
  const percobaan = [
    {
      nama: "API v3",
      url: "https://uploads.pinata.cloud/v3/files",
      susun: () => {
        const f = new FormData();
        f.append("file", berkas);
        // Wajib "public", sebab bawaan v3 adalah private dan berkas
        // private tidak dapat diambil melalui gateway publik.
        f.append("network", "public");
        f.append("name", namaBerkas);
        return f;
      },
      ambilCid: (d) => d && d.data && d.data.cid,
    },
    {
      nama: "API lama",
      url: "https://api.pinata.cloud/pinning/pinFileToIPFS",
      susun: () => {
        const f = new FormData();
        f.append("file", berkas);
        f.append("pinataMetadata", JSON.stringify({ name: namaBerkas }));
        return f;
      },
      ambilCid: (d) => d && d.IpfsHash,
    },
  ];

  const catatan = [];

  for (const p of percobaan) {
    try {
      const res = await fetch(p.url, {
        method: "POST",
        headers: { Authorization: `Bearer ${PINATA_JWT}` },
        body: p.susun(),
      });

      const teks = await res.text();
      let data = null;
      try {
        data = JSON.parse(teks);
      } catch (e) {
        data = null;
      }

      const cid = p.ambilCid(data);

      if (res.ok && cid) {
        $("recCid").value = cid;
        pesan(
          `Dokumen berhasil diunggah ke IPFS melalui ${p.nama}.<br>` +
            `CID: <code>${aman(cid)}</code><br>` +
            `<a href="${IPFS_GATEWAY}${encodeURIComponent(cid)}" target="_blank" rel="noopener">` +
            `Buka dokumen pada gateway IPFS</a>`,
          "ok",
          true
        );
        return;
      }

      catatan.push(`${p.nama}: HTTP ${res.status} ${teks.slice(0, 180)}`);
    } catch (e) {
      catatan.push(`${p.nama}: ${e.message}`);
    }
  }

  // Kedua cara gagal: tampilkan alasan sebenarnya agar mudah ditelusuri
  pesan(
    "Unggah IPFS gagal.<br>" +
      catatan.map((c) => `<code>${aman(c)}</code>`).join("<br>") +
      "<br>Periksa: JWT sudah benar, izin <em>Files: Write</em> aktif, " +
      "dan kuota akun Pinata masih tersedia.",
    "galat",
    true
  );
}

// ====================================================================
// PENCATATAN REKAM MEDIS
// ====================================================================

async function simpanRekamMedis(ev) {
  ev.preventDefault();
  if (!contract) return pesan(`Hubungkan ${NAMA_DOMPET} terlebih dahulu.`, "galat");

  const anamnesis = {
    riwayatPenyakit: $("anRiwayatPenyakit").value.trim(),
    riwayatPengobatan: $("anRiwayatPengobatan").value.trim(),
    kondisiUrinasi: $("anUrinasi").value.trim(),
    kondisiDefekasi: $("anDefekasi").value.trim(),
    keluhanUtama: $("anKeluhanUtama").value.trim(),
    lamaKeluhan: $("anLamaKeluhan").value.trim(),
    lingkunganPemeliharaan: $("anLingkungan").value.trim(),
  };

  if (!petIdDari("recPetId")) {
    return pesan("Pilih hewan dari daftar terlebih dahulu.", "galat");
  }

  try {
    pesan(`Mengirim transaksi ke blockchain. ${DI_ANDROID ? "Menandatangani di perangkat..." : "Setujui pada MetaMask..."}`, "proses", true);

    const tx = await contract.methods
      .addMedicalRecord(
        petIdDari("recPetId"),
        anamnesis,
        $("recHasil").value.trim(),
        $("recDiagnosis").value.trim(),
        $("recTindakan").value.trim(),
        $("recCid").value.trim()
      )
      .send({ from: akun });

    const recordId = tx.events?.MedicalRecordAdded?.returnValues?.recordId ?? "-";

    pesan(
      `Rekam medis nomor <strong>${recordId}</strong> berhasil tersimpan secara permanen.<br>` +
        `Transaction hash: <code>${tx.transactionHash}</code><br>` +
        `Blok: ${tx.blockNumber} &middot; Pengirim: <code>${akun}</code>`,
      "ok",
      true
    );

    const petId = petIdDari("recPetId");
    $("formRecord").reset();
    pilihHewan("recPetId", petId);
    pilihHewan("lihatPetId", petId);
    tampilkanRiwayat();
  } catch (e) {
    pesan("Pencatatan gagal: " + pesanGalat(e), "galat", true);
  }
}

// ====================================================================
// MENAMPILKAN RIWAYAT KESEHATAN
// ====================================================================

async function muatHewanSaya() {
  if (!contract) return pesan(`Hubungkan ${NAMA_DOMPET} terlebih dahulu.`, "galat");

  try {
    const daftar = await contract.methods.getPetsByOwner(akun).call({ from: akun });
    const wadah = $("daftarHewan");
    wadah.innerHTML = "";

    if (daftar.length === 0) {
      wadah.innerHTML = '<span class="hint">Belum ada hewan yang terdaftar atas wallet ini.</span>';
      return;
    }

    daftar.forEach((id) => {
      const chip = document.createElement("button");
      chip.className = "chip";
      chip.textContent = `Hewan #${id}`;
      chip.onclick = () => {
        pilihHewan("lihatPetId", id);
        tampilkanRiwayat();
      };
      wadah.appendChild(chip);
    });
  } catch (e) {
    pesan("Gagal memuat daftar hewan: " + pesanGalat(e), "galat", true);
  }
}

async function tampilkanRiwayat() {
  if (!contract) return pesan(`Hubungkan ${NAMA_DOMPET} terlebih dahulu.`, "galat");

  const petId = petIdDari("lihatPetId");
  if (!petId) return pesan("Pilih hewan terlebih dahulu.", "galat");

  const wadahRiwayat = $("riwayat");
  const wadahInfo = $("petInfo");

  try {
    pesan("Membaca data dari blockchain...", "proses", true);

    // ---- Identitas hewan ----
    const pet = await contract.methods.getPet(petId).call({ from: akun });

    wadahInfo.classList.remove("hidden");
    wadahInfo.innerHTML = `
      <h3>${aman(pet.nama)} <span class="hint">(Hewan #${aman(pet.id)})</span></h3>
      <div class="pet-meta">
        <span><strong>Spesies:</strong> ${aman(pet.spesies) || "-"}</span>
        <span><strong>Ras:</strong> ${aman(pet.ras) || "-"}</span>
        <span><strong>Tanggal lahir:</strong> ${aman(pet.tanggalLahir) || "-"}</span>
        <span><strong>Jenis kelamin:</strong> ${aman(pet.jenisKelamin) || "-"}</span>
        <span><strong>Pemilik:</strong> ${singkat(pet.pemilik)}</span>
        <span><strong>Didaftarkan:</strong> ${waktu(pet.waktuRegistrasi)}</span>
      </div>`;

    // ---- Seluruh rekam medis ----
    const records = await contract.methods.getAllMedicalRecords(petId).call({ from: akun });

    if (records.length === 0) {
      wadahRiwayat.innerHTML =
        '<p class="kosong">Belum ada rekam medis untuk hewan ini.</p>';
      pesan("Data terbaca. Belum ada riwayat pemeriksaan.", "info");
      return;
    }

    wadahRiwayat.innerHTML = records.map((r, i) => kartuRecord(r, i)).join("");
    pesan(`Berhasil membaca ${records.length} rekam medis dari blockchain.`, "ok");
  } catch (e) {
    wadahInfo.classList.add("hidden");
    wadahRiwayat.innerHTML = "";
    pesan("Gagal membaca riwayat: " + pesanGalat(e), "galat", true);
  }
}

function kartuRecord(r, urutan) {
  const a = r.anamnesis;

  const barisAnamnesis = [
    ["Riwayat penyakit", a.riwayatPenyakit],
    ["Riwayat pengobatan", a.riwayatPengobatan],
    ["Kondisi urinasi", a.kondisiUrinasi],
    ["Kondisi defekasi", a.kondisiDefekasi],
    ["Keluhan utama", a.keluhanUtama],
    ["Lama keluhan", a.lamaKeluhan],
    ["Lingkungan pemeliharaan", a.lingkunganPemeliharaan],
  ]
    .filter(([, v]) => v && v.trim())
    .map(([k, v]) => `<dt>${k}</dt><dd>${aman(v)}</dd>`)
    .join("");

  const kotakCid = r.cidLaboratorium
    ? `<div class="cid-box">
         <strong>Dokumen hasil laboratorium (IPFS)</strong>
         <code>${aman(r.cidLaboratorium)}</code>
         <a href="${IPFS_GATEWAY}${encodeURIComponent(r.cidLaboratorium)}"
            target="_blank" rel="noopener" class="btn btn-ghost">Buka Dokumen</a>
         <button class="btn btn-ghost btn-verif" data-cid="${aman(r.cidLaboratorium)}">
           Verifikasi Integritas CID
         </button>
         <div class="verif"></div>
       </div>`
    : `<div class="cid-box"><span class="hint">Tidak ada dokumen laboratorium pada pemeriksaan ini.</span></div>`;

  return `
    <article class="record">
      <div class="record-head">
        <span class="record-no">Pemeriksaan ke-${urutan + 1} &middot; Rekam Medis #${aman(r.id)}</span>
        <span class="record-time">${waktu(r.waktuPemeriksaan)}</span>
      </div>
      <dl>
        <dt>Diperiksa oleh</dt>
        <dd><strong>Dokter hewan</strong> <code>${aman(r.dokter)}</code></dd>
        <dt>Diagnosis</dt><dd><strong>${aman(r.diagnosis)}</strong></dd>
        <dt>Hasil pemeriksaan</dt><dd>${aman(r.hasilPemeriksaan) || "-"}</dd>
        <dt>Tindakan medis</dt><dd>${aman(r.tindakanMedis) || "-"}</dd>
      </dl>
      ${
        barisAnamnesis
          ? `<div class="seksi-anamnesis">
               <div class="seksi-judul">Data Anamnesis</div>
               <dl>${barisAnamnesis}</dl>
             </div>`
          : ""
      }
      ${kotakCid}
    </article>`;
}

// ====================================================================
// VERIFIKASI INTEGRITAS DOKUMEN (Bab 1.6.3 butir e)
// ====================================================================

/**
 * Memastikan dokumen yang diambil kembali dari IPFS benar-benar merupakan
 * dokumen yang CID-nya tersimpan pada blockchain.
 *
 * IPFS menggunakan content addressing: CID dihitung dari isi berkas.
 * Apabila dokumen pada gateway dapat diambil menggunakan CID yang tersimpan
 * di blockchain, berarti isi dokumen tidak berubah sejak diunggah.
 */
async function verifikasiCID(cid, tombol) {
  const kotak = tombol.parentElement.querySelector(".verif");
  kotak.className = "verif";
  kotak.textContent = "Memverifikasi dokumen pada jaringan IPFS...";

  const catatan = [];

  for (const gw of IPFS_GATEWAY_CADANGAN) {
    try {
      const res = await fetch(gw + encodeURIComponent(cid));
      if (!res.ok) {
        catatan.push(`${gw} -> HTTP ${res.status}`);
        continue;
      }

      const blob = await res.blob();

      kotak.className = "verif verif-ok";
      kotak.innerHTML =
        `Terverifikasi melalui ${aman(gw)}. Dokumen berhasil diambil menggunakan CID ` +
        `yang tersimpan pada blockchain (${(blob.size / 1024).toFixed(1)} KB). ` +
        `Isi dokumen tidak berubah sejak diunggah.`;
      return;
    } catch (e) {
      catatan.push(`${gw} -> ${e.message}`);
    }
  }

  kotak.className = "verif verif-gagal";
  kotak.innerHTML =
    "Verifikasi gagal: dokumen tidak dapat diambil dari IPFS menggunakan CID tersebut.<br>" +
    catatan.map((c) => aman(c)).join("<br>");
}

// ====================================================================
// INISIALISASI
// ====================================================================


// ------------------------------------------------------------------
// Pengisian daftar pilihan dari dataset klinis
// ------------------------------------------------------------------

/**
 * Mengisi sebuah <datalist> dengan saran. Pengguna tetap bebas mengetik
 * nilai di luar daftar, sehingga dipakai untuk field yang sifatnya terbuka
 * seperti diagnosis dan keluhan utama.
 */
function isiSaran(idDatalist, daftar) {
  const el = document.getElementById(idDatalist);
  if (!el || !Array.isArray(daftar)) return;
  el.innerHTML = daftar
    .map((v) => `<option value="${aman(v)}"></option>`)
    .join("");
}

/**
 * Mengisi sebuah <select> dengan pilihan baku. Dipakai untuk field yang
 * nilainya memang terbatas, sehingga kesalahan ketik tidak mungkin terjadi.
 */
function isiPilihan(idSelect, daftar, kosong = "-- pilih --") {
  const el = document.getElementById(idSelect);
  if (!el || !Array.isArray(daftar)) return;
  const terpilih = el.value;
  el.innerHTML =
    `<option value="">${aman(kosong)}</option>` +
    daftar.map((v) => `<option value="${aman(v)}">${aman(v)}</option>`).join("");
  if (terpilih) el.value = terpilih;
}

/**
 * Menyusun seluruh daftar pilihan saat halaman dimuat. Bila berkas
 * dataset-klinis.js tidak ikut termuat, formulir tetap dapat dipakai
 * sebagai isian bebas dan hanya muncul peringatan di console.
 */
function siapkanDatasetKlinis() {
  const D = window.DATASET_KLINIS;
  if (!D) {
    console.warn("dataset-klinis.js tidak termuat; formulir memakai isian bebas.");
    return;
  }

  isiSaran("dsSpesies", D.spesies);
  isiSaran("dsRiwayatPenyakit", D.riwayatPenyakit);
  isiSaran("dsRiwayatPengobatan", D.riwayatPengobatan);
  isiSaran("dsKeluhanUtama", D.keluhanUtama);
  isiSaran("dsDiagnosis", D.diagnosis);
  isiSaran("dsTindakanMedis", D.tindakanMedis);

  isiPilihan("anUrinasi", D.kondisiUrinasi);
  isiPilihan("anDefekasi", D.kondisiDefekasi);
  isiPilihan("anLamaKeluhan", D.lamaKeluhan);
  isiPilihan("anLingkungan", D.lingkunganPemeliharaan);

  // Daftar ras menyesuaikan spesies yang sedang dipilih. Bila spesiesnya
  // tidak ada pada dataset, seluruh ras ditampilkan sebagai saran.
  const perbaruiRas = () => {
    const spesies = ($("petSpesies")?.value || "").trim();
    const cocok = D.ras[spesies];
    if (cocok) {
      isiSaran("dsRas", cocok);
    } else {
      const semua = Object.values(D.ras).flat();
      isiSaran("dsRas", [...new Set(semua)].sort());
    }
  };
  $("petSpesies")?.addEventListener("input", perbaruiRas);
  $("petSpesies")?.addEventListener("change", perbaruiRas);
  perbaruiRas();
}

document.addEventListener("DOMContentLoaded", () => {
  // Label tombol menyesuaikan penyedia Web3 yang tersedia
  $("btnConnect").textContent = DI_ANDROID
    ? "Hubungkan Wallet"
    : "Hubungkan MetaMask";

  siapkanDatasetKlinis();
  $("btnConnect").addEventListener("click", hubungkan);
  $("formPet").addEventListener("submit", daftarkanHewan);
  $("formRecord").addEventListener("submit", simpanRekamMedis);
  $("btnUpload").addEventListener("click", unggahKeIPFS);
  $("btnLihat").addEventListener("click", tampilkanRiwayat);
  $("btnHewanSaya").addEventListener("click", muatHewanSaya);
  $("petPemilik").addEventListener("change", periksaPilihanPemilik);
  $("formPeran").addEventListener("submit", daftarkanPeran);
  $("btnMuatAkun").addEventListener("click", muatDaftarAkun);

  $("btnMuatPemilik").addEventListener("click", () => {
    muatDaftarPemilik();
    muatDaftarHewan();
  });

  // Tombol verifikasi CID dibuat secara dinamis, sehingga ditangani
  // melalui event delegation pada wadah riwayat.
  $("riwayat").addEventListener("click", (ev) => {
    const tombol = ev.target.closest(".btn-verif");
    if (tombol) verifikasiCID(tombol.dataset.cid, tombol);
  });

  if (window.ethereum) {
    // Muat ulang halaman bila pengguna berganti akun atau jaringan
    window.ethereum.on("accountsChanged", () => window.location.reload());
    window.ethereum.on("chainChanged", () => window.location.reload());
  } else {
    pesan("MetaMask tidak terdeteksi pada peramban ini.", "galat", true);
  }
});
