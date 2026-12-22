package com.cetechnologies.freshcart

import android.content.Intent
import android.os.SystemClock
import android.view.View
import android.view.ViewGroup
import android.webkit.WebView
import androidx.test.core.app.ActivityScenario
import androidx.test.ext.junit.runners.AndroidJUnit4
import androidx.test.platform.app.InstrumentationRegistry
import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Test
import org.junit.runner.RunWith
import java.util.concurrent.CountDownLatch
import java.util.concurrent.TimeUnit

/** Loads the real store and adds to the bag. Places no order. */
@RunWith(AndroidJUnit4::class)
class LiveStoreTest {
    @Test
    fun storeLoadsAndAddsToCart() {
        val intent = Intent(InstrumentationRegistry.getInstrumentation().targetContext, MainActivity::class.java)
        ActivityScenario.launch<MainActivity>(intent).use { scenario ->
            val loaded = "typeof addToCart==='function' && " +
                "document.querySelectorAll('#product-grid .product-card').length>0"
            val end = SystemClock.elapsedRealtime() + 70000
            var ok = false
            while (!ok && SystemClock.elapsedRealtime() < end) {
                ok = js(scenario, loaded) == "true"
                if (!ok) SystemClock.sleep(1000)
            }
            assertTrue("store did not load", ok)
            assertEquals("true", js(scenario,
                "(function(){addToCart(1);return cart.some(function(i){return i.id==1&&i.quantity>0})})()"))
        }
    }

    private fun js(scenario: ActivityScenario<MainActivity>, code: String): String {
        val latch = CountDownLatch(1)
        var out = ""
        scenario.onActivity { activity ->
            find(activity.window.decorView)?.evaluateJavascript(code) { out = it; latch.countDown() }
        }
        latch.await(5, TimeUnit.SECONDS)
        return out
    }

    private fun find(view: View): WebView? {
        if (view is WebView) return view
        if (view is ViewGroup) for (i in 0 until view.childCount) find(view.getChildAt(i))?.let { return it }
        return null
    }
}
