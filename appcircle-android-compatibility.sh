#!/usr/bin/env bash
# Appcircle Linux emulator runner for FreshCart's 29-test Android suite.
# Configure the Appcircle profile to use the Linux x86_64 pool and add:
# 1) Select Appcircle Linux Pool (x86_64)
# 2) Add Wait for Android Emulator (Pixel_3a)
# 3) Add Custom Script: bash appcircle-android-compatibility.sh
set -euo pipefail

mkdir -p appcircle-reports
chmod +x ./gradlew

{
  echo "FreshCart Android compatibility run"
  echo "Commit: ${AC_GIT_COMMIT:-unknown}"
  echo "Build profile: ${AC_BUILD_PROFILE_NAME:-unknown}"
  echo "Runtime:"
  java -version
  adb devices -l
  emulator -list-avds
} 2>&1 | tee appcircle-reports/environment.txt

# Appcircle's Linux x86_64 Android build stack provides the Pixel_3a API 28 AVD.
# The Wait for Android Emulator workflow step should start it before this script.
timeout 180 adb wait-for-device
booted=""
for attempt in $(seq 1 90); do
  booted="$(adb shell getprop sys.boot_completed 2>/dev/null | tr -d '\r' || true)"
  if [ "$booted" = "1" ]; then
    break
  fi
  sleep 2
done
if [ "$booted" != "1" ]; then
  echo "Android emulator did not finish booting." >&2
  adb logcat -d > appcircle-reports/emulator-boot-logcat.txt || true
  exit 1
fi

adb shell settings put global window_animation_scale 0
adb shell settings put global transition_animation_scale 0
adb shell settings put global animator_duration_scale 0
adb logcat -c

# The Gradle task builds and installs the isolated QA app and its instrumentation APK.
set +e
./gradlew connectedQaAndroidTest --no-daemon --stacktrace --console=plain 2>&1 | tee appcircle-reports/gradle-connected-tests.log
test_status=${PIPESTATUS[0]}
set -e

adb logcat -d > appcircle-reports/logcat.txt
if [ -d app/build/outputs/androidTest-results/connected ]; then
  cp -R app/build/outputs/androidTest-results/connected appcircle-reports/androidTest-results
fi
if [ -d app/build/reports/androidTests/connected ]; then
  cp -R app/build/reports/androidTests/connected appcircle-reports/androidTest-reports
fi

echo "Compatibility suite finished. Expected instrumentation test count: 29."
exit "$test_status"
