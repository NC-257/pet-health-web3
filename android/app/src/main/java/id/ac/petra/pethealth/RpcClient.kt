package id.ac.petra.pethealth

import okhttp3.MediaType.Companion.toMediaType
import okhttp3.OkHttpClient
import okhttp3.Request
import okhttp3.RequestBody.Companion.toRequestBody
import org.json.JSONArray
import org.json.JSONObject
import java.util.concurrent.TimeUnit

/**
 * Klien JSON-RPC sederhana menuju node Ganache.
 *
 * Seluruh pemanggilan bersifat blocking dan harus dijalankan di luar main
 * thread. Pemanggil pada aplikasi ini menjalankannya di Dispatchers.IO.
 *
 * Tugas Akhir - Nicholas Chandra (C11220003)
 */
class RpcClient(private val rpcUrl: String) {

    private val http = OkHttpClient.Builder()
        .connectTimeout(15, TimeUnit.SECONDS)
        .readTimeout(30, TimeUnit.SECONDS)
        .build()

    private val jsonType = "application/json; charset=utf-8".toMediaType()

    /**
     * Mengirim satu permintaan JSON-RPC.
     *
     * @return objek JSON lengkap berisi "result" atau "error".
     * @throws RpcException bila sambungan ke node gagal.
     */
    fun kirim(method: String, params: JSONArray, id: Int = 1): JSONObject {
        val badan = JSONObject()
            .put("jsonrpc", "2.0")
            .put("id", id)
            .put("method", method)
            .put("params", params)

        val permintaan = Request.Builder()
            .url(rpcUrl)
            .post(badan.toString().toRequestBody(jsonType))
            .build()

        try {
            http.newCall(permintaan).execute().use { respons ->
                val teks = respons.body?.string().orEmpty()
                if (teks.isBlank()) {
                    throw RpcException("Node tidak mengembalikan data (HTTP ${respons.code})")
                }
                return JSONObject(teks)
            }
        } catch (e: RpcException) {
            throw e
        } catch (e: Exception) {
            throw RpcException(
                "Tidak dapat menghubungi node pada $rpcUrl. " +
                    "Pastikan Ganache sedang berjalan dan alamat RPC sudah benar. " +
                    "(${e.message})"
            )
        }
    }

    /** Mengambil nilai "result" sebagai String, atau melempar bila node membalas error. */
    fun hasilString(method: String, params: JSONArray): String {
        val respons = kirim(method, params)
        if (respons.has("error")) {
            throw RpcException(pesanError(respons.getJSONObject("error")))
        }
        return respons.opt("result")?.toString() ?: ""
    }

    companion object {
        fun pesanError(error: JSONObject): String {
            val pesan = error.optString("message", "Kesalahan tidak diketahui")
            val data = error.opt("data")
            return if (data != null && data.toString() != "null") "$pesan ($data)" else pesan
        }
    }
}

class RpcException(message: String) : Exception(message)
