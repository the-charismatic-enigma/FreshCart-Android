package com.cetechnologies.freshcart

import android.annotation.SuppressLint
import android.content.res.ColorStateList
import android.graphics.Color
import android.graphics.Typeface
import android.graphics.drawable.GradientDrawable
import android.os.Bundle
import android.view.Gravity
import android.view.View
import android.view.ViewGroup
import android.webkit.SslErrorHandler
import android.webkit.WebChromeClient
import android.webkit.WebResourceError
import android.webkit.WebResourceRequest
import android.webkit.WebResourceResponse
import android.webkit.WebView
import android.webkit.WebViewClient
import android.net.http.SslError
import android.widget.Button
import android.widget.FrameLayout
import android.widget.LinearLayout
import android.widget.ProgressBar
import android.widget.TextView
import androidx.appcompat.app.AppCompatActivity
import androidx.core.splashscreen.SplashScreen.Companion.installSplashScreen
import androidx.core.view.ViewCompat
import androidx.core.view.WindowCompat
import androidx.core.view.WindowInsetsCompat
import androidx.swiperefreshlayout.widget.SwipeRefreshLayout

class MainActivity : AppCompatActivity() {

    companion object {
        private const val STOREFRONT_URL = "https://freshcart-web-xth9.onrender.com"
        private const val FOREST = 0xFF123B2B.toInt()
        private const val DEEP_FOREST = 0xFF0B2B1F.toInt()
        private const val IVORY = 0xFFFAF8F0.toInt()
        private const val GOLD = 0xFFE7AD57.toInt()
        private const val INK = 0xFF1D2B22.toInt()
        private const val MUTED = 0xFF68766B.toInt()
    }

    private lateinit var webView: WebView
    private lateinit var swipeRefreshLayout: SwipeRefreshLayout
    private lateinit var loadingProgress: ProgressBar
    private lateinit var errorOverlay: LinearLayout
    private lateinit var errorTitle: TextView
    private lateinit var errorMessage: TextView

    @SuppressLint("SetJavaScriptEnabled")
    override fun onCreate(savedInstanceState: Bundle?) {
        installSplashScreen()
        super.onCreate(savedInstanceState)

        configureSystemBars()
        createAppLayout()

        webView.settings.apply {
            javaScriptEnabled = true
            domStorageEnabled = true
            loadsImagesAutomatically = true
        }

        webView.webViewClient = object : WebViewClient() {
            override fun onPageStarted(view: WebView?, url: String?, favicon: android.graphics.Bitmap?) {
                showLoading()
            }

            override fun onPageFinished(view: WebView?, url: String?) {
                loadingProgress.visibility = View.GONE
                swipeRefreshLayout.isRefreshing = false
                if (errorOverlay.visibility != View.VISIBLE) {
                    webView.visibility = View.VISIBLE
                    swipeRefreshLayout.isEnabled = true
                }
            }

            override fun onReceivedError(
                view: WebView?,
                request: WebResourceRequest?,
                error: WebResourceError?
            ) {
                if (request?.isForMainFrame == true) {
                    showError(
                        "We couldn't reach FreshCart",
                        "Check your internet connection and try again."
                    )
                }
            }

            override fun onReceivedHttpError(
                view: WebView?,
                request: WebResourceRequest?,
                errorResponse: WebResourceResponse?
            ) {
                if (request?.isForMainFrame == true && (errorResponse?.statusCode ?: 0) >= 500) {
                    showError(
                        "FreshCart is taking a break",
                        "The storefront is temporarily unavailable. Please try again."
                    )
                }
            }

            override fun onReceivedSslError(
                view: WebView?,
                handler: SslErrorHandler?,
                error: SslError?
            ) {
                handler?.cancel()
                showError(
                    "Secure connection unavailable",
                    "FreshCart couldn't establish a secure connection. Please try again later."
                )
            }
        }

        webView.webChromeClient = object : WebChromeClient() {
            override fun onProgressChanged(view: WebView?, newProgress: Int) {
                loadingProgress.progress = newProgress
                loadingProgress.visibility = if (newProgress < 100) View.VISIBLE else View.GONE
                if (newProgress >= 100) {
                    swipeRefreshLayout.isRefreshing = false
                }
            }
        }

        swipeRefreshLayout.setOnRefreshListener {
            if (errorOverlay.visibility == View.VISIBLE) {
                retryLoading()
            } else {
                webView.reload()
            }
        }

        if (savedInstanceState == null) {
            webView.loadUrl(STOREFRONT_URL)
        } else {
            val restoredState = webView.restoreState(savedInstanceState)
            if (restoredState == null) {
                webView.loadUrl(STOREFRONT_URL)
            }
        }
    }

    private fun configureSystemBars() {
        WindowCompat.setDecorFitsSystemWindows(window, false)
        window.statusBarColor = Color.TRANSPARENT
        window.navigationBarColor = Color.TRANSPARENT
        WindowCompat.getInsetsController(window, window.decorView).apply {
            isAppearanceLightStatusBars = false
            isAppearanceLightNavigationBars = false
        }
    }

    private fun createAppLayout() {
        webView = WebView(this).apply {
            setBackgroundColor(Color.WHITE)
            overScrollMode = View.OVER_SCROLL_NEVER
        }

        swipeRefreshLayout = SwipeRefreshLayout(this).apply {
            setColorSchemeColors(GOLD)
            setProgressBackgroundColorSchemeColor(IVORY)
            setDistanceToTriggerSync(dp(112))
            addView(
                webView,
                ViewGroup.LayoutParams(
                    ViewGroup.LayoutParams.MATCH_PARENT,
                    ViewGroup.LayoutParams.MATCH_PARENT
                )
            )
        }

        loadingProgress = ProgressBar(
            this,
            null,
            android.R.attr.progressBarStyleHorizontal
        ).apply {
            max = 100
            progress = 0
            progressTintList = ColorStateList.valueOf(GOLD)
            progressBackgroundTintList = ColorStateList.valueOf(IVORY)
            visibility = View.VISIBLE
        }

        errorTitle = TextView(this).apply {
            text = "We couldn't reach FreshCart"
            textSize = 23f
            setTextColor(INK)
            typeface = Typeface.create("sans-serif-medium", Typeface.NORMAL)
            gravity = Gravity.CENTER
        }

        errorMessage = TextView(this).apply {
            text = "Check your internet connection and try again."
            textSize = 15f
            setTextColor(MUTED)
            gravity = Gravity.CENTER
            setLineSpacing(dp(3).toFloat(), 1f)
        }

        val retryButton = Button(this).apply {
            text = "Try again"
            isAllCaps = false
            textSize = 15f
            setTextColor(DEEP_FOREST)
            backgroundTintList = ColorStateList.valueOf(GOLD)
            setOnClickListener { retryLoading() }
        }

        errorOverlay = LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL
            gravity = Gravity.CENTER
            setPadding(dp(32), dp(28), dp(32), dp(28))
            setBackgroundColor(IVORY)
            visibility = View.GONE
            addView(
                errorTitle,
                LinearLayout.LayoutParams(
                    ViewGroup.LayoutParams.MATCH_PARENT,
                    ViewGroup.LayoutParams.WRAP_CONTENT
                ).apply { bottomMargin = dp(12) }
            )
            addView(
                errorMessage,
                LinearLayout.LayoutParams(
                    ViewGroup.LayoutParams.MATCH_PARENT,
                    ViewGroup.LayoutParams.WRAP_CONTENT
                ).apply { bottomMargin = dp(22) }
            )
            addView(
                retryButton,
                LinearLayout.LayoutParams(
                    ViewGroup.LayoutParams.WRAP_CONTENT,
                    ViewGroup.LayoutParams.WRAP_CONTENT
                )
            )
        }

        val root = FrameLayout(this).apply {
            setBackgroundColor(DEEP_FOREST)
            addView(
                swipeRefreshLayout,
                FrameLayout.LayoutParams(
                    ViewGroup.LayoutParams.MATCH_PARENT,
                    ViewGroup.LayoutParams.MATCH_PARENT
                )
            )
            addView(
                loadingProgress,
                FrameLayout.LayoutParams(
                    ViewGroup.LayoutParams.MATCH_PARENT,
                    dp(3),
                    Gravity.TOP
                )
            )
            addView(
                errorOverlay,
                FrameLayout.LayoutParams(
                    ViewGroup.LayoutParams.MATCH_PARENT,
                    ViewGroup.LayoutParams.MATCH_PARENT
                )
            )
        }

        ViewCompat.setOnApplyWindowInsetsListener(root) { view, insets ->
            val safeInsets = insets.getInsets(
                WindowInsetsCompat.Type.systemBars() or WindowInsetsCompat.Type.displayCutout()
            )
            view.setPadding(
                safeInsets.left,
                safeInsets.top,
                safeInsets.right,
                safeInsets.bottom
            )
            insets
        }

        setContentView(root)
    }

    private fun showLoading() {
        errorOverlay.visibility = View.GONE
        webView.visibility = View.VISIBLE
        swipeRefreshLayout.isEnabled = true
        loadingProgress.progress = 0
        loadingProgress.visibility = View.VISIBLE
    }

    private fun showError(title: String, message: String) {
        loadingProgress.visibility = View.GONE
        swipeRefreshLayout.isRefreshing = false
        swipeRefreshLayout.isEnabled = false
        webView.visibility = View.GONE
        errorTitle.text = title
        errorMessage.text = message
        errorOverlay.visibility = View.VISIBLE
    }

    private fun retryLoading() {
        errorOverlay.visibility = View.GONE
        webView.visibility = View.VISIBLE
        swipeRefreshLayout.isEnabled = true
        swipeRefreshLayout.isRefreshing = true
        loadingProgress.progress = 0
        loadingProgress.visibility = View.VISIBLE
        webView.loadUrl(STOREFRONT_URL)
    }

    private fun dp(value: Int): Int =
        (value * resources.displayMetrics.density).toInt()

    override fun onSaveInstanceState(outState: Bundle) {
        if (::webView.isInitialized) {
            webView.saveState(outState)
        }
        super.onSaveInstanceState(outState)
    }

    @Deprecated("Deprecated in Java")
    override fun onBackPressed() {
        if (::webView.isInitialized && webView.canGoBack()) {
            webView.goBack()
        } else {
            super.onBackPressed()
        }
    }

    override fun onPause() {
        if (::webView.isInitialized) {
            webView.onPause()
        }
        super.onPause()
    }

    override fun onResume() {
        super.onResume()
        if (::webView.isInitialized) {
            webView.onResume()
        }
    }

    override fun onDestroy() {
        if (::webView.isInitialized) {
            webView.stopLoading()
            webView.loadUrl("about:blank")
            webView.removeAllViews()
            webView.destroy()
        }
        super.onDestroy()
    }
}
