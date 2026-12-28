package app.horizon.launcher

import androidx.compose.ui.test.assertIsDisplayed
import androidx.compose.ui.test.assertIsOn
import androidx.compose.ui.test.isDialog
import androidx.compose.ui.test.onAllNodesWithText
import androidx.compose.ui.test.onNodeWithText
import app.horizon.launcher.engine.AccountsState
import app.horizon.launcher.engine.Edition
import app.horizon.launcher.engine.RustApp
import app.horizon.launcher.engine.RustEdition
import app.horizon.launcher.engine.RustProblem
import app.horizon.launcher.engine.RustState
import app.horizon.launcher.engine.RustStep
import app.horizon.launcher.ui.SampleData
import com.google.common.truth.Truth.assertThat
import net.kdt.pojavlaunch.R
import org.junit.Test
import org.robolectric.ParameterizedRobolectricTestRunner

/** What players do with Minecraft in Rust. */
class RustPlayerTest(device: Device) : LauncherTest(device) {
    companion object {
        @JvmStatic
        @ParameterizedRobolectricTestRunner.Parameters(name = "{0}")
        fun devices(): List<Device> = listOf(Device.Phone, Device.PhoneLandscape, Device.Tablet)
    }

    private val rust get() = services.rust

    private fun count(text: String) = compose.onAllNodesWithText(text).fetchSemanticsNodes().size

    /** The navigation has the same word. */
    private fun countPlayButtons() = compose.onAllNodes(isButton(R.string.ui_play)).fetchSemanticsNodes().size

    @Test
    fun `installs it and plays it from the list of installations`() {
        start()
        openRust()
        scrollTo(text(R.string.ui_install))
        tap(R.string.ui_install)
        assertThat(rust.state.value.step).isInstanceOf(RustStep.Downloading::class.java)
        compose.runOnUiThread { rust.finish() }
        compose.waitForIdle()
        tapButton(R.string.ui_play)
        assertThat(rust.opened).isEqualTo(1)

        back()
        scrollTo(text(R.string.ui_rust))
        tapIcon(text(R.string.ui_play_named, text(R.string.ui_rust)))
        assertThat(rust.opened).isEqualTo(2)
        assertThat(services.game.launched).isEmpty()
    }

    @Test
    fun `says what Android does the first time`() {
        val hint = text(R.string.ui_rust_permission)
        rust.state.value = SampleData.rust.copy(asksForPermission = true)
        start()
        openRust()
        compose.onNodeWithText(hint).assertExists()
        rust.state.value = SampleData.rust
        compose.waitForIdle()
        assertThat(count(hint)).isEqualTo(0)
        rust.state.value = RustState(RustApp("0.9.2"), SampleData.rust.newest, asksForPermission = true)
        compose.waitForIdle()
        assertThat(count(hint)).isEqualTo(0)
    }

    @Test
    fun `a download can be cancelled`() {
        start()
        openRust()
        scrollTo(text(R.string.ui_install))
        tap(R.string.ui_install)
        tap(R.string.ui_cancel)
        assertThat(rust.state.value.step).isEqualTo(RustStep.Idle)
        compose.onNodeWithText(text(R.string.ui_install)).assertIsDisplayed()
    }

    @Test
    fun `the row in the list opens its page, where updates are`() {
        rust.state.value = RustState(RustApp("0.9.2", release = "0.9.2"))
        start()
        tap(R.string.ui_nav_installations)
        scrollTo(text(R.string.ui_rust))
        tap(R.string.ui_rust)
        compose.onNodeWithText(Edition.Rust.title).assertIsOn()
        scrollTo(text(R.string.ui_mod_update))
        tap(R.string.ui_mod_update)
        assertThat(rust.state.value.step).isInstanceOf(RustStep.Downloading::class.java)
    }

    @Test
    fun `players without the game are told what it needs`() {
        services.accounts.state.value = AccountsState(true, listOf(SampleData.offline), SampleData.offline.id)
        start()
        openRust()
        compose.onNodeWithText(text(R.string.ui_rust_needs_game)).assertExists()
        assertThat(count(text(R.string.ui_install))).isEqualTo(0)
        // They don't make the launcher ask the website either.
        assertThat(rust.state.value).isEqualTo(RustState())

        tap(R.string.ui_unlock_game)
        compose.onNode(isDialog()).assertExists()
        // As soon as the game is unlocked, the page goes on.
        services.accounts.state.value = AccountsState(true, listOf(SampleData.offline), SampleData.offline.id, ownsGame = true)
        compose.waitForIdle()
        compose.onNodeWithText(text(R.string.ui_install)).assertExists()
    }

    @Test
    fun `an installed one still needs the game`() {
        services.accounts.state.value = AccountsState(true, listOf(SampleData.offline), SampleData.offline.id)
        rust.state.value = RustState(RustApp("0.9.3"))
        start()
        tap(R.string.ui_nav_installations)
        scrollTo(text(R.string.ui_rust))
        tapIcon(text(R.string.ui_play_named, text(R.string.ui_rust)))
        assertThat(rust.opened).isEqualTo(0)
        compose.onNode(isDialog()).assertExists()
    }

    @Test
    fun `problems say what to do`() {
        val app = RustEdition.APP
        start()
        openRust()
        val texts = mapOf(
            RustProblem.NoConnection to text(R.string.ui_site_no_connection_title, "GitHub"),
            RustProblem.Unavailable to text(R.string.ui_site_unavailable_title, "GitHub"),
            RustProblem.NotForThisDevice to text(R.string.ui_rust_not_for_device, app),
            RustProblem.Damaged to text(R.string.ui_mod_damaged, app),
            RustProblem.NotInstalled(null) to text(R.string.ui_rust_not_installed, app),
            RustProblem.NotInstalled("No space left") to "No space left",
        )
        for ((problem, text) in texts) {
            // Before the website has answered, and after that
            for (newest in listOf(null, SampleData.rust.newest)) {
                rust.state.value = RustState(newest = newest, problem = problem)
                compose.waitForIdle()
                compose.onNodeWithText(text).assertExists()
                val canInstall = newest != null
                assertThat(count(text(R.string.ui_install))).isEqualTo(if (canInstall) 1 else 0)
                val canRetry = !canInstall && problem != RustProblem.NotForThisDevice
                assertThat(count(text(R.string.ui_try_again))).isEqualTo(if (canRetry) 1 else 0)
            }
            // Without the newest version the player can still play the one that is there.
            rust.state.value = RustState(RustApp("0.9.2"), problem = problem)
            compose.waitForIdle()
            assertThat(count(text)).isEqualTo(0)
            assertThat(countPlayButtons()).isEqualTo(1)
        }

        rust.state.value = RustState(problem = RustProblem.NoConnection)
        compose.waitForIdle()
        scrollTo(text(R.string.ui_try_again))
        tap(R.string.ui_try_again)
        assertThat(rust.state.value.newest).isNotNull()
    }

    @Test
    fun `leads to the page of the project`() {
        start()
        openRust()
        scrollTo(text(R.string.ui_rust_project))
        tap(R.string.ui_rust_project)
        assertThat(screens.opened).containsExactly(RustEdition.WEBSITE)
    }

    @Test
    fun `an installation that is there already only gets Java versions`() {
        start()
        tap(R.string.ui_nav_installations)
        tap(SampleData.modded.name)
        scrollTo(text(R.string.ui_version))
        tap(R.string.ui_version)
        compose.onNodeWithText(text(R.string.ui_choose_version)).assertExists()
        assertThat(count(Edition.Rust.title)).isEqualTo(0)
    }
}
