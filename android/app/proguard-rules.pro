# Pertahankan kelas yang dipanggil dari JavaScript melalui @JavascriptInterface
-keepclassmembers class id.ac.petra.pethealth.EthereumBridge {
    public *;
}
-keepattributes JavascriptInterface

# web3j dan BouncyCastle
-dontwarn org.bouncycastle.**
-dontwarn org.web3j.**
-keep class org.web3j.** { *; }
-keep class org.bouncycastle.** { *; }
