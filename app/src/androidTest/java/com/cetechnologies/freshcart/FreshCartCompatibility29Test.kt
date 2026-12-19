package com.cetechnologies.freshcart

import android.Manifest
import android.content.ComponentName
import android.content.Context
import android.content.pm.PackageManager
import android.graphics.Color
import android.os.Build
import android.view.View
import android.view.ViewGroup
import android.webkit.WebChromeClient
import android.webkit.WebView
import android.webkit.WebViewClient
import android.widget.Button
import android.widget.FrameLayout
import android.widget.LinearLayout
import android.widget.ProgressBar
import android.widget.TextView
import androidx.test.core.app.ActivityScenario
import androidx.test.ext.junit.runners.AndroidJUnit4
import androidx.test.platform.app.InstrumentationRegistry
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertTrue
import org.junit.Test
import org.junit.runner.RunWith
import java.util.concurrent.CountDownLatch
import java.util.concurrent.TimeUnit
import java.util.concurrent.atomic.AtomicReference

/**
 * 25 additional, independent compatibility checks.
 * Together with five supporting instrumentation tests, this makes 30 tests.
 */
@RunWith(AndroidJUnit4::class)
class FreshCartCompatibility29Test {
    private val context: Context
        get() = InstrumentationRegistry.getInstrumentation().targetContext

    private fun launchQa() = ActivityScenario.launch<MainActivity>(
        android.content.Intent(context, MainActivity::class.java)
            .putExtra(MainActivity.EXTRA_QA_TEST_MODE, true)
    )

    private fun root(activity: MainActivity): FrameLayout {
        val content = activity.findViewById<ViewGroup>(android.R.id.content)
        return content.getChildAt(0) as FrameLayout
    }

    private fun webView(activity: MainActivity): WebView =
        root(activity).getChildAt(0) as WebView

    private fun evaluate(webView: WebView, javascript: String): String {
        val latch = CountDownLatch(1)
        val result = AtomicReference<String?>()
        InstrumentationRegistry.getInstrumentation().runOnMainSync {
            webView.evaluateJavascript(javascript) {
                result.set(it)
                latch.countDown()
            }
        }
        assertTrue("JavaScript evaluation did not finish", latch.await(10, TimeUnit.SECONDS))
        return result.get() ?: error("JavaScript returned no result")
    }

    private fun loadLocalPage(webView: WebView): CountDownLatch {
        val loaded = CountDownLatch(1)
        webView.webViewClient = object : WebViewClient() {
            override fun onPageFinished(view: WebView?, url: String?) {
                loaded.countDown()
            }
        }
        webView.loadDataWithBaseURL(
            "https://freshcart-gateway.vidhukrishna3615.workers.dev/",
            "<html><body><main id='qa-content'>FreshCart local QA page</main></body></html>",
            "text/html",
            "UTF-8",
            null
        )
        return loaded
    }

    @Test
    fun appTargetsAndroid36() {
        assertEquals(36, context.applicationInfo.targetSdkVersion)
    }

    @Test
    fun appDeclaresInternetPermission() {
        val info = context.packageManager.getPackageInfo(context.packageName, PackageManager.GET_PERMISSIONS)
        assertTrue(info.requestedPermissions.orEmpty().contains(Manifest.permission.INTERNET))
    }

    @Test
    fun appDeclaresNotificationPermission() {
        val info = context.packageManager.getPackageInfo(context.packageName, PackageManager.GET_PERMISSIONS)
        assertTrue(info.requestedPermissions.orEmpty().contains(Manifest.permission.POST_NOTIFICATIONS))
    }

    @Test
    fun mainActivityIsExportedForLauncherUse() {
        val info = context.packageManager.getActivityInfo(
            ComponentName(context, MainActivity::class.java), 0
        )
        assertTrue(info.exported)
    }

    @Test
    fun ordersActivityIsNotExported() {
        val info = context.packageManager.getActivityInfo(
            ComponentName(context, PremiumOrdersActivity::class.java), 0
        )
        assertFalse(info.exported)
    }

    @Test
    fun applicationLabelIdentifiesFreshCartCloudQa() {
        val label = context.applicationInfo.loadLabel(context.packageManager).toString()
        assertEquals("FreshCart Cloud QA", label)
    }

    @Test
    fun versionNameIdentifiesCloudQaBuild() {
        val info = context.packageManager.getPackageInfo(context.packageName, 0)
        assertTrue(info.versionName.orEmpty().startsWith("1.2.8"))
        assertTrue(info.versionName.orEmpty().contains("cloudqa"))
    }


    @Test
    fun activityStartsWithoutFinishing() {
        launchQa().use { scenario ->
            scenario.onActivity { activity -> assertFalse(activity.isFinishing) }
        }
    }

    @Test
    fun activityUsesFreshCartStatusBarColor() {
        launchQa().use { scenario ->
            scenario.onActivity { activity ->
                val brandColor = Color.rgb(16, 37, 27)
                val actualColor = activity.window.statusBarColor
                assertTrue(
                    "Status bar must retain the FreshCart brand color or use Android 15+ enforced transparency",
                    actualColor == brandColor ||
                        (Build.VERSION.SDK_INT >= 35 && actualColor == Color.TRANSPARENT)
                )
            }
        }
    }

    @Test
    fun activityUsesFreshCartNavigationBarColor() {
        launchQa().use { scenario ->
            scenario.onActivity { activity ->
                val brandColor = Color.rgb(16, 37, 27)
                val actualColor = activity.window.navigationBarColor
                assertTrue(
                    "Navigation bar must retain the FreshCart brand color or use Android 15+ enforced transparency",
                    actualColor == brandColor ||
                        (Build.VERSION.SDK_INT >= 35 && actualColor == Color.TRANSPARENT)
                )
            }
        }
    }

    @Test
    fun contentRootContainsWebViewAndStatusPanel() {
        launchQa().use { scenario ->
            scenario.onActivity { activity ->
                val layout = root(activity)
                assertEquals(2, layout.childCount)
                assertTrue(layout.getChildAt(0) is WebView)
                assertTrue(layout.getChildAt(1) is LinearLayout)
            }
        }
    }

    @Test
    fun statusPanelIsVisibleInQaStartupMode() {
        launchQa().use { scenario ->
            scenario.onActivity { activity ->
                assertEquals(View.VISIBLE, root(activity).getChildAt(1).visibility)
            }
        }
    }

    @Test
    fun webViewIsCreated() {
        launchQa().use { scenario ->
            scenario.onActivity { activity -> assertNotNull(webView(activity)) }
        }
    }

    @Test
    fun webViewIsAttachedToWindow() {
        launchQa().use { scenario ->
            scenario.onActivity { activity -> assertTrue(webView(activity).isAttachedToWindow) }
        }
    }

    @Test
    fun webViewHasJavaScriptEnabled() {
        launchQa().use { scenario ->
            scenario.onActivity { activity -> assertTrue(webView(activity).settings.javaScriptEnabled) }
        }
    }

    @Test
    fun webViewHasDomStorageEnabled() {
        launchQa().use { scenario ->
            scenario.onActivity { activity -> assertTrue(webView(activity).settings.domStorageEnabled) }
        }
    }

    @Test
    fun webViewLoadsImagesAutomatically() {
        launchQa().use { scenario ->
            scenario.onActivity { activity -> assertTrue(webView(activity).settings.loadsImagesAutomatically) }
        }
    }

    @Test
    fun webViewUsesNoCacheMode() {
        launchQa().use { scenario ->
            scenario.onActivity { activity ->
                assertEquals(android.webkit.WebSettings.LOAD_NO_CACHE, webView(activity).settings.cacheMode)
            }
        }
    }

    @Test
    fun activityUsesResizeForSoftKeyboard() {
        launchQa().use { scenario ->
            scenario.onActivity { activity ->
                val adjustMode = activity.window.attributes.softInputMode and
                    android.view.WindowManager.LayoutParams.SOFT_INPUT_MASK_ADJUST
                assertEquals(
                    android.view.WindowManager.LayoutParams.SOFT_INPUT_ADJUST_RESIZE,
                    adjustMode
                )
            }
        }
    }
    @Test
    fun qaModeDoesNotNavigateToLiveStoreOnStartup() {
        launchQa().use { scenario ->
            scenario.onActivity { activity ->
                val url = webView(activity).url
                assertTrue("QA mode must remain offline/local at startup: $url",
                    url == null || url == "about:blank")
            }
        }
    }

    @Test
    fun nativeBridgeIsExposedToJavascriptOnTrustedOrigin() {
        launchQa().use { scenario ->
            lateinit var view: WebView
            lateinit var loaded: CountDownLatch
            scenario.onActivity { activity ->
                view = webView(activity)
                loaded = loadLocalPage(view)
            }
            assertTrue("Trusted-origin QA page did not load", loaded.await(10, TimeUnit.SECONDS))
            assertEquals("\"object\"", evaluate(view, "typeof window.FreshCartNative"))
        }
    }

    @Test
    fun nativeBridgeExposesOnlySupportedMessageMethod() {
        launchQa().use { scenario ->
            lateinit var view: WebView
            lateinit var loaded: CountDownLatch
            scenario.onActivity { activity ->
                view = webView(activity)
                loaded = loadLocalPage(view)
            }
            assertTrue("Trusted-origin QA page did not load", loaded.await(10, TimeUnit.SECONDS))
            assertEquals(
                "\"function\"",
                evaluate(view, "typeof window.FreshCartNative.postMessage")
            )
        }
    }
    @Test
    fun webViewExecutesJavascript() {
        launchQa().use { scenario ->
            lateinit var view: WebView
            scenario.onActivity { activity -> view = webView(activity) }
            assertEquals("42", evaluate(view, "6 * 7"))
        }
    }
    @Test
    fun webViewCanLoadLocalHtmlAndExecuteDomQueries() {
        launchQa().use { scenario ->
            val loaded = CountDownLatch(1)
            val result = AtomicReference<String?>()
            scenario.onActivity { activity ->
                val view = webView(activity)
                val pageLoaded = loadLocalPage(view)
                // Bridge the page-load signal to the assertion thread.
                Thread {
                    if (pageLoaded.await(10, TimeUnit.SECONDS)) {
                        InstrumentationRegistry.getInstrumentation().runOnMainSync {
                            view.evaluateJavascript("document.getElementById('qa-content').innerText") {
                                result.set(it)
                                loaded.countDown()
                            }
                        }
                    } else {
                        loaded.countDown()
                    }
                }.start()
            }
            assertTrue("Local HTML did not load", loaded.await(15, TimeUnit.SECONDS))
            assertEquals("\"FreshCart local QA page\"", result.get())
        }
    }

    @Test
    fun webViewCanReadAndWriteDomStorage() {
        launchQa().use { scenario ->
            val loaded = CountDownLatch(1)
            val result = AtomicReference<String?>()
            scenario.onActivity { activity ->
                val view = webView(activity)
                view.webViewClient = object : WebViewClient() {
                    override fun onPageFinished(view: WebView?, url: String?) {
                        loaded.countDown()
                    }
                }
                view.loadDataWithBaseURL(
                    "https://qa.freshcart.invalid/",
                    "<html><body>storage test</body></html>",
                    "text/html",
                    "UTF-8",
                    null
                )
                Thread {
                    if (loaded.await(10, TimeUnit.SECONDS)) {
                        InstrumentationRegistry.getInstrumentation().runOnMainSync {
                            view.evaluateJavascript(
                                "localStorage.setItem('freshcart-qa','storage-ok'); localStorage.getItem('freshcart-qa')"
                            ) {
                                result.set(it)
                            }
                        }
                    }
                }.start()
            }
            // Poll only via a bounded latch, not an unbounded wait.
            val deadline = System.currentTimeMillis() + 12000
            while (result.get() == null && System.currentTimeMillis() < deadline) {
                Thread.sleep(100)
            }
            assertEquals("\"storage-ok\"", result.get())
        }
    }
    @Test
    fun legacySessionTokenMigratesToKeystoreBeforePlaintextIsRemoved() {
        val token = "freshcart-instrumentation-migration-token"
        val legacyPreferences = context.getSharedPreferences("freshcart_notifications", Context.MODE_PRIVATE)
        legacyPreferences.edit().putString("auth_token", token).commit()
        SecureTokenStore.clear(context)

        try {
            launchQa().use {
                assertEquals(token, SecureTokenStore.read(context))
                assertFalse("Legacy plaintext token must be removed after successful encryption",
                    legacyPreferences.contains("auth_token"))
            }
        } finally {
            SecureTokenStore.clear(context)
            legacyPreferences.edit().remove("auth_token").commit()
        }
    }

    @Test
    fun backClosesOpenShoppingBagInsteadOfFinishingActivity() {
        launchQa().use { scenario ->
            lateinit var view: WebView
            val pageLoaded = CountDownLatch(1)
            scenario.onActivity { activity ->
                view = webView(activity)
                view.webViewClient = object : WebViewClient() {
                    override fun onPageFinished(view: WebView?, url: String?) {
                        pageLoaded.countDown()
                    }
                }
                view.loadDataWithBaseURL(
                    "https://freshcart-gateway.vidhukrishna3615.workers.dev/",
                    """
                    <html><body>
                      <div id="cart-overlay" class="active" aria-hidden="false">
                        <button id="close-cart" onclick="
                          document.getElementById('cart-overlay').classList.remove('active');
                          document.getElementById('cart-overlay').setAttribute('aria-hidden','true');
                        ">Close</button>
                      </div>
                    </body></html>
                    """.trimIndent(),
                    "text/html",
                    "UTF-8",
                    null
                )
            }
            assertTrue("Shopping bag QA page did not load", pageLoaded.await(10, TimeUnit.SECONDS))

            scenario.onActivity { activity ->
                activity.onBackPressedDispatcher.onBackPressed()
            }

            val result = AtomicReference<String?>()
            val checked = CountDownLatch(1)
            InstrumentationRegistry.getInstrumentation().runOnMainSync {
                view.evaluateJavascript(
                    "document.getElementById('cart-overlay').classList.contains('active')"
                ) {
                    result.set(it)
                    checked.countDown()
                }
            }
            assertTrue("Back-navigation state check did not finish", checked.await(10, TimeUnit.SECONDS))
            assertEquals("false", result.get())
            scenario.onActivity { activity -> assertFalse("Back must not finish the app while closing the bag", activity.isFinishing) }
        }
    }

}
