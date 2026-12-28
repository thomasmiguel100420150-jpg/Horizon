package app.horizon.launcher.engine.amethyst

import android.app.Activity
import android.content.Context
import android.util.Log
import app.horizon.launcher.engine.GameLauncher
import app.horizon.launcher.engine.LaunchProblem
import app.horizon.launcher.engine.LaunchState
import app.horizon.launcher.engine.ModLoader
import app.horizon.launcher.engine.TaskKind
import app.horizon.launcher.engine.VersionIds
import java.io.File
import java.io.IOException
import java.text.ParseException
import java.util.Calendar
import java.util.concurrent.CancellationException
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.CoroutineStart
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.Job
import kotlinx.coroutines.currentCoroutineContext
import kotlinx.coroutines.ensureActive
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.launch
import kotlinx.coroutines.withTimeoutOrNull
import net.kdt.pojavlaunch.JMinecraftVersionList
import net.kdt.pojavlaunch.PojavProfile
import net.kdt.pojavlaunch.Tools
import net.kdt.pojavlaunch.extra.ExtraConstants
import net.kdt.pojavlaunch.extra.ExtraCore
import net.kdt.pojavlaunch.lifecycle.ContextAwareDoneListener
import net.kdt.pojavlaunch.lifecycle.ContextExecutor
import net.kdt.pojavlaunch.lifecycle.ContextExecutorTask
import net.kdt.pojavlaunch.modloaders.LWJGL3ifyUtils
import net.kdt.pojavlaunch.prefs.LauncherPreferences
import net.kdt.pojavlaunch.progresskeeper.ProgressKeeper
import net.kdt.pojavlaunch.tasks.AsyncMinecraftDownloader
import net.kdt.pojavlaunch.tasks.MinecraftDownloader
import net.kdt.pojavlaunch.utils.DateUtils
import net.kdt.pojavlaunch.value.launcherprofiles.LauncherProfiles
import net.kdt.pojavlaunch.value.launcherprofiles.MinecraftProfile

internal class EngineGameLauncher(
    private val scope: CoroutineScope,
    private val launchState: MutableStateFlow<LaunchState>,
    private val tasks: EngineTasks,
    private val accounts: EngineAccounts,
    private val installations: EngineInstallations,
) : GameLauncher {
    override val state: StateFlow<LaunchState> = launchState.asStateFlow()

    private val lock = Any()

    /** Checks everything before the download. Guarded by [lock]. */
    private var preparation: Job? = null

    /** The download, once it runs. Guarded by [lock]. */
    private var downloader: MinecraftDownloader? = null

    override fun launch(activity: Activity, installationId: String) = launch(activity, installationId, removeSodium = false)

    override fun removeSodiumAndLaunch(activity: Activity, installationId: String) =
        launch(activity, installationId, removeSodium = true)

    private fun launch(activity: Activity, installationId: String, removeSodium: Boolean) {
        if (launchState.value is LaunchState.Preparing || launchState.value is LaunchState.Starting) return
        launchState.value = LaunchState.Preparing(installationId)
        val job = scope.launch(Dispatchers.IO, CoroutineStart.LAZY) {
            val problem = try {
                start(activity, installationId, removeSodium)
            } catch (e: CancellationException) {
                launchState.value = LaunchState.Idle
                throw e
            } catch (e: IOException) {
                Log.e(TAG, "Failed to prepare the game", e)
                LaunchProblem.DownloadFailed(e.localizedMessage ?: e.toString())
            } catch (e: RuntimeException) {
                // Many engine methods wrap their errors in a RuntimeException.
                Log.e(TAG, "Failed to prepare the game", e)
                LaunchProblem.DownloadFailed(e.localizedMessage ?: e.toString())
            }
            if (problem != null) launchState.value = LaunchState.Stopped(installationId, problem)
        }
        synchronized(lock) { preparation = job }
        job.start()
    }

    /** Follows the same steps as the engine's own play button. Returns null once the download runs. */
    private suspend fun start(activity: Activity, installationId: String, removeSodium: Boolean): LaunchProblem? {
        val account = PojavProfile.getCurrentProfileContent(activity, null) ?: return LaunchProblem.NoAccount
        if (installations.state.value.installations.none { it.id == installationId }) return LaunchProblem.NoInstallation

        tasks.awaitUnpacked()
        accounts.ensureFreshSession()
        // These only take a moment, right after the launcher was opened.
        withTimeoutOrNull(SHORT_TASKS_TIMEOUT_MS) { tasks.await(TaskKind.DownloadVersionList, TaskKind.SignIn) }
        if (ProgressKeeper.hasOngoingTasks()) return LaunchProblem.Busy

        // From here on, the engine works with "the current profile".
        installations.selectNow(installationId)
        val profile = LauncherProfiles.getCurrentProfile()
        val playsDemo = account.playsDemo()
        Tools.switchDemo(playsDemo)
        // Settings that phones can handle, for a folder that is still empty.
        Tools.copyAssetFile(activity, "options.txt", Tools.getGameDirPath(profile).path, false)

        if (Tools.hasMods("sodium") && !LauncherPreferences.DEFAULT_PREF.getBoolean("sodium_override", false)) {
            if (!removeSodium) return LaunchProblem.SodiumFound
            Tools.deleteSodiumMods()
        }
        prepareLwjgl3ify(profile, activity)?.let { return it }

        val versionId: String? = AsyncMinecraftDownloader.normalizeVersionId(profile.lastVersionId)
        if (versionId == null || versionId == VersionIds.LATEST_RELEASE || versionId == VersionIds.LATEST_SNAPSHOT) {
            return LaunchProblem.VersionListMissing
        }
        val listed = AsyncMinecraftDownloader.getListedVersion(versionId)
        if (playsDemo && !supportsDemo(listed)) {
            // Without the list there is no telling, unless it's a version with a mod loader.
            val isUnknown = ExtraCore.getValue(ExtraConstants.RELEASE_TABLE) == null &&
                VersionIds.describe(versionId).loader == ModLoader.Vanilla
            return if (isUnknown) LaunchProblem.VersionListMissing else LaunchProblem.DemoVersion
        }
        if (!Tools.isOnline(activity)) {
            // Nothing can be downloaded, so everything must be here already.
            missingVersion(versionId)?.let { return LaunchProblem.NotInstalled(it) }
        }

        val download = MinecraftDownloader()
        val context = currentCoroutineContext()
        synchronized(lock) {
            context.ensureActive()
            downloader = download
        }
        installations.markPlayed(installationId)
        download.start(activity, listed, versionId, Listener(activity, versionId, installationId))
        return null
    }

    /** lwjgl3ify runs Minecraft 1.7.10 on a modern Java, and needs its own version file for that. */
    private fun prepareLwjgl3ify(profile: MinecraftProfile, context: Context): LaunchProblem? {
        val jars = Tools.getMods("lwjgl3ify-3")
        if (jars.isEmpty()) return null
        if (jars.size > 1) return LaunchProblem.DuplicateMod("lwjgl3ify")
        val jar = jars.single()
        if (!profile.lastVersionId.contains("lwjgl3ify", ignoreCase = true)) {
            profile.lastVersionId = LWJGL3ifyUtils.installJson(jar).id
            LauncherProfiles.write()
        }
        val versionId = LWJGL3ifyUtils.getProfileID(jar)
        val clientJar = File(LWJGL3ifyUtils.getJsonPath(versionId).removeSuffix(".json") + ".jar")
        return if (!clientJar.exists() && !Tools.isOnline(context)) LaunchProblem.NotInstalled(versionId) else null
    }

    /** Mojang only made a demo for plain versions from 1.3 on. */
    private fun supportsDemo(version: JMinecraftVersionList.Version?): Boolean = try {
        val released = DateUtils.parseReleaseDate(version?.releaseTime)
        released != null && !DateUtils.dateBefore(released, 2012, Calendar.JULY, 22)
    } catch (_: ParseException) {
        false
    }

    /** Returns the version whose files are missing: this one, or the Minecraft version it builds on. */
    private fun missingVersion(versionId: String): String? {
        val version = readVersion(versionId) ?: return versionId
        val parent = version.inheritsFrom?.ifEmpty { null } ?: return null
        return if (readVersion(parent) == null) parent else null
    }

    private fun readVersion(versionId: String): JMinecraftVersionList.Version? {
        val file = File(Tools.DIR_HOME_VERSION, "$versionId/$versionId.json")
        if (file.length() == 0L) return null
        return try {
            Tools.GLOBAL_GSON.fromJson(Tools.read(file), JMinecraftVersionList.Version::class.java)
        } catch (e: RuntimeException) {
            Log.w(TAG, "Damaged version file $file", e)
            null
        }
    }

    override fun cancel() {
        val preparing = launchState.value as? LaunchState.Preparing ?: return
        // The download can end at this very moment, and then the game is already starting.
        if (!launchState.compareAndSet(preparing, preparing.copy(cancelling = true))) return
        synchronized(lock) { downloader?.cancel() ?: preparation?.cancel() }
    }

    override fun dismissProblem() {
        val stopped = launchState.value
        if (stopped is LaunchState.Stopped) launchState.compareAndSet(stopped, LaunchState.Idle)
    }

    /** The engine's own listener, which starts the game, plus what the launcher needs to know. */
    private inner class Listener(
        context: Context,
        versionId: String,
        private val installationId: String,
    ) : ContextAwareDoneListener(context, versionId) {
        override fun onDownloadDone() {
            synchronized(lock) { downloader = null }
            launchState.value = LaunchState.Starting(installationId)
            super.onDownloadDone()
        }

        override fun onDownloadFailed(throwable: Throwable) {
            synchronized(lock) { downloader = null }
            if (throwable is CancellationException) {
                finish(LaunchState.Idle)
                return
            }
            Log.e(TAG, "Failed to download the game", throwable)
            ContextExecutor.execute(object : ContextExecutorTask {
                override fun executeWithActivity(activity: Activity) {
                    val details = throwable.localizedMessage ?: throwable.toString()
                    finish(LaunchState.Stopped(installationId, LaunchProblem.DownloadFailed(details)))
                }

                override fun executeWithApplication(context: Context) {
                    // The launcher is in the background, so the engine shows a notification instead.
                    notifyFailure(throwable)
                    finish(LaunchState.Idle)
                }
            })
        }

        private fun notifyFailure(throwable: Throwable) = super.onDownloadFailed(throwable)

        private fun finish(state: LaunchState) {
            launchState.value = state
            // The engine may have picked another Java version for the profile before it stopped.
            installations.refresh()
        }

        override fun executeWithApplication(context: Context) {
            // The same as above: a notification starts the game.
            super.executeWithApplication(context)
            launchState.value = LaunchState.Idle
        }
    }

    private companion object {
        const val TAG = "EngineGameLauncher"
        const val SHORT_TASKS_TIMEOUT_MS = 20_000L
    }
}
