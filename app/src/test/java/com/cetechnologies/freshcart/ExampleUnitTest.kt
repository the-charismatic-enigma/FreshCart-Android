package com.cetechnologies.freshcart

import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

class OrderStatusRulesTest {
    @Test fun normalizesCaseWhitespaceUnderscoresAndHyphens() {
        assertEquals("outfordelivery", OrderStatusRules.normalize("  OUT_FOR-Delivery  "))
        assertEquals("cancelled", OrderStatusRules.normalize("Cancelled"))
    }

    @Test fun groupsKnownAndUnknownStatusesSafely() {
        assertEquals("delivered", OrderStatusRules.group("DELIVERED"))
        assertEquals("cancelled", OrderStatusRules.group("cancelled"))
        assertEquals("cancelled", OrderStatusRules.group("canceled"))
        assertEquals("active", OrderStatusRules.group("placed"))
        assertEquals("active", OrderStatusRules.group("preparing"))
        assertEquals("active", OrderStatusRules.group("new_future_status"))
        assertEquals("active", OrderStatusRules.group(null))
    }

    @Test fun initialSnapshotNeverTriggersAnOldOrderNotification() {
        assertFalse(OrderStatusRules.shouldNotify(true, "placed", "confirmed"))
    }

    @Test fun missingPreviousStatusDoesNotTriggerNotification() {
        assertFalse(OrderStatusRules.shouldNotify(false, "", "confirmed"))
        assertFalse(OrderStatusRules.shouldNotify(false, "   ", "confirmed"))
    }

    @Test fun unchangedStatusDoesNotTriggerNotification() {
        assertFalse(OrderStatusRules.shouldNotify(false, "PREPARING", "preparing"))
    }

    @Test fun changedStatusTriggersNotification() {
        assertTrue(OrderStatusRules.shouldNotify(false, "placed", "confirmed"))
        assertTrue(OrderStatusRules.shouldNotify(false, "preparing", "dispatched"))
    }

    @Test fun notificationMessagesCoverEverySupportedStatus() {
        assertEquals("Your order has been confirmed.", OrderStatusRules.notificationMessage("confirmed"))
        assertEquals("Your order is being prepared.", OrderStatusRules.notificationMessage("preparing"))
        assertEquals("Your order is marked out for delivery.", OrderStatusRules.notificationMessage("dispatched"))
        assertEquals("Your order is marked as delivered.", OrderStatusRules.notificationMessage("delivered"))
        assertEquals("Your order has been cancelled.", OrderStatusRules.notificationMessage("canceled"))
        assertEquals("Your order has been cancelled.", OrderStatusRules.notificationMessage("cancelled"))
        assertEquals("Your order status has been updated.", OrderStatusRules.notificationMessage("unknown"))
    }
}
