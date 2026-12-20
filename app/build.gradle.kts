plugins {
    alias(libs.plugins.android.application)
}

// Release credentials are supplied only through the build environment (never committed).
val releaseStoreFile = System.getenv("FRESHCART_RELEASE_STORE_FILE")
val releaseStorePassword = System.getenv("FRESHCART_RELEASE_STORE_PASSWORD")
val releaseKeyAlias = System.getenv("FRESHCART_RELEASE_KEY_ALIAS")
val releaseKeyPassword = System.getenv("FRESHCART_RELEASE_KEY_PASSWORD")
val hasReleaseSigning = listOf(
    releaseStoreFile,
    releaseStorePassword,
    releaseKeyAlias,
    releaseKeyPassword
).all { !it.isNullOrBlank() }

android {
  signingConfigs {
    create("release") {
      if (!releaseStoreFile.isNullOrBlank()) {
        storeFile = file(releaseStoreFile)
      }
      storePassword = releaseStorePassword
      keyAlias = releaseKeyAlias
      keyPassword = releaseKeyPassword
    }
  }
    namespace = "com.cetechnologies.freshcart"
    compileSdk {
        version = release(36)
    }
    testBuildType = "qa"

    defaultConfig {
        applicationId = "com.cetechnologies.freshcart"
        minSdk = 23
        targetSdk = 36
        versionCode = 14
        versionName = "1.2.8"
        testInstrumentationRunner = "androidx.test.runner.AndroidJUnitRunner"
        // Isolate the test APK from any older QA test package already installed on a handset.
        testApplicationId = "com.cetechnologies.freshcart.cloudqa2.instrumentation"
        manifestPlaceholders["appLabel"] = "FreshCart"
    }

    buildTypes {
        debug {
            applicationIdSuffix = ".recovery2"
            versionNameSuffix = "-recovery2"
            manifestPlaceholders["appLabel"] = "FreshCart Recovery 2"
        }

        // Separate install identity: Cloud QA 2 uses a fresh install identity and cannot replace Recovery 2 or earlier Cloud QA data.
        create("qa") {
            initWith(getByName("debug"))
            applicationIdSuffix = ".cloudqa2"
            versionNameSuffix = "-cloudqa"
            manifestPlaceholders["appLabel"] = "FreshCart Cloud QA"
        }

        release {
            if (hasReleaseSigning) {
                signingConfig = signingConfigs.getByName("release")
            }
            optimization {
                enable = true
                packageScope = setOf("androidx.**", "kotlin.**", "kotlinx.**")
            }
        }
    }

    compileOptions {
        sourceCompatibility = JavaVersion.VERSION_11
        targetCompatibility = JavaVersion.VERSION_11
    }
}

dependencies {
    implementation("androidx.work:work-runtime-ktx:2.10.1")
    implementation("androidx.webkit:webkit:1.15.0")
    implementation(libs.androidx.activity.ktx)
    implementation(libs.androidx.appcompat)
    implementation(libs.androidx.constraintlayout)
    implementation(libs.androidx.core.ktx)
    implementation(libs.material)

    testImplementation(libs.junit)
    androidTestImplementation(libs.androidx.espresso.core)
    androidTestImplementation(libs.androidx.junit)
}
