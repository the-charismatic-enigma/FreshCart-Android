package com.cetechnologies.freshcart

import android.content.res.AssetManager
import android.webkit.WebResourceRequest
import android.webkit.WebResourceResponse
import java.io.IOException

/** Serves the store's static files from the APK. Pages, API calls and POSTs use the network. */
object StoreAssets {
    private const val HOST = "freshcart-gateway.vidhukrishna3615.workers.dev"
    private val types = mapOf("css" to "text/css", "js" to "application/javascript", "svg" to "image/svg+xml")

    fun assetName(method: String?, scheme: String?, host: String?, path: String?): String? {
        if (method != "GET" || scheme != "https" || host != HOST || path == null) return null
        if (path.contains("..") || path.substringAfterLast('.') !in types) return null
        return "store/" + path.trimStart('/')
    }

    fun open(assets: AssetManager, request: WebResourceRequest): WebResourceResponse? {
        if (request.isForMainFrame) return null
        val uri = request.url
        val name = assetName(request.method, uri.scheme, uri.host, uri.path) ?: return null
        return try {
            WebResourceResponse(types[name.substringAfterLast('.')], "utf-8", assets.open(name))
        } catch (e: IOException) {
            null
        }
    }
}
