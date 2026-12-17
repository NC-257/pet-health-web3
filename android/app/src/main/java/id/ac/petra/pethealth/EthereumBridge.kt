package id.ac.petra.pethealth

import android.webkit.JavascriptInterface
import android.webkit.WebView
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext
import org.json.JSONArray
import org.json.JSONObject
import org.web3j.crypto.RawTransaction
import org.web3j.crypto.TransactionEncoder
import org.web3j.utils.Numeric
import java.math.BigInteger

/**
 * Jembatan antara JavaScript pada WebView dengan jaringan Ethereum.
 *
 * Kelas ini berperan sebagai penyedia (provider) yang setara dengan MetaMask
 * pada versi peramban. Sebagian besar metode JSON-RPC diteruskan apa adanya ke
 * node Ganache, sedangkan metode yang menyangkut identitas dan penandatanganan
 * ditangani secara lokal di dalam aplikasi:
 *
 *   eth_requestAccounts, eth_accounts  -> alamat wallet yang tersimpan
 *   eth_chainId, net_version           -> chain ID jaringan Ganache
 *   eth_sendTransaction                -> ditandatangani dengan web3j lalu
 *                                         dikirim sebagai eth_sendRawTransaction
 *
 * Dengan cara ini library web3.js pada sisi frontend tetap dapat digunakan
 * tanpa perubahan kode, sesuai rancangan pada proposal.
 *
 * Catatan: metode @JavascriptInterface dipanggil pada thread tersendiri milik
 * WebView, bukan main thread. Pekerjaan jaringan tetap dijalankan pada
 * Dispatchers.IO dan hasilnya dikembalikan ke JavaScript secara asinkron agar
 * tampilan tidak membeku.
 *
 * Tugas Akhir - Nicholas Chandra (C11220003)
 */
class EthereumBridge(
    private val webView: WebView,
    private val wallet: WalletManager,
    private val scope: CoroutineScope
) {

    companion object {
        const val NAMA_OBJEK = "AndroidEthereum"

        /** Metode yang ditangani sendiri oleh aplikasi, tidak diteruskan ke node. */
        private val METODE_LOKAL = setOf(
            "eth_requestAccounts",
            "eth_accounts",
            "eth_chainId",
            "net_version",
            "eth_sendTransaction",
            "wallet_switchEthereumChain",
            "wallet_addEthereumChain"
        )
    }

    // ------------------------------------------------------------------
    // Titik masuk dari JavaScript
    // ------------------------------------------------------------------

    /**
     * Menerima satu permintaan JSON-RPC dari halaman.
     *
     * @param id     nomor urut permintaan, dipakai untuk mencocokkan jawaban
     * @param muatan JSON berisi {"method": "...", "params": [...]}
     */
    @JavascriptInterface
    fun request(id: Int, muatan: String) {
        scope.launch {
            val jawaban = withContext(Dispatchers.IO) {
                try {
                    val permintaan = JSONObject(muatan)
                    val method = permintaan.optString("method")
                    val params = permintaan.optJSONArray("params") ?: JSONArray()

                    val hasil = if (method in METODE_LOKAL) {
                        tanganiLokal(method, params)
                    } else {
                        teruskanKeNode(method, params)
                    }

                    JSONObject().put("result", hasil)
                } catch (e: Exception) {
                    JSONObject().put(
                        "error",
                        JSONObject().put("message", e.message ?: "Kesalahan tidak diketahui")
                    )
                }
            }
            kirimJawaban(id, jawaban)
        }
    }

    /** Alamat wallet aktif, dibaca JavaScript saat halaman dimuat. */
    @JavascriptInterface
    fun getAddress(): String = wallet.address

    /** Menandakan apakah pengaturan koneksi sudah lengkap. */
    @JavascriptInterface
    fun isSiap(): Boolean = wallet.siap

    private fun kirimJawaban(id: Int, jawaban: JSONObject) {
        val skrip = "window.__ethResolve($id, ${JSONObject.quote(jawaban.toString())});"
        webView.post { webView.evaluateJavascript(skrip, null) }
    }

    // ------------------------------------------------------------------
    // Penanganan metode lokal
    // ------------------------------------------------------------------

    private fun tanganiLokal(method: String, params: JSONArray): Any {
        return when (method) {
            "eth_requestAccounts", "eth_accounts" -> {
                val alamat = wallet.address
                if (alamat.isEmpty()) JSONArray() else JSONArray().put(alamat)
            }

            "eth_chainId" -> "0x" + WalletManager.CHAIN_ID.toString(16)

            "net_version" -> WalletManager.CHAIN_ID.toString()

            // Jaringan sudah tetap pada Ganache, sehingga permintaan pindah
            // jaringan cukup dijawab berhasil tanpa tindakan apa pun.
            "wallet_switchEthereumChain", "wallet_addEthereumChain" -> JSONObject.NULL

            "eth_sendTransaction" -> kirimTransaksi(params)

            else -> throw IllegalArgumentException("Metode $method tidak didukung")
        }
    }

    /**
     * Menyusun, menandatangani, dan mengirim transaksi.
     *
     * Penandatanganan memakai private key yang tersimpan terenkripsi pada
     * perangkat. Private key tidak pernah meninggalkan aplikasi; yang dikirim
     * ke node hanyalah transaksi yang sudah ditandatangani.
     */
    private fun kirimTransaksi(params: JSONArray): String {
        val credentials = wallet.credentials
            ?: throw IllegalStateException("Wallet belum diatur. Buka menu Pengaturan terlebih dahulu.")

        val tx = params.optJSONObject(0)
            ?: throw IllegalArgumentException("Parameter transaksi tidak ditemukan")

        val from = tx.optString("from").lowercase()
        if (from.isNotEmpty() && from != wallet.address) {
            throw IllegalStateException(
                "Alamat pengirim pada transaksi tidak sama dengan wallet yang aktif."
            )
        }

        val to = tx.optString("to").ifEmpty {
            throw IllegalArgumentException("Alamat tujuan transaksi kosong")
        }
        val data = tx.optString("data", "0x").ifEmpty { "0x" }
        val value = hexKeBigInteger(tx.optString("value", "0x0"), BigInteger.ZERO)

        val rpc = RpcClient(wallet.rpcUrl)

        // Nonce diambil termasuk transaksi yang masih tertunda, agar beberapa
        // transaksi berurutan tidak memakai nonce yang sama.
        val nonce = hexKeBigInteger(
            rpc.hasilString("eth_getTransactionCount", JSONArray().put(credentials.address).put("pending")),
            BigInteger.ZERO
        )

        val gasPrice = hexKeBigInteger(
            rpc.hasilString("eth_gasPrice", JSONArray()),
            BigInteger.valueOf(20_000_000_000L)
        )

        val gasLimit = if (tx.has("gas") && tx.optString("gas").isNotEmpty()) {
            hexKeBigInteger(tx.optString("gas"), BigInteger.valueOf(6_000_000L))
        } else {
            estimasiGas(rpc, credentials.address, to, data, value)
        }

        val rawTransaction = RawTransaction.createTransaction(
            nonce, gasPrice, gasLimit, to, value, data
        )

        val tandaTangan = TransactionEncoder.signMessage(
            rawTransaction, WalletManager.CHAIN_ID, credentials
        )

        return rpc.hasilString(
            "eth_sendRawTransaction",
            JSONArray().put(Numeric.toHexString(tandaTangan))
        )
    }

    /** Estimasi gas dengan margin 25 persen; memakai nilai cadangan bila gagal. */
    private fun estimasiGas(
        rpc: RpcClient,
        from: String,
        to: String,
        data: String,
        value: BigInteger
    ): BigInteger {
        val cadangan = BigInteger.valueOf(6_000_000L)
        return try {
            val permintaan = JSONObject()
                .put("from", from)
                .put("to", to)
                .put("data", data)
                .put("value", "0x" + value.toString(16))

            val hasil = rpc.hasilString("eth_estimateGas", JSONArray().put(permintaan))
            val estimasi = hexKeBigInteger(hasil, cadangan)
            estimasi.multiply(BigInteger.valueOf(125)).divide(BigInteger.valueOf(100))
        } catch (e: Exception) {
            // Bila estimasi gagal karena transaksi memang akan ditolak contract,
            // transaksi tetap dikirim agar pesan revert yang sebenarnya terbaca.
            cadangan
        }
    }

    // ------------------------------------------------------------------
    // Penerusan ke node
    // ------------------------------------------------------------------

    private fun teruskanKeNode(method: String, params: JSONArray): Any {
        val respons = RpcClient(wallet.rpcUrl).kirim(method, params)
        if (respons.has("error")) {
            throw RpcException(RpcClient.pesanError(respons.getJSONObject("error")))
        }
        return respons.opt("result") ?: JSONObject.NULL
    }

    // ------------------------------------------------------------------
    // Pembantu
    // ------------------------------------------------------------------

    private fun hexKeBigInteger(nilai: String?, cadangan: BigInteger): BigInteger {
        if (nilai.isNullOrBlank() || nilai == "null") return cadangan
        return try {
            val bersih = nilai.trim().removeSurrounding("\"")
            if (bersih.startsWith("0x") || bersih.startsWith("0X")) {
                BigInteger(bersih.substring(2).ifEmpty { "0" }, 16)
            } else {
                BigInteger(bersih)
            }
        } catch (e: Exception) {
            cadangan
        }
    }
}
