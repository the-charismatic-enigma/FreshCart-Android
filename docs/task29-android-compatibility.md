# Task 29 — Android compatibility verification

The compatibility workflow builds the app and runs Android instrumentation tests on API levels 29, 30, 35 and 36 (Android 10, 11, 15 and 16).

The emulator runner explicitly sets `ANDROID_USER_HOME` and `ANDROID_AVD_HOME`, adds Android `platform-tools` and `emulator` to `PATH`, and limits the AVD data partition to 2 GiB to fit hosted-runner storage. The matrix must complete its instrumentation-test step successfully before this milestone is considered complete.

Physical-device checks remain required on the Vivo Y20A, Vivo V19 and OPPO Reno14 5G. Launcher branding and final APK naming are intentionally reserved until compatibility fixes and regression checks are finished.
