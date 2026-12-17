/**
 * Penyedia Web3 untuk versi Android.
 *
 * Berkas ini menyediakan objek window.ethereum yang mengikuti antarmuka
 * EIP-1193, persis seperti yang disuntikkan ekstensi MetaMask pada peramban.
 * Dengan begitu berkas app.js dan library web3.js dapat dipakai tanpa
 * perubahan sedikit pun pada versi Android.
 *
 * Permintaan diteruskan ke kelas Kotlin EthereumBridge melalui
 * window.AndroidEthereum, lalu dijawab secara asinkron melalui
 * window.__ethResolve.
 *
 * Tugas Akhir - Nicholas Chandra (C11220003)
 */

(function () {
  "use strict";

  if (!window.AndroidEthereum) {
    // Berkas ini juga ikut termuat bila halaman dibuka pada peramban biasa.
    // Dalam hal itu penyedia dari MetaMask yang dipakai, bukan jembatan ini.
    console.log("[Android] Jembatan native tidak tersedia, memakai penyedia peramban.");
    return;
  }

  var urutan = 0;
  var menunggu = {};

  /** Dipanggil dari Kotlin ketika satu permintaan selesai diproses. */
  window.__ethResolve = function (id, muatanJson) {
    var penanti = menunggu[id];
    if (!penanti) return;
    delete menunggu[id];

    var muatan;
    try {
      muatan = JSON.parse(muatanJson);
    } catch (e) {
      penanti.reject(new Error("Jawaban dari aplikasi tidak dapat dibaca"));
      return;
    }

    if (muatan && muatan.error) {
      var galat = new Error(muatan.error.message || "Kesalahan tidak diketahui");
      galat.code = muatan.error.code || -32603;
      penanti.reject(galat);
    } else {
      penanti.resolve(muatan ? muatan.result : null);
    }
  };

  var pendengar = {};

  var provider = {
    isAndroidBridge: true,
    isMetaMask: false,

    /** Antarmuka utama EIP-1193. */
    request: function (args) {
      return new Promise(function (resolve, reject) {
        if (!args || !args.method) {
          reject(new Error("Permintaan tidak memiliki method"));
          return;
        }

        var id = ++urutan;
        menunggu[id] = { resolve: resolve, reject: reject };

        // Jaring pengaman bila jembatan tidak pernah menjawab
        setTimeout(function () {
          if (menunggu[id]) {
            delete menunggu[id];
            reject(new Error("Permintaan " + args.method + " melebihi batas waktu 60 detik"));
          }
        }, 60000);

        try {
          window.AndroidEthereum.request(
            id,
            JSON.stringify({ method: args.method, params: args.params || [] })
          );
        } catch (e) {
          delete menunggu[id];
          reject(e);
        }
      });
    },

    /**
     * Antarmuka lama yang masih dipakai sebagian versi web3.js.
     * Diterjemahkan ke request() di atas.
     */
    send: function (method, params) {
      if (typeof method === "object") {
        return provider.request({ method: method.method, params: method.params });
      }
      return provider.request({ method: method, params: params });
    },

    sendAsync: function (muatan, callback) {
      provider
        .request({ method: muatan.method, params: muatan.params })
        .then(function (hasil) {
          callback(null, { id: muatan.id, jsonrpc: "2.0", result: hasil });
        })
        .catch(function (galat) {
          callback(galat, null);
        });
    },

    on: function (peristiwa, fungsi) {
      if (!pendengar[peristiwa]) pendengar[peristiwa] = [];
      pendengar[peristiwa].push(fungsi);
      return provider;
    },

    removeListener: function (peristiwa, fungsi) {
      if (!pendengar[peristiwa]) return provider;
      pendengar[peristiwa] = pendengar[peristiwa].filter(function (f) {
        return f !== fungsi;
      });
      return provider;
    },
  };

  window.ethereum = provider;

  /*
   * Alamat smart contract tidak lagi diambil dari pengaturan aplikasi.
   * Berkas contract-address.json dibaca langsung dari Web Server, sama seperti
   * pada aplikasi versi web, sehingga alamat hasil deployment terbaru selalu
   * terpakai tanpa perlu diketik ulang pada perangkat.
   */

  console.log("[Android] Penyedia Web3 native siap digunakan.");
})();
