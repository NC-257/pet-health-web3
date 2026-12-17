package id.ac.petra.pethealth

import android.os.Bundle
import android.widget.Toast
import androidx.appcompat.app.AlertDialog
import androidx.appcompat.app.AppCompatActivity
import id.ac.petra.pethealth.databinding.ActivitySettingsBinding

/**
 * Layar pengaturan koneksi.
 *
 * Tiga hal yang perlu diisi sebelum aplikasi dapat dipakai:
 *   1. Alamat Web Server yang menyajikan berkas antarmuka
 *   2. Alamat RPC node Ganache
 *   3. Private key akun Ganache yang akan dipakai sebagai identitas pengguna
 *
 * Alamat smart contract tidak diisi di sini. Aplikasi membacanya dari berkas
 * contract-address.json pada Web Server, sama seperti aplikasi versi web,
 * sehingga alamat hasil deployment terbaru selalu terpakai tanpa perlu
 * diketik ulang pada perangkat.
 *
 * Private key disimpan terenkripsi melalui Android Keystore. Lihat WalletManager.
 *
 * Tugas Akhir - Nicholas Chandra (C11220003)
 */
class SettingsActivity : AppCompatActivity() {

    private lateinit var binding: ActivitySettingsBinding
    private lateinit var wallet: WalletManager

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        binding = ActivitySettingsBinding.inflate(layoutInflater)
        setContentView(binding.root)

        setSupportActionBar(binding.toolbar)
        supportActionBar?.setDisplayHomeAsUpEnabled(true)

        wallet = WalletManager(this)

        binding.inputWeb.setText(wallet.webUrl)
        binding.inputRpc.setText(wallet.rpcUrl)
        tampilkanAlamatWallet()

        binding.tombolSimpan.setOnClickListener { simpan() }
        binding.tombolHapusWallet.setOnClickListener { konfirmasiHapus() }
    }

    private fun tampilkanAlamatWallet() {
        val alamat = wallet.address
        binding.teksAlamatWallet.text = if (alamat.isEmpty()) {
            getString(R.string.status_belum_diatur)
        } else {
            alamat
        }
        binding.tombolHapusWallet.isEnabled = alamat.isNotEmpty()
    }

    private fun simpan() {
        val web = binding.inputWeb.text.toString().trim()
        val rpc = binding.inputRpc.text.toString().trim()
        val privateKey = binding.inputPrivateKey.text.toString().trim()

        if (!WalletManager.webUrlValid(web)) {
            binding.layoutWeb.error = getString(R.string.galat_web)
            return
        }
        binding.layoutWeb.error = null

        if (!WalletManager.rpcValid(rpc)) {
            binding.layoutRpc.error = getString(R.string.galat_rpc)
            return
        }
        binding.layoutRpc.error = null

        // Private key hanya wajib diisi bila wallet belum pernah disimpan
        if (privateKey.isNotEmpty()) {
            if (!wallet.simpanPrivateKey(privateKey)) {
                binding.layoutPrivateKey.error = getString(R.string.galat_private_key)
                return
            }
            binding.layoutPrivateKey.error = null
            binding.inputPrivateKey.text?.clear()
        } else if (wallet.credentials == null) {
            binding.layoutPrivateKey.error = getString(R.string.galat_private_key)
            return
        }

        wallet.webUrl = web
        wallet.rpcUrl = rpc

        tampilkanAlamatWallet()
        Toast.makeText(this, R.string.pesan_tersimpan, Toast.LENGTH_SHORT).show()
        finish()
    }

    private fun konfirmasiHapus() {
        AlertDialog.Builder(this)
            .setTitle(R.string.tombol_hapus_wallet)
            .setMessage(
                "Private key akan dihapus dari perangkat ini. " +
                    "Anda perlu memasukkannya kembali untuk dapat mengirim transaksi."
            )
            .setPositiveButton("Hapus") { _, _ ->
                wallet.hapusWallet()
                tampilkanAlamatWallet()
                Toast.makeText(this, R.string.pesan_wallet_dihapus, Toast.LENGTH_SHORT).show()
            }
            .setNegativeButton("Batal", null)
            .show()
    }

    override fun onSupportNavigateUp(): Boolean {
        finish()
        return true
    }
}
