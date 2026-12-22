package com.cetechnologies.freshcart

import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

class AssetBridgeTest {
    private val host = "freshcart-gateway.vidhukrishna3615.workers.dev"

    @Test
    fun bridgesOnlyHttpsGetSubresourcesOfKnownHosts() {
        assertTrue(AssetBridge.shouldBridge("GET", "https", host, false))
        assertFalse(AssetBridge.shouldBridge("POST", "https", host, false))
        assertFalse(AssetBridge.shouldBridge("GET", "https", host, true))
        assertFalse(AssetBridge.shouldBridge("GET", "http", host, false))
        assertFalse(AssetBridge.shouldBridge("GET", "https", "example.com", false))
    }

    @Test
    fun parsesContentType() {
        assertEquals("text/css", AssetBridge.mimeType("text/css; charset=utf-8"))
        assertEquals("utf-8", AssetBridge.charset("text/css; charset=utf-8"))
        assertEquals(null, AssetBridge.charset("image/png"))
    }
}
