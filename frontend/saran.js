/**
 * Daftar saran untuk isian terbuka.
 *
 * Tugas Akhir - Nicholas Chandra (C11220003)
 *
 * MASALAH YANG DISELESAIKAN
 * Formulir pada aplikasi ini memakai elemen <datalist> untuk menampilkan
 * saran istilah klinis pada isian yang sifatnya terbuka, seperti spesies,
 * ras, keluhan utama, diagnosis, dan tindakan medis. Pada peramban desktop
 * saran tersebut muncul sebagai daftar turun ketika isian disentuh.
 *
 * WebView pada Android tidak menyediakan antarmuka tersebut. Elemen
 * <datalist> tetap sah menurut HTML dan tidak menimbulkan galat, namun
 * daftar sarannya tidak pernah ditampilkan, sehingga pada aplikasi Android
 * isian tersebut tampak seperti isian bebas tanpa saran sama sekali.
 *
 * CARA KERJA BERKAS INI
 * Berkas ini membangun sendiri daftar sarannya menggunakan elemen HTML
 * biasa, sehingga tampil sama pada aplikasi versi web maupun aplikasi
 * Android. Sumber sarannya tetap elemen <datalist> yang sudah ada, yang
 * diisi oleh app.js dari dataset-klinis.js, sehingga tidak ada perubahan
 * pada cara pengisian dataset. Atribut list pada isian dilepas agar daftar
 * turun bawaan peramban tidak muncul bersamaan dan menimbulkan dua daftar.
 *
 * Isian tetap bersifat terbuka. Dokter hewan dapat mengetik istilah di luar
 * daftar, persis seperti perilaku <datalist> sebelumnya.
 */

(function () {
  "use strict";

  var BATAS_TAMPIL = 50; // saran terbanyak yang ditampilkan sekaligus

  /** Mengambil seluruh nilai saran dari sebuah elemen <datalist>. */
  function ambilSaran(idDatalist) {
    var dl = document.getElementById(idDatalist);
    if (!dl) return [];
    var hasil = [];
    var opsi = dl.getElementsByTagName("option");
    for (var i = 0; i < opsi.length; i++) {
      var v = opsi[i].getAttribute("value");
      if (v === null) v = opsi[i].textContent;
      if (v) hasil.push(v);
    }
    return hasil;
  }

  function pasang(input) {
    var idDatalist = input.getAttribute("list");
    if (!idDatalist) return;

    // Daftar turun bawaan peramban dimatikan agar tidak muncul dua daftar
    // pada peramban desktop yang memang mendukung <datalist>.
    input.removeAttribute("list");
    input.setAttribute("autocomplete", "off");

    var kotak = document.createElement("ul");
    kotak.className = "saran-box";
    kotak.setAttribute("role", "listbox");
    kotak.hidden = true;
    document.body.appendChild(kotak);

    var aktif = -1;      // indeks saran yang sedang disorot
    var terlihat = [];   // saran yang sedang ditampilkan

    function letakkan() {
      var r = input.getBoundingClientRect();
      kotak.style.left = r.left + "px";
      kotak.style.top = r.bottom + "px";
      kotak.style.width = r.width + "px";
      // Tinggi dibatasi oleh ruang yang tersisa di bawah isian, supaya pada
      // layar ponsel daftarnya tidak menembus batas bawah layar.
      var sisa = window.innerHeight - r.bottom - 8;
      kotak.style.maxHeight = Math.max(96, Math.min(240, sisa)) + "px";
    }

    function tutup() {
      kotak.hidden = true;
      aktif = -1;
    }

    function gambar() {
      var ketik = (input.value || "").trim().toLowerCase();
      var semua = ambilSaran(idDatalist);
      terlihat = [];
      for (var i = 0; i < semua.length && terlihat.length < BATAS_TAMPIL; i++) {
        if (!ketik || semua[i].toLowerCase().indexOf(ketik) !== -1) {
          terlihat.push(semua[i]);
        }
      }
      // Bila yang diketik sudah sama persis dengan satu-satunya saran,
      // daftar tidak perlu ditampilkan lagi.
      if (terlihat.length === 0 ||
          (terlihat.length === 1 && terlihat[0].toLowerCase() === ketik)) {
        tutup();
        return;
      }
      kotak.textContent = "";
      for (var j = 0; j < terlihat.length; j++) {
        var li = document.createElement("li");
        li.className = "saran-item";
        li.setAttribute("role", "option");
        li.textContent = terlihat[j];
        li.dataset.indeks = String(j);
        kotak.appendChild(li);
      }
      aktif = -1;
      letakkan();
      kotak.hidden = false;
    }

    function sorot(n) {
      var anak = kotak.children;
      if (!anak.length) return;
      if (aktif >= 0 && anak[aktif]) anak[aktif].classList.remove("aktif");
      aktif = (n + anak.length) % anak.length;
      anak[aktif].classList.add("aktif");
      // Pastikan yang disorot ikut terlihat saat daftarnya panjang.
      var el = anak[aktif];
      if (el.offsetTop < kotak.scrollTop) {
        kotak.scrollTop = el.offsetTop;
      } else if (el.offsetTop + el.offsetHeight > kotak.scrollTop + kotak.clientHeight) {
        kotak.scrollTop = el.offsetTop + el.offsetHeight - kotak.clientHeight;
      }
    }

    function pilih(nilai) {
      input.value = nilai;
      tutup();
      // Event input dan change tetap dibangkitkan agar penangan yang sudah
      // ada pada app.js, misalnya penyesuaian daftar ras terhadap spesies,
      // tetap berjalan seperti ketika pengguna mengetik sendiri.
      input.dispatchEvent(new Event("input", { bubbles: true }));
      input.dispatchEvent(new Event("change", { bubbles: true }));
    }

    input.addEventListener("focus", gambar);
    input.addEventListener("input", gambar);
    input.addEventListener("blur", function () {
      // Ditunda sedikit agar ketukan pada daftar sempat terproses lebih dulu.
      setTimeout(tutup, 150);
    });

    input.addEventListener("keydown", function (e) {
      if (kotak.hidden) {
        if (e.key === "ArrowDown") { gambar(); e.preventDefault(); }
        return;
      }
      if (e.key === "ArrowDown") { sorot(aktif + 1); e.preventDefault(); }
      else if (e.key === "ArrowUp") { sorot(aktif - 1); e.preventDefault(); }
      else if (e.key === "Enter") {
        if (aktif >= 0 && terlihat[aktif]) { pilih(terlihat[aktif]); e.preventDefault(); }
      } else if (e.key === "Escape") { tutup(); }
    });

    // pointerdown dipakai, bukan click, supaya pemilihan tetap bekerja pada
    // layar sentuh tanpa lebih dulu memicu blur pada isian.
    kotak.addEventListener("pointerdown", function (e) {
      var li = e.target.closest(".saran-item");
      if (!li) return;
      e.preventDefault();
      pilih(li.textContent);
    });

    window.addEventListener("resize", function () { if (!kotak.hidden) letakkan(); });
    window.addEventListener("scroll", function () { if (!kotak.hidden) letakkan(); }, true);
  }

  document.addEventListener("DOMContentLoaded", function () {
    var isian = document.querySelectorAll("input[list]");
    for (var i = 0; i < isian.length; i++) pasang(isian[i]);
  });
})();
