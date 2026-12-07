package com.cetechnologies.freshcart

import android.content.Intent
import androidx.test.platform.app.InstrumentationRegistry
import androidx.test.ext.junit.runners.AndroidJUnit4
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertTrue
import org.junit.Test
import org.junit.runner.RunWith

/**
 * Basic installation contract for the debug app under test.
 *
 * The debug build intentionally adds the ".recovery2" application ID suffix,
 * so the package check accepts both the base ID and that debug variant.
 * The workflow separately launches the activity and captures runtime evidence.
 */
@RunWith(AndroidJUnit4::class)
class ExampleInstrumentedTest {
    @Test
    fun appUsesFreshCartPackageAndHasLauncherActivity() {
        val context = InstrumentationRegistry.getInstrumentation().targetContext
        val packageName = context.packageName

        assertTrue(
            "Unexpected application package: $packageName",
            packageName.startsWith("com.cetechnologies.freshcart")
        )

        val launchIntent = context.packageManager.getLaunchIntentForPackage(packageName)
        assertNotNull("FreshCart must declare a launcher activity", launchIntent)
        assertEquals(
            "com.cetechnologies.freshcart.MainActivity",
            launchIntent!!.component?.className
        )
        assertTrue(
            "Launcher intent must start the app",
            launchIntent.action == Intent.ACTION_MAIN
        )
    }
}
