package com.cetechnologies.freshcart

import android.Manifest
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.os.Build
import androidx.core.app.NotificationCompat
import androidx.core.app.NotificationManagerCompat
import androidx.core.content.ContextCompat
import androidx.work.Constraints
import androidx.work.ExistingPeriodicWorkPolicy
import androidx.work.NetworkType
import androidx.work.PeriodicWorkRequestBuilder
import androidx.work.WorkManager
import androidx.work.Worker
import androidx.work.WorkerParameters
import org.json.JSONObject
import java.net.HttpURLConnection
import java.net.URL
import java.util.concurrent.TimeUnit

class OrderNotificationWorker(context: Context, params: WorkerParameters) : Worker(context, params) {
    override fun doWork(): Result {
        val prefs = applicationContext.getSharedPreferences(PREFS, Context.MODE_PRIVATE)
        val token = prefs.getString(KEY_TOKEN, null) ?: return Result.success()
        return try {
            val connection = (URL(ORDERS_URL).openConnection() as HttpURLConnection).apply {
                requestMethod = "GET"
                connectTimeout = 12000
                readTimeout = 15000
                setRequestProperty("Authorization", "Bearer $token")
                setRequestProperty("Accept", "application/json")
                setRequestProperty("Cache-Control", "no-cache")
            }
            val code = connection.responseCode
            if (code !in 200..299) {
                connection.disconnect()
                return if (code == 401 || code == 403) Result.success() else Result.retry()
            }
            val raw = connection.inputStream.bufferedReader().use { it.readText() }
            connection.disconnect()
            val root = JSONObject(raw)
            if (!root.optBoolean("success")) return Result.retry()
            val orders = root.optJSONArray("orders") ?: return Result.success()
            val previous = try { JSONObject(prefs.getString(KEY_STATUSES, "{}") ?: "{}") } catch (_: Exception) { JSONObject() }
            val current = JSONObject()
            val firstSnapshot = !prefs.getBoolean(KEY_INITIALIZED, false)
            for (i in 0 until orders.length()) {
                val order = orders.optJSONObject(i) ?: continue
                val id = order.optString("id", order.optString("order_number", "order-$i"))
                val status = order.optString("status", "placed").lowercase()
                current.put(id, status)
                val oldStatus = previous.optString(id, "")
                if (!firstSnapshot && oldStatus.isNotBlank() && oldStatus != status) {
                    notifyStatusChanged(id, order.optString("order_number", id), status)
                }
            }
            prefs.edit().putString(KEY_STATUSES, current.toString()).putBoolean(KEY_INITIALIZED, true).apply()
            Result.success()
        } catch (_: Exception) {
            Result.retry()
        }
    }

    private fun notifyStatusChanged(id: String, reference: String, status: String) {
        if (Build.VERSION.SDK_INT >= 33 &&
            ContextCompat.checkSelfPermission(applicationContext, Manifest.permission.POST_NOTIFICATIONS) != PackageManager.PERMISSION_GRANTED) return

        val channelId = "freshcart_order_updates"
        val manager = applicationContext.getSystemService(Context.NOTIFICATION_SERVICE) as NotificationManager
        if (Build.VERSION.SDK_INT >= 26) {
            manager.createNotificationChannel(
                NotificationChannel(channelId, "Order updates", NotificationManager.IMPORTANCE_DEFAULT).apply {
                    description = "Updates when your FreshCart order status changes"
                }
            )
        }
        val message = when (status) {
            "confirmed" -> "Your order has been confirmed."
            "preparing" -> "Your order is being prepared."
            "dispatched" -> "Your order is marked out for delivery."
            "delivered" -> "Your order is marked as delivered."
            "cancelled", "canceled" -> "Your order has been cancelled."
            else -> "Your order status has been updated."
        }
        val intent = Intent(applicationContext, MainActivity::class.java).apply {
            flags = Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_CLEAR_TOP
        }
        val pending = PendingIntent.getActivity(
            applicationContext, id.hashCode(), intent,
            PendingIntent.FLAG_UPDATE_CURRENT or if (Build.VERSION.SDK_INT >= 23) PendingIntent.FLAG_IMMUTABLE else 0
        )
        val notification = NotificationCompat.Builder(applicationContext, channelId)
            .setSmallIcon(R.mipmap.ic_launcher)
            .setContentTitle("FreshCart · $reference")
            .setContentText(message)
            .setStyle(NotificationCompat.BigTextStyle().bigText(message))
            .setContentIntent(pending)
            .setAutoCancel(true)
            .setPriority(NotificationCompat.PRIORITY_DEFAULT)
            .build()
        NotificationManagerCompat.from(applicationContext).notify(id.hashCode(), notification)
    }

    companion object {
        private const val PREFS = "freshcart_notifications"
        private const val KEY_TOKEN = "auth_token"
        private const val KEY_STATUSES = "last_order_statuses"
        private const val KEY_INITIALIZED = "status_snapshot_initialized"
        private const val ORDERS_URL = "https://freshcart-gateway.vidhukrishna3615.workers.dev/api/orders"

        fun clearSession(context: Context) {
            context.getSharedPreferences(PREFS, Context.MODE_PRIVATE)
                .edit().clear().apply()
            WorkManager.getInstance(context)
                .cancelUniqueWork("freshcart_order_status_notifications")
        }

        fun schedule(context: Context) {
            val constraints = Constraints.Builder().setRequiredNetworkType(NetworkType.CONNECTED).build()
            val request = PeriodicWorkRequestBuilder<OrderNotificationWorker>(15, TimeUnit.MINUTES)
                .setConstraints(constraints)
                .build()
            WorkManager.getInstance(context).enqueueUniquePeriodicWork(
                "freshcart_order_status_notifications",
                ExistingPeriodicWorkPolicy.KEEP,
                request
            )
        }
    }
}
