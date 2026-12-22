package com.cetechnologies.freshcart

import android.webkit.CookieManager
import android.webkit.WebResourceRequest
import android.webkit.WebResourceResponse
import java.io.ByteArrayInputStream
import java.net.HttpURLConnection
import java.net.URL

/** Fetches GET subresources outside WebView's network stack. POST is never touched. */
object AssetBridge {
    private const val GATEWAY = "freshcart-gateway.vidhukrishna3615.workers.dev"
    private const val IMAGES = "images.unsplash.com"

    fun shouldBridge(method: String?, scheme: String?, host: String?, isMainFrame: Boolean): Boolean =
        method == "GET" && scheme == "https" && !isMainFrame && (host == GATEWAY || host == IMAGES)

    fun mimeType(contentType: String?): String =
        contentType?.substringBefore(';')?.trim()?.lowercase()?.ifEmpty { null } ?: "application/octet-stream"

    fun charset(contentType: String?): String? =
        contentType?.substringAfter("charset=", "")?.substringBefore(';')?.trim()?.ifEmpty { null }

    fun fetch(request: WebResourceRequest, log: (String) -> Unit): WebResourceResponse? {
        val uri = request.url
        if (!shouldBridge(request.method, uri.scheme, uri.host, request.isForMainFrame)) return null
        val start = System.currentTimeMillis()
        return try {
            val c = URL(uri.toString()).openConnection() as HttpURLConnection
            c.connectTimeout = 10000
            c.readTimeout = 15000
            for ((name, value) in request.requestHeaders) {
                if (!name.equals("Accept-Encoding", ignoreCase = true)) c.setRequestProperty(name, value)
            }
            val cookies = CookieManager.getInstance()
            cookies.getCookie(uri.toString())?.let { c.setRequestProperty("Cookie", it) }
            val code = c.responseCode
            log("bridge ${uri.path} $code ${System.currentTimeMillis() - start}ms")
            if (code in 300..399) return null
            val headers = HashMap<String, String>()
            for ((name, values) in c.headerFields) {
                if (name == null) continue
                if (name.equals("Set-Cookie", ignoreCase = true)) {
                    values.forEach { cookies.setCookie(uri.toString(), it) }
                } else if (!name.equals("Content-Encoding", true) && !name.equals("Content-Length", true)) {
                    headers[name] = values.joinToString(", ")
                }
            }
            val body = if (code >= 400) c.errorStream ?: ByteArrayInputStream(ByteArray(0)) else c.inputStream
            val type = c.contentType
            WebResourceResponse(mimeType(type), charset(type), code,
                c.responseMessage?.ifBlank { null } ?: "OK", headers, body)
        } catch (e: Exception) {
            log("bridge FAIL ${uri.path} ${System.currentTimeMillis() - start}ms $e")
            // A failed image must not hold the page open. Other files fall back to WebView.
            if (uri.host == IMAGES) {
                WebResourceResponse("image/jpeg", null, 504, "Timeout", emptyMap(), ByteArrayInputStream(ByteArray(0)))
            } else null
        }
    }
}
