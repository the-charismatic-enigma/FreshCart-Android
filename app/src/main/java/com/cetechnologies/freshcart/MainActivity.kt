package com.cetechnologies.freshcart

import android.annotation.SuppressLint
import android.content.Intent
import android.content.res.ColorStateList
import android.graphics.Color
import android.os.Build
import android.os.Bundle
import android.os.Handler
import android.os.Looper
import android.Manifest
import android.content.pm.PackageManager
import androidx.core.app.ActivityCompat
import androidx.core.content.ContextCompat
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
import androidx.activity.OnBackPressedCallback
import androidx.appcompat.app.AppCompatActivity
import androidx.core.view.ViewCompat
import androidx.core.view.WindowCompat
import androidx.core.view.WindowInsetsCompat

class MainActivity : AppCompatActivity() {
    private lateinit var webView: WebView
    private lateinit var statusPanel: LinearLayout
    private lateinit var statusTitle: TextView
    private lateinit var statusMessage: TextView
    private lateinit var progress: ProgressBar
    private lateinit var retryButton: Button
    private var mainFrameFailed = false
    private var startupProbeId = 0L
    private val startupHandler = Handler(Looper.getMainLooper())
    private val startupRetry = Runnable {
        if (!isFinishing && this::webView.isInitialized) {
            mainFrameFailed = false
            webView.loadUrl(HOME_URL)
        }
    }

    inner class Bridge {
        @JavascriptInterface
        fun syncAuthToken(token: String) {
            if (token.isBlank()) return
            getSharedPreferences("freshcart_notifications", MODE_PRIVATE)
                .edit().putString("auth_token", token).apply()
            OrderNotificationWorker.schedule(this@MainActivity)
        }

        @JavascriptInterface
        fun openOrders(token: String) {
            syncAuthToken(token)
            runOnUiThread {
                if (token.isNotBlank()) {
                    startActivity(
                        Intent(this@MainActivity, PremiumOrdersActivity::class.java)
                            .putExtra(PremiumOrdersActivity.EXTRA_TOKEN, token)
                    )
                }
            }
        }

        @JavascriptInterface
        fun onStartupCheck(result: String, probeId: Long) {
            runOnUiThread {
                if (probeId != startupProbeId || isFinishing) return@runOnUiThread
                if (result == "READY") {
                    mainFrameFailed = false
                    startupHandler.removeCallbacks(startupRetry)
                    hideStatusPanel()
                } else {
                    mainFrameFailed = true
                    showServerWait()
                    scheduleStartupRetry()
                }
            }
        }
    }

    @SuppressLint("SetJavaScriptEnabled")
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        window.statusBarColor = Color.rgb(16, 37, 27)
        window.navigationBarColor = Color.rgb(16, 37, 27)
        // Keep the same safe content bounds on Android 10–16. Newer Android
        // versions enforce edge-to-edge for apps targeting API 35 and above.
        WindowCompat.setDecorFitsSystemWindows(window, false)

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
            setOnClickListener {
                mainFrameFailed = false
                showLoading()
                webView.loadUrl(HOME_URL)
            }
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
                    startupProbeId += 1
                    val probeId = startupProbeId
                    view?.evaluateJavascript(
                        """(function(id){
                            try {
                                var body = (document.body && document.body.innerText || '').toLowerCase();
                                var startupPage = /application is starting up|starting application|application loading|your application is starting/.test(body);
                                if (startupPage) {
                                    window.FreshCartNative.onStartupCheck('WAIT', id);
                                    return;
                                }
                                var finished = false;
                                var timer = setTimeout(function() {
                                    if (!finished) {
                                        finished = true;
                                        window.FreshCartNative.onStartupCheck('WAIT', id);
                                    }
                                }, 8000);
                                function finish(result) {
                                    if (finished) return;
                                    finished = true;
                                    clearTimeout(timer);
                                    window.FreshCartNative.onStartupCheck(result, id);
                                }
                                fetch('/api/health?__ce_startup_probe=' + Date.now(), {cache:'no-store'})
                                    .then(function(response) {
                                        if (!response.ok) return null;
                                        return response.json().catch(function(){ return null; });
                                    })
                                    .then(function(data) {
                                        var ready = !!data && data.success === true && data.service === 'FreshCart API';
                                        finish(ready ? 'READY' : 'WAIT');
                                    })
                                    .catch(function(){ finish('WAIT'); });
                            } catch (e) {
                                window.FreshCartNative.onStartupCheck('WAIT', id);
                            }
                        })($probeId);""",
                        null
                    )
                    view?.evaluateJavascript(
                        "(function(){try{var t=localStorage.getItem('freshcartAuthToken');if(t&&window.FreshCartNative)window.FreshCartNative.syncAuthToken(t);}catch(e){}})();", null
                    )
                    view?.evaluateJavascript(
                        """(function(){
                            if(window.__ceNativeOrdersV1 || !document.querySelector('main'))return;
                            window.__ceNativeOrdersV1=true;
                            var nav=document.querySelector('.nav-links');
                            if(nav){
                                var links=Array.from(nav.querySelectorAll('a'));
                                var orderLinks=links.filter(function(link){
                                    return (link.textContent||'').replace(/\s+/g,' ').trim().toLowerCase()==='my orders';
                                });
                                var a=document.getElementById('ce-native-orders-link');
                                if(!a){
                                    a=orderLinks.shift()||document.createElement('a');
                                    a.id='ce-native-orders-link';
                                    a.href='#native-orders';
                                    a.textContent='My Orders';
                                    if(!a.parentElement)nav.appendChild(a);
                                }
                                orderLinks.forEach(function(link){if(link!==a)link.remove();});
                                a.href='#native-orders';
                                a.textContent='My Orders';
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
                        showConnectionError()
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
                        showServerWait()
                        scheduleStartupRetry()
                    }
                }
            }
        }

        val root = FrameLayout(this).apply {
            // The root paints behind transparent system bars; WebView content is
            // inset below so controls are never hidden by status/navigation bars.
            setBackgroundColor(Color.rgb(16, 37, 27))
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
        ViewCompat.setOnApplyWindowInsetsListener(root) { view, windowInsets ->
            val safeInsets = windowInsets.getInsets(
                WindowInsetsCompat.Type.systemBars() or WindowInsetsCompat.Type.displayCutout()
            )
            view.setPadding(safeInsets.left, safeInsets.top, safeInsets.right, safeInsets.bottom)
            windowInsets
        }
        ViewCompat.requestApplyInsets(root)
        WindowCompat.getInsetsController(window, root).apply {
            isAppearanceLightStatusBars = false
            isAppearanceLightNavigationBars = false
        }
        installBackNavigation()

        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.N) {
            ServiceWorkerController.getInstance().serviceWorkerWebSettings.cacheMode =
                WebSettings.LOAD_NO_CACHE
        }

        webView.loadUrl(HOME_URL)
        requestNotificationPermissionIfNeeded()
    }

    private fun requestNotificationPermissionIfNeeded() {
        if (Build.VERSION.SDK_INT >= 33 &&
            ContextCompat.checkSelfPermission(this, Manifest.permission.POST_NOTIFICATIONS) != PackageManager.PERMISSION_GRANTED) {
            ActivityCompat.requestPermissions(this, arrayOf(Manifest.permission.POST_NOTIFICATIONS), 3301)
        }
    }

    private fun showLoading() {
        statusTitle.text = "Opening FreshCart"
        statusMessage.text = "Connecting to your store. This may take a moment."
        progress.visibility = View.VISIBLE
        retryButton.visibility = View.GONE
        statusPanel.visibility = View.VISIBLE
    }

    private fun showServerWait() {
        statusTitle.text = "Starting FreshCart"
        statusMessage.text = "The store is taking a little longer to wake up. Reconnecting automatically..."
        progress.visibility = View.VISIBLE
        retryButton.visibility = View.GONE
        statusPanel.visibility = View.VISIBLE
    }

    private fun scheduleStartupRetry() {
        startupHandler.removeCallbacks(startupRetry)
        startupHandler.postDelayed(startupRetry, 5000L)
    }

    private fun showConnectionError() {
        statusTitle.text = "Connection interrupted"
        statusMessage.text = "FreshCart could not connect. Check your internet connection and try again."
        progress.visibility = View.GONE
        retryButton.visibility = View.VISIBLE
        statusPanel.visibility = View.VISIBLE
    }

    private fun hideStatusPanel() {
        statusPanel.visibility = View.GONE
    }

    private fun dp(value: Int): Int =
        (value * resources.displayMetrics.density).toInt()

    private fun installBackNavigation() {
        onBackPressedDispatcher.addCallback(this, object : OnBackPressedCallback(true) {
            override fun handleOnBackPressed() {
                // Use the AndroidX dispatcher so predictive/system Back remains
                // supported on Android 16 when targeting API 36.
                webView.evaluateJavascript(
                    """(function() {
                        var manager = document.getElementById('fc-account-v9');
                        if (manager && !manager.hidden) {
                            var close = manager.querySelector('.fc-v9-close');
                            if (close) { close.click(); return true; }
                        }
                        var appAccount = document.querySelector('.fc-app-account');
                        if (document.body.classList.contains('fc-account-open') && appAccount) {
                            var back = appAccount.querySelector('[data-action="back"]');
                            if (back) { back.click(); return true; }
                        }
                        var menu = document.getElementById('fc-mobile-menu-toggle');
                        if (menu && menu.getAttribute('aria-expanded') === 'true') {
                            menu.click();
                            return true;
                        }
                        var cart = document.getElementById('cart-overlay');
                        if (cart && cart.classList.contains('active')) {
                            var closeCart = document.getElementById('close-cart');
                            if (closeCart) { closeCart.click(); return true; }
                        }
                        return false;
                    })();"""
                ) { handled ->
                    if (handled == "true") return@evaluateJavascript
                    if (webView.canGoBack()) {
                        webView.goBack()
                    } else {
                        // Temporarily disable this callback to let the system's
                        // default Back action finish the activity without recursion.
                        isEnabled = false
                        onBackPressedDispatcher.onBackPressed()
                    }
                }
            }
        })
    }

    companion object {
        private const val HOME_URL = "https://freshcart-gateway.vidhukrishna3615.workers.dev"
    }
}
