package app.horizon.launcher.engine.rust

import android.app.Activity
import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.content.IntentFilter
import android.content.pm.PackageInfo
import android.content.pm.PackageManager
import android.os.Build
import android.os.SystemClock
import android.util.Log
import androidx.core.content.ContextCompat
import androidx.core.content.edit
import androidx.core.content.pm.PackageInfoCompat
import app.horizon.launcher.engine.ModSiteException
import app.horizon.launcher.engine.ModSiteProblem
import app.horizon.launcher.engine.RustApp
import app.horizon.launcher.engine.RustEdition
import app.horizon.launcher.engine.RustProblem
import app.horizon.launcher.engine.RustRelease
import app.horizon.launcher.engine.RustState
import app.horizon.launcher.engine.RustStep
import app.horizon.launcher.engine.TaskKind
import app.horizon.launcher.engine.mods.digest
import app.horizon.launcher.engine.mods.download
import java.io.File
import java.io.IOException
import java.util.concurrent.TimeUnit
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.Job
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.flow.update
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext
import net.kdt.pojavlaunch.R
import net.kdt.pojavlaunch.Tools
import net.kdt.pojavlaunch.lifecycle.ContextExecutor
import net.kdt.pojavlaunch.lifecycle.ContextExecutorTask
import net.kdt.pojavlaunch.progresskeeper.ProgressKeeper
import okhttp3.OkHttpClient

/**
 * Installs Starling. The first time, the player has to allow the launcher to install apps, and Android closes the
 * launcher when they do. So the launcher keeps the file and a note about it, and only believes Android itself about
 * what is installed.
 */
internal class Starling(
    private val context: Context,
    /** Runs on the main thread. */
    private val scope: CoroutineScope,
    private val http: OkHttpClient,
    private val releases: StarlingReleases = StarlingReleases(http),
    private val ownsGame: () -> Boolean,
) : RustEdition {
    private val packages = context.packageManager
    private val installer = AppInstaller(context)
    private val folder = File(context.cacheDir, "starling")

    /** What the launcher has downloaded last: the app's name in Android, its [mark], and the release. */
    private val note = context.getSharedPreferences("starling", Context.MODE_PRIVATE)

    private val _state = MutableStateFlow(RustState())
    override val state: StateFlow<RustState> = _state.asStateFlow()

    private var job: Job? = null
    private var newest: StarlingRelease? = null
    private var lookedAt = 0L

    /** Android's question, when it came while the player was in another app. */
    private var waitingQuestion: Intent? = null

    /** Everything else waits for this. */
    private val firstRead = scope.launch {
        readInstalled()
        // Android has gone on with it after it had closed the launcher.
        if (_state.value.installed?.release != null) withContext(Dispatchers.IO) { folder.deleteRecursively() }
    }

    init {
        val changes = IntentFilter().apply {
            addAction(Intent.ACTION_PACKAGE_ADDED)
            addAction(Intent.ACTION_PACKAGE_REMOVED)
            addDataScheme("package")
        }
        val receiver = object : BroadcastReceiver() {
            override fun onReceive(context: Context, intent: Intent) {
                scope.launch { readInstalled() }
            }
        }
        ContextCompat.registerReceiver(context, receiver, changes, ContextCompat.RECEIVER_NOT_EXPORTED)
    }

    override fun refresh() {
        val isRecent = newest != null && SystemClock.elapsedRealtime() - lookedAt < LOOK_AGAIN_AFTER_MS
        if (!isRecent) start { look() }
    }

    override fun install() {
        if (!ownsGame()) return
        start {
            val release = newest ?: look()
            val apk = download(release.file)
            val app = withContext(Dispatchers.IO) { packages.getPackageArchiveInfo(apk.path, 0) }
                ?: throw StoppedException(RustProblem.Damaged)
            withContext(Dispatchers.IO) {
                note.edit(commit = true) {
                    putString(NAME, app.packageName)
                    putString(MARK, app.mark(apk))
                    putString(RELEASE, release.version)
                }
            }
            // It can be here already, when the player has installed it without the launcher.
            readInstalled()
            if (_state.value.installed?.release != release.version) {
                _state.update { it.copy(step = RustStep.Installing) }
                when (val result = installer.install(apk, app.packageName, ::ask)) {
                    AppInstaller.Result.Installed -> readInstalled()
                    AppInstaller.Result.Declined -> return@start
                    is AppInstaller.Result.Failed -> throw StoppedException(RustProblem.NotInstalled(result.details))
                }
            }
            withContext(Dispatchers.IO) { folder.deleteRecursively() }
        }
    }

    override fun cancel() {
        waitingQuestion = null
        job?.cancel()
    }

    override fun open() {
        val screen = note.getString(NAME, null)?.let(packages::getLaunchIntentForPackage)
        if (screen != null) context.startActivity(screen)
    }

    override fun resume(activity: Activity) {
        waitingQuestion?.let(activity::startActivity)
        waitingQuestion = null
    }

    /** Does one thing at a time. */
    private fun start(work: suspend () -> Unit) {
        if (job?.isCompleted == false) return
        job = scope.launch {
            var problem: RustProblem? = null
            try {
                _state.update { it.copy(problem = null) }
                firstRead.join()
                work()
            } catch (e: StoppedException) {
                problem = e.problem
            } catch (e: ModSiteException) {
                Log.w(TAG, "The website doesn't help", e)
                problem = if (e.problem == ModSiteProblem.NoConnection) RustProblem.NoConnection else RustProblem.Unavailable
            } catch (e: IOException) {
                Log.w(TAG, "Failed to save the app", e)
                problem = RustProblem.NotInstalled(e.localizedMessage)
            } finally {
                _state.update { it.copy(step = RustStep.Idle, problem = problem) }
            }
        }
    }

    private suspend fun look(): StarlingRelease {
        _state.update { it.copy(step = RustStep.Looking) }
        val canRun = Build.VERSION.SDK_INT >= Build.VERSION_CODES.O && Tools.checkVulkanSupport(packages)
        val release = if (canRun) releases.newest(Build.SUPPORTED_ABIS.toList()) else null
        if (release == null) throw StoppedException(RustProblem.NotForThisDevice)
        newest = release
        lookedAt = SystemClock.elapsedRealtime()
        _state.update { it.copy(newest = RustRelease(release.version, release.file.size, release.publishedAt)) }
        return release
    }

    private suspend fun download(file: StarlingRelease.ApkFile): File {
        val apk = File(folder, "starling.apk")
        if (withContext(Dispatchers.IO) { file.isIn(apk) }) return apk
        val part = File(folder, "starling.part")
        withContext(Dispatchers.IO) {
            folder.deleteRecursively()
            folder.mkdirs()
        }
        try {
            var done = 0L
            var percent = 0
            report(percent)
            val sha256 = http.download(file.url, part, "SHA-256") { bytes ->
                done += bytes
                val before = percent
                if (file.size > 0) percent = (done * 100 / file.size).toInt().coerceAtMost(100)
                if (percent != before) report(percent)
            }
            val isComplete = if (file.sha256 == null) part.length() == file.size else sha256.equals(file.sha256, ignoreCase = true)
            if (!isComplete || !part.renameTo(apk)) throw StoppedException(RustProblem.Damaged)
            return apk
        } finally {
            ProgressKeeper.submitProgress(TaskKind.InstallRust.record, -1, -1)
            part.delete()
        }
    }

    /** The engine shows this to the player outside of the launcher too, and Android keeps the launcher running for it. */
    private fun report(percent: Int) {
        _state.update { it.copy(step = RustStep.Downloading(percent / 100f)) }
        ProgressKeeper.submitProgress(TaskKind.InstallRust.record, percent, R.string.ui_mod_adding, RustEdition.APP)
    }

    /** Whether an earlier try has left this file. */
    private fun StarlingRelease.ApkFile.isIn(apk: File): Boolean =
        sha256 != null && apk.length() == size && apk.digest("SHA-256").equals(sha256, ignoreCase = true)

    private fun ask(question: Intent) = ContextExecutor.execute(object : ContextExecutorTask {
        override fun executeWithActivity(activity: Activity) = activity.startActivity(question)

        override fun executeWithApplication(context: Context) {
            // Android doesn't let an app in the background open a screen.
            waitingQuestion = question
        }
    })

    private suspend fun readInstalled() {
        val installed = withContext(Dispatchers.IO) { installed() }
        val isAllowed = Build.VERSION.SDK_INT < Build.VERSION_CODES.O || packages.canRequestPackageInstalls()
        _state.update { it.copy(installed = installed, asksForPermission = !isAllowed) }
    }

    private fun installed(): RustApp? {
        val app = note.getString(NAME, null)?.let(::installedApp) ?: return null
        val isNoted = app.applicationInfo?.sourceDir?.let { app.mark(File(it)) } == note.getString(MARK, null)
        return RustApp(app.versionName.orEmpty(), note.getString(RELEASE, null).takeIf { isNoted })
    }

    /** Tells releases apart, also when a project forgets to give a new one its own version. */
    private fun PackageInfo.mark(apk: File) = "$versionName ${PackageInfoCompat.getLongVersionCode(this)} ${apk.length()}"

    private fun installedApp(name: String): PackageInfo? = try {
        packages.getPackageInfo(name, 0)
    } catch (_: PackageManager.NameNotFoundException) {
        null
    }

    private class StoppedException(val problem: RustProblem) : IOException(problem.toString())

    private companion object {
        const val TAG = "Starling"
        const val NAME = "name"
        const val MARK = "mark"
        const val RELEASE = "release"
        val LOOK_AGAIN_AFTER_MS = TimeUnit.HOURS.toMillis(1)
    }
}
