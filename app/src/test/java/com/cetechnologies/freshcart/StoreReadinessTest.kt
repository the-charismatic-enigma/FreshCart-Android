package com.cetechnologies.freshcart

import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

class StoreReadinessTest {
    private val host = "freshcart-gateway.vidhukrishna3615.workers.dev"

    @Test
    fun onlyMainStoreScriptsBlockReadiness() {
        assertTrue(StoreReadiness.isCritical(host, "/script.js"))
        assertTrue(StoreReadiness.isCritical(host, "/orbit-v10.js"))
        assertFalse(StoreReadiness.isCritical(host, "/style.css"))
        assertFalse(StoreReadiness.isCritical("images.unsplash.com", "/script.js"))
        assertFalse(StoreReadiness.isCritical(host, null))
    }
}
