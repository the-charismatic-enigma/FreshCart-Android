package com.cetechnologies.freshcart

import android.content.Intent
import android.view.View
import android.view.ViewGroup
import android.webkit.WebView
import androidx.test.core.app.ActivityScenario
import androidx.test.ext.junit.runners.AndroidJUnit4
import androidx.test.platform.app.InstrumentationRegistry
import java.util.concurrent.CountDownLatch
import java.util.concurrent.TimeUnit
import java.util.concurrent.atomic.AtomicReference
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test
import org.junit.runner.RunWith

@RunWith(AndroidJUnit4::class)
class MainActivityCompatibilityTest {

    @Test
    fun activityCreatesConfiguredWebView() {
        val launchIntent = Intent(InstrumentationRegistry.getInstrumentation().targetContext, MainActivity::class.java)
            .putExtra(MainActivity.EXTRA_QA_TEST_MODE, true)
        ActivityScenario.launch<MainActivity>(launchIntent).use { scenario ->
            scenario.onActivity { activity ->
                val webView = requireNotNull(findWebView(activity.window.decorView)) {
                    "FreshCart must create its WebView"
                }
                assertTrue("JavaScript must be enabled", webView.settings.javaScriptEnabled)
                assertTrue("DOM storage must be enabled", webView.settings.domStorageEnabled)
            }
        }
    }

    @Test
    fun systemBackReturnsToPreviousWebViewHistoryEntry() {
        val launchIntent = Intent(InstrumentationRegistry.getInstrumentation().targetContext, MainActivity::class.java)
            .putExtra(MainActivity.EXTRA_QA_TEST_MODE, true)
        ActivityScenario.launch<MainActivity>(launchIntent).use { scenario ->
            val testOrigin = "https://freshcart-ci.invalid/"
            val firstPageLoaded = CountDownLatch(1)
            val webViewRef = AtomicReference<WebView?>()

            scenario.onActivity { activity ->
                val webView = requireNotNull(findWebView(activity.window.decorView)) {
                    "FreshCart WebView must exist"
                }
                webViewRef.set(webView)
                webView.webViewClient = object : android.webkit.WebViewClient() {
                    override fun onPageFinished(view: WebView?, url: String?) {
                        if (url?.startsWith(testOrigin) == true) firstPageLoaded.countDown()
                    }
                }
                webView.loadDataWithBaseURL(
                    testOrigin,
                    "<html><head><title>FreshCart CI</title></head><body>Back test</body></html>",
                    "text/html",
                    "UTF-8",
                    null
                )
            }

            assertTrue(
                "Test page should load before Back is tested",
                firstPageLoaded.await(10, TimeUnit.SECONDS)
            )

            val historyEntryAdded = CountDownLatch(1)
            scenario.onActivity {
                webViewRef.get()!!.evaluateJavascript(
                    "history.pushState({ci:true}, '', '/previous-page'); location.pathname"
                ) {
                    historyEntryAdded.countDown()
                }
            }
            assertTrue(
                "WebView history entry should be added",
                historyEntryAdded.await(5, TimeUnit.SECONDS)
            )

            val finalPath = AtomicReference<String?>()
            val pathRead = CountDownLatch(1)
            scenario.onActivity { activity ->
                val webView = webViewRef.get()!!
                assertTrue("WebView should have a previous history entry", webView.canGoBack())
                activity.onBackPressedDispatcher.onBackPressed()
                // MainActivity resolves the overlay check asynchronously before goBack().
                webView.postDelayed({
                    webView.evaluateJavascript("location.pathname") {
                        finalPath.set(it)
                        pathRead.countDown()
                    }
                }, 500)
            }

            assertTrue("Previous page path should be readable", pathRead.await(5, TimeUnit.SECONDS))
            assertFalse(
                "Android Back must leave the synthetic next page",
                (finalPath.get() ?: "").contains("previous-page")
            )
        }
    }

    private fun findWebView(view: View): WebView? {
        if (view is WebView) return view
        if (view is ViewGroup) {
            for (index in 0 until view.childCount) {
                val found = findWebView(view.getChildAt(index))
                if (found != null) return found
            }
        }
        return null
    }
}
