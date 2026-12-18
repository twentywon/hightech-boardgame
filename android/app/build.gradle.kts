// One Android WebView packaging the generated HTML and its local assets.
plugins {
    id("com.android.application")
}

// Signing comes from the environment (build-apk.sh sets it); without it the release is left unsigned.
val keystore: String? = System.getenv("WTG_KEYSTORE")

android {
    namespace = "kr.worldtable.games"
    compileSdk = 35

    defaultConfig {
        // Keep previously installed four-digit builds updatable alongside the original app.
        applicationId = if (System.getenv("WTG_PREVIEW_APK") == "1") "kr.worldtable.games.preview" else "kr.worldtable.games"
        minSdk = 26
        targetSdk = 35
        versionCode = (System.getenv("WTG_VERSION_CODE") ?: "1").toInt()
        versionName = System.getenv("WTG_VERSION_NAME") ?: "0.1.0"
    }

    signingConfigs {
        if (keystore != null) {
            create("release") {
                storeFile = file(keystore)
                storePassword = System.getenv("WTG_KEYSTORE_PASSWORD")
                keyAlias = System.getenv("WTG_KEY_ALIAS") ?: "games"
                keyPassword = System.getenv("WTG_KEYSTORE_PASSWORD")
            }
        }
    }

    sourceSets {
        getByName("main").assets.setSrcDirs(listOf("../pages/full"))
    }

    buildTypes {
        release {
            isMinifyEnabled = false
            if (keystore != null) signingConfig = signingConfigs.getByName("release")
        }
    }

    compileOptions {
        sourceCompatibility = JavaVersion.VERSION_17
        targetCompatibility = JavaVersion.VERSION_17
    }

    // The page is one large HTML file, and its models (.pglb, deflated already) and pictures (.webp) gain nothing from
    // being compressed again: all are stored as they are, so that they open quickly.
    androidResources {
        noCompress += listOf("html", "pglb", "webp")
    }
}
