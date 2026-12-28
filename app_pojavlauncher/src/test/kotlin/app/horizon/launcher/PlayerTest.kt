package app.horizon.launcher

import android.Manifest
import android.content.pm.PackageManager
import android.net.Uri
import android.view.View
import android.view.ViewGroup
import android.webkit.WebResourceRequest
import android.webkit.WebView
import androidx.compose.ui.semantics.ProgressBarRangeInfo
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.SemanticsActions
import androidx.compose.ui.semantics.SemanticsProperties
import androidx.compose.ui.test.SemanticsMatcher
import androidx.compose.ui.test.assertIsDisplayed
import androidx.compose.ui.test.assertIsNotEnabled
import androidx.compose.ui.test.assertIsSelected
import androidx.compose.ui.test.assertRangeInfoEquals
import androidx.compose.ui.test.hasSetTextAction
import androidx.compose.ui.test.hasText
import androidx.compose.ui.test.isDialog
import androidx.compose.ui.test.isSelectable
import androidx.compose.ui.test.junit4.StateRestorationTester
import androidx.compose.ui.test.onAllNodesWithText
import androidx.compose.ui.test.onFirst
import androidx.compose.ui.test.onLast
import androidx.compose.ui.test.onNodeWithContentDescription
import androidx.compose.ui.test.onNodeWithText
import androidx.compose.ui.test.performClick
import androidx.compose.ui.test.performScrollTo
import androidx.compose.ui.test.performSemanticsAction
import androidx.compose.ui.test.performTextInput
import androidx.compose.ui.test.performTextReplacement
import androidx.core.view.children
import app.horizon.launcher.engine.AccountKind
import app.horizon.launcher.engine.AccountsState
import app.horizon.launcher.engine.ElyByAnswer
import app.horizon.launcher.engine.GameSettings
import app.horizon.launcher.engine.InstallProblem
import app.horizon.launcher.engine.InstallState
import app.horizon.launcher.engine.LaunchProblem
import app.horizon.launcher.engine.LaunchState
import app.horizon.launcher.engine.LoaderVersion
import app.horizon.launcher.engine.ModLoader
import app.horizon.launcher.engine.UiText
import app.horizon.launcher.engine.VersionIds
import app.horizon.launcher.ui.SampleData
import app.horizon.launcher.ui.accounts.ELY_BY
import app.horizon.launcher.ui.navigation.Shortcut
import com.google.common.truth.Truth.assertThat
import net.kdt.pojavlaunch.R
import org.junit.Before
import org.junit.Test
import org.robolectric.ParameterizedRobolectricTestRunner
import org.robolectric.RuntimeEnvironment
import org.robolectric.Shadows.shadowOf
import org.robolectric.annotation.Config

/** What players do with the launcher, from the first tap to the last. */
class PlayerTest(device: Device) : LauncherTest(device) {
    companion object {
        @JvmStatic
        @ParameterizedRobolectricTestRunner.Parameters(name = "{0}")
        fun devices(): List<Device> = listOf(Device.Phone, Device.Tablet)
    }

    private val application = shadowOf(RuntimeEnvironment.getApplication())

    @Before
    fun allowNotifications() = application.grantPermissions(Manifest.permission.POST_NOTIFICATIONS)

    private fun start() = compose.setContent { Launcher() }

    private fun back() = compose.runOnUiThread { compose.activity.onBackPressedDispatcher.onBackPressed() }

    private val installations get() = services.installations.state.value
    private fun installation(id: String) = installations.installations.first { it.id == id }

    @Test
    fun `starts the chosen installation and can cancel it`() {
        start()
        tapButton(R.string.ui_play)
        assertThat(services.game.launched).containsExactly(SampleData.latest.id)
        tap(R.string.ui_cancel)
        assertThat(services.game.state.value).isEqualTo(LaunchState.Idle)
    }

    @Test
    fun `starts an installation from the list`() {
        start()
        tap(R.string.ui_nav_installations)
        tapIcon(text(R.string.ui_play_named, SampleData.modded.name))
        assertThat(services.game.launched).containsExactly(SampleData.modded.id)
    }

    @Test
    fun `asks about notifications first, and plays whatever the answer is`() {
        application.denyPermissions(Manifest.permission.POST_NOTIFICATIONS)
        start()
        tapButton(R.string.ui_play)
        assertThat(services.game.launched).isEmpty()

        val question = shadowOf(compose.activity).lastRequestedPermission
        assertThat(question.requestedPermissions).asList().containsExactly(Manifest.permission.POST_NOTIFICATIONS)
        compose.runOnUiThread {
            val answer = intArrayOf(PackageManager.PERMISSION_DENIED)
            compose.activity.onRequestPermissionsResult(question.requestCode, question.requestedPermissions, answer)
        }
        assertThat(services.game.launched).containsExactly(SampleData.latest.id)
    }

    @Test
    fun `can't play without an account`() {
        services.accounts.state.value = AccountsState(loaded = true)
        start()
        compose.onNodeWithText(text(R.string.ui_welcome_title)).assertIsDisplayed()
        tap(R.string.ui_nav_installations)
        compose.onNodeWithContentDescription(text(R.string.ui_play_named, SampleData.modded.name)).assertIsNotEnabled()
    }

    @Test
    fun `adds an offline account`() {
        start()
        tap(R.string.ui_nav_accounts)
        tap(R.string.ui_add_offline_text)
        compose.onNode(hasSetTextAction()).performTextInput("not allowed")
        compose.onNodeWithText(text(R.string.ui_offline_name_characters)).assertIsDisplayed()
        compose.onNode(hasSetTextAction()).performTextReplacement(SampleData.offline.name.lowercase())
        tap(R.string.ui_add)
        compose.onNodeWithText(text(R.string.ui_offline_name_used)).assertIsDisplayed()
        compose.onNode(hasSetTextAction()).performTextReplacement("Birch_7")
        tap(R.string.ui_add)

        assertThat(services.accounts.state.value.current?.name).isEqualTo("Birch_7")
        assertThat(services.accounts.state.value.current?.kind).isEqualTo(AccountKind.Offline)
        compose.onNodeWithText("Birch_7").assertIsSelected()
    }

    @Test
    fun `an offline account plays the demo right away`() {
        services.accounts.state.value = AccountsState(loaded = true)
        start()
        tap(R.string.ui_account_offline)
        compose.onNodeWithText(text(R.string.ui_offline_explanation_demo)).assertIsDisplayed()
        compose.onNode(hasSetTextAction()).performTextInput("Birch_7")
        tap(R.string.ui_add)

        compose.onNodeWithText(text(R.string.ui_demo_playing)).assertIsDisplayed()
        tapButton(R.string.ui_play_demo)
        assertThat(services.accounts.state.value.current?.name).isEqualTo("Birch_7")
        assertThat(services.game.launched).containsExactly(SampleData.latest.id)
    }

    @Test
    fun `one Microsoft sign-in unlocks the full game for the other accounts`() {
        playDemoOffline()
        start()
        tap(R.string.ui_unlock_game)
        compose.onNodeWithText(text(R.string.ui_unlock_game_text)).assertIsDisplayed()
        tapInDialog(R.string.ui_sign_in_microsoft)
        signInOnMicrosoftsPage()
        services.accounts.finishSignIn(SampleData.microsoft)
        compose.onNodeWithText(text(R.string.ui_unlocked)).assertIsDisplayed()

        // The player goes on with the account they had, and doesn't need the other one anymore.
        services.accounts.remove(SampleData.microsoft.id)
        services.accounts.select(SampleData.offline.id)
        compose.onNodeWithText(text(R.string.ui_demo_playing)).assertDoesNotExist()
        tapButton(R.string.ui_play)
        assertThat(services.game.launched).containsExactly(SampleData.latest.id)
    }

    @Test
    fun `everything outside the demo leads to the full game`() {
        playDemoOffline()
        start()
        compose.onNodeWithText(text(R.string.ui_game_folder)).performScrollTo()
        tap(R.string.ui_game_folder)
        tapInDialog(R.string.ui_cancel)
        assertThat(screens.opened).isEmpty()

        services.game.state.value = LaunchState.Stopped(SampleData.modded.id, LaunchProblem.DemoVersion)
        tapInDialog(R.string.ui_unlock_game)
        compose.onNodeWithText(text(R.string.ui_unlock_game_text)).assertIsDisplayed()
        tapInDialog(R.string.ui_cancel)

        openNewInstallation()
        tap("1.21.4")
        compose.onNodeWithText("Fabric").assertIsNotEnabled()
        tap(R.string.ui_unlock_game)
        tapInDialog(R.string.ui_sign_in_microsoft)
        signInOnMicrosoftsPage()
        services.accounts.finishSignIn(SampleData.microsoft)
        tap("Fabric") // The new installation is still open
        compose.onNodeWithText(text(R.string.ui_loader_fabric_text)).assertIsDisplayed()
    }

    @Test
    fun `an account without the game doesn't unlock anything`() {
        playDemoOffline()
        start()
        tap(R.string.ui_unlock_game)
        tapInDialog(R.string.ui_sign_in_microsoft)
        back()
        compose.onNode(isDialog()).assertDoesNotExist()

        tap(R.string.ui_unlock_game)
        tapInDialog(R.string.ui_sign_in_microsoft)
        signInOnMicrosoftsPage()
        services.accounts.finishSignIn(SampleData.demo)
        compose.onNodeWithText(text(R.string.ui_demo_title)).assertIsDisplayed()
        tapInDialog(R.string.ui_ok)
        compose.onNodeWithText(text(R.string.ui_demo_playing)).assertIsDisplayed()
        assertThat(services.accounts.state.value.currentId).isEqualTo(SampleData.offline.id)
    }

    private fun playDemoOffline() {
        services.accounts.state.value = AccountsState(true, listOf(SampleData.offline), SampleData.offline.id)
    }

    @Test
    @Config(shadows = [MissingWebView::class])
    fun `explains why Microsoft's page can't be shown`() {
        MissingWebView.missing = true
        services.accounts.state.value = AccountsState(loaded = true)
        start()
        tap(R.string.ui_sign_in_microsoft)
        compose.onNodeWithText(text(R.string.ui_no_webview)).assertIsDisplayed()
        tap(R.string.ui_open_play_store)
        assertThat(screens.opened.single()).contains("com.google.android.webview")

        MissingWebView.missing = false
        tap(R.string.ui_try_again)
        compose.onNodeWithText(text(R.string.ui_no_webview)).assertDoesNotExist()
    }

    @Test
    fun `signs in with Ely_by`() {
        services.accounts.elyByAnswers += listOf(
            ElyByAnswer.Refused(UiText(R.string.ui_elyby_wrong)),
            ElyByAnswer.CodeNeeded,
            ElyByAnswer.Refused(UiText(R.string.ui_elyby_wrong_code)),
            ElyByAnswer.SignedIn,
        )
        services.accounts.remove(SampleData.elyBy.id)
        start()
        tap(R.string.ui_nav_accounts)
        tap(R.string.ui_add_elyby_text)
        tapInDialog(R.string.ui_sign_in)
        assertThat(services.accounts.elyByRequests).isEmpty() // Nothing was typed yet

        compose.onNode(hasSetTextAction() and hasText(text(R.string.ui_elyby_login))).performTextInput("River ")
        compose.onNode(hasSetTextAction() and hasText(text(R.string.ui_password))).performTextInput("wrong")
        tapInDialog(R.string.ui_sign_in)
        compose.onNodeWithText(text(R.string.ui_elyby_wrong)).assertIsDisplayed()

        compose.onNode(hasSetTextAction() and hasText(text(R.string.ui_password))).performTextReplacement("right")
        tapInDialog(R.string.ui_sign_in)
        compose.onNode(hasSetTextAction()).performTextInput("111111")
        tapInDialog(R.string.ui_sign_in)
        compose.onNodeWithText(text(R.string.ui_elyby_wrong_code)).assertIsDisplayed()
        compose.onNode(hasSetTextAction()).performTextReplacement("222222")
        tapInDialog(R.string.ui_sign_in)

        assertThat(services.accounts.elyByRequests)
            .containsExactly("River wrong", "River right", "River right 111111", "River right 222222").inOrder()
        compose.onNode(isDialog()).assertDoesNotExist()
        assertThat(services.accounts.state.value.current).isEqualTo(SampleData.elyBy)

        // Nothing that was typed is still there the next time
        tap(R.string.ui_add_elyby_text)
        tapInDialog(R.string.ui_sign_in)
        assertThat(services.accounts.elyByRequests).hasSize(4)
    }

    @Test
    fun `removes an account only after asking`() {
        start()
        tap(R.string.ui_nav_accounts)
        val question = text(R.string.ui_remove_account_title, SampleData.offline.name)
        tapIcon(question)
        tap(R.string.ui_cancel)
        assertThat(services.accounts.state.value.accounts).hasSize(3)
        tapIcon(question)
        tap(R.string.ui_remove)
        assertThat(services.accounts.state.value.accounts).containsExactly(SampleData.microsoft, SampleData.elyBy)
    }

    @Test
    fun `makes a plain installation`() {
        start()
        openNewInstallation()
        tap(R.string.ui_latest_release)
        compose.onNode(hasSetTextAction()).performTextInput("Survival")
        scrollTo(text(R.string.ui_create))
        tap(R.string.ui_create)

        assertThat(installations.current?.name).isEqualTo("Survival")
        assertThat(installations.current?.versionId).isEqualTo(VersionIds.LATEST_RELEASE)
        assertThat(installations.current?.gameFolder).isNull()
        // Home again, ready to play it
        compose.onAllNodesWithText("Survival").onFirst().assertIsDisplayed()
        tapButton(R.string.ui_play)
        assertThat(services.game.launched).containsExactly(installations.currentId)
    }

    @Test
    fun `makes an installation with Fabric`() {
        start()
        openNewInstallation()
        scrollTo("1.21.1")
        tap("1.21.1")
        tap("Fabric")
        scrollTo(text(R.string.ui_install))
        tap(R.string.ui_install)

        // The newest version that isn't a preview, in a folder of its own
        assertThat(services.loaders.requests).containsExactly(
            FakeLoaders.Request("", "1.21.1", ModLoader.Fabric, LoaderVersion("0.16.10"), ownFolder = true),
        )
        services.loaders.state.value = InstallState.Done(SampleData.modded.id)
        compose.onNodeWithText(text(R.string.ui_ready_to_play, SampleData.modded.name)).assertIsDisplayed()
        tapButton(R.string.ui_play)
        assertThat(services.game.launched).hasSize(1)
    }

    @Test
    fun `says why a mod loader could not be installed`() {
        start()
        services.loaders.state.value = InstallState.Failed(InstallProblem.Network)
        compose.onNodeWithText(text(R.string.ui_install_failed_network)).assertIsDisplayed()
        tap(R.string.ui_ok)
        assertThat(services.loaders.state.value).isEqualTo(InstallState.Idle)
    }

    @Test
    fun `mod loader versions can be loaded again`() {
        services.versions.loaderVersions = null
        start()
        openNewInstallation()
        scrollTo("1.21.1")
        tap("1.21.1")
        tap("Fabric")
        compose.onNodeWithText(text(R.string.ui_loader_versions_unavailable)).assertExists()
        services.versions.loaderVersions = listOf(LoaderVersion("0.16.9"))
        tap(R.string.ui_try_again)
        compose.onNodeWithText("0.16.9").assertExists()
    }

    @Test
    fun `changes the version of an installation`() {
        start()
        tap(R.string.ui_nav_installations)
        tap(SampleData.modded.name)
        scrollTo(text(R.string.ui_version))
        tap(R.string.ui_version)
        compose.onNode(hasSetTextAction()).performTextInput("1.21.1")
        compose.onAllNodesWithText("1.21.1").onLast().performClick()
        assertThat(installation(SampleData.modded.id).versionId).isEqualTo("1.21.1")
    }

    @Test
    fun `saves a new name without a button`() {
        start()
        tap(R.string.ui_nav_installations)
        tap(SampleData.modded.name)
        compose.onNode(hasSetTextAction() and hasText(SampleData.modded.name)).performTextReplacement("Weekend world ")
        back()
        compose.waitUntil { installation(SampleData.modded.id).name == "Weekend world" }
        compose.onAllNodesWithText("Weekend world").onFirst().assertIsDisplayed()
    }

    @Test
    fun `deletes an installation only after asking`() {
        start()
        tap(R.string.ui_nav_installations)
        tap(SampleData.modded.name)
        tapIcon(text(R.string.ui_delete))
        compose.onNodeWithText(text(R.string.ui_delete_title, SampleData.modded.name)).assertIsDisplayed()
        tap(R.string.ui_delete)
        assertThat(installations.installations.map { it.id }).doesNotContain(SampleData.modded.id)
    }

    @Test
    fun `a slider keeps to its steps and follows other changes`() {
        start()
        openSettings(R.string.ui_settings_performance)
        scrollTo(text(R.string.ui_resolution))
        val slider = compose.onNodeWithContentDescription(text(R.string.ui_resolution))
        slider.performSemanticsAction(SemanticsActions.SetProgress) { it(71.3f) }
        assertThat(services.settings.state.value[GameSettings.resolution]).isEqualTo(70)
        services.settings.set(GameSettings.resolution, 45)
        slider.assertRangeInfoEquals(ProgressBarRangeInfo(45f, 25f..100f))
    }

    @Test
    fun `offers to remove Sodium`() {
        start()
        services.game.state.value = LaunchState.Stopped(SampleData.modded.id, LaunchProblem.SodiumFound)
        tap(R.string.ui_problem_sodium_action)
        assertThat(services.game.sodiumRemoved).isTrue()
        assertThat(services.game.launched).containsExactly(SampleData.modded.id)
    }

    @Test
    fun `back goes to the first screen before it closes the launcher`() {
        start()
        tap(R.string.ui_nav_accounts)
        back()
        assertSelected(R.string.ui_nav_home)
        assertThat(compose.activity.isFinishing).isFalse()
    }

    @Test
    fun `keyboard shortcuts open every place`() {
        start()
        shortcuts.tryEmit(Shortcut.Settings)
        assertSelected(R.string.ui_nav_settings)
        shortcuts.tryEmit(Shortcut.Accounts)
        assertSelected(R.string.ui_nav_accounts)
        shortcuts.tryEmit(Shortcut.NewInstallation)
        compose.onAllNodesWithText(text(R.string.ui_choose_version)).onFirst().assertIsDisplayed()
    }

    @Test
    fun `opens the same page after Android closed the launcher`() {
        val restoration = StateRestorationTester(compose)
        restoration.setContent { Launcher() }
        openSettings(R.string.ui_settings_language)
        compose.onNodeWithText(text(R.string.ui_language_note)).assertIsDisplayed()
        restoration.emulateSavedInstanceStateRestore()
        compose.onNodeWithText(text(R.string.ui_language_note)).assertIsDisplayed()
        assertSelected(R.string.ui_nav_settings)
    }

    /** Microsoft's page ends with an address that only the launcher knows what to do with. */
    private fun signInOnMicrosoftsPage() {
        fun View.findPage(): WebView? = this as? WebView ?: (this as? ViewGroup)?.children?.firstNotNullOfOrNull { it.findPage() }
        compose.runOnUiThread {
            val page = checkNotNull(compose.activity.window.decorView.findPage()) { "The sign-in page isn't open" }
            val request = object : WebResourceRequest {
                override fun getUrl() = Uri.parse("ms-xal-00000000402b5328://auth/?code=M.C123")
                override fun isForMainFrame() = true
                override fun isRedirect() = true
                override fun hasGesture() = false
                override fun getMethod() = "GET"
                override fun getRequestHeaders() = emptyMap<String, String>()
            }
            assertThat(shadowOf(page).webViewClient.shouldOverrideUrlLoading(page, request)).isTrue()
        }
        compose.waitForIdle()
        assertThat(services.accounts.codes.last()).isEqualTo("M.C123")
    }

    private fun assertSelected(label: Int) {
        val tab = SemanticsMatcher.expectValue(SemanticsProperties.Role, Role.Tab)
        compose.onNode(hasText(text(label)) and isSelectable() and tab).assertIsSelected()
    }
}
