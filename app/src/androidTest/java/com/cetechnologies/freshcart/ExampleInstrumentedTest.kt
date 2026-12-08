package com.cetechnologies.freshcart

import android.content.Intent
import android.webkit.JavascriptInterface
import android.webkit.WebView
import android.webkit.WebViewClient
import android.view.ViewGroup
import android.widget.FrameLayout
import androidx.test.core.app.ActivityScenario
import androidx.test.platform.app.InstrumentationRegistry
import androidx.test.ext.junit.runners.AndroidJUnit4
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
 * Installation and Android system-Back contract tests for the Cloud QA build.
 */
@RunWith(AndroidJUnit4::class)
class ExampleInstrumentedTest {
    @Test
    fun appUsesFreshCartPackageAndHasLauncherActivity() {
        val context = InstrumentationRegistry.getInstrumentation().targetContext
        val packageName = context.packageName

        assertTrue(
            "Unexpected application package: $packageName",
            packageName.startsWith("com.cetechnologies.freshcart")
        )

        val launchIntent = context.packageManager.getLaunchIntentForPackage(packageName)
        assertNotNull("FreshCart must declare a launcher activity", launchIntent)
        assertEquals(
            "com.cetechnologies.freshcart.MainActivity",
            launchIntent!!.component?.className
        )
        assertTrue(
            "Launcher intent must start the app",
            launchIntent.action == Intent.ACTION_MAIN
        )
    }

    @Test
    fun systemBackNavigatesWebViewHistoryInsteadOfExitingActivity() {
        val ready = CountDownLatch(1)
        val backFinished = CountDownLatch(1)
        val currentPath = AtomicReference<String?>()
        val launchIntent = Intent(InstrumentationRegistry.getInstrumentation().targetContext, MainActivity::class.java)
            .putExtra(MainActivity.EXTRA_QA_TEST_MODE, true)
        val scenario = ActivityScenario.launch<MainActivity>(launchIntent)

        try {
            scenario.onActivity { activity ->
                val content = activity.findViewById<ViewGroup>(android.R.id.content)
                val root = content.getChildAt(0) as FrameLayout
                val webView = root.getChildAt(0) as WebView
                webView.settings.javaScriptEnabled = true
                webView.addJavascriptInterface(object {
                    @JavascriptInterface
                    fun ready() {
                        ready.countDown()
                    }
                }, "FreshCartQaBridge")
                webView.loadDataWithBaseURL(
                    "https://qa.freshcart.invalid/one",
                    "<html><head><title>FreshCart Back Test</title></head><body><script>FreshCartQaBridge.ready()</script><main>QA page one</main></body></html>",
                    "text/html",
                    "UTF-8",
                    null
                )
            }

            assertTrue(
                "WebView did not finish loading the local back-navigation test page",
                ready.await(15, TimeUnit.SECONDS)
            )

            val historyUpdated = CountDownLatch(1)
            scenario.onActivity { activity ->
                val content = activity.findViewById<ViewGroup>(android.R.id.content)
                val root = content.getChildAt(0) as FrameLayout
                val webView = root.getChildAt(0) as WebView
                webView.evaluateJavascript(
                    "history.pushState({}, '', '/two'); location.pathname"
                ) { value ->
                    currentPath.set(value)
                    historyUpdated.countDown()
                }
            }

            assertTrue("WebView did not create the second history entry", historyUpdated.await(10, TimeUnit.SECONDS))
            assertEquals("\"/two\"", currentPath.get())

            scenario.onActivity { activity ->
                val content = activity.findViewById<ViewGroup>(android.R.id.content)
                val root = content.getChildAt(0) as FrameLayout
                val webView = root.getChildAt(0) as WebView
                activity.onBackPressedDispatcher.onBackPressed()
                // The native Back handler first evaluates overlay state asynchronously.
                // Wait for that callback and WebView.goBack() before reading the page.
                webView.postDelayed({
                    webView.evaluateJavascript("location.pathname") { value ->
                        currentPath.set(value)
                        backFinished.countDown()
                    }
                }, 500)
            }

            assertTrue("System Back did not return a WebView result", backFinished.await(10, TimeUnit.SECONDS))
            assertEquals(
                "System Back must navigate to the previous WebView history entry",
                "\"/one\"",
                currentPath.get()
            )
        } finally {
            scenario.close()
        }
    }
    @Test
    fun systemBackClosesCartOverlayWithoutExitingActivity() {
        val pageLoaded = CountDownLatch(1)
        val cartState = AtomicReference<String?>()
        val backFinished = CountDownLatch(1)
        val launchIntent = Intent(InstrumentationRegistry.getInstrumentation().targetContext, MainActivity::class.java)
            .putExtra(MainActivity.EXTRA_QA_TEST_MODE, true)
        val scenario = ActivityScenario.launch<MainActivity>(launchIntent)

        try {
            scenario.onActivity { activity ->
                val content = activity.findViewById<ViewGroup>(android.R.id.content)
                val root = content.getChildAt(0) as FrameLayout
                val webView = root.getChildAt(0) as WebView
                webView.webViewClient = object : WebViewClient() {
                    override fun onPageFinished(view: WebView?, url: String?) {
                        pageLoaded.countDown()
                    }
                }
                webView.loadDataWithBaseURL(
                    "https://qa.freshcart.invalid/",
                    """<html><body>
                        <div id="cart-overlay" class="active" aria-hidden="false">
                            <button id="close-cart" onclick="document.getElementById('cart-overlay').classList.remove('active')">Close</button>
                        </div>
                    </body></html>""",
                    "text/html",
                    "UTF-8",
                    null
                )
            }

            assertTrue("Local cart test page did not load", pageLoaded.await(10, TimeUnit.SECONDS))

            scenario.onActivity { activity ->
                val content = activity.findViewById<ViewGroup>(android.R.id.content)
                val root = content.getChildAt(0) as FrameLayout
                val webView = root.getChildAt(0) as WebView
                activity.onBackPressedDispatcher.onBackPressed()
                webView.evaluateJavascript(
                    "document.getElementById('cart-overlay').classList.contains('active')"
                ) { value ->
                    cartState.set(value)
                    backFinished.countDown()
                }
            }

            assertTrue("Back did not complete the cart overlay check", backFinished.await(10, TimeUnit.SECONDS))
            assertEquals("false", cartState.get())
            scenario.onActivity { activity ->
                assertFalse("Back must close the cart, not finish FreshCart", activity.isFinishing)
            }
        } finally {
            scenario.close()
        }
    }

}
