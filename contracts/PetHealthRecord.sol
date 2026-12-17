// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

/**
 * @title PetHealthRecord
 * @notice Smart contract pencatatan riwayat kesehatan binatang peliharaan.
 * @dev Tugas Akhir - Nicholas Chandra (C11220003)
 *      Program Studi Teknik Elektro, Universitas Kristen Petra.
 *
 *      CATATAN PERANCANGAN - SIFAT APPEND-ONLY
 *      Contract ini SENGAJA tidak menyediakan fungsi untuk mengubah maupun
 *      menghapus rekam medis yang sudah tersimpan. Ketiadaan fungsi tersebut
 *      merupakan mekanisme yang menjamin sifat immutability data, sesuai
 *      skenario pengujian "Percobaan mengubah record" dan "Percobaan menghapus
 *      record" pada Tabel 1.1 proposal.
 *
 *      Setiap kunjungan pemeriksaan menghasilkan satu MedicalRecord baru yang
 *      ditambahkan ke akhir array, sehingga riwayat sebelumnya tetap utuh dan
 *      dapat ditelusuri secara kronologis.
 */
contract PetHealthRecord {
    // ------------------------------------------------------------------
    // Tipe Data
    // ------------------------------------------------------------------

    /// @notice Peran pengguna dalam sistem, ditentukan berdasarkan wallet address.
    enum Role {
        None, // 0 - belum terdaftar
        Admin, // 1 - pengelola sistem (deployer)
        Vet, // 2 - dokter hewan
        Owner // 3 - pemilik binatang peliharaan
    }

    /// @notice Identitas binatang peliharaan.
    struct Pet {
        uint256 id;
        string nama;
        string spesies;
        string ras;
        string tanggalLahir;
        string jenisKelamin;
        address pemilik;
        address didaftarkanOleh;
        uint256 waktuRegistrasi;
    }

    /**
     * @notice Data anamnesis sesuai batasan masalah nomor 5 pada proposal.
     * @dev Seluruh field disimpan on-chain. Lihat docs/arsitektur.md bagian 3.1
     *      untuk dasar keputusan ini.
     */
    struct Anamnesis {
        string riwayatPenyakit;
        string riwayatPengobatan;
        string kondisiUrinasi;
        string kondisiDefekasi;
        string keluhanUtama;
        string lamaKeluhan;
        string lingkunganPemeliharaan;
    }

    /// @notice Satu rekam medis hasil satu kunjungan pemeriksaan.
    struct MedicalRecord {
        uint256 id;
        uint256 petId;
        Anamnesis anamnesis;
        string hasilPemeriksaan;
        string diagnosis;
        string tindakanMedis;
        string cidLaboratorium; // CID dokumen pada IPFS, kosong bila tidak ada
        address dokter;
        uint256 waktuPemeriksaan;
    }

    // ------------------------------------------------------------------
    // Penyimpanan
    // ------------------------------------------------------------------

    address public admin;

    uint256 private _petCounter;
    uint256 private _recordCounter;

    mapping(address => Role) private _roles;
    mapping(uint256 => Pet) private _pets;
    mapping(uint256 => MedicalRecord[]) private _records;
    mapping(address => uint256[]) private _petsOfOwner;

    // ------------------------------------------------------------------
    // Event
    // ------------------------------------------------------------------

    event RoleAssigned(address indexed akun, Role peran, address indexed olehAdmin);

    event PetRegistered(
        uint256 indexed petId,
        string nama,
        address indexed pemilik,
        address indexed dokter,
        uint256 waktu
    );

    event MedicalRecordAdded(
        uint256 indexed recordId,
        uint256 indexed petId,
        address indexed dokter,
        string diagnosis,
        string cidLaboratorium,
        uint256 waktu
    );

    // ------------------------------------------------------------------
    // Modifier Hak Akses
    // ------------------------------------------------------------------

    modifier onlyAdmin() {
        require(_roles[msg.sender] == Role.Admin, "Akses ditolak: hanya admin");
        _;
    }

    modifier onlyVet() {
        require(_roles[msg.sender] == Role.Vet, "Akses ditolak: hanya dokter hewan");
        _;
    }

    modifier petExists(uint256 petId) {
        require(petId > 0 && petId <= _petCounter, "Binatang peliharaan tidak ditemukan");
        _;
    }

    /**
     * @dev Mengizinkan dokter hewan (seluruhnya) dan pemilik hewan yang
     *      bersangkutan saja. Sesuai batasan masalah nomor 7: pemilik hanya
     *      dapat melihat riwayat kesehatan hewan peliharaannya.
     */
    modifier onlyAuthorized(uint256 petId) {
        require(
            _roles[msg.sender] == Role.Vet || _pets[petId].pemilik == msg.sender,
            "Akses ditolak: bukan dokter hewan atau pemilik hewan ini"
        );
        _;
    }

    // ------------------------------------------------------------------
    // Konstruktor
    // ------------------------------------------------------------------

    constructor() {
        admin = msg.sender;
        _roles[msg.sender] = Role.Admin;
        emit RoleAssigned(msg.sender, Role.Admin, msg.sender);
    }

    // ------------------------------------------------------------------
    // Manajemen Peran
    // ------------------------------------------------------------------

    /// @notice Mendaftarkan sebuah wallet address sebagai dokter hewan.
    function registerVet(address akun) external onlyAdmin {
        require(akun != address(0), "Alamat tidak valid");
        require(_roles[akun] == Role.None, "Akun sudah memiliki peran");
        _roles[akun] = Role.Vet;
        emit RoleAssigned(akun, Role.Vet, msg.sender);
    }

    /// @notice Mendaftarkan sebuah wallet address sebagai pemilik binatang peliharaan.
    function registerOwner(address akun) external onlyAdmin {
        require(akun != address(0), "Alamat tidak valid");
        require(_roles[akun] == Role.None, "Akun sudah memiliki peran");
        _roles[akun] = Role.Owner;
        emit RoleAssigned(akun, Role.Owner, msg.sender);
    }

    /// @notice Mengembalikan peran sebuah wallet address.
    function getRole(address akun) external view returns (Role) {
        return _roles[akun];
    }

    // ------------------------------------------------------------------
    // Registrasi Binatang Peliharaan
    // ------------------------------------------------------------------

    /**
     * @notice Mendaftarkan identitas binatang peliharaan baru.
     * @dev Hanya dapat dipanggil oleh dokter hewan.
     * @return petId Nomor identitas binatang peliharaan yang baru dibuat.
     */
    function registerPet(
        string calldata nama,
        string calldata spesies,
        string calldata ras,
        string calldata tanggalLahir,
        string calldata jenisKelamin,
        address pemilik
    ) external onlyVet returns (uint256 petId) {
        require(bytes(nama).length > 0, "Nama hewan tidak boleh kosong");
        require(pemilik != address(0), "Alamat pemilik tidak valid");
        require(_roles[pemilik] == Role.Owner, "Pemilik belum terdaftar sebagai Owner");

        _petCounter += 1;
        petId = _petCounter;

        // Pengisian dilakukan field demi field pada storage, bukan melalui
        // struct literal, agar penggunaan stack tetap rendah dan terhindar
        // dari galat "stack too deep" akibat banyaknya parameter bertipe string.
        Pet storage p = _pets[petId];
        p.id = petId;
        p.nama = nama;
        p.spesies = spesies;
        p.ras = ras;
        p.tanggalLahir = tanggalLahir;
        p.jenisKelamin = jenisKelamin;
        p.pemilik = pemilik;
        p.didaftarkanOleh = msg.sender;
        p.waktuRegistrasi = block.timestamp;

        _petsOfOwner[pemilik].push(petId);

        emit PetRegistered(petId, nama, pemilik, msg.sender, block.timestamp);
    }

    // ------------------------------------------------------------------
    // Pencatatan Rekam Medis
    // ------------------------------------------------------------------

    /**
     * @notice Menambahkan satu rekam medis baru untuk sebuah binatang peliharaan.
     * @dev Bersifat append-only. Record yang sudah ada tidak pernah disentuh.
     * @param cidLaboratorium CID dokumen hasil laboratorium pada IPFS.
     *        Boleh berupa string kosong apabila tidak ada dokumen pendukung.
     * @return recordId Nomor identitas rekam medis yang baru dibuat.
     */
    function addMedicalRecord(
        uint256 petId,
        Anamnesis calldata anamnesis,
        string calldata hasilPemeriksaan,
        string calldata diagnosis,
        string calldata tindakanMedis,
        string calldata cidLaboratorium
    ) external onlyVet petExists(petId) returns (uint256 recordId) {
        require(bytes(diagnosis).length > 0, "Diagnosis tidak boleh kosong");

        _recordCounter += 1;
        recordId = _recordCounter;

        // push() tanpa argumen menambahkan satu elemen kosong dan
        // mengembalikan referensi storage-nya. Pengisian field demi field
        // menjaga penggunaan stack tetap rendah.
        MedicalRecord storage r = _records[petId].push();
        r.id = recordId;
        r.petId = petId;
        r.hasilPemeriksaan = hasilPemeriksaan;
        r.diagnosis = diagnosis;
        r.tindakanMedis = tindakanMedis;
        r.cidLaboratorium = cidLaboratorium;
        r.dokter = msg.sender;
        r.waktuPemeriksaan = block.timestamp;

        r.anamnesis.riwayatPenyakit = anamnesis.riwayatPenyakit;
        r.anamnesis.riwayatPengobatan = anamnesis.riwayatPengobatan;
        r.anamnesis.kondisiUrinasi = anamnesis.kondisiUrinasi;
        r.anamnesis.kondisiDefekasi = anamnesis.kondisiDefekasi;
        r.anamnesis.keluhanUtama = anamnesis.keluhanUtama;
        r.anamnesis.lamaKeluhan = anamnesis.lamaKeluhan;
        r.anamnesis.lingkunganPemeliharaan = anamnesis.lingkunganPemeliharaan;

        emit MedicalRecordAdded(
            recordId,
            petId,
            msg.sender,
            diagnosis,
            cidLaboratorium,
            block.timestamp
        );
    }

    // ------------------------------------------------------------------
    // Pembacaan Data
    // ------------------------------------------------------------------

    /// @notice Mengambil identitas sebuah binatang peliharaan.
    function getPet(uint256 petId)
        external
        view
        petExists(petId)
        onlyAuthorized(petId)
        returns (Pet memory)
    {
        return _pets[petId];
    }

    /// @notice Mengembalikan jumlah rekam medis milik sebuah binatang peliharaan.
    function getRecordCount(uint256 petId)
        external
        view
        petExists(petId)
        onlyAuthorized(petId)
        returns (uint256)
    {
        return _records[petId].length;
    }

    /**
     * @notice Mengambil satu rekam medis berdasarkan urutan kronologisnya.
     * @param index Indeks dimulai dari 0 untuk pemeriksaan paling awal.
     */
    function getMedicalRecord(uint256 petId, uint256 index)
        external
        view
        petExists(petId)
        onlyAuthorized(petId)
        returns (MedicalRecord memory)
    {
        require(index < _records[petId].length, "Rekam medis tidak ditemukan");
        return _records[petId][index];
    }

    /// @notice Mengambil seluruh rekam medis sebuah hewan secara kronologis.
    function getAllMedicalRecords(uint256 petId)
        external
        view
        petExists(petId)
        onlyAuthorized(petId)
        returns (MedicalRecord[] memory)
    {
        return _records[petId];
    }

    /// @notice Mengembalikan daftar petId milik sebuah wallet address.
    function getPetsByOwner(address pemilik) external view returns (uint256[] memory) {
        require(
            _roles[msg.sender] == Role.Vet || msg.sender == pemilik,
            "Akses ditolak: bukan dokter hewan atau pemilik"
        );
        return _petsOfOwner[pemilik];
    }

    /// @notice Jumlah seluruh binatang peliharaan yang terdaftar.
    function totalPets() external view returns (uint256) {
        return _petCounter;
    }

    /// @notice Jumlah seluruh rekam medis yang pernah dicatat.
    function totalRecords() external view returns (uint256) {
        return _recordCounter;
    }
}
