plugins {
    id("com.android.application")
    id("org.jetbrains.kotlin.android")
}

android {
    namespace = "id.ac.petra.pethealth"
    compileSdk = 34

    defaultConfig {
        applicationId = "id.ac.petra.pethealth"
        minSdk = 26
        targetSdk = 34
        versionCode = 1
        versionName = "1.0"
    }

    buildTypes {
        release {
            isMinifyEnabled = false
            proguardFiles(getDefaultProguardFile("proguard-android-optimize.txt"), "proguard-rules.pro")
        }
    }

    compileOptions {
        // web3j membutuhkan sebagian API Java 8 yang perlu di-desugar
        isCoreLibraryDesugaringEnabled = true
        sourceCompatibility = JavaVersion.VERSION_17
        targetCompatibility = JavaVersion.VERSION_17
    }

    kotlinOptions {
        jvmTarget = "17"
    }

    buildFeatures {
        viewBinding = true
    }

    packaging {
        resources {
            excludes += setOf(
                "META-INF/DEPENDENCIES",
                "META-INF/LICENSE*",
                "META-INF/NOTICE*",
                "META-INF/INDEX.LIST",
                "META-INF/*.kotlin_module"
            )
        }
    }
}

dependencies {
    implementation("androidx.core:core-ktx:1.13.1")
    implementation("androidx.appcompat:appcompat:1.7.0")
    implementation("com.google.android.material:material:1.12.0")
    implementation("androidx.constraintlayout:constraintlayout:2.1.4")
    implementation("androidx.activity:activity-ktx:1.9.0")

    // Menyajikan berkas assets melalui origin https agar fetch() tidak
    // terhalang CORS seperti pada skema file://
    implementation("androidx.webkit:webkit:1.11.0")

    // Penyimpanan private key terenkripsi melalui Android Keystore
    implementation("androidx.security:security-crypto:1.1.0-alpha06")

    // Coroutine untuk operasi jaringan di luar main thread
    implementation("org.jetbrains.kotlinx:kotlinx-coroutines-android:1.8.1")

    // Pustaka Ethereum untuk Android: penandatanganan transaksi secara lokal
    implementation("org.web3j:core:4.9.8") {
        exclude(group = "org.bouncycastle", module = "bcprov-jdk15on")
    }
    implementation("org.bouncycastle:bcprov-jdk18on:1.78.1")

    // Klien HTTP untuk meneruskan JSON-RPC ke Ganache
    implementation("com.squareup.okhttp3:okhttp:4.12.0")

    coreLibraryDesugaring("com.android.tools:desugar_jdk_libs:2.0.4")
}
