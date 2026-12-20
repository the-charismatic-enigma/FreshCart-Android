package com.cetechnologies.freshcart

import android.content.Intent
import android.view.ViewGroup
import android.webkit.WebView
import android.webkit.WebViewClient
import android.widget.FrameLayout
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

@RunWith(AndroidJUnit4::class)
class ExampleInstrumentedTest {
    private fun assertJavascriptEventually(webView: WebView, javascript: String, expected: String) {
        val deadline = System.currentTimeMillis() + TimeUnit.SECONDS.toMillis(15)
        var actual: String? = null
        while (System.currentTimeMillis() < deadline) {
            val completed = CountDownLatch(1)
            val result = AtomicReference<String?>()
            InstrumentationRegistry.getInstrumentation().runOnMainSync {
                webView.evaluateJavascript(javascript) {
                    result.set(it)
                    completed.countDown()
                }
            }
            assertTrue("WebView JavaScript callback did not complete", completed.await(5, TimeUnit.SECONDS))
            actual = result.get()
            if (actual == expected) return
            Thread.sleep(100)
        }
        assertEquals("WebView did not reach the expected state within 15 seconds", expected, actual)
    }
    @Test
    fun appUsesFreshCartPackageAndHasLauncherActivity() {
        val context = InstrumentationRegistry.getInstrumentation().targetContext
        val packageName = context.packageName
        assertTrue("Unexpected package: $packageName", packageName.startsWith("com.cetechnologies.freshcart"))
        val launchIntent = context.packageManager.getLaunchIntentForPackage(packageName)
        assertNotNull("FreshCart must declare a launcher activity", launchIntent)
        assertEquals("com.cetechnologies.freshcart.MainActivity", launchIntent!!.component?.className)
        assertEquals(Intent.ACTION_MAIN, launchIntent.action)
    }

    @Test
    fun systemBackNavigatesRealWebViewHistoryInsteadOfExitingActivity() {
        val origin = "https://freshcart-ci.invalid"
        val firstLoaded = CountDownLatch(1)
        val secondLoaded = CountDownLatch(1)
        val returnedToFirst = CountDownLatch(1)
        val observedUrl = AtomicReference<String?>()
        lateinit var webViewUnderTest: WebView
        val launchIntent = Intent(InstrumentationRegistry.getInstrumentation().targetContext, MainActivity::class.java)
            .putExtra(MainActivity.EXTRA_QA_TEST_MODE, true)
        val scenario = ActivityScenario.launch<MainActivity>(launchIntent)
        try {
            scenario.onActivity { activity ->
                val content = activity.findViewById<ViewGroup>(android.R.id.content)
                webViewUnderTest = (content.getChildAt(0) as FrameLayout).getChildAt(0) as WebView
                webViewUnderTest.webViewClient = object : WebViewClient() {
                    override fun onPageFinished(view: WebView?, url: String?) {
                        when (url) {
                            "$origin/one" -> firstLoaded.countDown()
                            "$origin/two" -> secondLoaded.countDown()
                        }
                    }
                }
                webViewUnderTest.loadDataWithBaseURL(
                    "$origin/one", "<html><body>page one</body></html>", "text/html", "UTF-8", null
                )
            }
            assertTrue("First local WebView page did not load", firstLoaded.await(10, TimeUnit.SECONDS))
            scenario.onActivity {
                webViewUnderTest.loadDataWithBaseURL(
                    "$origin/two", "<html><body>page two</body></html>", "text/html", "UTF-8", null
                )
            }
            assertTrue("Second local WebView page did not load", secondLoaded.await(15, TimeUnit.SECONDS))
            InstrumentationRegistry.getInstrumentation().waitForIdleSync()
            scenario.onActivity { activity ->
                assertTrue("A real previous page must exist before Back", webViewUnderTest.canGoBack())
                webViewUnderTest.webViewClient = object : WebViewClient() {
                    override fun onPageFinished(view: WebView?, url: String?) {
                        if (url == "$origin/one") {
                            observedUrl.set(url)
                            returnedToFirst.countDown()
                        }
                    }
                }
                activity.onBackPressedDispatcher.onBackPressed()
            }
            assertTrue("Android Back did not return to the first page", returnedToFirst.await(20, TimeUnit.SECONDS))
            assertEquals("$origin/one", observedUrl.get())
            scenario.onActivity { activity ->
                assertFalse("Back must navigate WebView, not finish the Activity", activity.isFinishing)
            }
        } finally {
            scenario.close()
        }
    }

    @Test
    fun systemBackClosesProductDetailOverlayWithoutExitingActivity() {
        val pageLoaded = CountDownLatch(1)
        val overlayState = AtomicReference<String?>()
        lateinit var webViewUnderTest: WebView
        val launchIntent = Intent(InstrumentationRegistry.getInstrumentation().targetContext, MainActivity::class.java)
            .putExtra(MainActivity.EXTRA_QA_TEST_MODE, true)
        val scenario = ActivityScenario.launch<MainActivity>(launchIntent)
        try {
            scenario.onActivity { activity ->
                val content = activity.findViewById<ViewGroup>(android.R.id.content)
                webViewUnderTest = (content.getChildAt(0) as FrameLayout).getChildAt(0) as WebView
                webViewUnderTest.webViewClient = object : WebViewClient() {
                    override fun onPageFinished(view: WebView?, url: String?) { pageLoaded.countDown() }
                }
                webViewUnderTest.loadDataWithBaseURL(
                    "https://qa.freshcart.invalid/",
                    """<html><body><div id="fc-product-modal" class="fc-v3-overlay active"><section>Product details</section></div></body></html>""",
                    "text/html", "UTF-8", null
                )
            }
            assertTrue("Local product detail page did not load", pageLoaded.await(10, TimeUnit.SECONDS))
            InstrumentationRegistry.getInstrumentation().waitForIdleSync()
            scenario.onActivity { activity -> activity.onBackPressedDispatcher.onBackPressed() }
            assertJavascriptEventually(
                webViewUnderTest,
                "document.getElementById('fc-product-modal').classList.contains('active')",
                "false"
            )
            scenario.onActivity { activity ->
                assertFalse("Back must close product details, not finish FreshCart", activity.isFinishing)
            }
        } finally {
            scenario.close()
        }
    }

    @Test
    fun systemBackClosesCartOverlayWithoutExitingActivity() {
        val pageLoaded = CountDownLatch(1)
        val cartState = AtomicReference<String?>()
        lateinit var webViewUnderTest: WebView
        val launchIntent = Intent(InstrumentationRegistry.getInstrumentation().targetContext, MainActivity::class.java)
            .putExtra(MainActivity.EXTRA_QA_TEST_MODE, true)
        val scenario = ActivityScenario.launch<MainActivity>(launchIntent)
        try {
            scenario.onActivity { activity ->
                val content = activity.findViewById<ViewGroup>(android.R.id.content)
                webViewUnderTest = (content.getChildAt(0) as FrameLayout).getChildAt(0) as WebView
                webViewUnderTest.webViewClient = object : WebViewClient() {
                    override fun onPageFinished(view: WebView?, url: String?) { pageLoaded.countDown() }
                }
                webViewUnderTest.loadDataWithBaseURL(
                    "https://qa.freshcart.invalid/",
                    """<html><body><div id="cart-overlay" class="active" aria-hidden="false"><button id="close-cart" onclick="document.getElementById('cart-overlay').classList.remove('active')">Close</button></div></body></html>""",
                    "text/html", "UTF-8", null
                )
            }
            assertTrue("Local cart page did not load", pageLoaded.await(10, TimeUnit.SECONDS))
            InstrumentationRegistry.getInstrumentation().waitForIdleSync()
            scenario.onActivity { activity -> activity.onBackPressedDispatcher.onBackPressed() }
            assertJavascriptEventually(
                webViewUnderTest,
                "document.getElementById('cart-overlay').classList.contains('active')",
                "false"
            )
            scenario.onActivity { activity ->
                assertFalse("Back must close cart, not finish FreshCart", activity.isFinishing)
            }
        } finally {
            scenario.close()
        }
    }
}
