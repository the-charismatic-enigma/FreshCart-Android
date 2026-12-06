plugins { alias(libs.plugins.android.application) }
android {
 namespace="com.cetechnologies.freshcart"
 compileSdk { version=release(36) }
 defaultConfig { applicationId="com.cetechnologies.freshcart"; minSdk=23; targetSdk=36; versionCode=13; versionName="1.2.7"; testInstrumentationRunner="androidx.test.runner.AndroidJUnitRunner"; manifestPlaceholders["appLabel"]="FreshCart" }
 buildTypes {
  debug {
   applicationIdSuffix=".recovery2"
   versionNameSuffix="-recovery2"
   manifestPlaceholders["appLabel"]="FreshCart Recovery 2"
  }
  release { optimization { enable=true; packageScope=setOf("androidx.**","kotlin.**","kotlinx.**") } }
 }
 compileOptions { sourceCompatibility=JavaVersion.VERSION_11; targetCompatibility=JavaVersion.VERSION_11 }
}
dependencies {
 implementation("androidx.work:work-runtime-ktx:2.10.1"); implementation(libs.androidx.activity.ktx); implementation(libs.androidx.appcompat); implementation(libs.androidx.constraintlayout); implementation(libs.androidx.core.ktx); implementation(libs.material)
 testImplementation(libs.junit); androidTestImplementation(libs.androidx.espresso.core); androidTestImplementation(libs.androidx.junit)
}