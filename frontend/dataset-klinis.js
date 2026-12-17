/**
 * Dataset istilah klinis untuk pengisian formulir anamnesis dan pemeriksaan.
 *
 * Tugas Akhir - Nicholas Chandra (C11220003)
 *
 * TUJUAN
 * Mengurangi kesalahan ketik dan menyeragamkan penulisan istilah. Data rekam
 * medis bersifat append-only, sehingga satu kali salah ketik tidak dapat
 * diperbaiki lagi. Pilihan baku menekan risiko tersebut sejak awal.
 *
 * DUA JENIS KENDALI
 *   TERTUTUP (select)   : nilainya memang terbatas dan dapat didaftar lengkap,
 *                         misalnya kondisi urinasi dan defekasi.
 *   TERBUKA  (saran)    : daftar hanya berupa saran; dokter hewan tetap dapat
 *                         mengetik istilah lain. Dipakai untuk diagnosis,
 *                         keluhan, dan tindakan medis, karena memaksa dokter
 *                         memilih dari daftar tertutup berisiko menghasilkan
 *                         catatan medis yang keliru. Sarannya ditampilkan oleh
 *                         saran.js, bukan oleh elemen <datalist> bawaan
 *                         peramban, karena WebView pada Android tidak
 *                         menampilkan daftar turun milik <datalist>.
 *
 * Daftar di bawah dapat ditambah sewaktu-waktu tanpa mengubah smart contract,
 * karena seluruh nilainya tetap disimpan sebagai string.
 */

window.DATASET_KLINIS = {
  // ---------------- Identitas hewan ----------------

  // Terbuka: spesies lain masih mungkin ditemui di klinik.
  spesies: [
    "Kucing",
    "Anjing",
    "Kelinci",
    "Hamster",
    "Marmut",
    "Burung",
    "Reptil",
    "Ikan",
  ],

  // Terbuka, disaring menurut spesies yang dipilih.
  ras: {
    Kucing: [
      "Domestik",
      "Persia",
      "Anggora",
      "Maine Coon",
      "British Shorthair",
      "Scottish Fold",
      "Siam",
      "Bengal",
      "Sphynx",
      "Ragdoll",
    ],
    Anjing: [
      "Kampung",
      "Golden Retriever",
      "Labrador Retriever",
      "Beagle",
      "Pomeranian",
      "Shih Tzu",
      "Poodle",
      "Bulldog",
      "Husky",
      "Chihuahua",
      "Pug",
    ],
    Kelinci: ["Lokal", "Anggora", "Rex", "Lop", "Netherland Dwarf", "Flemish Giant"],
    Hamster: ["Campbell", "Winter White", "Roborovski", "Syrian"],
    Marmut: ["Abyssinian", "American", "Peruvian", "Skinny"],
    Burung: ["Lovebird", "Kenari", "Parkit", "Kakaktua", "Murai Batu", "Merpati"],
    Reptil: ["Iguana", "Bearded Dragon", "Gecko", "Kura-kura Brazil", "Ular Jagung"],
    Ikan: ["Koi", "Mas Koki", "Cupang", "Arwana", "Guppy"],
  },

  // ---------------- Anamnesis ----------------

  // Terbuka: riwayat dapat berupa apa saja.
  riwayatPenyakit: [
    "Tidak ada riwayat penyakit",
    "Belum diketahui",
    "Dermatitis",
    "Gastroenteritis",
    "Infeksi saluran kemih",
    "Cacingan",
    "Scabies",
    "Jamur kulit",
    "Flu kucing",
    "Parvovirus",
    "Distemper",
    "Otitis eksterna",
    "Konjungtivitis",
    "Diabetes melitus",
    "Penyakit ginjal kronis",
  ],

  // Terbuka.
  riwayatPengobatan: [
    "Belum pernah menjalani pengobatan",
    "Belum diketahui",
    "Vaksinasi lengkap",
    "Vaksinasi belum lengkap",
    "Obat cacing rutin",
    "Antibiotik",
    "Antijamur",
    "Antiparasit topikal",
    "Salep kulit",
    "Obat tetes mata",
    "Obat tetes telinga",
    "Terapi cairan",
    "Steril atau kastrasi",
  ],

  // Tertutup: pilihan sudah mencakup seluruh kemungkinan pemeriksaan awal.
  kondisiUrinasi: [
    "Normal",
    "Lebih sering dari biasanya",
    "Lebih jarang dari biasanya",
    "Jumlah sedikit",
    "Sulit atau kesakitan",
    "Berdarah",
    "Tidak dapat urinasi",
    "Tidak diketahui",
  ],

  // Tertutup.
  kondisiDefekasi: [
    "Normal",
    "Lembek",
    "Cair",
    "Keras atau sulit",
    "Berdarah",
    "Berlendir",
    "Terdapat cacing",
    "Tidak defekasi",
    "Tidak diketahui",
  ],

  // Terbuka: keluhan pemilik sangat beragam.
  keluhanUtama: [
    "Pemeriksaan rutin",
    "Vaksinasi",
    "Nafsu makan menurun",
    "Tidak mau makan sama sekali",
    "Lesu dan kurang aktif",
    "Muntah",
    "Diare",
    "Demam",
    "Batuk",
    "Bersin dan pilek",
    "Sesak napas",
    "Gatal dan menggaruk terus-menerus",
    "Kerontokan bulu",
    "Kemerahan pada kulit",
    "Luka terbuka",
    "Pincang",
    "Mata berair atau merah",
    "Telinga berbau",
    "Perut membesar",
    "Berat badan menurun",
    "Kejang",
  ],

  // Tertutup: dikelompokkan agar mudah diolah saat analisis data.
  lamaKeluhan: [
    "Kurang dari 1 hari",
    "1 sampai 3 hari",
    "4 sampai 7 hari",
    "1 sampai 2 minggu",
    "2 sampai 4 minggu",
    "Lebih dari 1 bulan",
    "Menahun",
    "Tidak ada keluhan",
  ],

  // Tertutup.
  lingkunganPemeliharaan: [
    "Dalam rumah sepenuhnya",
    "Dalam rumah, kadang keluar",
    "Luar rumah sepenuhnya",
    "Dalam kandang",
    "Bebas berkeliaran",
    "Dipelihara bersama hewan lain",
    "Baru diadopsi",
  ],

  // ---------------- Pemeriksaan ----------------

  // Terbuka. Dokter hewan tidak boleh dipaksa memilih dari daftar tertutup.
  diagnosis: [
    "Sehat",
    "Gastroenteritis akut",
    "Dermatitis alergi",
    "Dermatofitosis",
    "Scabies",
    "Infeksi saluran kemih",
    "Feline Lower Urinary Tract Disease",
    "Cacingan",
    "Otitis eksterna",
    "Konjungtivitis",
    "Infeksi saluran pernapasan atas",
    "Feline Panleukopenia",
    "Canine Parvovirus",
    "Distemper",
    "Abses",
    "Fraktur",
    "Malnutrisi",
    "Dehidrasi",
    "Obesitas",
    "Penyakit ginjal kronis",
    "Diabetes melitus",
    "Pemulihan pasca pengobatan",
  ],

  // Terbuka.
  tindakanMedis: [
    "Observasi tanpa pengobatan",
    "Pemberian obat cacing",
    "Vaksinasi",
    "Pemberian antibiotik",
    "Pemberian antijamur",
    "Pemberian antiparasit topikal",
    "Terapi cairan infus",
    "Pemberian vitamin dan suplemen",
    "Pembersihan telinga",
    "Perawatan luka",
    "Pemberian salep kulit",
    "Pemberian obat tetes mata",
    "Rawat inap",
    "Tindakan operasi",
    "Rujukan ke laboratorium",
    "Pengaturan pola makan",
  ],
};
