package com.cetechnologies.freshcart

import android.annotation.SuppressLint
import android.graphics.Color
import android.graphics.Typeface
import android.os.Bundle
import android.os.Handler
import android.os.Looper
import android.view.Gravity
import android.view.View
import android.webkit.WebChromeClient
import android.webkit.WebResourceError
import android.webkit.WebResourceRequest
import android.webkit.WebView
import android.webkit.WebViewClient
import android.widget.Button
import android.widget.FrameLayout
import android.widget.LinearLayout
import android.widget.ProgressBar
import android.widget.TextView
import androidx.appcompat.app.AppCompatActivity

class MainActivity : AppCompatActivity() {

    companion object {
        private const val GATEWAY_URL = "https://freshcart-gateway.vidhukrishna3615.workers.dev"
        private const val MAX_AUTOMATIC_RETRIES = 8
    }

    private lateinit var webView: WebView
    private lateinit var loadingOverlay: LinearLayout
    private lateinit var loadingMessage: TextView
    private lateinit var retryButton: Button

    private val mainHandler = Handler(Looper.getMainLooper())
    private var retryAttempts = 0
    private var retryScheduled = false
    private var mainFrameFailed = false

    @SuppressLint("SetJavaScriptEnabled")
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)

        val root = FrameLayout(this)

        webView = WebView(this).apply {
            settings.javaScriptEnabled = true
            settings.domStorageEnabled = true
            webChromeClient = WebChromeClient()
        }

        loadingOverlay = createLoadingOverlay()

        root.addView(
            webView,
            FrameLayout.LayoutParams(
                FrameLayout.LayoutParams.MATCH_PARENT,
                FrameLayout.LayoutParams.MATCH_PARENT
            )
        )
        root.addView(
            loadingOverlay,
            FrameLayout.LayoutParams(
                FrameLayout.LayoutParams.MATCH_PARENT,
                FrameLayout.LayoutParams.MATCH_PARENT
            )
        )

        setContentView(root)

        webView.webViewClient = object : WebViewClient() {

            override fun onPageStarted(view: WebView?, url: String?, favicon: android.graphics.Bitmap?) {
                mainFrameFailed = false
                showLoading("Connecting to your store…")
            }

            override fun onReceivedHttpError(
                view: WebView?,
                request: WebResourceRequest?,
                errorResponse: android.webkit.WebResourceResponse?
            ) {
                if (request?.isForMainFrame == true && errorResponse != null &&
                    errorResponse.statusCode >= 500
                ) {
                    mainFrameFailed = true
                    scheduleRetry("Warming up your store…")
                }
            }

            override fun onReceivedError(
                view: WebView?,
                request: WebResourceRequest?,
                error: WebResourceError?
            ) {
                if (request?.isForMainFrame == true) {
                    mainFrameFailed = true
                    scheduleRetry("Reconnecting to FreshCart…")
                }
            }

            override fun onPageFinished(view: WebView?, url: String?) {
                view?.let { installAddressNavigationGuard(it) }
                view?.evaluateJavascript(
                    """
                    (function () {
                      const bodyText = (document.body && document.body.innerText || "").slice(0, 3000);
                      const pageTitle = document.title || "";
                      const combined = pageTitle + " " + bodyText;
                      return /(render.{0,80}(starting|deploying)|your service is starting|service is starting up|deploy in progress)/i.test(combined);
                    })();
                    """.trimIndent()
                ) { result ->
                    if (result == "true" || mainFrameFailed) {
                        scheduleRetry("Getting FreshCart ready…")
                    } else {
                        retryAttempts = 0
                        retryScheduled = false
                        hideLoading()
                    }
                }
            }
        }

        if (savedInstanceState == null) {
            webView.loadUrl(GATEWAY_URL)
        } else {
            val restoredState = webView.restoreState(savedInstanceState)
            if (restoredState == null) {
                webView.loadUrl(GATEWAY_URL)
            }
        }
    }

    private fun installAddressNavigationGuard(view: WebView) {
        view.evaluateJavascript(
            """
            (function () {
                if (window.__freshCartAddressNavGuardV2) return;
                window.__freshCartAddressNavGuardV2 = true;

                function syncNavigation() {
                    const managerSelectors = ["#fc-account-v9", "#fc-account-v8"];
                    const managerOpen = managerSelectors.some(function (selector) {
                        const panel = document.querySelector(selector);
                        return !!panel && !panel.hidden && panel.getAttribute("aria-hidden") !== "true";
                    });
                    const bodyOpen = !!document.body && document.body.classList.contains("fc-address-manager-open");
                    const shouldHide = managerOpen || bodyOpen;

                    document.querySelectorAll(".fc-app-bottom-nav").forEach(function (nav) {
                        const owned = nav.getAttribute("data-ce-address-nav-hidden") === "1";
                        if (shouldHide) {
                            if (!owned) {
                                nav.setAttribute("data-ce-address-nav-hidden", "1");
                                nav.style.setProperty("display", "none", "important");
                                nav.setAttribute("aria-hidden", "true");
                            }
                        } else if (owned) {
                            nav.style.removeProperty("display");
                            nav.removeAttribute("aria-hidden");
                            nav.removeAttribute("data-ce-address-nav-hidden");
                        }
                    });
                }

                const observer = new MutationObserver(syncNavigation);
                observer.observe(document.documentElement, {
                    subtree: true,
                    childList: true,
                    attributes: true,
                    attributeFilter: ["hidden", "class"]
                });
                syncNavigation();
            })();
            """.trimIndent(),
            null
        )
    }

    private fun createLoadingOverlay(): LinearLayout {
        val overlay = LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL
            gravity = Gravity.CENTER
            setPadding(36, 36, 36, 36)
            setBackgroundColor(Color.rgb(13, 35, 26))
        }

        val brand = TextView(this).apply {
            text = "FreshCart"
            textSize = 34f
            setTextColor(Color.rgb(245, 248, 239))
            typeface = Typeface.create("sans-serif", Typeface.BOLD)
            gravity = Gravity.CENTER
        }

        val tagline = TextView(this).apply {
            text = "Fresh groceries. Simply delivered."
            textSize = 14f
            setTextColor(Color.rgb(190, 211, 190))
            gravity = Gravity.CENTER
        }

        val progress = ProgressBar(this).apply {
            isIndeterminate = true
        }

        loadingMessage = TextView(this).apply {
            text = "Connecting to your store…"
            textSize = 15f
            setTextColor(Color.rgb(232, 239, 226))
            gravity = Gravity.CENTER
        }

        retryButton = Button(this).apply {
            text = "Try again"
            visibility = View.GONE
            setOnClickListener {
                retryAttempts = 0
                retryScheduled = false
                showLoading("Reconnecting to FreshCart…")
                webView.reload()
            }
        }

        overlay.addView(brand, centeredParams(bottomMargin = 8))
        overlay.addView(tagline, centeredParams(bottomMargin = 30))
        overlay.addView(progress, centeredParams(bottomMargin = 22))
        overlay.addView(loadingMessage, centeredParams(bottomMargin = 18))
        overlay.addView(retryButton, centeredParams())
        return overlay
    }

    private fun centeredParams(bottomMargin: Int = 0): LinearLayout.LayoutParams {
        return LinearLayout.LayoutParams(
            LinearLayout.LayoutParams.WRAP_CONTENT,
            LinearLayout.LayoutParams.WRAP_CONTENT
        ).apply {
            gravity = Gravity.CENTER_HORIZONTAL
            if (bottomMargin > 0) {
                setMargins(0, 0, 0, bottomMargin)
            }
        }
    }

    private fun showLoading(message: String) {
        loadingMessage.text = message
        retryButton.visibility = View.GONE
        loadingOverlay.visibility = View.VISIBLE
    }

    private fun hideLoading() {
        loadingOverlay.visibility = View.GONE
    }

    private fun scheduleRetry(message: String) {
        showLoading(message)
        if (retryScheduled) return

        if (retryAttempts >= MAX_AUTOMATIC_RETRIES) {
            loadingMessage.text = "The store is taking longer than usual to respond."
            retryButton.visibility = View.VISIBLE
            return
        }

        retryAttempts += 1
        retryScheduled = true
        val delayMillis = (retryAttempts * 3000L).coerceAtMost(15000L)

        mainHandler.postDelayed({
            retryScheduled = false
            if (!isFinishing && !isDestroyed) {
                webView.reload()
            }
        }, delayMillis)
    }

    override fun onSaveInstanceState(outState: Bundle) {
        if (::webView.isInitialized) {
            webView.saveState(outState)
        }
        super.onSaveInstanceState(outState)
    }

    override fun onDestroy() {
        mainHandler.removeCallbacksAndMessages(null)
        if (::webView.isInitialized) {
            webView.stopLoading()
            webView.destroy()
        }
        super.onDestroy()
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
