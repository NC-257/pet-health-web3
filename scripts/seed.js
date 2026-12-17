/**
 * Mengisi data contoh ke contract yang sudah ter-deploy.
 *
 * Berguna untuk demonstrasi saat bimbingan maupun sidang: setelah dijalankan,
 * aplikasi langsung memiliki dua hewan beserta beberapa riwayat pemeriksaan,
 * sehingga tidak perlu mengetik data dari nol di depan penguji.
 *
 * Jalankan SETELAH deploy:
 *   npx hardhat run scripts/seed.js --network ganache
 *
 * Script ini mendaftarkan sendiri peran dokter hewan dan pemilik apabila
 * belum ada, memakai akun admin. Jadi tetap berjalan meskipun deploy.js
 * dijalankan tanpa DAFTAR_PERAN.
 *
 * Untuk menyertakan dokumen laboratorium yang sungguhan, isi CID hasil
 * unggahan ke IPFS lebih dahulu. Pada PowerShell:
 *   $env:SEED_CID="bafkre..."; npx hardhat run scripts/seed.js --network ganache
 * Pada Command Prompt:
 *   set SEED_CID=bafkre...
 *   npx hardhat run scripts/seed.js --network ganache
 *
 * Tanpa SEED_CID, rekam medis tetap dibuat tetapi tanpa dokumen pendukung.
 */

const fs = require("fs");
const path = require("path");
const hre = require("hardhat");

/**
 * Nilai bawaan anamnesis. Seluruhnya memakai istilah yang sama persis dengan
 * daftar pada frontend/dataset-klinis.js, agar data contoh konsisten dengan
 * pilihan yang tersedia pada formulir.
 */
function anamnesis(o = {}) {
  return {
    riwayatPenyakit: "Tidak ada riwayat penyakit",
    riwayatPengobatan: "Belum pernah menjalani pengobatan",
    kondisiUrinasi: "Normal",
    kondisiDefekasi: "Normal",
    keluhanUtama: "Pemeriksaan rutin",
    lamaKeluhan: "Tidak ada keluhan",
    lingkunganPemeliharaan: "Dalam rumah sepenuhnya",
    ...o,
  };
}

/**
 * Mendaftarkan peran yang diperlukan data contoh, bila belum terdaftar.
 * Dijalankan memakai akun admin, sama seperti yang dilakukan panel
 * Manajemen Peran pada aplikasi.
 */
async function pastikanPeran(contract, admin, daftar) {
  const belum = [];
  for (const p of daftar) {
    const peranKini = Number(await contract.getRole(p.signer.address));
    if (peranKini === 0) belum.push(p);
  }

  if (!belum.length) {
    console.log("Seluruh peran yang diperlukan sudah terdaftar.\n");
    return;
  }

  console.log("Mendaftarkan peran yang belum ada:");
  for (const p of belum) {
    const t = await contract.connect(admin)[p.fn](p.signer.address);
    await t.wait();
    console.log(`  ${p.label.padEnd(16)} ${p.signer.address}`);
  }
  console.log("");
}

async function main() {
  const file = path.join(__dirname, "../frontend/contract-address.json");
  if (!fs.existsSync(file)) {
    throw new Error("contract-address.json tidak ditemukan. Jalankan scripts/deploy.js lebih dulu.");
  }
  const { address } = JSON.parse(fs.readFileSync(file, "utf8"));

  const [admin, vetA, vetB, ownerA, ownerB] = await hre.ethers.getSigners();
  const contract = await hre.ethers.getContractAt("PetHealthRecord", address);

  // Pastikan benar ada contract pada alamat tersebut. Ganache menyimpan
  // blockchain di memori, sehingga alamat lama menjadi kosong setiap kali
  // Ganache dijalankan ulang tanpa deploy ulang.
  const kode = await hre.ethers.provider.getCode(address);
  if (kode === "0x") {
    throw new Error(
      `Tidak ada contract pada alamat ${address}.\n` +
        "Jalankan ulang: npx hardhat run scripts/deploy.js --network ganache"
    );
  }

  // Cegah data ganda bila script ini tidak sengaja dijalankan dua kali.
  const sudahAda = await contract.totalPets();
  if (sudahAda > 0n) {
    console.log(`Contract ini sudah memiliki ${sudahAda} hewan terdaftar.`);
    console.log("Script dihentikan agar tidak membuat data ganda.");
    console.log("Untuk mulai dari kosong: hentikan Ganache, jalankan ulang, lalu deploy lagi.");
    return;
  }

  const CID = (process.env.SEED_CID || "").trim();

  console.log("Mengisi data contoh pada contract:", address);
  console.log("Dokumen laboratorium:", CID ? CID : "tidak disertakan (SEED_CID kosong)", "\n");

  await pastikanPeran(contract, admin, [
    { label: "Dokter Hewan A", signer: vetA, fn: "registerVet" },
    { label: "Dokter Hewan B", signer: vetB, fn: "registerVet" },
    { label: "Pemilik Hewan A", signer: ownerA, fn: "registerOwner" },
    { label: "Pemilik Hewan B", signer: ownerB, fn: "registerOwner" },
  ]);

  // ---------------- Hewan 1 ----------------
  let tx = await contract
    .connect(vetA)
    .registerPet("Milo", "Kucing", "Domestik", "2023-05-14", "Jantan", ownerA.address);
  await tx.wait();
  console.log("Registrasi Milo (Kucing) - pemilik A    tx:", tx.hash);

  tx = await contract
    .connect(vetA)
    .addMedicalRecord(
      1,
      anamnesis({
        keluhanUtama: "Nafsu makan menurun",
        lamaKeluhan: "1 sampai 3 hari",
        kondisiDefekasi: "Lembek",
      }),
      "Suhu tubuh 39,8 C, mukosa pucat, dehidrasi ringan",
      "Gastroenteritis akut",
      "Pemberian cairan infus dan antibiotik selama 3 hari",
      CID
    );
  await tx.wait();
  console.log("  Rekam medis 1 - Gastroenteritis akut tx:", tx.hash);

  tx = await contract
    .connect(vetB)
    .addMedicalRecord(
      1,
      anamnesis({ keluhanUtama: "Kontrol lanjutan", lamaKeluhan: "Tidak ada keluhan" }),
      "Suhu tubuh 38,6 C, nafsu makan membaik",
      "Pemulihan pasca pengobatan",
      "Vitamin penambah nafsu makan",
      ""
    );
  await tx.wait();
  console.log("  Rekam medis 2 - Pemulihan           tx:", tx.hash);

  // ---------------- Hewan 2 ----------------
  tx = await contract
    .connect(vetA)
    .registerPet("Bruno", "Anjing", "Beagle", "2022-01-09", "Jantan", ownerB.address);
  await tx.wait();
  console.log("\nRegistrasi Bruno (Anjing) - pemilik B  tx:", tx.hash);

  tx = await contract
    .connect(vetA)
    .addMedicalRecord(
      2,
      anamnesis({
        keluhanUtama: "Gatal dan menggaruk terus-menerus",
        lamaKeluhan: "4 sampai 7 hari",
        lingkunganPemeliharaan: "Luar rumah sepenuhnya",
      }),
      "Kemerahan dan kerontokan bulu pada area punggung",
      "Dermatitis alergi",
      "Salep antijamur dan sampo medis",
      ""
    );
  await tx.wait();
  console.log("  Rekam medis 1 - Dermatitis alergi   tx:", tx.hash);

  console.log("\n================ DATA CONTOH SIAP ================");
  console.log("Total hewan   :", (await contract.totalPets()).toString());
  console.log("Total record  :", (await contract.totalRecords()).toString());
  console.log("==================================================");
  console.log(
    "\n  #1 Milo  (Kucing, Domestik)  - pemilik A -",
    CID ? "2 rekam medis, 1 dengan dokumen lab" : "2 rekam medis"
  );
  console.log("  #2 Bruno (Anjing, Beagle)    - pemilik B - 1 rekam medis");
  if (!CID) {
    console.log("\nCatatan: belum ada dokumen laboratorium pada data contoh.");
    console.log("Unggah satu PDF lebih dahulu, lalu jalankan ulang dengan SEED_CID diisi.");
  }
}

main().catch((error) => {
  console.error(error.message || error);
  process.exitCode = 1;
});
