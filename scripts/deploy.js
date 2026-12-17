/**
 * Deploy smart contract PetHealthRecord ke jaringan Ganache.
 *
 * Tugas Akhir - Nicholas Chandra (C11220003)
 *
 * Script ini melakukan tiga hal:
 *   1. Men-deploy contract PetHealthRecord
 *   2. Mendaftarkan peran dokter hewan dan pemilik sesuai docs/akun-ganache.md
 *   3. Menuliskan alamat contract dan ABI ke folder frontend/
 *
 * Jalankan dengan:
 *   npx hardhat run scripts/deploy.js --network ganache
 */

const fs = require("fs");
const path = require("path");
const hre = require("hardhat");

async function main() {
  const signers = await hre.ethers.getSigners();
  const [admin, vetA, vetB, ownerA, ownerB] = signers;

  console.log("Jaringan   :", hre.network.name);
  console.log("Admin      :", admin.address);

  // ---------------- Deploy ----------------
  const Factory = await hre.ethers.getContractFactory("PetHealthRecord");
  const contract = await Factory.deploy();
  await contract.waitForDeployment();

  const address = await contract.getAddress();
  const tx = contract.deploymentTransaction();

  console.log("\n================ DEPLOY BERHASIL ================");
  console.log("Contract address :", address);
  console.log("Transaction hash :", tx.hash);
  console.log("=================================================\n");

  // ---------------- Pendaftaran peran ----------------
  //
  // Secara bawaan script ini TIDAK mendaftarkan peran siapa pun. Hanya admin
  // yang terbentuk, yaitu akun yang melakukan deployment, melalui constructor
  // pada smart contract.
  //
  // Pemberian peran dilakukan oleh admin melalui panel Manajemen Peran pada
  // aplikasi. Dengan begitu alur yang berjalan adalah alur yang sebenarnya,
  // bukan peran yang ditanam dari script.
  //
  // Untuk pengembangan, keempat akun uji dapat didaftarkan sekaligus dengan
  // menyalakan DAFTAR_PERAN. Pada PowerShell:
  //   $env:DAFTAR_PERAN="1"; npx hardhat run scripts/deploy.js --network ganache
  const daftarkanOtomatis = process.env.DAFTAR_PERAN === "1";

  if (daftarkanOtomatis) {
    const peran = [
      { label: "Dokter Hewan A", signer: vetA, fn: "registerVet" },
      { label: "Dokter Hewan B", signer: vetB, fn: "registerVet" },
      { label: "Pemilik Hewan A", signer: ownerA, fn: "registerOwner" },
      { label: "Pemilik Hewan B", signer: ownerB, fn: "registerOwner" },
    ];

    console.log("Mendaftarkan peran pengguna (mode pengembangan):");
    for (const p of peran) {
      if (!p.signer) continue;
      const t = await contract.connect(admin)[p.fn](p.signer.address);
      await t.wait();
      console.log(`  ${p.label.padEnd(16)} ${p.signer.address}  tx: ${t.hash}`);
    }
  } else {
    console.log("Peran pengguna belum didaftarkan.");
    console.log("Hubungkan wallet admin berikut pada aplikasi, lalu buka panel");
    console.log("Manajemen Peran untuk mendaftarkan dokter hewan dan pemilik:");
    console.log("  Admin:", admin.address);
    console.log("\nUntuk mendaftarkan keempat akun uji sekaligus, jalankan ulang");
    console.log('dengan DAFTAR_PERAN=1. Lihat komentar pada berkas ini.');
  }

  // ---------------- Simpan alamat dan ABI untuk frontend ----------------
  const artifact = await hre.artifacts.readArtifact("PetHealthRecord");
  const frontendDir = path.join(__dirname, "../frontend");
  if (!fs.existsSync(frontendDir)) fs.mkdirSync(frontendDir, { recursive: true });

  fs.writeFileSync(
    path.join(frontendDir, "contract-address.json"),
    JSON.stringify(
      {
        address,
        network: hre.network.name,
        chainId: 1337,
        deployedAt: new Date().toISOString(),
        deploymentTxHash: tx.hash,
      },
      null,
      2
    )
  );

  fs.writeFileSync(
    path.join(frontendDir, "contract-abi.json"),
    JSON.stringify(artifact.abi, null, 2)
  );

  console.log("\nAlamat contract dan ABI telah disimpan ke folder frontend/.");
  console.log("Salin alamat berikut bila diperlukan:", address);
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
