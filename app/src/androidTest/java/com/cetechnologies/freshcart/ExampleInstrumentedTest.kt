package com.cetechnologies.freshcart

import android.content.Intent
import android.webkit.WebView
import androidx.test.platform.app.InstrumentationRegistry
import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Test
import java.util.concurrent.CountDownLatch
import java.util.concurrent.TimeUnit

class ExampleInstrumentedTest {
    private fun evaluate(webView: WebView, javascript: String): String {
        val latch = CountDownLatch(1)
        var value = ""
        InstrumentationRegistry.getInstrumentation().runOnMainSync {
            webView.evaluateJavascript(javascript) {
                value = it ?: ""
                latch.countDown()
            }
        }
        assertTrue("WebView JavaScript evaluation timed out", latch.await(5, TimeUnit.SECONDS))
        return value
    }

    @Test
    fun storefrontLoadsAndMobileNavigationWorksInAndroidWebView() {
        val instrumentation = InstrumentationRegistry.getInstrumentation()
        val context = instrumentation.targetContext
        val activity = instrumentation.startActivitySync(
            Intent(context, MainActivity::class.java).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
        )
        val field = MainActivity::class.java.getDeclaredField("webView").apply {
            isAccessible = true
        }
        val webView = field.get(activity) as WebView

        var ready = false
        for (attempt in 0 until 90) {
            val result = evaluate(
                webView,
                """(function(){return document.querySelector('#fc-mobile-menu-toggle') &&
                    document.querySelector('#primary-navigation') &&
                    document.getElementById('about') ? 'READY' : 'WAIT';})()"""
            )
            if (result == "\"READY\"") {
                ready = true
                break
            }
            Thread.sleep(1000)
        }
        assertTrue("FreshCart storefront did not finish loading in Android WebView", ready)

        assertEquals(
            "\"flex\"",
            evaluate(
                webView,
                """(function(){
                    var button=document.getElementById('fc-mobile-menu-toggle');
                    var nav=document.getElementById('primary-navigation');
                    button.click();
                    return getComputedStyle(nav).display;
                })()"""
            ),
            "hamburger menu must become visible on a mobile-width Android WebView"
        )

        assertEquals(
            "\"#home\"",
            evaluate(
                webView,
                """(function(){
                    document.querySelector('#primary-navigation a[href="#home"]').click();
                    return location.hash;
                })()"""
            ),
            "Home menu link must navigate to the home section"
        )

        evaluate(
            webView,
            """(function(){
                document.getElementById('fc-mobile-menu-toggle').click();
                document.querySelector('#primary-navigation a[href="#about"]').click();
                return true;
            })()"""
        )
        assertEquals(
            "\"#about\"",
            evaluate(webView, "location.hash"),
            "Our Story menu link must navigate to the story section"
        )

        instrumentation.runOnMainSync { activity.finish() }
    }
}
