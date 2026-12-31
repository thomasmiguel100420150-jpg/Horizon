package app.vessel.ui

import android.graphics.Bitmap
import android.graphics.Canvas
import androidx.activity.ComponentActivity
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Surface
import androidx.compose.runtime.Composable
import androidx.compose.ui.Modifier
import androidx.compose.ui.test.assertIsDisplayed
import androidx.compose.ui.test.junit4.createAndroidComposeRule
import androidx.compose.ui.test.onNodeWithText
import androidx.compose.ui.test.performClick
import app.vessel.VesselApp
import app.vessel.core.DeviceCheck
import app.vessel.core.DeviceFacts
import app.vessel.vm.AppInstall
import app.vessel.vm.IosTest
import app.vessel.vm.Problem
import app.vessel.vm.Stage
import java.io.File
import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Rule
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner
import org.robolectric.RuntimeEnvironment
import org.robolectric.annotation.Config
import org.robolectric.annotation.GraphicsMode

/** Renders the real screens; pictures land in build/screens. */
@RunWith(RobolectricTestRunner::class)
@GraphicsMode(GraphicsMode.Mode.NATIVE)
@Config(sdk = [35], qualifiers = "w411dp-h891dp-420dpi")
class ScreensTest {
    @get:Rule val rule = createAndroidComposeRule<ComponentActivity>()
    private val phone = DeviceFacts(listOf("arm64-v8a"), 36, 12L shl 30, 20L shl 30, 8, true, null, "Adreno (TM) 750")

    private fun show(name: String, dark: Boolean = true, ui: @Composable () -> Unit) {
        rule.setContent { MaterialTheme(if (dark) Dark else Light) { Surface(Modifier.fillMaxSize()) { Box { ui() } } } }
        save(name)
    }
    private fun save(name: String) {
        val f = File("build/screens/$name.png").apply { parentFile!!.mkdirs() }
        rule.waitForIdle()
        val view = rule.activity.window.decorView
        val picture = Bitmap.createBitmap(view.width, view.height, Bitmap.Config.ARGB_8888)
        rule.runOnUiThread { view.draw(Canvas(picture)) }
        f.outputStream().use { picture.compress(Bitmap.CompressFormat.PNG, 100, it) }
    }

    @Test fun compatible() { var went = false; show("welcome") { Welcome(DeviceCheck.evaluate(phone), {}) { went = true } }; rule.onNodeWithText("Continue").performClick(); assertTrue(went) }
    @Test fun incompatible() { show("unsupported", dark = false) { Welcome(DeviceCheck.evaluate(phone.copy(ramBytes = 4L shl 30, engineRuns = false, engineError = "Permission denied")), {}, {}) }; rule.onNodeWithText("Check again").assertIsDisplayed() }
    @Test fun downloading() = show("download") { Progress("Downloading from Apple", "iOS 14.0 boot files: 11 of 26 MB", .42f) {} }
    @Test fun installing() = show("install", dark = false) { InstallCard(AppInstall.Failed("Demo", Problem("This app is encrypted", "It came from the App Store and is locked to the account that bought it.")), Stage.Ready, {}, {}, Modifier) }

    private val passed = IosTest(System.currentTimeMillis() - 200_000, 21_000, 95_000, 154_000, 171_000)
    @Test fun testing() = show("testing") { TestCard(IosTest(System.currentTimeMillis() - 100_000, 21_000, 95_000), {}, Modifier) }
    @Test fun testPassed() { show("test-passed") { TestResult(passed, {}, {}, {}) }; rule.onNodeWithText("iOS starts on this phone").assertIsDisplayed() }
    @Test fun testFailed() { show("test-failed") { TestResult(IosTest(0, 21_000, problem = Problem("Android stopped the iPhone", "This usually means the phone ran out of memory. Close other apps and try again."), log = listOf("AppleNVMe Assert failed: status", "IOSurfaceRoot installMemoryRegions()", "Still waiting for root device")), {}, {}, {}) }; rule.onNodeWithText("Android stopped the iPhone").assertIsDisplayed() }

    /** A test on record at launch means the app was killed in the middle of one. */
    @Test fun explainsATestThatAndroidCutShort() {
        val app = RuntimeEnvironment.getApplication() as VesselApp
        rule.waitUntil(20_000) { app.controller.stage.value is Stage.Welcome }
        val saved = IosTest(5, 21_000)
        assertEquals(saved, IosTest.fromJson(saved.toJson()))
        app.getSharedPreferences("vessel", 0).edit().putString("test", saved.toJson()).commit()
        app.controller.logs.mkdirs(); app.controller.logs.resolve("iphone.log").writeText("first\n".repeat(20) + "Still waiting for root device\n\n")
        rule.setContent { VesselUi(app.controller) {} }
        app.controller.check()
        rule.waitUntil(20_000) { app.controller.stage.value is Stage.Tested }
        rule.onNodeWithText("Android closed Vessel during the test").assertIsDisplayed()
        rule.onNodeWithText("Still waiting for root device", substring = true).assertExists()
        rule.onNodeWithText("Done").performClick(); rule.waitForIdle()
        rule.onNodeWithText("Test iOS").assertExists()
    }

    /** The whole app, wired to its real controller. Robolectric can't run the engine, so it must land on the "won't work" screen. */
    @Test fun wholeAppHandlesAnUnsupportedDevice() {
        val c = (RuntimeEnvironment.getApplication() as VesselApp).controller
        rule.setContent { VesselUi(c) {} }
        rule.waitUntil(20_000) { c.stage.value is Stage.Welcome }
        rule.onNodeWithText("This phone won't work").assertIsDisplayed()
        c.acceptWelcome(); rule.waitForIdle()
        rule.onNodeWithText("Choose system file").assertIsDisplayed(); save("add-system")
    }
}
