package com.cetechnologies.freshcart

import android.annotation.SuppressLint
import android.os.Build
import android.os.Bundle
import android.webkit.ServiceWorkerController
import android.webkit.WebChromeClient
import android.webkit.WebSettings
import android.webkit.WebView
import android.webkit.WebViewClient
import androidx.appcompat.app.AppCompatActivity

class MainActivity : AppCompatActivity() {

    private lateinit var webView: WebView

    @SuppressLint("SetJavaScriptEnabled")
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)

        // The app is a native Android WebView shell for the live FreshCart
        // storefront. Avoid retaining stale HTML/CSS/JS after web deployments.
        WebView.setWebContentsDebuggingEnabled(false)
        webView = WebView(this)
        webView.clearCache(true)

        webView.settings.apply {
            javaScriptEnabled = true
            domStorageEnabled = true
            cacheMode = WebSettings.LOAD_NO_CACHE
        }

        // Service workers can otherwise continue serving an older app shell.
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.N) {
            ServiceWorkerController.getInstance().serviceWorkerWebSettings.cacheMode = WebSettings.LOAD_NO_CACHE
        }

        webView.webViewClient = WebViewClient()
        webView.webChromeClient = WebChromeClient()

        setContentView(webView)

        // Always request the current gateway on launch. Do not restore a stale
        // WebView page from saved state; localStorage (including sign-in state)
        // remains intact because only the HTTP cache is cleared.
        webView.loadUrl("https://freshcart-gateway.vidhukrishna3615.workers.dev")
    }

    override fun onSaveInstanceState(outState: Bundle) {
        if (this::webView.isInitialized) {
            webView.saveState(outState)
        }
        super.onSaveInstanceState(outState)
    }

    @Deprecated("Deprecated in Java")
    override fun onBackPressed() {
        if (this::webView.isInitialized && webView.canGoBack()) {
            webView.goBack()
        } else {
            super.onBackPressed()
        }
    }
}
