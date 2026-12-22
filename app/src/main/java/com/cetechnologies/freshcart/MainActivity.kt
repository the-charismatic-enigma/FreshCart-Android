package com.cetechnologies.freshcart

import android.annotation.SuppressLint
import android.content.Intent
import android.content.res.ColorStateList
import android.graphics.Color
import android.os.Build
import android.os.Bundle
import android.net.Uri
import android.os.Handler
import android.os.Looper
import android.Manifest
import android.content.pm.PackageManager
import androidx.core.app.ActivityCompat
import androidx.core.content.ContextCompat
import android.view.Gravity
import android.view.View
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
import androidx.webkit.WebViewCompat
import androidx.webkit.WebViewFeature
import org.json.JSONObject

class MainActivity : AppCompatActivity() {
    private lateinit var webView: WebView
    private lateinit var statusPanel: LinearLayout
    private lateinit var statusTitle: TextView
    private lateinit var statusMessage: TextView
    private lateinit var progress: ProgressBar
    private lateinit var retryButton: Button
    private var mainFrameFailed = false
    private var isQaTestMode = false
    private var startupProbeId = 0L
    private var startupProbeResolvedId = -1L
    private var startupPageFinishedId = -1L
    private val startupHandler = Handler(Looper.getMainLooper())

    private val startupFallback = Runnable {
        val id = startupProbeId
        if (isFinishing || isQaTestMode ||
            !this::webView.isInitialized ||
            startupPageFinishedId == id) return@Runnable

        webView.evaluateJavascript(
            """(function(id) {
                try {
                    var ready = typeof addToCart === 'function' &&
                        !!document.querySelector('#product-grid .product-card');
                    window.FreshCartNative.postMessage(JSON.stringify({
                        type:'startupCheck',
                        result: ready ? 'READY' : 'WAIT',
                        probeId:id
                    }));
                } catch (e) {
                    window.FreshCartNative.postMessage(JSON.stringify({
                        type:'startupCheck', result:'WAIT', probeId:id
                    }));
                }
            })(${'$'}id);""",
            null
        )
    }

    private val startupDeadline = Runnable {
        if (!isFinishing && !isQaTestMode &&
            startupProbeResolvedId != startupProbeId) {
            startupHandler.removeCallbacks(startupRetry)
            mainFrameFailed = true
            showConnectionError()
        }
    }
    private val startupRetry = Runnable {
        if (!isFinishing && this::webView.isInitialized) {
            mainFrameFailed = false
            webView.loadUrl(HOME_URL)
        }
    }

    @SuppressLint("SetJavaScriptEnabled")
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        migrateLegacyToken()
        isQaTestMode = intent.getBooleanExtra(EXTRA_QA_TEST_MODE, false)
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
            webChromeClient = WebChromeClient()
            webViewClient = object : WebViewClient() {
                override fun shouldOverrideUrlLoading(
                    view: WebView?,
                    request: WebResourceRequest?
                ): Boolean {
                    if (request == null) return true
                    if (!request.isForMainFrame) return false
                    return !isTrustedUrl(request.url)
                }

                @Suppress("DEPRECATION")
                override fun shouldOverrideUrlLoading(view: WebView?, url: String?): Boolean {
                    val uri = url?.let { runCatching { Uri.parse(it) }.getOrNull() } ?: return true
                    return !isTrustedUrl(uri)
                }

                override fun onPageStarted(view: WebView?, url: String?, favicon: android.graphics.Bitmap?) {
                    super.onPageStarted(view, url, favicon)
                    if (nativeBridgeUnavailable) return
                    mainFrameFailed = false
                    startupProbeId += 1
                    startupProbeResolvedId = -1L
                    startupPageFinishedId = -1L
                    startupHandler.removeCallbacks(startupFallback)
                    startupHandler.removeCallbacks(startupDeadline)
                    showLoading()

                    if (!isQaTestMode) {
                        startupHandler.postDelayed(startupFallback, 2000L)
                        startupHandler.postDelayed(startupDeadline, 45000L)
                    }
                }

                override fun onPageFinished(view: WebView?, url: String?) {
                    super.onPageFinished(view, url)
                    if (isQaTestMode) return
                    if (nativeBridgeUnavailable || !nativeBridgeAvailable) return
                    startupPageFinishedId = startupProbeId
                    startupHandler.removeCallbacks(startupFallback)
                    val probeId = startupProbeId
                    view?.evaluateJavascript(
                        """(function(id) {
                            try {
                                var body = (document.body && document.body.innerText || '').toLowerCase();

                                if (/freshcart is opening/.test(body)) {
                                    window.FreshCartNative.postMessage(JSON.stringify({
                                        type:'startupCheck', result:'READY', probeId:id
                                    }));
                                    return;
                                }

                                if (/application is starting up|starting application|application loading|your application is starting/.test(body)) {
                                    window.FreshCartNative.postMessage(JSON.stringify({
                                        type:'startupCheck', result:'WAIT', probeId:id
                                    }));
                                    return;
                                }

                                var finished = false;
                                var attempts = 0;
                                var timer;

                                function finish(result) {
                                    if (finished) return;
                                    finished = true;
                                    clearTimeout(timer);
                                    window.FreshCartNative.postMessage(JSON.stringify({
                                        type:'startupCheck', result:result, probeId:id
                                    }));
                                }

                                timer = setTimeout(function() {
                                    finish('WAIT');
                                }, 15000);

                                function checkStoreReady() {
                                    if (finished) return;

                                    var hasCart = typeof addToCart === 'function';
                                    var hasProducts = !!document.querySelector(
                                        '#product-grid .product-card'
                                    );

                                    if (hasCart && hasProducts) {
                                        finish('READY');
                                        return;
                                    }

                                    if (++attempts >= 60) {
                                        finish('WAIT');
                                        return;
                                    }

                                    setTimeout(checkStoreReady, 250);
                                }

                                checkStoreReady();
                            } catch (e) {
                                window.FreshCartNative.postMessage(JSON.stringify({
                                    type:'startupCheck', result:'WAIT', probeId:id
                                }));
                            }
                        })($probeId);""",
                        null
                    )
                    view?.evaluateJavascript(
                        "(function(){try{var t=localStorage.getItem('freshcartAuthToken');if(t&&window.FreshCartNative)window.FreshCartNative.postMessage(JSON.stringify({type:'syncAuthToken',token:t}));}catch(e){}})();", null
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
                                if(t&&window.FreshCartNative)window.FreshCartNative.postMessage(JSON.stringify({type:'openOrders',token:t}));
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
                    val isGatewayWaitPage = request?.url?.host == "freshcart-gateway.vidhukrishna3615.workers.dev" &&
                        errorResponse?.statusCode == 503
                    if (request?.isForMainFrame == true &&
                        (errorResponse?.statusCode ?: 0) >= 500 && !isGatewayWaitPage) {
                        mainFrameFailed = true
                        showServerWait()
                        scheduleStartupRetry()
                    }
                }
            }
        }

        installSecureBridge()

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

        // Handle in-page drawers/dialogs before WebView history. The shopping bag
        // is a JavaScript overlay, not a browser-history entry; without this check
        // Android Back can exit the Activity while the bag is open.
        onBackPressedDispatcher.addCallback(this, object : OnBackPressedCallback(true) {
            override fun handleOnBackPressed() {
                if (!this@MainActivity::webView.isInitialized) {
                    finish()
                    return
                }

                webView.evaluateJavascript(
                    """
                    (function() {
                        var cart = document.querySelector('#cart-overlay.active');
                        if (cart) {
                            var close = document.getElementById('close-cart');
                            if (close) close.click();
                            else {
                                cart.classList.remove('active');
                                document.body.classList.remove('fc-cart-open');
                                cart.setAttribute('aria-hidden', 'true');
                            }
                            return true;
                        }

                        var modal = document.querySelector('.fc-v3-overlay.active');
                        if (modal) {
                            modal.classList.remove('active');
                            return true;
                        }

                        return false;
                    })();
                    """.trimIndent()
                ) { result ->
                    if (result == "true") return@evaluateJavascript

                    if (webView.canGoBack()) {
                        webView.goBack()
                    } else {
                        // Preserve normal Activity exit only when no overlay or page
                        // history can consume the Back action.
                        isEnabled = false
                        onBackPressedDispatcher.onBackPressed()
                        isEnabled = true
                    }
                }
            }
        })

        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.N) {
            ServiceWorkerController.getInstance().serviceWorkerWebSettings.cacheMode =
                WebSettings.LOAD_NO_CACHE
        }

        // Instrumentation tests use a local WebView document so legacy Android WebView
        // providers are not held idle by live network requests or startup retries.
        if (!isQaTestMode) {
            webView.loadUrl(HOME_URL)
            requestNotificationPermissionIfNeeded()
        }
    }

    private var nativeBridgeAvailable = false
    private var nativeBridgeUnavailable = false

    private fun migrateLegacyToken() {
        val legacyPreferences = getSharedPreferences(LEGACY_PREFERENCES, MODE_PRIVATE)
        val legacyToken = legacyPreferences.getString(LEGACY_TOKEN_KEY, null) ?: return

        if (legacyToken.isBlank()) {
            legacyPreferences.edit().remove(LEGACY_TOKEN_KEY).apply()
            return
        }

        // Do not destroy the only usable session copy if Keystore encryption fails.
        // A later app launch can retry the migration safely.
        try {
            SecureTokenStore.save(applicationContext, legacyToken)
        } catch (error: Exception) {
            android.util.Log.e("FreshCartBridge", "Unable to migrate previous session token", error)
            return
        }

        // Once ciphertext is persisted, remove the plaintext even if scheduling
        // background notifications fails; notification setup must not affect auth.
        legacyPreferences.edit().remove(LEGACY_TOKEN_KEY).apply()
        try {
            OrderNotificationWorker.schedule(this)
        } catch (error: Exception) {
            android.util.Log.e("FreshCartBridge", "Unable to schedule order notifications", error)
        }
    }

    // The runtime feature check below protects older Android System WebView providers.
    @SuppressLint("WebViewApiAvailability")
    private fun installSecureBridge() {
        if (!WebViewFeature.isFeatureSupported(WebViewFeature.WEB_MESSAGE_LISTENER)) {
            showBridgeUnavailable()
            return
        }

        try {
            WebViewCompat.addWebMessageListener(
                webView,
                "FreshCartNative",
                TRUSTED_ORIGIN_RULES
            ) { _, message, sourceOrigin, isMainFrame, _ ->
                if (!isMainFrame || !isTrustedUrl(sourceOrigin)) return@addWebMessageListener
                val payload = runCatching { JSONObject(message.data) }.getOrNull()
                    ?: return@addWebMessageListener

                when (payload.optString("type")) {
                    "startupCheck" -> handleStartupCheck(
                        payload.optString("result").orEmpty(),
                        payload.optLong("probeId", -1L)
                    )
                    "syncAuthToken" -> persistAuthToken(payload.optString("token"))
                    "openOrders" -> {
                        val token = payload.optString("token")
                        if (persistAuthToken(token)) {
                            runOnUiThread {
                                if (!isFinishing) {
                                    startActivity(Intent(this, PremiumOrdersActivity::class.java))
                                }
                            }
                        }
                    }
                }
            }
            nativeBridgeAvailable = true
        } catch (error: Exception) {
            nativeBridgeAvailable = false
            android.util.Log.e("FreshCartBridge", "Secure WebView bridge unavailable", error)
            showBridgeUnavailable()
        }
    }

    private fun showBridgeUnavailable() {
        nativeBridgeAvailable = false
        nativeBridgeUnavailable = true
        statusTitle.text = "Update Android System WebView"
        statusMessage.text = "This device's WebView does not support the secure FreshCart connection."
        progress.visibility = View.GONE
        retryButton.visibility = View.GONE
        statusPanel.visibility = View.VISIBLE
    }

    private fun isTrustedUrl(uri: Uri): Boolean {
        val host = uri.host?.lowercase(java.util.Locale.ROOT) ?: return false
        return uri.scheme.equals("https", ignoreCase = true) &&
            host in TRUSTED_HOSTS &&
            (uri.port == -1 || uri.port == 443)
    }

    private fun persistAuthToken(token: String): Boolean {
        if (token.isBlank() || token.length > MAX_AUTH_TOKEN_LENGTH) return false
        return try {
            SecureTokenStore.save(applicationContext, token)
            OrderNotificationWorker.schedule(this)
            true
        } catch (error: Exception) {
            android.util.Log.e("FreshCartBridge", "Unable to protect session token", error)
            false
        }
    }

    private fun handleStartupCheck(result: String, probeId: Long) {
        if (probeId != startupProbeId ||
            probeId == startupProbeResolvedId ||
            isFinishing) return

        if (result == "READY") {
            startupProbeResolvedId = probeId
            mainFrameFailed = false
            startupHandler.removeCallbacks(startupRetry)
            startupHandler.removeCallbacks(startupFallback)
            startupHandler.removeCallbacks(startupDeadline)
            hideStatusPanel()
        } else {
            mainFrameFailed = true
            showServerWait()
            scheduleStartupRetry()
        }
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

    override fun onDestroy() {
        startupHandler.removeCallbacksAndMessages(null)
        if (::webView.isInitialized) {
            webView.stopLoading()
            webView.destroy()
        }
        super.onDestroy()
    }

    companion object {
        const val EXTRA_QA_TEST_MODE = "com.cetechnologies.freshcart.EXTRA_QA_TEST_MODE"
        private const val HOME_URL = "https://freshcart-gateway.vidhukrishna3615.workers.dev"
        private const val MAX_AUTH_TOKEN_LENGTH = 8192
        private const val LEGACY_PREFERENCES = "freshcart_notifications"
        private const val LEGACY_TOKEN_KEY = "auth_token"
        private val TRUSTED_HOSTS = setOf("freshcart-gateway.vidhukrishna3615.workers.dev")
        private val TRUSTED_ORIGIN_RULES = setOf("https://freshcart-gateway.vidhukrishna3615.workers.dev")
    }
}
