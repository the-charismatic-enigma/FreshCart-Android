package com.cetechnologies.freshcart

import org.json.JSONObject
import java.net.HttpURLConnection
import java.net.URL

internal object FreshCartApi {
    const val BASE = "https://freshcart-gateway.vidhukrishna3615.workers.dev"

    data class Result(val code: Int, val body: JSONObject)

    fun request(path: String, method: String = "GET", token: String? = null, payload: JSONObject? = null): Result {
        val connection = (URL(BASE + path).openConnection() as HttpURLConnection).apply {
            requestMethod = method
            connectTimeout = 15000
            readTimeout = 20000
            setRequestProperty("Accept", "application/json")
            setRequestProperty("Cache-Control", "no-cache")
            if (!token.isNullOrBlank()) setRequestProperty("Authorization", "Bearer $token")
            if (payload != null) {
                doOutput = true
                setRequestProperty("Content-Type", "application/json; charset=utf-8")
            }
        }
        try {
            if (payload != null) connection.outputStream.use { it.write(payload.toString().toByteArray(Charsets.UTF_8)) }
            val code = connection.responseCode
            val stream = if (code in 200..299) connection.inputStream else connection.errorStream
            val raw = stream?.bufferedReader(Charsets.UTF_8)?.use { it.readText() }.orEmpty()
            val body = try { JSONObject(raw) } catch (_: Exception) { JSONObject() }
            return Result(code, body)
        } finally {
            connection.disconnect()
        }
    }

    fun error(result: Result): String =
        result.body.optString("error").ifBlank {
            result.body.optString("message").ifBlank { "FreshCart could not complete that request. Please try again." }
        }
}
