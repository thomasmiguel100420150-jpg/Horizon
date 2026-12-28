package app.horizon.launcher

import app.horizon.launcher.engine.AccountsState
import app.horizon.launcher.engine.BootState
import app.horizon.launcher.engine.LaunchProblem
import app.horizon.launcher.engine.LaunchState
import app.horizon.launcher.ui.SampleData
import app.horizon.launcher.ui.theme.Palette
import app.horizon.launcher.ui.theme.ThemeMode
import com.github.takahirom.roborazzi.RoborazziOptions
import com.github.takahirom.roborazzi.RoborazziTaskType
import com.github.takahirom.roborazzi.captureScreenRoboImage
import net.kdt.pojavlaunch.R
import org.junit.Test
import org.robolectric.ParameterizedRobolectricTestRunner

/** Draws every screen on several screen sizes. The pictures are in build/outputs/screenshots. */
class Screenshots(private val device: Device) : LauncherTest(device) {
    companion object {
        @JvmStatic
        @ParameterizedRobolectricTestRunner.Parameters(name = "{0}")
        fun devices(): List<Device> = Device.entries
    }

    private fun shoot(name: String, dark: Boolean = false, steps: () -> Unit = {}) {
        services.appearance.setThemeMode(if (dark) ThemeMode.Dark else ThemeMode.Light)
        compose.setContent { Launcher() }
        steps()
        compose.waitForIdle()
        captureScreenRoboImage(
            "build/outputs/screenshots/$name-${device.name}.png",
            RoborazziOptions(taskType = RoborazziTaskType.Record),
        )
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
    fun installations() = shoot("installations") { tap(R.string.ui_nav_installations) }

    @Test
    fun installationDetails() = shoot("installation-details") {
        tap(R.string.ui_nav_installations)
        tap("Modded with friends")
    }

    @Test
    fun versions() = shoot("versions") { openNewInstallation() }

    @Test
    fun newInstallation() = shoot("new-installation") {
        openNewInstallation()
        scrollTo("1.21.1")
        tap("1.21.1")
        tap("Fabric")
    }

    @Test
    fun accounts() = shoot("accounts") { tap(R.string.ui_nav_accounts) }

    @Test
    fun accountsEmpty() {
        services.accounts.state.value = AccountsState(loaded = true)
        shoot("accounts-empty", dark = true) { tap(R.string.ui_nav_accounts) }
    }

    @Test
    fun settings() = shoot("settings", dark = true) { tap(R.string.ui_nav_settings) }

    @Test
    fun appearance() {
        services.appearance.setPalette(Palette.Lapis)
        shoot("appearance") { openSettings(R.string.ui_settings_appearance) }
    }

    @Test
    fun language() = shoot("language") { openSettings(R.string.ui_settings_language) }

    @Test
    fun performance() = shoot("performance") { openSettings(R.string.ui_settings_performance) }

    @Test
    fun controls() = shoot("controls") { openSettings(R.string.ui_settings_controls) }

    @Test
    fun java() = shoot("java") { openSettings(R.string.ui_settings_java) }

    @Test
    fun files() = shoot("files") { openSettings(R.string.ui_settings_files) }

    @Test
    fun about() = shoot("about") { openSettings(R.string.ui_settings_about) }

    @Test
    fun storagePermission() {
        services.boot.state.value = BootState.NeedsStoragePermission
        shoot("storage-permission")
    }
}
