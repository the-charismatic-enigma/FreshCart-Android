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
        val launchIntent = Intent(InstrumentationRegistry.getInstrumentation().targetContext, MainActivity::class.java)
            .putExtra(MainActivity.EXTRA_QA_TEST_MODE, true)
        val scenario = ActivityScenario.launch<MainActivity>(launchIntent)
        try {
            scenario.onActivity { activity ->
                val content = activity.findViewById<ViewGroup>(android.R.id.content)
                val webView = (content.getChildAt(0) as FrameLayout).getChildAt(0) as WebView
                webView.webViewClient = object : WebViewClient() {
                    override fun onPageFinished(view: WebView?, url: String?) {
                        when (url) {
                            "$origin/one" -> firstLoaded.countDown()
                            "$origin/two" -> secondLoaded.countDown()
                        }
                    }
                }
                webView.loadDataWithBaseURL(
                    "$origin/one", "<html><body>page one</body></html>", "text/html", "UTF-8", null
                )
            }
            assertTrue("First local WebView page did not load", firstLoaded.await(10, TimeUnit.SECONDS))
            scenario.onActivity { activity ->
                val content = activity.findViewById<ViewGroup>(android.R.id.content)
                val webView = (content.getChildAt(0) as FrameLayout).getChildAt(0) as WebView
                webView.loadDataWithBaseURL(
                    "$origin/two", "<html><body>page two</body></html>", "text/html", "UTF-8", null
                )
            }
            assertTrue("Second local WebView page did not load", secondLoaded.await(10, TimeUnit.SECONDS))
            scenario.onActivity { activity ->
                val content = activity.findViewById<ViewGroup>(android.R.id.content)
                val webView = (content.getChildAt(0) as FrameLayout).getChildAt(0) as WebView
                assertTrue("A real previous page must exist before Back", webView.canGoBack())
                webView.webViewClient = object : WebViewClient() {
                    override fun onPageFinished(view: WebView?, url: String?) {
                        if (url == "$origin/one") {
                            observedUrl.set(url)
                            returnedToFirst.countDown()
                        }
                    }
                }
                activity.onBackPressedDispatcher.onBackPressed()
            }
            assertTrue("Android Back did not return to the first page", returnedToFirst.await(10, TimeUnit.SECONDS))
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
        val backFinished = CountDownLatch(1)
        val launchIntent = Intent(InstrumentationRegistry.getInstrumentation().targetContext, MainActivity::class.java)
            .putExtra(MainActivity.EXTRA_QA_TEST_MODE, true)
        val scenario = ActivityScenario.launch<MainActivity>(launchIntent)
        try {
            scenario.onActivity { activity ->
                val content = activity.findViewById<ViewGroup>(android.R.id.content)
                val webView = (content.getChildAt(0) as FrameLayout).getChildAt(0) as WebView
                webView.webViewClient = object : WebViewClient() {
                    override fun onPageFinished(view: WebView?, url: String?) { pageLoaded.countDown() }
                }
                webView.loadDataWithBaseURL(
                    "https://qa.freshcart.invalid/",
                    """<html><body><div id="fc-product-modal" class="fc-v3-overlay active"><section>Product details</section></div></body></html>""",
                    "text/html", "UTF-8", null
                )
            }
            assertTrue("Local product detail page did not load", pageLoaded.await(10, TimeUnit.SECONDS))
            scenario.onActivity { activity ->
                val content = activity.findViewById<ViewGroup>(android.R.id.content)
                val webView = (content.getChildAt(0) as FrameLayout).getChildAt(0) as WebView
                activity.onBackPressedDispatcher.onBackPressed()
                webView.postDelayed({
                    webView.evaluateJavascript("document.getElementById('fc-product-modal').classList.contains('active')") {
                        overlayState.set(it)
                        backFinished.countDown()
                    }
                }, 500)
            }
            assertTrue("Back did not complete product overlay handling", backFinished.await(10, TimeUnit.SECONDS))
            assertEquals("false", overlayState.get())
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
        val backFinished = CountDownLatch(1)
        val launchIntent = Intent(InstrumentationRegistry.getInstrumentation().targetContext, MainActivity::class.java)
            .putExtra(MainActivity.EXTRA_QA_TEST_MODE, true)
        val scenario = ActivityScenario.launch<MainActivity>(launchIntent)
        try {
            scenario.onActivity { activity ->
                val content = activity.findViewById<ViewGroup>(android.R.id.content)
                val webView = (content.getChildAt(0) as FrameLayout).getChildAt(0) as WebView
                webView.webViewClient = object : WebViewClient() {
                    override fun onPageFinished(view: WebView?, url: String?) { pageLoaded.countDown() }
                }
                webView.loadDataWithBaseURL(
                    "https://qa.freshcart.invalid/",
                    """<html><body><div id="cart-overlay" class="active" aria-hidden="false"><button id="close-cart" onclick="document.getElementById('cart-overlay').classList.remove('active')">Close</button></div></body></html>""",
                    "text/html", "UTF-8", null
                )
            }
            assertTrue("Local cart page did not load", pageLoaded.await(10, TimeUnit.SECONDS))
            scenario.onActivity { activity ->
                val content = activity.findViewById<ViewGroup>(android.R.id.content)
                val webView = (content.getChildAt(0) as FrameLayout).getChildAt(0) as WebView
                activity.onBackPressedDispatcher.onBackPressed()
                webView.postDelayed({
                    webView.evaluateJavascript("document.getElementById('cart-overlay').classList.contains('active')") {
                        cartState.set(it)
                        backFinished.countDown()
                    }
                }, 500)
            }
            assertTrue("Back did not complete cart overlay handling", backFinished.await(10, TimeUnit.SECONDS))
            assertEquals("false", cartState.get())
            scenario.onActivity { activity ->
                assertFalse("Back must close cart, not finish FreshCart", activity.isFinishing)
            }
        } finally {
            scenario.close()
        }
    }
}
