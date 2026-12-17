/**
 * Uji unggah dokumen hasil laboratorium ke jaringan IPFS melalui Pinata.
 *
 * Tugas Akhir - Nicholas Chandra (C11220003)
 *
 * Pinata memiliki dua API yang masih berjalan berdampingan:
 *   v3   : https://uploads.pinata.cloud/v3/files
 *   lama : https://api.pinata.cloud/pinning/pinFileToIPFS
 *
 * Script ini mencoba keduanya secara berurutan, sehingga tetap bekerja baik
 * pada akun Pinata lama maupun akun baru. Bila keduanya gagal, status HTTP
 * dan jawaban server ditampilkan apa adanya agar penyebabnya mudah dilacak.
 *
 * Jalankan dengan:  node scripts/test-ipfs.js
 */

const fs = require("fs");
const path = require("path");
require("dotenv").config();

const GATEWAY = [
  "https://gateway.pinata.cloud/ipfs/",
  "https://ipfs.io/ipfs/",
  "https://dweb.link/ipfs/",
];

async function main() {
  const filePath = path.join(__dirname, "../test-lab.pdf");

  if (!fs.existsSync(filePath)) {
    throw new Error("Berkas test-lab.pdf tidak ditemukan di root project.");
  }
  if (!process.env.PINATA_JWT) {
    throw new Error("PINATA_JWT belum dikonfigurasi pada berkas .env.");
  }

  const buffer = fs.readFileSync(filePath);
  const namaBerkas = `lab_uji_${Date.now()}_test-lab.pdf`;

  console.log("Mengunggah test-lab.pdf ke jaringan IPFS...\n");

  const percobaan = [
    {
      nama: "API v3",
      url: "https://uploads.pinata.cloud/v3/files",
      susun: () => {
        const f = new FormData();
        f.append("file", new Blob([buffer], { type: "application/pdf" }), "test-lab.pdf");
        // Wajib "public": bawaan v3 adalah private, dan berkas private
        // tidak dapat diambil melalui gateway publik.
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
        f.append("file", new Blob([buffer], { type: "application/pdf" }), "test-lab.pdf");
        f.append("pinataMetadata", JSON.stringify({ name: namaBerkas }));
        return f;
      },
      ambilCid: (d) => d && d.IpfsHash,
    },
  ];

  const catatan = [];

  for (const p of percobaan) {
    process.stdout.write(`Mencoba ${p.nama} ... `);
    try {
      const res = await fetch(p.url, {
        method: "POST",
        headers: { Authorization: `Bearer ${process.env.PINATA_JWT}` },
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
        console.log("BERHASIL\n");
        console.log("================ UPLOAD BERHASIL ================");
        console.log("Dipakai        :", p.nama);
        console.log("IPFS Hash (CID):", cid);
        console.log("Ukuran berkas  :", buffer.length, "byte");
        console.log("=================================================\n");
        console.log("Buka salah satu tautan berikut untuk memeriksa berkas:");
        for (const g of GATEWAY) console.log("  " + g + cid);
        console.log(
          "\nCatatan: bila akun Pinata Anda memakai gateway khusus, " +
            "alamatnya berbentuk https://<nama>.mypinata.cloud/ipfs/" + cid
        );
        return;
      }

      console.log(`gagal (HTTP ${res.status})`);
      catatan.push(`${p.nama}: HTTP ${res.status} ${teks.slice(0, 300)}`);
    } catch (e) {
      console.log("gagal");
      catatan.push(`${p.nama}: ${e.message}`);
    }
  }

  console.error("\n================ UPLOAD GAGAL ================");
  for (const c of catatan) console.error("  " + c);
  console.error("==============================================\n");
  console.error("Periksa tiga hal berikut:");
  console.error("  1. JWT pada .env sudah benar dan belum dicabut");
  console.error("  2. Kunci memiliki izin tulis berkas (Files: Write / pinFileToIPFS)");
  console.error("  3. Kuota penyimpanan akun Pinata masih tersedia");
  process.exitCode = 1;
}

main().catch((e) => {
  console.error(e.message || e);
  process.exitCode = 1;
});
