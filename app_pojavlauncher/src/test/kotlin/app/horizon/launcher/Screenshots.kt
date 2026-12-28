package app.horizon.launcher

import androidx.compose.ui.test.hasSetTextAction
import androidx.compose.ui.test.onNodeWithText
import androidx.compose.ui.test.performScrollTo
import androidx.compose.ui.test.performTextInput
import app.horizon.launcher.engine.AccountsState
import app.horizon.launcher.engine.BootState
import app.horizon.launcher.engine.ElyByAnswer
import app.horizon.launcher.engine.LaunchProblem
import app.horizon.launcher.engine.LaunchState
import app.horizon.launcher.engine.RustApp
import app.horizon.launcher.engine.RustProblem
import app.horizon.launcher.engine.RustState
import app.horizon.launcher.engine.UiText
import app.horizon.launcher.ui.SampleData
import app.horizon.launcher.ui.theme.Palette
import app.horizon.launcher.ui.theme.ThemeMode
import com.github.takahirom.roborazzi.RoborazziOptions
import com.github.takahirom.roborazzi.RoborazziTaskType
import com.github.takahirom.roborazzi.captureScreenRoboImage
import net.kdt.pojavlaunch.R
import org.junit.Test
import org.robolectric.ParameterizedRobolectricTestRunner
import org.robolectric.annotation.Config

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

    private fun typeElyByAccount() {
        val fields = compose.onAllNodes(hasSetTextAction())
        fields[0].performTextInput("RiverStone")
        fields[1].performTextInput("not a real password")
        tapInDialog(R.string.ui_sign_in)
    }

    @Test
    fun home() = shoot("home")

    @Test
    fun homeDark() {
        services.installations.select("modded")
        shoot("home-dark", dark = true)
    }

    @Test
    fun homeScrolled() = shoot("home-scrolled") {
        compose.onNodeWithText(text(R.string.ui_share_log)).performScrollTo()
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
        services.game.state.value = LaunchState.Stopped("latest", LaunchProblem.NotInstalled("1.21.4"))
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
    fun rust() {
        services.rust.state.value = SampleData.rust.copy(asksForPermission = true)
        shoot("rust") { openRust() }
    }

    @Test
    fun rustDownloading() = shoot("rust-downloading") {
        openRust()
        tap(R.string.ui_install)
    }

    @Test
    fun rustUpdate() {
        services.rust.state.value = RustState(RustApp("0.9.2", release = "0.9.2"), SampleData.rust.newest)
        shoot("rust-update", dark = true) { openRust() }
    }

    @Test
    fun rustProblem() {
        services.rust.state.value = SampleData.rust.copy(problem = RustProblem.NotInstalled("INSTALL_FAILED_INSUFFICIENT_STORAGE"))
        shoot("rust-problem") { openRust() }
    }

    @Test
    fun rustDemo() {
        playDemoOffline()
        shoot("rust-demo") { openRust() }
    }

    @Test
    fun rustInstalled() {
        services.rust.state.value = RustState(RustApp("0.9.3"))
        shoot("rust-installed") {
            tap(R.string.ui_nav_installations)
            scrollTo(text(R.string.ui_rust))
        }
    }

    @Test
    fun newInstallation() = shoot("new-installation") {
        openNewInstallation()
        scrollTo("1.21.1")
        tap("1.21.1")
        tap("Fabric")
    }

    @Test
    fun mods() {
        services.mods.add(SampleData.modded, SampleData.mods[2])
        shoot("mods") { openMods() }
    }

    @Test
    fun modsInstalled() = shoot("mods-installed", dark = true) {
        openMods()
        tap(R.string.ui_mods_installed)
    }

    @Test
    fun modDetails() = shoot("mod-details") {
        openMods()
        tap("Trail Map")
    }

    @Test
    fun modsCurseForge() = shoot("mods-curseforge") {
        openMods()
        tap("CurseForge")
    }

    @Test
    fun modsWithoutLoader() = shoot("mods-no-loader") { openMods(SampleData.latest) }

    @Test
    fun accounts() = shoot("accounts") { tap(R.string.ui_nav_accounts) }

    @Test
    fun accountsEmpty() {
        services.accounts.state.value = AccountsState(loaded = true)
        shoot("accounts-empty", dark = true) { tap(R.string.ui_nav_accounts) }
    }

    @Test
    fun offlineAccount() {
        services.accounts.state.value = AccountsState(loaded = true)
        shoot("offline-account") { tap(R.string.ui_account_offline) }
    }

    @Test
    fun homeDemo() {
        playDemoOffline()
        shoot("home-demo")
    }

    @Test
    fun accountsDemo() {
        playDemoOffline()
        shoot("accounts-demo", dark = true) { tap(R.string.ui_nav_accounts) }
    }

    @Test
    fun unlockGame() {
        playDemoOffline()
        shoot("unlock-game") {
            tap(R.string.ui_nav_accounts)
            tap(R.string.ui_unlock_game)
        }
    }

    @Test
    fun newInstallationDemo() {
        playDemoOffline()
        shoot("new-installation-demo") {
            openNewInstallation()
            scrollTo("1.21.1")
            tap("1.21.1")
        }
    }

    private fun playDemoOffline() {
        services.accounts.state.value = AccountsState(true, listOf(SampleData.offline), SampleData.offline.id)
    }

    @Test
    @Config(shadows = [MissingWebView::class])
    fun noWebView() {
        MissingWebView.missing = true
        services.accounts.state.value = AccountsState(loaded = true)
        shoot("no-webview") { tap(R.string.ui_sign_in_microsoft) }
    }

    @Test
    fun elyBy() = shoot("elyby") {
        tap(R.string.ui_nav_accounts)
        scrollTo(text(R.string.ui_add_elyby_text))
        tap(R.string.ui_add_elyby_text)
    }

    @Test
    fun elyByWorking() = shoot("elyby-working") {
        tap(R.string.ui_nav_accounts)
        scrollTo(text(R.string.ui_add_elyby_text))
        tap(R.string.ui_add_elyby_text)
        typeElyByAccount()
    }

    @Test
    fun elyByCode() {
        services.accounts.elyByAnswers += listOf(ElyByAnswer.CodeNeeded, ElyByAnswer.Refused(UiText(R.string.ui_elyby_wrong_code)))
        shoot("elyby-code", dark = true) {
            tap(R.string.ui_nav_accounts)
            scrollTo(text(R.string.ui_add_elyby_text))
            tap(R.string.ui_add_elyby_text)
            typeElyByAccount()
            compose.onNode(hasSetTextAction()).performTextInput("123456")
            tapInDialog(R.string.ui_sign_in)
        }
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
