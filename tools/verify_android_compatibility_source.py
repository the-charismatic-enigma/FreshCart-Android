#!/usr/bin/env python3
"""Offline source-level guard for FreshCart's Android compatibility suite.

This does not replace Gradle compilation, emulator instrumentation, or device QA.
It checks that the expected test methods and critical Android Back/QA wiring
remain present before a remote Android runner is available.
"""
from pathlib import Path
import re
import sys

ROOT = Path(__file__).resolve().parents[1]
ANDROID_TESTS = ROOT / "app/src/androidTest/java/com/cetechnologies/freshcart"
SOURCES = {
    "compatibility": ANDROID_TESTS / "FreshCartCompatibility29Test.kt",
    "example": ANDROID_TESTS / "ExampleInstrumentedTest.kt",
    "activity": ANDROID_TESTS / "MainActivityCompatibilityTest.kt",
}
MAIN_ACTIVITY = ROOT / "app/src/main/java/com/cetechnologies/freshcart/MainActivity.kt"
APP_GRADLE = ROOT / "app/build.gradle.kts"

EXPECTED_COUNTS = {"compatibility": 26, "example": 4, "activity": 1}
REQUIRED_COMPATIBILITY_TESTS = {
    "appTargetsAndroid36",
    "appDeclaresInternetPermission",
    "appDeclaresNotificationPermission",
    "mainActivityIsExportedForLauncherUse",
    "ordersActivityIsNotExported",
    "applicationLabelIdentifiesFreshCartCloudQa",
    "versionNameIdentifiesCloudQaBuild",
    "activityStartsWithoutFinishing",
    "activityUsesFreshCartStatusBarColor",
    "activityUsesFreshCartNavigationBarColor",
    "contentRootContainsWebViewAndStatusPanel",
    "statusPanelIsVisibleInQaStartupMode",
    "webViewIsCreated",
    "webViewIsAttachedToWindow",
    "webViewHasJavaScriptEnabled",
    "webViewHasDomStorageEnabled",
    "webViewLoadsImagesAutomatically",
    "webViewUsesNoCacheMode",
    "activityUsesResizeForSoftKeyboard",
    "qaModeDoesNotNavigateToLiveStoreOnStartup",
    "nativeBridgeIsExposedToJavascript",
    "nativeBridgeExposesExpectedMethods",
    "webViewExecutesJavascript",
    "webViewCanLoadLocalHtmlAndExecuteDomQueries",
    "webViewCanReadAndWriteDomStorage",
    "legacySessionTokenMigratesToKeystoreBeforePlaintextIsRemoved",
}


def require(condition: bool, message: str) -> None:
    if not condition:
        raise AssertionError(message)
    print(f"PASS  {message}")


def main() -> int:
    texts = {key: path.read_text(encoding="utf-8") for key, path in SOURCES.items()}
    counts = {
        key: len(re.findall(r"(?m)^\s*@Test\s+fun\s+\w+", source))
        for key, source in texts.items()
    }

    for key, expected in EXPECTED_COUNTS.items():
        require(counts[key] == expected, f"{key}: {counts[key]} @Test methods (expected {expected})")

    total = sum(counts.values())
    require(total == 31, f"total instrumentation test methods: {total}")

    found = set(re.findall(r"@Test\s+fun\s+(\w+)", texts["compatibility"]))
    missing = REQUIRED_COMPATIBILITY_TESTS - found
    require(not missing, "all 26 named compatibility checks are present" if not missing else f"missing checks: {sorted(missing)}")

    example_methods = set(re.findall(r"@Test\s+fun\s+(\w+)", texts["example"]))
    require("systemBackClosesProductDetailOverlayWithoutExitingActivity" in example_methods,
            "product-detail overlay Back regression test is present")

    main_activity = MAIN_ACTIVITY.read_text(encoding="utf-8")
    require("#cart-overlay.active" in main_activity and "close-cart" in main_activity,
            "native Back handler checks and closes the cart overlay")
    require(".fc-v3-overlay.active" in main_activity,
            "native Back handler checks the product/detail overlay")
    require("webView.canGoBack()" in main_activity and "webView.goBack()" in main_activity,
            "native Back handler preserves WebView history navigation")

    gradle = APP_GRADLE.read_text(encoding="utf-8")
    require('applicationIdSuffix = ".cloudqa"' in gradle,
            "Cloud QA has a separate install identity")
    require('testBuildType = "qa"' in gradle,
            "instrumentation tests target the QA build type")

    print("\nSOURCE AUDIT PASS — this is not an emulator/device test result.")
    return 0


if __name__ == "__main__":
    try:
        raise SystemExit(main())
    except (AssertionError, OSError) as error:
        print(f"FAIL  {error}", file=sys.stderr)
        raise SystemExit(1)
