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
import app.vessel.vm.Problem
import app.vessel.vm.Stage
import java.io.File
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
