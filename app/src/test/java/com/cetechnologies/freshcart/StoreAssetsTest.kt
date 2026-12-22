package com.cetechnologies.freshcart

import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Test

class StoreAssetsTest {
    private val host = "freshcart-gateway.vidhukrishna3615.workers.dev"

    @Test
    fun servesOnlyStaticGetRequests() {
        assertEquals("store/script.js", StoreAssets.assetName("GET", "https", host, "/script.js"))
        assertNull(StoreAssets.assetName("POST", "https", host, "/script.js"))
        assertNull(StoreAssets.assetName("GET", "https", host, "/api/products"))
        assertNull(StoreAssets.assetName("GET", "https", "example.com", "/script.js"))
        assertNull(StoreAssets.assetName("GET", "https", host, "/../secret.js"))
    }
}
