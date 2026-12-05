package com.cetechnologies.freshcart

import android.annotation.SuppressLint
import android.content.Intent
import android.content.res.ColorStateList
import android.graphics.Color
import android.os.Build
import android.os.Bundle
import android.os.Handler
import android.os.Looper
import android.view.Gravity
import android.view.View
import android.webkit.JavascriptInterface
import android.webkit.ServiceWorkerController
import android.webkit.WebChromeClient
import android.webkit.WebResourceError
import android.webkit.WebResourceRequest
import android.webkit.WebSettings
import android.webkit.WebView
import android.webkit.WebViewClient
import android.widget.Button
import android.widget.FrameLayout
import android.widget.LinearLayout
import android.widget.ProgressBar
import android.widget.TextView
import androidx.appcompat.app.AppCompatActivity

class MainActivity : AppCompatActivity() {
    private lateinit var webView: WebView
    private lateinit var statusPanel: LinearLayout
    private lateinit var statusTitle: TextView
    private lateinit var statusMessage: TextView
    private lateinit var progress: ProgressBar
    private lateinit var retryButton: Button
    private var mainFrameFailed = false
    private var fallbackAttempted = false
    private val mainHandler = Handler(Looper.getMainLooper())
    private var loadTimeout: Runnable? = null

    inner class Bridge {
        @JavascriptInterface
        fun openOrders(token: String) {
            runOnUiThread {
                if (token.isNotBlank()) {
                    startActivity(
                        Intent(this@MainActivity, PremiumOrdersActivity::class.java)
                            .putExtra(PremiumOrdersActivity.EXTRA_TOKEN, token)
                    )
                }
            }
        }
    }

    @SuppressLint("SetJavaScriptEnabled")
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        window.statusBarColor = Color.rgb(16, 37, 27)
        window.navigationBarColor = Color.rgb(16, 37, 27)

        WebView.setWebContentsDebuggingEnabled(false)

        statusTitle = TextView(this).apply {
            text = "Opening FreshCart"
            textSize = 23f
            setTextColor(Color.rgb(247, 247, 237))
            gravity = Gravity.CENTER
        }
        statusMessage = TextView(this).apply {
            text = "Connecting to your store. This may take a moment."
            textSize = 15f
            setTextColor(Color.rgb(214, 224, 211))
            gravity = Gravity.CENTER
        }
        progress = ProgressBar(this).apply {
            isIndeterminate = true
            indeterminateTintList = ColorStateList.valueOf(Color.rgb(183, 226, 139))
        }
        retryButton = Button(this).apply {
            text = "Try again"
            isAllCaps = false
            visibility = View.GONE
            setOnClickListener { startHomeLoad() }
        }

        statusPanel = LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL
            gravity = Gravity.CENTER
            setPadding(dp(28), dp(32), dp(28), dp(32))
            setBackgroundColor(Color.rgb(16, 37, 27))
            addView(progress, LinearLayout.LayoutParams(dp(44), dp(44)).apply {
                bottomMargin = dp(24)
            })
            addView(statusTitle, LinearLayout.LayoutParams(
                LinearLayout.LayoutParams.MATCH_PARENT,
                LinearLayout.LayoutParams.WRAP_CONTENT
            ).apply { bottomMargin = dp(12) })
            addView(statusMessage, LinearLayout.LayoutParams(
                LinearLayout.LayoutParams.MATCH_PARENT,
                LinearLayout.LayoutParams.WRAP_CONTENT
            ).apply { bottomMargin = dp(18) })
            addView(retryButton, LinearLayout.LayoutParams(
                LinearLayout.LayoutParams.WRAP_CONTENT,
                LinearLayout.LayoutParams.WRAP_CONTENT
            ))
        }

        webView = WebView(this).apply {
            setBackgroundColor(Color.rgb(247, 247, 237))
            settings.javaScriptEnabled = true
            settings.domStorageEnabled = true
            settings.loadsImagesAutomatically = true
            settings.cacheMode = WebSettings.LOAD_NO_CACHE
            addJavascriptInterface(Bridge(), "FreshCartNative")
            webChromeClient = WebChromeClient()
            webViewClient = object : WebViewClient() {
                override fun onPageStarted(view: WebView?, url: String?, favicon: android.graphics.Bitmap?) {
                    super.onPageStarted(view, url, favicon)
                    mainFrameFailed = false
                    showLoading()
                }

                override fun onPageFinished(view: WebView?, url: String?) {
                    super.onPageFinished(view, url)
                    cancelLoadTimeout()
                    if (!mainFrameFailed) hideStatusPanel()
                    view?.evaluateJavascript(
                        """(function(){
                            if(window.__ceNativeOrdersV1 || !document.querySelector('main'))return;
                            window.__ceNativeOrdersV1=true;
                            var nav=document.querySelector('.nav-links');
                            if(nav&&!document.getElementById('ce-native-orders-link')){
                                var a=document.createElement('a');
                                a.id='ce-native-orders-link';
                                a.href='#native-orders';
                                a.textContent='My Orders';
                                nav.appendChild(a);
                            }
                            document.addEventListener('click',function(e){
                                var a=e.target.closest('#ce-native-orders-link');
                                if(!a)return;
                                e.preventDefault();
                                e.stopImmediatePropagation();
                                var t=null;
                                try{t=localStorage.getItem('freshcartAuthToken')}catch(x){}
                                if(t&&window.FreshCartNative)window.FreshCartNative.openOrders(t);
                                else alert('Please sign in to FreshCart first.');
                            },true);
                        })();""",
                        null
                    )
                }

                override fun onReceivedError(
                    view: WebView?,
                    request: WebResourceRequest?,
                    error: WebResourceError?
                ) {
                    super.onReceivedError(view, request, error)
                    if (request?.isForMainFrame == true) {
                        mainFrameFailed = true
                        cancelLoadTimeout()
                        if (!fallbackAttempted) tryDirectWebsite()
                        else showConnectionError()
                    }
                }

                override fun onReceivedHttpError(
                    view: WebView?,
                    request: WebResourceRequest?,
                    errorResponse: android.webkit.WebResourceResponse?
                ) {
                    super.onReceivedHttpError(view, request, errorResponse)
                    if (request?.isForMainFrame == true && (errorResponse?.statusCode ?: 0) >= 500) {
                        mainFrameFailed = true
                        cancelLoadTimeout()
                        if (!fallbackAttempted) tryDirectWebsite()
                        else showServerWait()
                    }
                }
            }
        }

        val root = FrameLayout(this).apply {
            setBackgroundColor(Color.rgb(247, 247, 237))
            addView(webView, FrameLayout.LayoutParams(
                FrameLayout.LayoutParams.MATCH_PARENT,
                FrameLayout.LayoutParams.MATCH_PARENT
            ))
            addView(statusPanel, FrameLayout.LayoutParams(
                FrameLayout.LayoutParams.MATCH_PARENT,
                FrameLayout.LayoutParams.MATCH_PARENT
            ))
        }
        setContentView(root)

        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.N) {
            ServiceWorkerController.getInstance().serviceWorkerWebSettings.cacheMode =
                WebSettings.LOAD_NO_CACHE
        }

        startHomeLoad()
    }

    private fun startHomeLoad() {
        fallbackAttempted = false
        mainFrameFailed = false
        showLoading()
        webView.loadUrl(HOME_URL)
        armLoadTimeout(GATEWAY_TIMEOUT_MS)
    }

    private fun tryDirectWebsite() {
        fallbackAttempted = true
        mainFrameFailed = false
        statusTitle.text = "Connecting directly"
        statusMessage.text = "Trying the FreshCart website route…"
        progress.visibility = View.VISIBLE
        retryButton.visibility = View.GONE
        statusPanel.visibility = View.VISIBLE
        webView.loadUrl(DIRECT_WEBSITE_URL)
        armLoadTimeout(DIRECT_TIMEOUT_MS)
    }

    private fun armLoadTimeout(delayMs: Long) {
        cancelLoadTimeout()
        val timeout = Runnable {
            if (statusPanel.visibility != View.VISIBLE || mainFrameFailed) return@Runnable
            if (!fallbackAttempted) {
                tryDirectWebsite()
            } else {
                showConnectionError()
            }
        }
        loadTimeout = timeout
        mainHandler.postDelayed(timeout, delayMs)
    }

    private fun cancelLoadTimeout() {
        loadTimeout?.let(mainHandler::removeCallbacks)
        loadTimeout = null
    }

    private fun showLoading() {
        statusTitle.text = if (fallbackAttempted) "Opening FreshCart directly" else "Opening FreshCart"
        statusMessage.text = "Connecting to your store. This may take a moment."
        progress.visibility = View.VISIBLE
        retryButton.visibility = View.GONE
        statusPanel.visibility = View.VISIBLE
    }

    private fun showServerWait() {
        statusTitle.text = "FreshCart is taking longer"
        statusMessage.text = "The website did not respond. Check your connection and try again."
        progress.visibility = View.GONE
        retryButton.visibility = View.VISIBLE
        statusPanel.visibility = View.VISIBLE
    }

    private fun showConnectionError() {
        cancelLoadTimeout()
        statusTitle.text = "Couldn't connect to FreshCart"
        statusMessage.text = "Both connection routes failed. Check your internet and tap Try again."
        progress.visibility = View.GONE
        retryButton.visibility = View.VISIBLE
        statusPanel.visibility = View.VISIBLE
    }

    private fun hideStatusPanel() {
        cancelLoadTimeout()
        statusPanel.visibility = View.GONE
    }

    private fun dp(value: Int): Int =
        (value * resources.displayMetrics.density).toInt()

    override fun onDestroy() {
        cancelLoadTimeout()
        if (this::webView.isInitialized) webView.destroy()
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

    companion object {
        private const val HOME_URL = "https://freshcart-gateway.vidhukrishna3615.workers.dev"
        private const val DIRECT_WEBSITE_URL = "https://freshcart-web-xth9.onrender.com"
        private const val GATEWAY_TIMEOUT_MS = 25_000L
        private const val DIRECT_TIMEOUT_MS = 60_000L
    }
}
