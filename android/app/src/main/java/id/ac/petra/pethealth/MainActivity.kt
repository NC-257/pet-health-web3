package id.ac.petra.pethealth

import android.annotation.SuppressLint
import android.content.Intent
import android.net.Uri
import android.os.Bundle
import android.view.Menu
import android.view.MenuItem
import android.webkit.ConsoleMessage
import android.webkit.ValueCallback
import android.webkit.WebChromeClient
import android.webkit.WebResourceRequest
import android.webkit.WebResourceError
import android.webkit.WebView
import android.webkit.WebViewClient
import androidx.activity.result.contract.ActivityResultContracts
import androidx.appcompat.app.AppCompatActivity
import androidx.lifecycle.lifecycleScope
import com.google.android.material.snackbar.Snackbar
import id.ac.petra.pethealth.databinding.ActivityMainBinding

/**
 * Layar utama aplikasi.
 *
 * Antarmuka pencatatan ditampilkan melalui WebView yang memuat halaman dari
 * Web Server pada laptop, yaitu Web Server yang sama dengan yang dipakai
 * aplikasi versi web. Berkas antarmuka tidak lagi disalin ke dalam APK,
 * sehingga hanya ada satu salinan berkas antarmuka pada keseluruhan sistem.
 *
 * Yang berbeda adalah penyedia Web3-nya: pada versi peramban disediakan oleh
 * ekstensi MetaMask, sedangkan pada versi Android disediakan oleh kelas
 * EthereumBridge yang berjalan secara native.
 *
 * Tugas Akhir - Nicholas Chandra (C11220003)
 */
class MainActivity : AppCompatActivity() {

    private lateinit var binding: ActivityMainBinding
    private lateinit var wallet: WalletManager

    /**
     * Penampung sementara callback dari WebView saat pengguna menekan tombol
     * pilih berkas. Diisi oleh onShowFileChooser dan dikosongkan kembali
     * setelah pengguna memilih berkas atau membatalkannya.
     */
    private var callbackBerkas: ValueCallback<Array<Uri>>? = null

    /**
     * Peluncur pemilih berkas bawaan sistem. Hasilnya diterjemahkan oleh
     * FileChooserParams.parseResult menjadi bentuk yang dikenali WebView,
     * sehingga objek File pada JavaScript terisi seperti di peramban.
     */
    private val pemilihBerkas = registerForActivityResult(
        ActivityResultContracts.StartActivityForResult()
    ) { hasil ->
        val callback = callbackBerkas
        callbackBerkas = null
        callback?.onReceiveValue(
            WebChromeClient.FileChooserParams.parseResult(hasil.resultCode, hasil.data)
        )
    }

    /**
     * Alamat halaman yang sedang dimuat, diambil dari pengaturan. Disimpan
     * agar penangan tautan dapat membedakan halaman aplikasi sendiri dari
     * tautan keluar seperti gateway IPFS.
     */
    private var halamanUtama: String = ""
    private var hostWebServer: String = ""

    @SuppressLint("SetJavaScriptEnabled")
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        binding = ActivityMainBinding.inflate(layoutInflater)
        setContentView(binding.root)

        setSupportActionBar(binding.toolbar)
        wallet = WalletManager(this)

        segarkanAlamatHalaman()

        with(binding.webView.settings) {
            javaScriptEnabled = true
            domStorageEnabled = true
            allowFileAccess = false
            allowContentAccess = false
            mediaPlaybackRequiresUserGesture = false
        }

        binding.webView.addJavascriptInterface(
            EthereumBridge(binding.webView, wallet, lifecycleScope),
            EthereumBridge.NAMA_OBJEK
        )

        binding.webView.webViewClient = object : WebViewClient() {

            override fun shouldOverrideUrlLoading(
                view: WebView?,
                request: WebResourceRequest?
            ): Boolean {
                val url = request?.url ?: return false
                // Halaman aplikasi sendiri tetap dibuka di dalam WebView
                if (url.host == hostWebServer) return false

                // Tautan keluar, misalnya gateway IPFS, dibuka pada peramban perangkat
                return if (url.scheme == "http" || url.scheme == "https") {
                    startActivity(Intent(Intent.ACTION_VIEW, url))
                    true
                } else {
                    false
                }
            }

            /**
             * Halaman antarmuka kini dimuat dari Web Server di laptop, bukan
             * dari dalam APK, sehingga kegagalan jaringan harus dijelaskan.
             * Tanpa penangan ini pengguna hanya melihat halaman kosong.
             */
            override fun onReceivedError(
                view: WebView?,
                request: WebResourceRequest?,
                error: WebResourceError?
            ) {
                if (request?.isForMainFrame != true) return
                view?.loadDataWithBaseURL(
                    null,
                    halamanGagal(),
                    "text/html",
                    "UTF-8",
                    null
                )
            }
        }

        binding.webView.webChromeClient = object : WebChromeClient() {
            override fun onConsoleMessage(pesan: ConsoleMessage?): Boolean {
                // Pesan console halaman diteruskan ke Logcat agar mudah ditelusuri
                android.util.Log.d(
                    "PetHealthWeb",
                    "${pesan?.message()} (baris ${pesan?.lineNumber()})"
                )
                return true
            }

            /**
             * Tanpa penangan ini, tombol <input type="file"> pada halaman tidak
             * melakukan apa pun di dalam WebView. Inilah yang membuat pemilihan
             * dokumen hasil laboratorium dapat berjalan di aplikasi Android.
             */
            override fun onShowFileChooser(
                webView: WebView?,
                filePathCallback: ValueCallback<Array<Uri>>?,
                fileChooserParams: FileChooserParams?
            ): Boolean {
                // Permintaan sebelumnya yang belum tuntas harus ditutup lebih
                // dahulu, bila tidak WebView akan menolak permintaan berikutnya.
                callbackBerkas?.onReceiveValue(null)
                callbackBerkas = filePathCallback

                val intent = fileChooserParams?.createIntent()
                if (intent == null) {
                    callbackBerkas = null
                    filePathCallback?.onReceiveValue(null)
                    return false
                }

                return try {
                    pemilihBerkas.launch(intent)
                    true
                } catch (e: Exception) {
                    callbackBerkas = null
                    filePathCallback?.onReceiveValue(null)
                    Snackbar.make(
                        binding.root,
                        R.string.pesan_pemilih_berkas_gagal,
                        Snackbar.LENGTH_LONG
                    ).show()
                    false
                }
            }
        }

        if (savedInstanceState == null) {
            binding.webView.loadUrl(halamanUtama)
        } else {
            binding.webView.restoreState(savedInstanceState)
        }
    }

    override fun onResume() {
        super.onResume()
        val alamatLama = halamanUtama
        segarkanAlamatHalaman()
        // Alamat Web Server dapat diubah pada layar Pengaturan
        if (alamatLama != halamanUtama) binding.webView.loadUrl(halamanUtama)
        perbaruiStatus()
    }

    /** Membaca kembali alamat Web Server dari pengaturan. */
    private fun segarkanAlamatHalaman() {
        halamanUtama = wallet.halamanUtama
        hostWebServer = Uri.parse(halamanUtama).host ?: ""
    }

    /** Halaman pengganti ketika Web Server tidak dapat dihubungi. */
    private fun halamanGagal(): String = """
        <html><head><meta name="viewport"
          content="width=device-width, initial-scale=1"></head>
        <body style="font-family:sans-serif;padding:24px;line-height:1.6">
          <h2>Web Server tidak dapat dihubungi</h2>
          <p>Halaman antarmuka dimuat dari Web Server di laptop, pada alamat:</p>
          <p><b>$halamanUtama</b></p>
          <p>Periksa hal berikut:</p>
          <ol>
            <li>Web Server pada laptop sudah dijalankan.</li>
            <li>Ponsel dan laptop berada pada jaringan yang sama.</li>
            <li>Alamat IP laptop pada menu Pengaturan sudah benar.</li>
          </ol>
          <p>Setelah itu pilih menu Muat Ulang.</p>
        </body></html>
    """.trimIndent()

    private fun perbaruiStatus() {
        supportActionBar?.subtitle = if (wallet.siap) {
            val a = wallet.address
            "Wallet " + (if (a.length > 10) a.take(6) + "…" + a.takeLast(4) else a)
        } else {
            getString(R.string.status_belum_diatur)
        }

        if (!wallet.siap) {
            Snackbar.make(
                binding.root,
                R.string.pesan_perlu_pengaturan,
                Snackbar.LENGTH_INDEFINITE
            ).setAction(R.string.menu_pengaturan) {
                startActivity(Intent(this, SettingsActivity::class.java))
            }.show()
        }
    }

    override fun onCreateOptionsMenu(menu: Menu?): Boolean {
        menuInflater.inflate(R.menu.main_menu, menu)
        return true
    }

    override fun onOptionsItemSelected(item: MenuItem): Boolean = when (item.itemId) {
        R.id.aksi_pengaturan -> {
            startActivity(Intent(this, SettingsActivity::class.java))
            true
        }
        R.id.aksi_muat_ulang -> {
            segarkanAlamatHalaman()
            binding.webView.loadUrl(halamanUtama)
            true
        }
        else -> super.onOptionsItemSelected(item)
    }

    override fun onSaveInstanceState(outState: Bundle) {
        super.onSaveInstanceState(outState)
        binding.webView.saveState(outState)
    }

    @Suppress("DEPRECATION")
    override fun onBackPressed() {
        if (binding.webView.canGoBack()) {
            binding.webView.goBack()
        } else {
            super.onBackPressed()
        }
    }
}
