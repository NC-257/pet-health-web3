package id.ac.petra.pethealth

import android.content.Context
import android.content.SharedPreferences
import androidx.security.crypto.EncryptedSharedPreferences
import androidx.security.crypto.MasterKey
import org.web3j.crypto.Credentials

/**
 * Pengelola wallet dan pengaturan koneksi.
 *
 * Private key disimpan pada EncryptedSharedPreferences yang kuncinya dijaga
 * oleh Android Keystore, sehingga tidak tersimpan dalam bentuk teks biasa pada
 * perangkat. Private key tidak pernah dikirim ke jaringan; penandatanganan
 * transaksi dilakukan sepenuhnya di dalam aplikasi.
 *
 * Tugas Akhir - Nicholas Chandra (C11220003)
 */
class WalletManager(context: Context) {

    companion object {
        private const val NAMA_BERKAS = "pet_health_wallet"
        private const val KUNCI_PRIVATE_KEY = "private_key"
        private const val KUNCI_RPC = "rpc_url"
        private const val KUNCI_WEB_URL = "web_url"

        const val RPC_BAWAAN = "http://10.0.2.2:7545"

        /**
         * Alamat Web Server yang menyajikan berkas antarmuka. Berkas tersebut
         * tidak lagi disalin ke dalam APK, melainkan dimuat dari Web Server
         * yang sama dengan yang dipakai aplikasi versi web.
         *
         * 10.0.2.2 adalah alamat khusus yang menunjuk ke laptop apabila
         * aplikasi dijalankan pada emulator. Pada perangkat fisik, alamat ini
         * perlu diganti dengan alamat IP laptop pada jaringan yang sama.
         */
        const val WEB_URL_BAWAAN = "http://10.0.2.2:8080"
        const val CHAIN_ID: Long = 1337

        /** Memeriksa format private key: 64 karakter heksadesimal, boleh berawalan 0x. */
        fun privateKeyValid(nilai: String): Boolean =
            Regex("^(0x)?[0-9a-fA-F]{64}$").matches(nilai.trim())

        /** Memeriksa format alamat Ethereum: 40 karakter heksadesimal berawalan 0x. */
        fun alamatValid(nilai: String): Boolean =
            Regex("^0x[0-9a-fA-F]{40}$").matches(nilai.trim())

        /** Memeriksa format alamat Web Server. */
        fun webUrlValid(nilai: String): Boolean =
            nilai.trim().let { it.startsWith("http://") || it.startsWith("https://") } &&
                nilai.trim().length > 10

        fun rpcValid(nilai: String): Boolean =
            nilai.trim().let { it.startsWith("http://") || it.startsWith("https://") } &&
                nilai.trim().length > 10
    }

    private val prefs: SharedPreferences by lazy {
        val masterKey = MasterKey.Builder(context.applicationContext)
            .setKeyScheme(MasterKey.KeyScheme.AES256_GCM)
            .build()

        EncryptedSharedPreferences.create(
            context.applicationContext,
            NAMA_BERKAS,
            masterKey,
            EncryptedSharedPreferences.PrefKeyEncryptionScheme.AES256_SIV,
            EncryptedSharedPreferences.PrefValueEncryptionScheme.AES256_GCM
        )
    }

    // ---------------- Pengaturan ----------------

    var rpcUrl: String
        get() = prefs.getString(KUNCI_RPC, RPC_BAWAAN) ?: RPC_BAWAAN
        set(nilai) = prefs.edit().putString(KUNCI_RPC, nilai.trim().trimEnd('/')).apply()

    /** Alamat Web Server yang menyajikan berkas antarmuka. */
    var webUrl: String
        get() = prefs.getString(KUNCI_WEB_URL, WEB_URL_BAWAAN) ?: WEB_URL_BAWAAN
        set(nilai) = prefs.edit()
            .putString(KUNCI_WEB_URL, nilai.trim().trimEnd('/')).apply()

    /** Alamat halaman utama pada Web Server. */
    val halamanUtama: String
        get() = webUrl.trimEnd('/') + "/index.html"

    private var privateKey: String
        get() = prefs.getString(KUNCI_PRIVATE_KEY, "") ?: ""
        set(nilai) = prefs.edit().putString(KUNCI_PRIVATE_KEY, nilai.trim()).apply()

    // ---------------- Wallet ----------------

    /** Credentials web3j untuk menandatangani transaksi, atau null bila belum diatur. */
    val credentials: Credentials?
        get() {
            val pk = privateKey
            if (pk.isEmpty()) return null
            return try {
                Credentials.create(pk)
            } catch (e: Exception) {
                null
            }
        }

    /** Alamat wallet aktif dalam huruf kecil, atau string kosong bila belum diatur. */
    val address: String
        get() = credentials?.address?.lowercase() ?: ""

    fun simpanPrivateKey(nilai: String): Boolean {
        if (!privateKeyValid(nilai)) return false
        val bersih = nilai.trim().removePrefix("0x")
        return try {
            Credentials.create(bersih) // memastikan kunci benar-benar dapat dipakai
            privateKey = bersih
            true
        } catch (e: Exception) {
            false
        }
    }

    fun hapusWallet() {
        prefs.edit().remove(KUNCI_PRIVATE_KEY).apply()
    }

    /** Pengaturan dianggap lengkap bila wallet dan alamat contract sudah terisi. */
    /**
     * Alamat smart contract tidak lagi ikut diperiksa di sini, karena nilainya
     * boleh kosong dan diambil dari Web Server.
     */
    val siap: Boolean
        get() = credentials != null && rpcValid(rpcUrl) && webUrlValid(webUrl)
}
