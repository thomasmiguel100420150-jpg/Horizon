package app.horizon.launcher

import android.app.Application
import androidx.activity.ComponentActivity
import androidx.compose.ui.test.hasScrollToNodeAction
import androidx.compose.ui.test.hasText
import androidx.compose.ui.test.junit4.v2.createAndroidComposeRule
import androidx.compose.ui.test.onAllNodesWithText
import androidx.compose.ui.test.onFirst
import androidx.compose.ui.test.onNodeWithContentDescription
import androidx.compose.ui.test.onNodeWithText
import androidx.compose.ui.test.performClick
import androidx.compose.ui.test.performScrollToNode
import app.horizon.launcher.engine.AccountsState
import app.horizon.launcher.engine.BootState
import app.horizon.launcher.engine.LaunchProblem
import app.horizon.launcher.engine.LaunchState
import app.horizon.launcher.ui.LauncherApp
import app.horizon.launcher.ui.SampleData
import app.horizon.launcher.ui.theme.Palette
import app.horizon.launcher.ui.theme.ThemeMode
import com.github.takahirom.roborazzi.RoborazziOptions
import com.github.takahirom.roborazzi.RoborazziTaskType
import com.github.takahirom.roborazzi.captureScreenRoboImage
import org.junit.Rule
import org.junit.Test
import org.junit.rules.RuleChain
import org.junit.rules.TestRule
import org.junit.runner.RunWith
import org.junit.runners.model.Statement
import org.robolectric.ParameterizedRobolectricTestRunner
import org.robolectric.RuntimeEnvironment
import org.robolectric.annotation.Config
import org.robolectric.annotation.GraphicsMode

enum class Device(val qualifiers: String) {
    Phone("w400dp-h860dp-port-xhdpi"),
    PhoneLandscape("w860dp-h400dp-land-xhdpi"),
    Foldable("w700dp-h840dp-port-hdpi"),
    Tablet("w1280dp-h800dp-land-hdpi"),
}

/** Draws every screen on several screen sizes. The pictures are in build/outputs/screenshots. */
@RunWith(ParameterizedRobolectricTestRunner::class)
@GraphicsMode(GraphicsMode.Mode.NATIVE)
@Config(application = Application::class, sdk = [35])
class Screenshots(private val device: Device) {
    companion object {
        @JvmStatic
        @ParameterizedRobolectricTestRunner.Parameters(name = "{0}")
        fun devices(): List<Device> = Device.entries
    }

    private val compose = createAndroidComposeRule<ComponentActivity>()
    private val services by lazy { FakeServices(RuntimeEnvironment.getApplication()) }

    /** The screen size has to be set before the rule opens its activity. */
    @get:Rule
    val rules: TestRule = RuleChain
        .outerRule { base, _ ->
            object : Statement() {
                override fun evaluate() {
                    RuntimeEnvironment.setQualifiers("en-${device.qualifiers}")
                    base.evaluate()
                }
            }
        }
        .around(compose)

    private fun shoot(name: String, dark: Boolean = false, steps: () -> Unit = {}) {
        services.appearance.setThemeMode(if (dark) ThemeMode.Dark else ThemeMode.Light)
        compose.setContent { LauncherApp(services, FakeScreens()) }
        steps()
        compose.waitForIdle()
        captureScreenRoboImage(
            "build/outputs/screenshots/$name-${device.name}.png",
            RoborazziOptions(taskType = RoborazziTaskType.Record),
        )
    }

    private fun tap(text: String) = compose.onAllNodesWithText(text).onFirst().performClick()

    private fun scrollTo(text: String) {
        compose.onAllNodes(hasScrollToNodeAction()).onFirst().performScrollToNode(hasText(text))
        compose.onNodeWithText(text).assertExists()
    }

    @Test
    fun home() = shoot("home")

    @Test
    fun homeDark() {
        services.installations.select("modded")
        shoot("home-dark", dark = true)
    }

    @Test
    fun homeLaunching() {
        services.game.state.value = LaunchState.Preparing("latest")
        services.tasks.tasks.value = listOf(SampleData.downloading)
        shoot("home-launching")
    }

    @Test
    fun homeWelcome() {
        services.accounts.state.value = AccountsState(loaded = true)
        shoot("home-welcome")
    }

    @Test
    fun homeProblem() {
        services.game.state.value = LaunchState.Stopped("latest", LaunchProblem.NotInstalled("1.21.4", offline = true))
        shoot("home-problem")
    }

    @Test
    fun installations() = shoot("installations") { tap("Installations") }

    @Test
    fun installationDetails() = shoot("installation-details") {
        tap("Installations")
        tap("Modded with friends")
    }

    @Test
    fun versions() = shoot("versions") {
        tap("Installations")
        compose.onNodeWithContentDescription("New installation").performClick()
    }

    @Test
    fun newInstallation() = shoot("new-installation") {
        tap("Installations")
        compose.onNodeWithContentDescription("New installation").performClick()
        scrollTo("1.21.1")
        tap("1.21.1")
        tap("Fabric")
    }

    @Test
    fun accounts() = shoot("accounts") { tap("Accounts") }

    @Test
    fun accountsEmpty() {
        services.accounts.state.value = AccountsState(loaded = true)
        shoot("accounts-empty", dark = true) { tap("Accounts") }
    }

    @Test
    fun settings() = shoot("settings", dark = true) { tap("Settings") }

    @Test
    fun appearance() {
        services.appearance.setPalette(Palette.Lapis)
        shoot("appearance") {
            tap("Settings")
            tap("Appearance")
        }
    }

    @Test
    fun performance() = shoot("performance") {
        tap("Settings")
        tap("Performance")
    }

    @Test
    fun controls() = shoot("controls") {
        tap("Settings")
        tap("Controls")
    }

    @Test
    fun java() = shoot("java") {
        tap("Settings")
        tap("Java")
    }

    @Test
    fun about() = shoot("about") {
        tap("Settings")
        tap("About")
    }

    @Test
    fun storagePermission() {
        services.boot.state.value = BootState.NeedsStoragePermission
        shoot("storage-permission")
    }
}
