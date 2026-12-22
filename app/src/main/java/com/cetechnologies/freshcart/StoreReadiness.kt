package com.cetechnologies.freshcart

/** Files without which the store is not usable. */
object StoreReadiness {
    private const val HOST = "freshcart-gateway.vidhukrishna3615.workers.dev"
    private val critical = setOf("/script.js", "/orbit-v10.js")

    fun isCritical(host: String?, path: String?): Boolean =
        host == HOST && path != null && path in critical
}
