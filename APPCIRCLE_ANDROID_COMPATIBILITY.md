# FreshCart Android compatibility testing on Appcircle

## What is prepared

The QA branch contains 29 Android instrumentation tests:

- `ExampleInstrumentedTest.kt`: 3 tests
- `MainActivityCompatibilityTest.kt`: 1 test
- `FreshCartCompatibility29Test.kt`: 25 additional checks

Total: **29 instrumentation tests**.

The tests cover launcher/package metadata, manifest permissions and exported activities, Android window configuration, WebView setup, the native JavaScript bridge, local HTML execution, DOM storage, WebView history, and closing the shopping-bag overlay with Android Back.

The test runner is `appcircle-android-compatibility.sh`. It builds and runs `connectedQaAndroidTest`, then saves Gradle output, emulator logcat, and Android test result files under `appcircle-reports/`.

## Appcircle free-tier fit

Appcircle's Starter plan is listed as always free, with 20 builds per month and a 30-minute maximum per build. Its Android Linux x86_64 build stack includes a Pixel_3a Android 9 (API 28) emulator. UI emulator tests must use the Linux x86_64 pool, not the macOS ARM pool.

Official references:
- https://appcircle.io/pricing
- https://docs.appcircle.io/infrastructure/android-build-infrastructure
- https://docs.appcircle.io/workflows/android-specific-workflow-steps/wait-for-android-emulator

## One-time account connection and workflow setup

Appcircle does not expose a connected ChatGPT action for creating a build profile. The private GitHub repository must be authorized by its owner from the Appcircle account.

1. Sign in to Appcircle and create an Android profile for **Java / Kotlin**.
2. Connect the private GitHub repository **the-charismatic-enigma/FreshCart-Android** using the Appcircle GitHub App. Grant access only to this repository.
3. Select branch **fix/android16-back-navigation-v1**.
4. In the build configuration, select **Appcircle Linux Pool (x86_64)**.
5. In the workflow, add **Wait for Android Emulator** and keep the default device **Pixel_3a**.
6. Add a **Custom Script** step after it with:
   `bash appcircle-android-compatibility.sh`
7. Start one manual build first. The Gradle task builds and installs the QA app and instrumentation APK itself; the emulator step only needs to boot the device.
8. Open the build logs and test reports. Accept the milestone only when the report shows **29 tests, 0 failures, 0 errors**.

After the first successful manual run, configure an Appcircle pull-request trigger for this QA branch targeting `main`.

## Scope of the first run

The included Appcircle runner uses its documented Android 9 / API 28 emulator. This first run validates all 29 checks on that emulator. It does **not** claim API 23, 29, 30, or 36 coverage. Those API levels require separate emulator runs after the first run is stable.

The original Recovery 2 app identity is not changed. Tests run against the separate Cloud QA variant. Pull request #25 remains open and must not be merged without explicit approval.
