package com.cetechnologies.freshcart

import java.util.Locale

/**
 * Pure order-status rules shared by the Orders UI and background notifications.
 * Kept Android-free so every rule can be tested on the local JVM.
 */
internal object OrderStatusRules {
    fun normalize(status: String?): String =
        status.orEmpty().trim().lowercase(Locale.ROOT).replace(Regex("[_\\-\\s]+"), "")

    fun group(status: String?): String = when (normalize(status)) {
        "delivered" -> "delivered"
        "cancelled", "canceled" -> "cancelled"
        else -> "active"
    }

    fun shouldNotify(firstSnapshot: Boolean, previousStatus: String?, currentStatus: String): Boolean {
        if (firstSnapshot) return false
        val previous = normalize(previousStatus)
        val current = normalize(currentStatus)
        return previous.isNotBlank() && current.isNotBlank() && previous != current
    }

    fun notificationMessage(status: String?): String = when (normalize(status)) {
        "confirmed" -> "Your order has been confirmed."
        "preparing" -> "Your order is being prepared."
        "dispatched" -> "Your order is marked out for delivery."
        "delivered" -> "Your order is marked as delivered."
        "cancelled", "canceled" -> "Your order has been cancelled."
        else -> "Your order status has been updated."
    }
}
