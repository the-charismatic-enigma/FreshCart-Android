package com.cetechnologies.freshcart

import android.content.Intent
import android.view.View
import android.view.ViewGroup
import android.webkit.WebView
import androidx.test.core.app.ActivityScenario
import androidx.test.ext.junit.runners.AndroidJUnit4
import androidx.test.platform.app.InstrumentationRegistry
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
                assertTrue("WebView must be attached to the activity", webView.isAttachedToWindow)
            }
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
