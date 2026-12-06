package com.cetechnologies.freshcart

import android.content.Intent
import androidx.work.WorkManager
import android.view.View
import android.webkit.WebView
import android.widget.FrameLayout
import android.widget.LinearLayout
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
        assertTrue("WebView JavaScript evaluation timed out", latch.await(20, TimeUnit.SECONDS))
        return value
    }

    private fun waitFor(webView: WebView, javascript: String, expected: String, message: String) {
        var matched = false
        for (attempt in 0 until 30) {
            if (evaluate(webView, javascript) == expected) {
                matched = true
                break
            }
            Thread.sleep(100)
        }
        assertTrue(message, matched)
    }

    @Test
    fun storefrontLoadsAndAndroidBackClosesOverlaysBeforeHistory() {
        val instrumentation = InstrumentationRegistry.getInstrumentation()
        val context = instrumentation.targetContext
        val activity = instrumentation.startActivitySync(
            Intent(context, MainActivity::class.java).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
        ) as MainActivity
        val field = MainActivity::class.java.getDeclaredField("webView").apply {
            isAccessible = true
        }
        val webView = field.get(activity) as WebView

        try {
            var javaScriptEnabled = false
            var domStorageEnabled = false
            instrumentation.runOnMainSync {
                javaScriptEnabled = webView.settings.javaScriptEnabled
                domStorageEnabled = webView.settings.domStorageEnabled
            }
            assertTrue("Storefront JavaScript must be enabled", javaScriptEnabled)
            assertTrue("WebView DOM storage must be enabled for the customer session", domStorageEnabled)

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

            // Verify the Android-injected My Orders shortcut is present and
            // launches the native Orders activity through the JavaScript bridge.
            var ordersLinkReady = false
            for (attempt in 0 until 30) {
                val link = evaluate(
                    webView,
                    """(function(){
                        var a=document.getElementById('ce-native-orders-link');
                        return a ? a.getAttribute('href') + '|' + a.textContent.trim() : 'WAIT';
                    })()"""
                )
                if (link == "\"#native-orders|My Orders\"") {
                    ordersLinkReady = true
                    break
                }
                Thread.sleep(250)
            }
            assertTrue("Hamburger My Orders link must be injected into the WebView", ordersLinkReady)
            val ordersMonitor = instrumentation.addMonitor(
                PremiumOrdersActivity::class.java.name,
                null,
                false
            )
            val preferences = context.getSharedPreferences("freshcart_notifications", android.content.Context.MODE_PRIVATE)
            preferences.edit().putString("auth_token", "compatibility-test-token").commit()
            evaluate(
                webView,
                """(function(){
                    localStorage.setItem('freshcartAuthToken', 'compatibility-test-token');
                    document.getElementById('ce-native-orders-link').click();
                    return 'CLICKED';
                })()"""
            )
            val openedOrders = instrumentation.waitForMonitorWithTimeout(ordersMonitor, 10000)
            instrumentation.removeMonitor(ordersMonitor)
            assertTrue("Hamburger My Orders must open the native Orders screen", openedOrders != null)
            if (openedOrders != null) {
                instrumentation.runOnMainSync { openedOrders.finish() }
            }
            preferences.edit().remove("auth_token").commit()
            WorkManager.getInstance(context).cancelUniqueWork("freshcart_order_status_notifications")

            preferences.edit().remove("auth_token").commit()
            evaluate(webView, "FreshCartNative.syncAuthToken(''); 'DONE'")
            assertTrue("Blank tokens must never be persisted for background notifications", !preferences.contains("auth_token"))
            preferences.edit().remove("auth_token").commit()

            // The native WebView container must stay clear of status and
            // navigation bars on Android 10 through Android 16.
            val root = webView.parent as FrameLayout
            var topInset = 0
            var bottomInset = 0
            instrumentation.runOnMainSync {
                topInset = root.paddingTop
                bottomInset = root.paddingBottom
            }
            assertTrue("WebView content must be inset below the status bar", topInset > 0)
            assertTrue("WebView content must be inset above the navigation bar", bottomInset > 0)

            // Android Back should dismiss the open hamburger menu first.
            evaluate(
                webView,
                """(function(){
                    document.getElementById('fc-mobile-menu-toggle').click();
                    return true;
                })()"""
            )
            assertEquals("\"true\"", evaluate(
                webView,
                "document.getElementById('fc-mobile-menu-toggle').getAttribute('aria-expanded')"
            ))
            instrumentation.runOnMainSync { activity.onBackPressedDispatcher.onBackPressed() }
            waitFor(
                webView,
                "document.getElementById('fc-mobile-menu-toggle').getAttribute('aria-expanded')",
                "\"false\"",
                "Android Back must close the expanded hamburger menu"
            )

            // Verify both primary navigation destinations.
            evaluate(
                webView,
                """(function(){
                    document.getElementById('fc-mobile-menu-toggle').click();
                    return getComputedStyle(document.getElementById('primary-navigation')).display;
                })()"""
            )
            assertEquals(
                "Home menu link must navigate to the home section",
                "\"#home\"",
                evaluate(
                    webView,
                    """(function(){
                        document.querySelector('#primary-navigation a[href="#home"]').click();
                        return location.hash;
                    })()"""
                )
            )
            assertEquals(
                "Home link must switch the app to the Home screen",
                "\"home\"",
                evaluate(webView, "document.body.dataset.fcAppScreen")
            )
            evaluate(
                webView,
                """(function(){
                    document.getElementById('fc-mobile-menu-toggle').click();
                    document.querySelector('#primary-navigation a[href="#categories"]').click();
                    return true;
                })()"""
            )
            assertEquals(
                "Categories link must return to the visible Home screen",
                "\"home\"",
                evaluate(webView, "document.body.dataset.fcAppScreen")
            )
            assertTrue(
                "Categories section must be visible after selecting it",
                evaluate(webView, "getComputedStyle(document.getElementById('categories')).display !== 'none'") == "\"true\""
            )
            evaluate(
                webView,
                "document.querySelector('.fc-app-bottom-nav [data-dest=shop]').click(); true"
            )
            assertEquals(
                "Bottom Shop navigation must activate the Shop screen",
                "\"shop\"",
                evaluate(webView, "document.body.dataset.fcAppScreen")
            )
            evaluate(
                webView,
                """(function(){
                    document.getElementById('fc-mobile-menu-toggle').click();
                    document.querySelector('#primary-navigation a[href="#home"]').click();
                    return true;
                })()"""
            )
            assertEquals(
                "Hamburger Home must restore Home after visiting Shop",
                "\"home\"",
                evaluate(webView, "document.body.dataset.fcAppScreen")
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
                "Our Story menu link must navigate to the story section",
                "\"#about\"",
                evaluate(webView, "location.hash")
            )
            assertEquals(
                "Our Story must activate its dedicated app screen",
                "\"story\"",
                evaluate(webView, "document.body.dataset.fcAppScreen")
            )
            assertTrue(
                "Our Story section must be visible when selected",
                evaluate(webView, "getComputedStyle(document.getElementById('about')).display !== 'none'") == "\"true\""
            )

            // Open the actual customer address manager and verify that Android
            // Back restores the Home screen and bottom navigation.
            evaluate(
                webView,
                """(function(){
                    document.body.dataset.fcAppScreen='account';
                    var button=document.getElementById('fc-account-v9-open');
                    if(!button) return 'MISSING';
                    button.click();
                    return 'OPENED';
                })()"""
            )
            waitFor(
                webView,
                """(function(){
                    var panel=document.getElementById('fc-account-v9');
                    return panel && !panel.hidden &&
                        document.body.classList.contains('fc-address-manager-open') ? 'OPEN' : 'WAIT';
                })()""",
                "\"OPEN\"",
                "Real address manager must open and hide bottom navigation"
            )
            assertEquals(
                "Account manager must hide app navigation while open",
                "\"none\"",
                evaluate(webView, "getComputedStyle(document.querySelector('.fc-app-bottom-nav')).display")
            )
            instrumentation.runOnMainSync { activity.onBackPressedDispatcher.onBackPressed() }
            waitFor(
                webView,
                """(function(){
                    var panel=document.getElementById('fc-account-v9');
                    var nav=document.querySelector('.fc-app-bottom-nav');
                    return panel && panel.hidden &&
                        !document.body.classList.contains('fc-address-manager-open') &&
                        nav && nav.getAttribute('aria-hidden')==='false' &&
                        document.body.dataset.fcAppScreen==='home' ? 'CLOSED' : 'OPEN';
                })()""",
                "\"CLOSED\"",
                "Android Back must close account settings and restore navigation"
            )
            assertEquals(
                "Bottom navigation must be visible after account settings closes",
                "\"grid\"",
                evaluate(webView, "getComputedStyle(document.querySelector('.fc-app-bottom-nav')).display")
            )
            assertEquals("\"#about\"", evaluate(webView, "location.hash"))

            // Verify the separate app-account screen is closed before history.
            assertEquals(
                "true",
                evaluate(
                    webView,
                    """(function(){
                        var panel=document.getElementById('fc-app-account');
                        if(!panel) return false;
                        panel.setAttribute('aria-hidden','false');
                        document.body.classList.add('fc-account-open');
                        return true;
                    })()"""
                ),
                "The real app-account panel must exist before testing Back"
            )
            instrumentation.runOnMainSync { activity.onBackPressedDispatcher.onBackPressed() }
            waitFor(
                webView,
                """(function(){
                    var panel=document.getElementById('fc-app-account');
                    return panel && panel.getAttribute('aria-hidden')==='true' &&
                        !document.body.classList.contains('fc-account-open') ? 'CLOSED' : 'OPEN';
                })()""",
                "\"CLOSED\"",
                "Android Back must close the app-account screen"
            )
            assertEquals("\"#about\"", evaluate(webView, "location.hash"))

            // Verify the cart drawer is dismissed before WebView history.
            evaluate(webView, "document.querySelector('.cart-button').click(); true")
            waitFor(
                webView,
                "document.getElementById('cart-overlay').classList.contains('active') ? 'OPEN' : 'CLOSED'",
                "\"OPEN\"",
                "Cart drawer should open for the Back-button test"
            )
            instrumentation.runOnMainSync { activity.onBackPressedDispatcher.onBackPressed() }
            waitFor(
                webView,
                "document.getElementById('cart-overlay').classList.contains('active') ? 'OPEN' : 'CLOSED'",
                "\"CLOSED\"",
                "Android Back must close the cart drawer"
            )
            assertEquals("\"#about\"", evaluate(webView, "location.hash"))

            // Browser history is used only after all overlays are closed.
            evaluate(webView, "location.hash='#home'; true")
            evaluate(webView, "location.hash='#about'; true")
            instrumentation.runOnMainSync { activity.onBackPressedDispatcher.onBackPressed() }
            waitFor(
                webView,
                "location.hash",
                "\"#home\"",
                "Android Back should navigate WebView history when no overlay is open"
            )
        } finally {
            instrumentation.runOnMainSync { activity.finish() }
        }
    }
    @Test
    fun nativeOrdersScreenRespectsSystemBarInsets() {
        val instrumentation = InstrumentationRegistry.getInstrumentation()
        val context = instrumentation.targetContext
        val activity = instrumentation.startActivitySync(
            Intent(context, PremiumOrdersActivity::class.java)
                .putExtra(PremiumOrdersActivity.EXTRA_TOKEN, "compatibility-test-token")
                .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
        )
        try {
            var topInset = 0
            var bottomInset = 0
            var headerFound = false
            instrumentation.runOnMainSync {
                val content = activity.findViewById<FrameLayout>(android.R.id.content)
                val root = content.getChildAt(0) as LinearLayout
                topInset = root.paddingTop
                bottomInset = root.paddingBottom
                val matches = ArrayList<View>()
                root.findViewsWithText(matches, "My orders", View.FIND_VIEWS_WITH_TEXT)
                headerFound = matches.isNotEmpty()
            }
            assertTrue("Native My Orders screen must render its header", headerFound)
            assertTrue("Native Orders content must be inset below the status bar", topInset > 0)
            assertTrue("Native Orders content must be inset above the navigation bar", bottomInset > 0)
        } finally {
            instrumentation.runOnMainSync { activity.finish() }
        }
    }

    @Test
    fun manifestDeclaresRequiredPermissionsAndKeepsOrdersActivityPrivate() {
        val context = InstrumentationRegistry.getInstrumentation().targetContext
        val packageInfo = context.packageManager.getPackageInfo(
            context.packageName,
            android.content.pm.PackageManager.GET_PERMISSIONS
        )
        val permissions = packageInfo.requestedPermissions?.toSet().orEmpty()
        assertTrue("Internet permission is required for the storefront and order history", permissions.contains(android.Manifest.permission.INTERNET))
        assertTrue("Android 13+ notification permission must be declared", permissions.contains(android.Manifest.permission.POST_NOTIFICATIONS))
        assertTrue("App must target modern Android behavior", context.applicationInfo.targetSdkVersion >= 33)

        val ordersInfo = context.packageManager.getActivityInfo(
            android.content.ComponentName(context, PremiumOrdersActivity::class.java),
            0
        )
        assertTrue("Native Orders screen must not be externally exported", !ordersInfo.exported)
    }

    @Test
    fun nativeOrdersScreenRejectsMissingSessionToken() {
        val instrumentation = InstrumentationRegistry.getInstrumentation()
        val context = instrumentation.targetContext
        val activity = instrumentation.startActivitySync(
            Intent(context, PremiumOrdersActivity::class.java)
                .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
        )
        assertTrue("Native Orders screen must close instead of loading without a session token", activity.isFinishing)
    }

}
