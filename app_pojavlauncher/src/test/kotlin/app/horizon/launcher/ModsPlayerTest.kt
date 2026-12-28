package app.horizon.launcher

import android.app.Activity
import android.content.ClipData
import android.content.Intent
import android.net.Uri
import android.os.Looper
import androidx.compose.ui.test.assertIsDisplayed
import androidx.compose.ui.test.assertIsOff
import androidx.compose.ui.test.assertIsOn
import androidx.compose.ui.test.assertIsSelected
import androidx.compose.ui.test.hasAnyAncestor
import androidx.compose.ui.test.hasContentDescription
import androidx.compose.ui.test.hasSetTextAction
import androidx.compose.ui.test.hasText
import androidx.compose.ui.test.isDialog
import androidx.compose.ui.test.isFocused
import androidx.compose.ui.test.isSelectable
import androidx.compose.ui.test.isToggleable
import androidx.compose.ui.test.junit4.StateRestorationTester
import androidx.compose.ui.test.onAllNodesWithText
import androidx.compose.ui.test.onNodeWithContentDescription
import androidx.compose.ui.test.onNodeWithText
import androidx.compose.ui.test.performClick
import androidx.compose.ui.test.performTextInput
import androidx.compose.ui.test.performTextReplacement
import app.horizon.launcher.engine.AccountsState
import app.horizon.launcher.engine.InstallState
import app.horizon.launcher.engine.InstalledMod
import app.horizon.launcher.engine.ModProblem
import app.horizon.launcher.engine.ModResult
import app.horizon.launcher.engine.ModSite
import app.horizon.launcher.engine.ModSiteProblem
import app.horizon.launcher.engine.VersionCatalogState
import app.horizon.launcher.engine.modTarget
import app.horizon.launcher.ui.SampleData
import com.google.common.truth.Truth.assertThat
import java.time.Duration
import net.kdt.pojavlaunch.R
import org.junit.Test
import org.robolectric.ParameterizedRobolectricTestRunner
import org.robolectric.Shadows.shadowOf

/** What players do with mods. */
class ModsPlayerTest(private val device: Device) : LauncherTest(device) {
    companion object {
        @JvmStatic
        @ParameterizedRobolectricTestRunner.Parameters(name = "{0}")
        fun devices(): List<Device> = listOf(Device.Phone, Device.Tablet)
    }

    private val modded = SampleData.modded
    private val trailMap = SampleData.mods[0]
    private val farFields = SampleData.mods[2]

    /** Whether the page of a mod is next to the list. */
    private val isNextToAnother get() = device == Device.Tablet

    private val installed: List<InstalledMod>
        get() = services.mods.state.value.installed.getValue(modded.gameFolder)

    /** Types into the search field, and waits until the launcher thinks that the word is complete. */
    private fun search(words: String) {
        compose.onNode(hasSetTextAction()).performTextReplacement(words)
        compose.waitForIdle()
        shadowOf(Looper.getMainLooper()).idleFor(Duration.ofSeconds(1))
        compose.waitForIdle()
    }

    private fun assertShown(text: String) = compose.onNodeWithText(text).assertIsDisplayed()

    private fun assertGone(text: String) = compose.onAllNodesWithText(text).fetchSemanticsNodes().let { assertThat(it).isEmpty() }

    private fun assertDialog(text: String) = compose.onNode(hasText(text) and hasAnyAncestor(isDialog())).assertIsDisplayed()

    // Looking for mods

    @Test
    fun `adds a mod, or stops it`() {
        start()
        openMods()
        val add = text(R.string.ui_mod_add, farFields.name)
        tapIcon(add)
        assertThat(services.mods.added).containsExactly(farFields.name)
        tapIcon(text(R.string.ui_cancel))
        assertThat(services.mods.state.value.downloads).isEmpty()

        tapIcon(add)
        services.mods.finish(modded, farFields, ModResult.Added(farFields.name, listOf("Stone Core", "Tin API")))
        compose.waitForIdle()
        assertShown(text(R.string.ui_mod_added_with, farFields.name, "Stone Core and Tin API"))
        compose.onNodeWithContentDescription(add).assertDoesNotExist()
    }

    @Test
    fun `finds mods by name, and loads more of them at the end of the list`() {
        start()
        openMods()
        assertThat(services.modCatalog.searches)
            .containsExactly("Modrinth '' Fabric 1.21.4 from 0", "Modrinth '' Fabric 1.21.4 from 8").inOrder()
        scrollTo("Night Market")
        scrollTo(text(R.string.ui_mods_search))
        search(" copper ")
        assertThat(services.modCatalog.searches).hasSize(3)
        assertThat(services.modCatalog.searches.last()).isEqualTo("Modrinth 'copper' Fabric 1.21.4 from 0")
        assertShown("Copper Rails")
        assertGone(farFields.name)
        search("nonsense")
        assertShown(text(R.string.ui_mods_none_found_title))
    }

    @Test
    fun `a page doesn't open the keyboard on its own`() {
        start()
        openMods()
        compose.onAllNodes(isFocused()).fetchSemanticsNodes().let { assertThat(it).isEmpty() }
    }

    @Test
    fun `CurseForge works once it has a key`() {
        start()
        openMods()
        tap("CurseForge")
        assertShown(text(R.string.ui_curseforge_key_title))
        tapButton(R.string.ui_curseforge_get_key)
        assertThat(screens.opened).containsExactly("https://console.curseforge.com/")

        fun enter(key: String) {
            tapButton(R.string.ui_curseforge_enter_key)
            compose.onNode(hasSetTextAction() and hasAnyAncestor(isDialog())).performTextInput(key)
            tapInDialog(R.string.ui_save)
        }
        enter("typo")
        assertShown(text(R.string.ui_curseforge_refused_title))
        enter(" right-key ")
        tapIcon(text(R.string.ui_mod_add, farFields.name))
        assertThat(services.mods.state.value.downloads.single().mod.site).isEqualTo(ModSite.CurseForge)

        // Both lists are still there, so nothing loads again.
        val searches = services.modCatalog.searches.size
        tap("Modrinth")
        tap("CurseForge")
        assertShown(farFields.name)
        assertThat(services.modCatalog.searches).hasSize(searches)
    }

    @Test
    fun `tries again after a problem`() {
        services.modCatalog.problems[ModSite.Modrinth] = ModSiteProblem.NoConnection
        start()
        openMods()
        assertShown(text(R.string.ui_site_no_connection_title, "Modrinth"))
        services.modCatalog.problems -= ModSite.Modrinth
        tap(R.string.ui_try_again)
        assertShown(farFields.name)
    }

    @Test
    fun `keeps what it has when only the rest doesn't load`() {
        start()
        openMods()
        services.modCatalog.problems[ModSite.Modrinth] = ModSiteProblem.NoConnection
        search("o")
        assertShown(text(R.string.ui_site_no_connection_title, "Modrinth"))
        services.modCatalog.problems -= ModSite.Modrinth
        tap(R.string.ui_try_again)
        assertThat(services.modCatalog.searches.last()).startsWith("Modrinth 'o' Fabric 1.21.4 from")
        assertGone(text(R.string.ui_site_no_connection_title, "Modrinth"))
    }

    // The page of a mod

    @Test
    fun `updates a mod, picks a version and removes it`() {
        start()
        openMods()
        tap(trailMap.name)
        tapButton(R.string.ui_mod_update)
        assertThat(services.mods.added).containsExactly(trailMap.name)
        tap(R.string.ui_cancel)

        scrollTo("2.5.0-beta.2")
        tapIcon(text(R.string.ui_mod_add, "${trailMap.name} 2.5.0-beta.2"))
        assertThat(services.mods.added).containsExactly(trailMap.name, "${trailMap.name} 2.5.0-beta.2")
        services.mods.cancel(modded, trailMap.id)

        tapButton(R.string.ui_remove)
        assertDialog(text(R.string.ui_remove_named, trailMap.name))
        tapInDialog(R.string.ui_remove)
        assertThat(installed.map { it.name }).doesNotContain(trailMap.name)
        tapButton(R.string.ui_add)
        assertThat(services.mods.added).hasSize(3)
        tapIcon(text(R.string.ui_mod_open_website, "Modrinth"))
        assertThat(screens.opened).containsExactly(trailMap.website)
    }

    @Test
    fun `an installed mod can be removed without a connection`() {
        services.modCatalog.problems[ModSite.Modrinth] = ModSiteProblem.NoConnection
        start()
        openMods()
        tap(R.string.ui_mods_installed)
        tap(trailMap.name)
        assertThat(compose.onAllNodesWithText(trailMap.name).fetchSemanticsNodes()).isNotEmpty()
        tapButton(R.string.ui_remove)
        tapInDialog(R.string.ui_remove)
        assertThat(installed.map { it.name }).doesNotContain(trailMap.name)
    }

    @Test
    fun `back leads to the list, or out of it when both were visible`() {
        start()
        openMods()
        tap(trailMap.name)
        if (isNextToAnother) {
            tap(farFields.summary)
        } else {
            back()
            assertShown(farFields.name)
        }
        back()
        compose.waitForIdle()
        assertShown(text(R.string.ui_mods_text))
    }

    // The mods that are there

    @Test
    fun `switches mods on and off, and removes files`() {
        start()
        openMods()
        tap(R.string.ui_mods_installed)
        val lantern = compose.onNode(isToggleable() and hasContentDescription("Lantern Light"))
        lantern.assertIsOff().performClick()
        lantern.assertIsOn()
        assertThat(installed.first { it.name == "Lantern Light" }.enabled).isTrue()

        assertShown(text(R.string.ui_mod_made_for, "Forge"))
        tap("Big Backpacks")
        tapInDialog(R.string.ui_remove)
        assertGone("Big Backpacks")
        search("stone")
        assertGone("Lantern Light")
        assertShown("Stone Core")
        search("nonsense")
        assertShown(text(R.string.ui_mods_none_match))
    }

    @Test
    fun `adds files from the device`() {
        start()
        openMods()
        tap(R.string.ui_mods_installed)
        tapIcon(text(R.string.ui_mods_add_files))
        val files = listOf("content://files/a.jar", "content://files/b.jar").map(Uri::parse)
        val activity = shadowOf(compose.activity)
        val request = activity.nextStartedActivityForResult
        assertThat(request.intent.action).isEqualTo(Intent.ACTION_OPEN_DOCUMENT)
        compose.runOnUiThread {
            val answer = Intent().apply {
                clipData = ClipData.newRawUri(null, files[0]).apply { addItem(ClipData.Item(files[1])) }
            }
            activity.receiveResult(request.intent, Activity.RESULT_OK, answer)
        }
        compose.waitForIdle()
        assertThat(services.mods.files).isEqualTo(files)
        services.mods.results.tryEmit(ModResult.FilesAdded(listOf("Trail Map"), refused = listOf("b.jar")))
        compose.waitForIdle()
        assertShown("${text(R.string.ui_mod_files_added, "Trail Map")}\n${text(R.string.ui_mod_files_refused, "b.jar")}")
    }

    @Test
    fun `says when the device has no app for picking files`() {
        start()
        openMods()
        tap(R.string.ui_mods_installed)
        shadowOf(compose.activity.application).checkActivities(true)
        tapIcon(text(R.string.ui_mods_add_files))
        compose.waitForIdle()
        assertShown(text(R.string.ui_no_file_picker))
    }

    // What has to happen first

    @Test
    fun `mods need the full game`() {
        services.accounts.state.value = AccountsState(true, listOf(SampleData.offline), SampleData.offline.id)
        start()
        openMods()
        assertShown(text(R.string.ui_mods_need_game))
        tapIcon(text(R.string.ui_mod_add, farFields.name))
        assertDialog(text(R.string.ui_unlock_game_text))
        assertThat(services.mods.added).isEmpty()
    }

    @Test
    fun `mods need a mod loader`() {
        start()
        openMods(SampleData.latest)
        assertThat(services.modCatalog.searches.first()).isEqualTo("Modrinth '' Fabric 1.21.4 from 0")
        tapIcon(text(R.string.ui_mod_add, trailMap.name))
        assertThat(services.mods.added).isEmpty()
        tapInDialog(R.string.ui_mods_new_installation, "Fabric")
        compose.onNode(hasText("Fabric") and isSelectable()).assertIsSelected()
        scrollTo(text(R.string.ui_install))
        tap(R.string.ui_install)
        assertThat(services.loaders.requests.single().gameVersion).isEqualTo("1.21.4")

        services.loaders.state.value = InstallState.Done(modded.id)
        compose.waitForIdle()
        tapButton(R.string.ui_mods)
        assertThat(services.modCatalog.searches.last()).startsWith("Modrinth '' ${modded.modTarget?.title}")
        compose.onNodeWithText(text(R.string.ui_mods_no_loader_text, "Fabric")).assertDoesNotExist()
    }

    @Test
    fun `without a list of versions, the latest one is unknown`() {
        services.versions.state.value = VersionCatalogState(status = VersionCatalogState.Status.Unavailable)
        start()
        openMods(SampleData.latest)
        assertShown(text(R.string.ui_site_no_connection_title, "Modrinth"))
        assertThat(services.modCatalog.searches).isEmpty()
    }

    // How it ended

    @Test
    fun `leads to the website when the author wants that`() {
        start()
        val page = "https://example.com/trail-map/files/1"
        services.mods.results.tryEmit(ModResult.Failed(trailMap.name, ModProblem.OnlyOnWebsite("Tin API", page)))
        compose.waitForIdle()
        assertShown(text(R.string.ui_mod_only_on_website, "Tin API"))
        tapButton(R.string.ui_website)
        assertThat(screens.opened).containsExactly(page)
    }

    @Test
    fun `says why a mod wasn't added`() {
        start()
        val target = checkNotNull(modded.modTarget)
        val problems = mapOf(
            ModProblem.Site(ModSite.Modrinth, ModSiteProblem.NoConnection) to text(R.string.ui_mod_failed_connection, "Trail Map"),
            ModProblem.Site(ModSite.Modrinth, ModSiteProblem.Unavailable) to
                text(R.string.ui_mod_failed_site, "Trail Map", "Modrinth"),
            ModProblem.NoVersion("Trail Map", target) to text(R.string.ui_mod_no_version, "Trail Map", "Fabric 1.21.4"),
            ModProblem.NoVersion("Tin API", target) to
                text(R.string.ui_mod_need_has_no_version, "Trail Map", "Tin API", "Fabric 1.21.4"),
            ModProblem.Damaged to text(R.string.ui_mod_damaged, "Trail Map"),
            ModProblem.NotSaved("No space left") to text(R.string.ui_mod_not_saved, "Trail Map", "No space left"),
        )
        for ((problem, message) in problems) {
            services.mods.results.tryEmit(ModResult.Failed("Trail Map", problem))
            compose.waitForIdle()
            assertShown(message)
            compose.onNodeWithContentDescription("Dismiss", substring = true).performClick()
            compose.waitForIdle()
        }
    }

    @Test
    fun `opens the same mod after Android closed the launcher`() {
        val restoration = StateRestorationTester(compose)
        restoration.setContent { Launcher() }
        openMods()
        tap(R.string.ui_mods_installed)
        tap(trailMap.name)
        restoration.emulateSavedInstanceStateRestore()
        scrollTo("2.4.1")
        back()
        compose.waitForIdle()
        if (isNextToAnother) return // Back left the list and the mod together
        compose.onNode(hasText(text(R.string.ui_mods_installed)) and isToggleable()).assertIsOn()
    }
}
