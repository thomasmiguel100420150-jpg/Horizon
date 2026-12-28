package app.horizon.launcher.engine.amethyst

import android.app.Activity
import android.app.Application
import android.content.Context
import android.net.ConnectivityManager
import androidx.preference.PreferenceManager
import androidx.test.ext.junit.runners.AndroidJUnit4
import app.horizon.launcher.engine.LaunchProblem
import app.horizon.launcher.engine.LaunchState
import app.horizon.launcher.engine.VersionIds
import com.google.common.truth.Truth.assertThat
import java.io.File
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.ExperimentalCoroutinesApi
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.cancel
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.first
import kotlinx.coroutines.runBlocking
import kotlinx.coroutines.withTimeout
import net.kdt.pojavlaunch.JMinecraftVersionList
import net.kdt.pojavlaunch.Tools
import net.kdt.pojavlaunch.extra.ExtraConstants
import net.kdt.pojavlaunch.extra.ExtraCore
import net.kdt.pojavlaunch.prefs.LauncherPreferences
import org.junit.After
import org.junit.Before
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.Robolectric
import org.robolectric.RuntimeEnvironment
import org.robolectric.Shadows.shadowOf
import org.robolectric.annotation.Config
import org.robolectric.annotation.GraphicsMode

/** What the launcher checks before it downloads a game. This device has no connection. */
@OptIn(ExperimentalCoroutinesApi::class)
@RunWith(AndroidJUnit4::class)
@GraphicsMode(GraphicsMode.Mode.NATIVE)
@Config(application = Application::class, sdk = [35])
class EngineGameLauncherTest {
    private val context: Context = RuntimeEnvironment.getApplication()
    private val activity by lazy { Robolectric.buildActivity(Activity::class.java).get() }
    private val scope = CoroutineScope(SupervisorJob() + Dispatchers.Default)
    private val files = Dispatchers.IO.limitedParallelism(1)
    private val state = MutableStateFlow<LaunchState>(LaunchState.Idle)
    private val accounts by lazy { EngineAccounts(context, scope, files) {} }
    private val installations by lazy { EngineInstallations(scope, files) { false } }
    private val launcher by lazy { EngineGameLauncher(scope, state, EngineTasks(), accounts, installations) }

    @Before
    fun setUp() {
        Tools.initStorageConstants(context)
        LauncherPreferences.DEFAULT_PREF = PreferenceManager.getDefaultSharedPreferences(context)
        shadowOf(context.getSystemService(ConnectivityManager::class.java)).setActiveNetworkInfo(null)
        ExtraCore.removeValue(ExtraConstants.RELEASE_TABLE)
    }

    @After
    fun tearDown() {
        ExtraCore.removeValue(ExtraConstants.RELEASE_TABLE)
        scope.cancel()
    }

    private fun play(versionId: String, ownFolder: Boolean = false): LaunchProblem = runBlocking {
        withTimeout(10_000) {
            state.value = LaunchState.Idle
            val installation = installations.add("Test", versionId, ownFolder)
            launcher.launch(activity, installation)
            (state.first { it is LaunchState.Stopped } as LaunchState.Stopped).problem
        }
    }

    private fun addOfflineAccount() {
        accounts.addOffline("Birch_7")
        runBlocking { withTimeout(10_000) { accounts.state.first { it.playsDemo } } }
    }

    private fun listVersions(vararg versions: Pair<String, String>) {
        val list = JMinecraftVersionList()
        list.latest = mapOf("release" to versions.first().first)
        list.versions = versions.map { (name, date) ->
            JMinecraftVersionList.Version().apply { id = name; type = "release"; releaseTime = "${date}T10:00:00+00:00" }
        }.toTypedArray()
        ExtraCore.setValue(ExtraConstants.RELEASE_TABLE, list)
    }

    @Test
    fun `there is nothing to play without an account`() {
        assertThat(play("1.21.4")).isEqualTo(LaunchProblem.NoAccount)
    }

    @Test
    fun `the demo has plain versions from 1_3_1 on`() {
        addOfflineAccount()
        listVersions("1.21.4" to "2024-12-03", "1.3.1" to "2012-07-31", "1.2.5" to "2012-03-29")
        assertThat(play("1.2.5")).isEqualTo(LaunchProblem.DemoVersion)
        assertThat(play("fabric-loader-0.16.10-1.21.4")).isEqualTo(LaunchProblem.DemoVersion)

        // These would be downloaded now.
        assertThat(play("1.3.1")).isEqualTo(LaunchProblem.NotInstalled("1.3.1"))
        assertThat(play(VersionIds.LATEST_RELEASE)).isEqualTo(LaunchProblem.NotInstalled("1.21.4"))
    }

    @Test
    fun `every game starts with settings that phones can handle`() {
        addOfflineAccount()
        listVersions("1.21.4" to "2024-12-03")
        play("1.21.4")
        assertThat(File(Tools.DIR_GAME_NEW, "options.txt").readLines()).contains("renderDistance:2")
        play("1.21.4", ownFolder = true)
        assertThat(File(Tools.DIR_GAME_HOME, "custom_instances/Test/options.txt").readLines()).contains("renderDistance:2")
    }

    @Test
    fun `keeps the settings of the player`() {
        addOfflineAccount()
        val settings = File(Tools.DIR_DATA, "demo/.minecraft/options.txt").apply { parentFile!!.mkdirs(); writeText("renderDistance:9") }
        play("1.21.4")
        assertThat(settings.readText()).isEqualTo("renderDistance:9")
    }

    @Test
    fun `says when the version list is missing`() {
        addOfflineAccount()
        assertThat(play(VersionIds.LATEST_RELEASE)).isEqualTo(LaunchProblem.VersionListMissing)
        assertThat(play("1.21.4")).isEqualTo(LaunchProblem.VersionListMissing)
        assertThat(play("1.20.1-forge-47.2.0")).isEqualTo(LaunchProblem.DemoVersion)
    }
}
