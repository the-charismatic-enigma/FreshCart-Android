package com.cetechnologies.freshcart
import android.annotation.SuppressLint
import android.content.Intent
import android.os.Build
import android.os.Bundle
import android.webkit.*
import androidx.appcompat.app.AppCompatActivity

class MainActivity : AppCompatActivity() {
 private lateinit var webView: WebView
 inner class Bridge {
  @JavascriptInterface fun openOrders(token:String) { runOnUiThread {
   if(token.isNotBlank()) startActivity(Intent(this@MainActivity, PremiumOrdersActivity::class.java).putExtra(PremiumOrdersActivity.EXTRA_TOKEN, token))
  } }
 }
 @SuppressLint("SetJavaScriptEnabled")
 override fun onCreate(savedInstanceState:Bundle?) {
  super.onCreate(savedInstanceState)
  WebView.setWebContentsDebuggingEnabled(false)
  webView=WebView(this).apply {
   clearCache(true)
   settings.javaScriptEnabled=true
   settings.domStorageEnabled=true
   settings.cacheMode=WebSettings.LOAD_NO_CACHE
   addJavascriptInterface(Bridge(),"FreshCartNative")
   webViewClient=object:WebViewClient(){
    override fun onPageFinished(view:WebView?,url:String?){
     super.onPageFinished(view,url)
     view?.evaluateJavascript("""(function(){
      if(window.__ceNativeOrdersV1 || !document.querySelector('main'))return;
      window.__ceNativeOrdersV1=true;
      var nav=document.querySelector('.nav-links');
      if(nav&&!document.getElementById('ce-native-orders-link')){
       var a=document.createElement('a');a.id='ce-native-orders-link';a.href='#native-orders';a.textContent='My Orders';nav.appendChild(a);
      }
      document.addEventListener('click',function(e){
       var a=e.target.closest('#ce-native-orders-link');if(!a)return;
       e.preventDefault();e.stopImmediatePropagation();
       var t=null;try{t=localStorage.getItem('freshcartAuthToken')}catch(x){}
       if(t&&window.FreshCartNative)window.FreshCartNative.openOrders(t);else alert('Please sign in to FreshCart first.');
      },true);
     })();""",null)
    }
   }
   webChromeClient=WebChromeClient()
  }
  if(Build.VERSION.SDK_INT>=Build.VERSION_CODES.N) ServiceWorkerController.getInstance().serviceWorkerWebSettings.cacheMode=WebSettings.LOAD_NO_CACHE
  setContentView(webView)
  webView.loadUrl("https://freshcart-gateway.vidhukrishna3615.workers.dev")
 }
 @Deprecated("Deprecated in Java") override fun onBackPressed(){if(this::webView.isInitialized&&webView.canGoBack())webView.goBack() else super.onBackPressed()}
}