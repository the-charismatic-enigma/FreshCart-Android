plugins {
    alias(libs.plugins.android.application)
}

android {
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
        manifestPlaceholders["appLabel"] = "FreshCart"
    }

    signingConfigs {
        create("demoRelease") {
            val ks = System.getenv("FRESHCART_RELEASE_STORE_FILE")
            val storePass = System.getenv("FRESHCART_RELEASE_STORE_PASSWORD")
            val keyPass = System.getenv("FRESHCART_RELEASE_KEY_PASSWORD")

            if (!ks.isNullOrBlank() &&
                !storePass.isNullOrBlank() &&
                !keyPass.isNullOrBlank()) {
                storeFile = file(ks)
                storePassword = storePass
                keyAlias = "freshcart-demo-release"
                keyPassword = keyPass
            }
        }
    }

    buildTypes {
        debug {
            applicationIdSuffix = ".recovery2"
            versionNameSuffix = "-recovery2"
            manifestPlaceholders["appLabel"] = "FreshCart Recovery 2"
        }

        // Separate install identity: Cloud QA cannot replace Recovery 2 or its data.
        create("qa") {
            initWith(getByName("debug"))
            applicationIdSuffix = ".cloudqa"
            versionNameSuffix = "-cloudqa"
            manifestPlaceholders["appLabel"] = "FreshCart Cloud QA"
        }

        release {
            if (
                !System.getenv("FRESHCART_RELEASE_STORE_FILE").isNullOrBlank() &&
                !System.getenv("FRESHCART_RELEASE_STORE_PASSWORD").isNullOrBlank() &&
                !System.getenv("FRESHCART_RELEASE_KEY_PASSWORD").isNullOrBlank()
            ) {
                signingConfig = signingConfigs.getByName("demoRelease")
            }

            optimization {
                enable = true
                packageScope = setOf("com.cetechnologies.freshcart.**")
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
    implementation(libs.androidx.activity.ktx)
    implementation(libs.androidx.appcompat)
    implementation(libs.androidx.constraintlayout)
    implementation(libs.androidx.core.ktx)
    implementation(libs.material)

    testImplementation(libs.junit)
    androidTestImplementation(libs.androidx.espresso.core)
    androidTestImplementation(libs.androidx.junit)
}
