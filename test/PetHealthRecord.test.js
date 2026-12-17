/**
 * Unit test smart contract PetHealthRecord
 *
 * Tugas Akhir - Nicholas Chandra (C11220003)
 *
 * Pengujian disusun mengikuti:
 *   - Bab 1.6.3 butir a  : pengujian fungsi smart contract
 *   - Bab 1.6.3 butir c  : pengujian autentikasi dan hak akses
 *   - Bab 1.6.3 butir d  : pengujian integritas dan immutability
 *   - Tabel 1.1          : enam skenario pengujian sistem
 *
 * Jalankan dengan:  npx hardhat test
 */

const { expect } = require("chai");
const { ethers } = require("hardhat");

// Peran sesuai enum Role pada contract
const ROLE = { NONE: 0n, ADMIN: 1n, VET: 2n, OWNER: 3n };

/** Data anamnesis contoh sesuai batasan masalah nomor 5. */
function anamnesisContoh(overrides = {}) {
  return {
    riwayatPenyakit: "Pernah mengalami dermatitis pada 2025",
    riwayatPengobatan: "Salep antijamur selama 2 minggu",
    kondisiUrinasi: "Normal, 3-4 kali sehari",
    kondisiDefekasi: "Lembek sejak 2 hari terakhir",
    keluhanUtama: "Nafsu makan menurun dan lesu",
    lamaKeluhan: "3 hari",
    lingkunganPemeliharaan: "Dalam rumah, tidak pernah keluar",
    ...overrides,
  };
}

describe("PetHealthRecord", function () {
  let contract;
  let admin, vetA, vetB, ownerA, ownerB;

  beforeEach(async function () {
    [admin, vetA, vetB, ownerA, ownerB] = await ethers.getSigners();

    const Factory = await ethers.getContractFactory("PetHealthRecord");
    contract = await Factory.deploy();
    await contract.waitForDeployment();

    // Admin mendaftarkan dua dokter hewan dan dua pemilik
    await contract.connect(admin).registerVet(vetA.address);
    await contract.connect(admin).registerVet(vetB.address);
    await contract.connect(admin).registerOwner(ownerA.address);
    await contract.connect(admin).registerOwner(ownerB.address);
  });

  /** Mendaftarkan satu hewan milik ownerA oleh vetA. */
  async function daftarkanHewan() {
    await contract
      .connect(vetA)
      .registerPet("Milo", "Kucing", "Domestik", "2023-05-14", "Jantan", ownerA.address);
    return 1n; // petId pertama
  }

  // ==================================================================
  // 1. MANAJEMEN PERAN
  // ==================================================================
  describe("Manajemen peran pengguna", function () {
    it("menetapkan deployer sebagai admin", async function () {
      expect(await contract.admin()).to.equal(admin.address);
      expect(await contract.getRole(admin.address)).to.equal(ROLE.ADMIN);
    });

    it("mencatat peran dokter hewan dan pemilik dengan benar", async function () {
      expect(await contract.getRole(vetA.address)).to.equal(ROLE.VET);
      expect(await contract.getRole(ownerA.address)).to.equal(ROLE.OWNER);
    });

    it("menolak pendaftaran peran oleh akun selain admin", async function () {
      const [, , , , , akunLain] = await ethers.getSigners();
      await expect(
        contract.connect(vetA).registerVet(akunLain.address)
      ).to.be.revertedWith("Akses ditolak: hanya admin");
    });

    it("menolak pendaftaran ulang akun yang sudah memiliki peran", async function () {
      await expect(
        contract.connect(admin).registerOwner(vetA.address)
      ).to.be.revertedWith("Akun sudah memiliki peran");
    });

    it("memancarkan event RoleAssigned", async function () {
      const [, , , , , akunBaru] = await ethers.getSigners();
      await expect(contract.connect(admin).registerVet(akunBaru.address))
        .to.emit(contract, "RoleAssigned")
        .withArgs(akunBaru.address, ROLE.VET, admin.address);
    });
  });

  // ==================================================================
  // 2. REGISTRASI BINATANG PELIHARAAN
  // ==================================================================
  describe("Registrasi binatang peliharaan", function () {
    it("menyimpan identitas hewan yang didaftarkan dokter hewan", async function () {
      const petId = await daftarkanHewan();
      const pet = await contract.connect(vetA).getPet(petId);

      expect(pet.nama).to.equal("Milo");
      expect(pet.spesies).to.equal("Kucing");
      expect(pet.ras).to.equal("Domestik");
      expect(pet.jenisKelamin).to.equal("Jantan");
      expect(pet.pemilik).to.equal(ownerA.address);
      expect(pet.didaftarkanOleh).to.equal(vetA.address);
      expect(pet.waktuRegistrasi).to.be.greaterThan(0n);
    });

    it("menolak registrasi oleh pemilik hewan", async function () {
      await expect(
        contract
          .connect(ownerA)
          .registerPet("Milo", "Kucing", "Domestik", "2023-05-14", "Jantan", ownerA.address)
      ).to.be.revertedWith("Akses ditolak: hanya dokter hewan");
    });

    it("menolak registrasi bila pemilik belum terdaftar", async function () {
      const [, , , , , belumTerdaftar] = await ethers.getSigners();
      await expect(
        contract
          .connect(vetA)
          .registerPet("Milo", "Kucing", "Domestik", "2023-05-14", "Jantan", belumTerdaftar.address)
      ).to.be.revertedWith("Pemilik belum terdaftar sebagai Owner");
    });

    it("menghubungkan hewan dengan daftar milik pemiliknya", async function () {
      await daftarkanHewan();
      await contract
        .connect(vetA)
        .registerPet("Bruno", "Anjing", "Beagle", "2022-01-09", "Jantan", ownerA.address);

      const daftar = await contract.connect(ownerA).getPetsByOwner(ownerA.address);
      expect(daftar.map(Number)).to.deep.equal([1, 2]);
      expect(await contract.totalPets()).to.equal(2n);
    });

    it("memancarkan event PetRegistered", async function () {
      await expect(
        contract
          .connect(vetA)
          .registerPet("Milo", "Kucing", "Domestik", "2023-05-14", "Jantan", ownerA.address)
      )
        .to.emit(contract, "PetRegistered")
        .withArgs(1n, "Milo", ownerA.address, vetA.address, anyUint());
    });
  });

  // ==================================================================
  // 3. SKENARIO TABEL 1.1 - PENGUJIAN IMMUTABILITY
  // ==================================================================
  describe("Tabel 1.1 - Skenario pengujian immutability", function () {
    let petId;

    beforeEach(async function () {
      petId = await daftarkanHewan();
    });

    // ---------------- Skenario 1 ----------------
    it("Skenario 1 - Record awal: rekam medis berhasil tersimpan", async function () {
      const tx = await contract
        .connect(vetA)
        .addMedicalRecord(
          petId,
          anamnesisContoh(),
          "Suhu tubuh 39,8 C, mukosa pucat",
          "Gastroenteritis akut",
          "Pemberian cairan infus dan antibiotik",
          "QmContohCIDLaboratorium001"
        );
      const receipt = await tx.wait();

      // Transaction hash harus tercatat (parameter yang diamati pada Tabel 1.1)
      expect(receipt.hash).to.match(/^0x[0-9a-fA-F]{64}$/);
      expect(receipt.from).to.equal(vetA.address);

      expect(await contract.connect(vetA).getRecordCount(petId)).to.equal(1n);

      const record = await contract.connect(vetA).getMedicalRecord(petId, 0);
      expect(record.diagnosis).to.equal("Gastroenteritis akut");
      expect(record.anamnesis.keluhanUtama).to.equal("Nafsu makan menurun dan lesu");
      expect(record.cidLaboratorium).to.equal("QmContohCIDLaboratorium001");
      expect(record.dokter).to.equal(vetA.address);
    });

    // ---------------- Skenario 2 ----------------
    it("Skenario 2 - Percobaan mengubah record: fungsi pengubah tidak tersedia", async function () {
      await contract
        .connect(vetA)
        .addMedicalRecord(
          petId,
          anamnesisContoh(),
          "Suhu tubuh 39,8 C",
          "Gastroenteritis akut",
          "Infus dan antibiotik",
          ""
        );

      const sebelum = await contract.connect(vetA).getMedicalRecord(petId, 0);

      // Contract sengaja tidak memiliki fungsi pengubah apa pun.
      // Ketiadaan fungsi inilah bukti sifat immutability.
      expect(contract.interface.fragments.some((f) => f.name === "updateRecord")).to.equal(false);
      expect(contract.interface.fragments.some((f) => f.name === "updateMedicalRecord")).to.equal(
        false
      );
      expect(contract.interface.fragments.some((f) => f.name === "setDiagnosis")).to.equal(false);

      // Memanggil fungsi yang tidak ada harus gagal
      const abiPalsu = ["function updateMedicalRecord(uint256,uint256,string) external"];
      const contractPalsu = new ethers.Contract(await contract.getAddress(), abiPalsu, vetA);
      await expect(contractPalsu.updateMedicalRecord(petId, 0, "Diagnosis palsu")).to.be.reverted;

      // Data lama harus tetap persis sama
      const sesudah = await contract.connect(vetA).getMedicalRecord(petId, 0);
      expect(sesudah.diagnosis).to.equal(sebelum.diagnosis);
      expect(sesudah.hasilPemeriksaan).to.equal(sebelum.hasilPemeriksaan);
      expect(sesudah.waktuPemeriksaan).to.equal(sebelum.waktuPemeriksaan);
    });

    // ---------------- Skenario 3 ----------------
    it("Skenario 3 - Percobaan menghapus record: record lama tetap tersedia", async function () {
      await contract
        .connect(vetA)
        .addMedicalRecord(petId, anamnesisContoh(), "Hasil A", "Diagnosis A", "Tindakan A", "");

      expect(contract.interface.fragments.some((f) => f.name === "deleteRecord")).to.equal(false);
      expect(contract.interface.fragments.some((f) => f.name === "removeMedicalRecord")).to.equal(
        false
      );

      const abiPalsu = ["function deleteMedicalRecord(uint256,uint256) external"];
      const contractPalsu = new ethers.Contract(await contract.getAddress(), abiPalsu, vetA);
      await expect(contractPalsu.deleteMedicalRecord(petId, 0)).to.be.reverted;

      // Record lama harus tetap ada
      expect(await contract.connect(vetA).getRecordCount(petId)).to.equal(1n);
      const record = await contract.connect(vetA).getMedicalRecord(petId, 0);
      expect(record.diagnosis).to.equal("Diagnosis A");
    });

    // ---------------- Skenario 4 ----------------
    it("Skenario 4 - Pencatatan baru: record lama tidak berubah", async function () {
      await contract
        .connect(vetA)
        .addMedicalRecord(
          petId,
          anamnesisContoh({ keluhanUtama: "Kunjungan pertama" }),
          "Hasil pemeriksaan pertama",
          "Gastroenteritis akut",
          "Infus",
          "QmCID001"
        );

      const recordLamaSebelum = await contract.connect(vetA).getMedicalRecord(petId, 0);

      // Kunjungan kedua oleh dokter yang berbeda
      await contract
        .connect(vetB)
        .addMedicalRecord(
          petId,
          anamnesisContoh({ keluhanUtama: "Kontrol lanjutan" }),
          "Hasil pemeriksaan kedua",
          "Pemulihan baik",
          "Vitamin penambah nafsu makan",
          "QmCID002"
        );

      expect(await contract.connect(vetA).getRecordCount(petId)).to.equal(2n);

      // Record lama harus identik dengan sebelum penambahan
      const recordLamaSesudah = await contract.connect(vetA).getMedicalRecord(petId, 0);
      expect(recordLamaSesudah.id).to.equal(recordLamaSebelum.id);
      expect(recordLamaSesudah.diagnosis).to.equal("Gastroenteritis akut");
      expect(recordLamaSesudah.anamnesis.keluhanUtama).to.equal("Kunjungan pertama");
      expect(recordLamaSesudah.cidLaboratorium).to.equal("QmCID001");
      expect(recordLamaSesudah.waktuPemeriksaan).to.equal(recordLamaSebelum.waktuPemeriksaan);

      // Record baru tersimpan dengan dokter yang berbeda
      const recordBaru = await contract.connect(vetA).getMedicalRecord(petId, 1);
      expect(recordBaru.diagnosis).to.equal("Pemulihan baik");
      expect(recordBaru.dokter).to.equal(vetB.address);
    });

    // ---------------- Skenario 5 ----------------
    it("Skenario 5 - Verifikasi histori: seluruh record tersusun kronologis", async function () {
      const diagnosisUrut = ["Diagnosis ke-1", "Diagnosis ke-2", "Diagnosis ke-3"];

      for (const d of diagnosisUrut) {
        await contract
          .connect(vetA)
          .addMedicalRecord(petId, anamnesisContoh(), "Hasil", d, "Tindakan", "");
      }

      const semua = await contract.connect(vetA).getAllMedicalRecords(petId);
      expect(semua.length).to.equal(3);

      // Urutan isi harus sesuai urutan pencatatan
      expect(semua.map((r) => r.diagnosis)).to.deep.equal(diagnosisUrut);

      // Nomor record harus menaik dan waktu tidak pernah mundur
      for (let i = 1; i < semua.length; i++) {
        expect(semua[i].id).to.be.greaterThan(semua[i - 1].id);
        expect(semua[i].waktuPemeriksaan).to.be.greaterThanOrEqual(semua[i - 1].waktuPemeriksaan);
      }
    });

    // ---------------- Skenario 6 ----------------
    it("Skenario 6 - Verifikasi transaksi: setiap pencatatan dapat ditelusuri", async function () {
      const tx = await contract
        .connect(vetA)
        .addMedicalRecord(
          petId,
          anamnesisContoh(),
          "Hasil pemeriksaan",
          "Dermatitis",
          "Salep antijamur",
          "QmCIDLab"
        );
      const receipt = await tx.wait();
      const blok = await ethers.provider.getBlock(receipt.blockNumber);

      // Parameter yang diamati pada Tabel 1.1:
      // transaction hash, alamat pengirim, dan timestamp
      expect(receipt.hash).to.match(/^0x[0-9a-fA-F]{64}$/);
      expect(receipt.from).to.equal(vetA.address);
      expect(blok.timestamp).to.be.greaterThan(0);

      // Event harus memuat jejak yang sama
      const event = receipt.logs
        .map((log) => {
          try {
            return contract.interface.parseLog(log);
          } catch {
            return null;
          }
        })
        .find((e) => e && e.name === "MedicalRecordAdded");

      expect(event).to.not.be.undefined;
      expect(event.args.petId).to.equal(petId);
      expect(event.args.dokter).to.equal(vetA.address);
      expect(event.args.diagnosis).to.equal("Dermatitis");
      expect(event.args.cidLaboratorium).to.equal("QmCIDLab");

      // Waktu pada record harus sama dengan timestamp blok
      const record = await contract.connect(vetA).getMedicalRecord(petId, 0);
      expect(record.waktuPemeriksaan).to.equal(BigInt(blok.timestamp));
    });
  });

  // ==================================================================
  // 4. PENGUJIAN HAK AKSES (Bab 1.6.3 butir c)
  // ==================================================================
  describe("Autentikasi dan hak akses berdasarkan peran", function () {
    let petId;

    beforeEach(async function () {
      petId = await daftarkanHewan();
      await contract
        .connect(vetA)
        .addMedicalRecord(
          petId,
          anamnesisContoh(),
          "Hasil pemeriksaan",
          "Gastroenteritis akut",
          "Infus",
          "QmCID"
        );
    });

    it("dokter hewan dapat menambahkan rekam medis", async function () {
      await expect(
        contract
          .connect(vetB)
          .addMedicalRecord(petId, anamnesisContoh(), "Hasil", "Diagnosis B", "Tindakan", "")
      ).to.not.be.reverted;
    });

    it("pemilik TIDAK dapat menambahkan rekam medis", async function () {
      await expect(
        contract
          .connect(ownerA)
          .addMedicalRecord(petId, anamnesisContoh(), "Hasil", "Diagnosis", "Tindakan", "")
      ).to.be.revertedWith("Akses ditolak: hanya dokter hewan");
    });

    it("pemilik dapat melihat riwayat hewan miliknya sendiri", async function () {
      const record = await contract.connect(ownerA).getMedicalRecord(petId, 0);
      expect(record.diagnosis).to.equal("Gastroenteritis akut");

      const pet = await contract.connect(ownerA).getPet(petId);
      expect(pet.nama).to.equal("Milo");
    });

    it("pemilik lain TIDAK dapat melihat riwayat hewan yang bukan miliknya", async function () {
      await expect(contract.connect(ownerB).getMedicalRecord(petId, 0)).to.be.revertedWith(
        "Akses ditolak: bukan dokter hewan atau pemilik hewan ini"
      );
      await expect(contract.connect(ownerB).getPet(petId)).to.be.revertedWith(
        "Akses ditolak: bukan dokter hewan atau pemilik hewan ini"
      );
    });

    it("dokter hewan dapat melihat riwayat seluruh hewan", async function () {
      const record = await contract.connect(vetB).getMedicalRecord(petId, 0);
      expect(record.diagnosis).to.equal("Gastroenteritis akut");
    });

    it("pemilik lain TIDAK dapat melihat daftar hewan pemilik lainnya", async function () {
      await expect(
        contract.connect(ownerB).getPetsByOwner(ownerA.address)
      ).to.be.revertedWith("Akses ditolak: bukan dokter hewan atau pemilik");
    });
  });

  // ==================================================================
  // 5. VALIDASI MASUKAN
  // ==================================================================
  describe("Validasi masukan", function () {
    it("menolak rekam medis untuk hewan yang tidak terdaftar", async function () {
      await expect(
        contract
          .connect(vetA)
          .addMedicalRecord(99, anamnesisContoh(), "Hasil", "Diagnosis", "Tindakan", "")
      ).to.be.revertedWith("Binatang peliharaan tidak ditemukan");
    });

    it("menolak diagnosis kosong", async function () {
      const petId = await daftarkanHewan();
      await expect(
        contract.connect(vetA).addMedicalRecord(petId, anamnesisContoh(), "Hasil", "", "Tindakan", "")
      ).to.be.revertedWith("Diagnosis tidak boleh kosong");
    });

    it("menolak nama hewan kosong", async function () {
      await expect(
        contract.connect(vetA).registerPet("", "Kucing", "Domestik", "2023-05-14", "Jantan", ownerA.address)
      ).to.be.revertedWith("Nama hewan tidak boleh kosong");
    });

    it("menerima rekam medis tanpa dokumen laboratorium", async function () {
      const petId = await daftarkanHewan();
      await contract
        .connect(vetA)
        .addMedicalRecord(petId, anamnesisContoh(), "Hasil", "Diagnosis", "Tindakan", "");

      const record = await contract.connect(vetA).getMedicalRecord(petId, 0);
      expect(record.cidLaboratorium).to.equal("");
    });
  });
});

/** Pembantu pencocokan argumen waktu pada event. */
function anyUint() {
  const { anyValue } = require("@nomicfoundation/hardhat-chai-matchers/withArgs");
  return anyValue;
}
