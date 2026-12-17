/**
 * Pengujian immutability data rekam medis melalui JSON-RPC.
 *
 * Skrip ini sengaja TIDAK memakai aplikasi versi web maupun aplikasi Android.
 * Kedua aplikasi tersebut hanya menyediakan tombol untuk fungsi yang memang ada
 * pada smart contract, sehingga percobaan pengubahan data tidak mungkin
 * dilakukan dari sana. Agar pengujian immutability benar-benar bersifat
 * menyerang, transaksi disusun langsung pada tingkat calldata dan dikirim ke
 * alamat smart contract melalui JSON-RPC, persis seperti yang dapat dilakukan
 * pihak luar yang mengetahui alamat contract.
 *
 * Cara menjalankan:
 *   1. Jalankan Ganache pada porta 7545
 *   2. npx hardhat run scripts/deploy.js --network ganache
 *   3. npx hardhat run scripts/uji-immutability.js --network ganache
 *
 * Keluaran skrip ini menjadi dasar Tabel 4.2 pada subbab 4.1.2.
 */

const fs = require("fs");
const path = require("path");
const { ethers, network } = require("hardhat");

const GARIS = "=".repeat(72);
const hasil = {};

function lapor(nomor, judul, data) {
  hasil["skenario" + nomor] = { judul, ...data };
  console.log("\n" + GARIS);
  console.log("SKENARIO " + nomor + " : " + judul);
  console.log(GARIS);
  for (const [k, v] of Object.entries(data)) {
    console.log("  " + k.padEnd(28) + " : " + (typeof v === "object" ? JSON.stringify(v) : v));
  }
}

async function main() {
  const berkasAlamat = path.join(__dirname, "..", "frontend", "contract-address.json");
  const alamat = JSON.parse(fs.readFileSync(berkasAlamat, "utf8")).address;
  const kontrak = await ethers.getContractAt("PetHealthRecord", alamat);
  const iface = kontrak.interface;
  const penyedia = ethers.provider;

  // Urutan akun mengikuti hardhat.config.js:
  // 0 DEPLOYER (admin), 1 VET_A (dokter hewan), 3 OWNER_A (pemilik)
  const akun = await ethers.getSigners();
  const admin = akun[0];
  const dokter = akun[1];
  const pemilik = akun[3] || akun[2];

  console.log("Jaringan        :", network.name);
  console.log("Alamat contract :", alamat);
  console.log("Akun dokter     :", dokter.address);

  // ------------------------------------------------------------------
  // Persiapan: peran dan satu binatang peliharaan terdaftar
  // ------------------------------------------------------------------
  // Role: 0 None, 1 Admin, 2 Vet, 3 Owner
  if (Number(await kontrak.getRole(dokter.address)) !== 2) {
    await (await kontrak.connect(admin).registerVet(dokter.address)).wait();
  }
  if (Number(await kontrak.getRole(pemilik.address)) !== 3) {
    await (await kontrak.connect(admin).registerOwner(pemilik.address)).wait();
  }

  let petId;
  const milik = await kontrak.connect(dokter).getPetsByOwner(pemilik.address);
  if (milik.length > 0) {
    petId = Number(milik[0]);
  } else {
    const tx = await kontrak.connect(dokter).registerPet(
      "Miko", "Kucing", "Domestik", "2021-05-14", "Jantan", pemilik.address);
    await tx.wait();
    petId = Number((await kontrak.connect(dokter).getPetsByOwner(pemilik.address))[0]);
  }
  console.log("Pet ID diuji    :", petId);

  const anamnesis = {
    riwayatPenyakit: "Muntah sejak dua hari",
    riwayatPengobatan: "Belum pernah diobati",
    kondisiUrinasi: "Normal",
    kondisiDefekasi: "Encer",
    keluhanUtama: "Nafsu makan menurun",
    lamaKeluhan: "2 hari",
    lingkunganPemeliharaan: "Dalam rumah",
  };

  const bacaR1 = () => penyedia.call({
    from: dokter.address, to: alamat,
    data: iface.encodeFunctionData("getMedicalRecord", [petId, 0]),
  });

  // ------------------------------------------------------------------
  // Skenario 1 : pencatatan rekam medis awal
  // ------------------------------------------------------------------
  const txR1 = await kontrak.connect(dokter).addMedicalRecord(
    petId, anamnesis, "Suhu 39,4 C, dehidrasi ringan", "Gastritis akut",
    "Infus dan antiemetik",
    "bafkreigh2akiscaildcqabsyg3dfr6chu3fgpregiymsck7e7aqa4s52zy");
  const rcR1 = await txR1.wait();
  const indeksR1 = Number(await kontrak.connect(dokter).getRecordCount(petId)) - 1;
  const r1Awal = await penyedia.call({
    from: dokter.address, to: alamat,
    data: iface.encodeFunctionData("getMedicalRecord", [petId, indeksR1]),
  });
  const isiR1 = iface.decodeFunctionResult("getMedicalRecord", r1Awal)[0];

  lapor(1, "Pencatatan rekam medis awal", {
    transactionHash: rcR1.hash,
    nomorBlok: rcR1.blockNumber,
    statusTransaksi: rcR1.status === 1 ? "berhasil (status 0x1)" : "gagal",
    diagnosisTersimpan: isiR1.diagnosis,
    waktuPemeriksaan: isiR1.waktuPemeriksaan.toString(),
    jumlahRecord: Number(await kontrak.connect(dokter).getRecordCount(petId)),
  });

  // ------------------------------------------------------------------
  // Skenario 2 : percobaan mengubah record melalui calldata mentah
  // ------------------------------------------------------------------
  async function serang(tandaTangan, tipe, nilai) {
    const selector = ethers.id(tandaTangan).slice(0, 10);
    const data = selector +
      ethers.AbiCoder.defaultAbiCoder().encode(tipe, nilai).slice(2);
    try {
      const tx = await dokter.sendTransaction({ to: alamat, data, gasLimit: 3000000 });
      const rc = await tx.wait();
      return { tandaTangan, selector, transactionHash: rc.hash,
               status: rc.status === 1 ? "berhasil" : "ditolak (status 0x0)",
               gasTerpakai: Number(rc.gasUsed) };
    } catch (e) {
      // Ganache menolak transaksi yang revert dengan melemparkan galat
      const rc = e.receipt || {};
      return { tandaTangan, selector, transactionHash: rc.hash || e.transactionHash || "-",
               status: "ditolak (revert)", gasTerpakai: rc.gasUsed ? Number(rc.gasUsed) : "-",
               pesan: (e.shortMessage || e.message || "").slice(0, 100) };
    }
  }

  const ubah = [];
  for (const sig of ["updateMedicalRecord(uint256,uint256,string)",
                     "setDiagnosis(uint256,uint256,string)",
                     "editRecord(uint256,uint256,string)"]) {
    ubah.push(await serang(sig, ["uint256", "uint256", "string"],
                           [petId, indeksR1, "Diagnosis palsu"]));
  }
  const r1Setelah2 = await bacaR1();
  lapor(2, "Percobaan mengubah record melalui calldata mentah", {
    percobaan: ubah,
    seluruhnyaDitolak: ubah.every((u) => u.status !== "berhasil"),
    recordBerubah: r1Setelah2 !== r1Awal,
    diagnosisSetelahPercobaan:
      iface.decodeFunctionResult("getMedicalRecord", r1Setelah2)[0].diagnosis,
  });

  // ------------------------------------------------------------------
  // Skenario 3 : percobaan menghapus record melalui calldata mentah
  // ------------------------------------------------------------------
  const hapus = [];
  for (const sig of ["deleteMedicalRecord(uint256,uint256)",
                     "removeRecord(uint256,uint256)"]) {
    hapus.push(await serang(sig, ["uint256", "uint256"], [petId, indeksR1]));
  }
  lapor(3, "Percobaan menghapus record melalui calldata mentah", {
    percobaan: hapus,
    seluruhnyaDitolak: hapus.every((h) => h.status !== "berhasil"),
    jumlahRecord: Number(await kontrak.connect(dokter).getRecordCount(petId)),
    recordBerubah: (await bacaR1()) !== r1Awal,
  });

  // ------------------------------------------------------------------
  // Skenario 4 : pencatatan baru bersifat append-only
  // ------------------------------------------------------------------
  const txR2 = await kontrak.connect(dokter).addMedicalRecord(
    petId, anamnesis, "Suhu 38,6 C, kondisi membaik", "Gastritis dalam pemulihan",
    "Lanjut antiemetik oral", "");
  const rcR2 = await txR2.wait();
  const r1Setelah4 = await bacaR1();
  lapor(4, "Pencatatan rekam medis baru (append-only)", {
    transactionHashR2: rcR2.hash,
    nomorBlokR2: rcR2.blockNumber,
    jumlahRecord: Number(await kontrak.connect(dokter).getRecordCount(petId)),
    r1IdentikByteDemiByte: r1Setelah4 === r1Awal,
    diagnosisR1: iface.decodeFunctionResult("getMedicalRecord", r1Setelah4)[0].diagnosis,
  });

  // ------------------------------------------------------------------
  // Skenario 5 : pembacaan state pada blok lama
  // ------------------------------------------------------------------
  // blockTag harus berada di dalam objek transaksi (ethers v6)
  const diBlokLama = await penyedia.call({
    from: dokter.address, to: alamat, blockTag: rcR1.blockNumber,
    data: iface.encodeFunctionData("getRecordCount", [petId]),
  });
  const r1DiBlokLama = await penyedia.call({
    from: dokter.address, to: alamat, blockTag: rcR1.blockNumber,
    data: iface.encodeFunctionData("getMedicalRecord", [petId, indeksR1]),
  });
  lapor(5, "Pembacaan state pada blok lama", {
    blokDiperiksa: rcR1.blockNumber,
    jumlahRecordPadaBlokItu: Number(iface.decodeFunctionResult("getRecordCount", diBlokLama)[0]),
    jumlahRecordSaatIni: Number(await kontrak.connect(dokter).getRecordCount(petId)),
    r1SamaDenganPembacaanTerkini: r1DiBlokLama === r1Setelah4,
  });

  // ------------------------------------------------------------------
  // Skenario 6 : keterkaitan hash antar blok
  // ------------------------------------------------------------------
  const terakhir = await penyedia.getBlockNumber();
  let utuh = true;
  let diperiksa = 0;
  for (let n = terakhir; n > Math.max(0, terakhir - 20); n--) {
    const b = await penyedia.getBlock(n);
    const sb = await penyedia.getBlock(n - 1);
    diperiksa++;
    if (b.parentHash !== sb.hash) utuh = false;
  }
  lapor(6, "Keterkaitan hash antar blok", {
    blokTerakhir: terakhir,
    blokDiperiksa: diperiksa,
    seluruhParentHashCocok: utuh,
  });

  // ------------------------------------------------------------------
  // Skenario 7 : penelusuran pencatatan melalui log event
  // ------------------------------------------------------------------
  const log = await penyedia.getLogs({
    address: alamat, fromBlock: 0, toBlock: "latest",
    topics: [ethers.id("MedicalRecordAdded(uint256,uint256,address,string,string,uint256)")],
  });
  lapor(7, "Penelusuran pencatatan melalui log event", {
    jumlahEvent: log.length,
    rincian: log.map((l) => ({
      blok: l.blockNumber, transactionHash: l.transactionHash,
      recordId: Number(l.topics[1]), petId: Number(l.topics[2]),
      dokter: "0x" + l.topics[3].slice(26),
    })),
  });

  // ------------------------------------------------------------------
  // Skenario 8 : uji batas, penulisan storage melalui hak istimewa node
  // ------------------------------------------------------------------
  let slot = null;
  const totalSekarang = Number(await kontrak.connect(dokter).totalRecords());
  for (let i = 0; i < 16; i++) {
    const v = await penyedia.getStorage(alamat, i);
    if (parseInt(v, 16) === totalSekarang) { slot = i; break; }
  }
  let batas;
  try {
    if (slot === null) throw new Error("slot totalRecords tidak ditemukan");
    await penyedia.send("evm_setAccountStorageAt",
      [alamat, ethers.toBeHex(slot, 32), ethers.toBeHex(99, 32)]);
    batas = {
      metodeNode: "evm_setAccountStorageAt",
      tersediaPadaGanache: true,
      slotStorage: slot,
      totalRecordsSetelahDitulisPaksa: Number(await kontrak.connect(dokter).totalRecords()),
      jumlahRecordPerBinatangTetap: Number(await kontrak.connect(dokter).getRecordCount(petId)),
      r1MasihUtuh: (await bacaR1()) === r1Awal,
    };
  } catch (e) {
    batas = { metodeNode: "evm_setAccountStorageAt", tersediaPadaGanache: false,
              pesan: (e.shortMessage || e.message || "").slice(0, 120) };
  }
  lapor(8, "Uji batas: penulisan storage melalui hak istimewa node", batas);

  fs.writeFileSync(path.join(__dirname, "..", "hasil-uji-immutability.json"),
                   JSON.stringify(hasil, null, 2));
  console.log("\n" + GARIS);
  console.log("Seluruh keluaran disimpan pada hasil-uji-immutability.json");
  console.log(GARIS);
}

main().catch((e) => { console.error(e); process.exitCode = 1; });
