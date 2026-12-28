package app.horizon.launcher.engine.amethyst

import android.content.Context
import android.net.Uri
import android.util.Log
import androidx.core.content.edit
import app.horizon.launcher.engine.AvailableJava
import app.horizon.launcher.engine.JavaRuntime
import app.horizon.launcher.engine.RuntimeProblem
import app.horizon.launcher.engine.RuntimeRepository
import app.horizon.launcher.engine.RuntimesState
import app.horizon.launcher.engine.TaskKind
import app.horizon.launcher.engine.TaskMonitor
import java.io.IOException
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.flow.distinctUntilChanged
import kotlinx.coroutines.flow.drop
import kotlinx.coroutines.flow.filter
import kotlinx.coroutines.flow.map
import kotlinx.coroutines.flow.update
import kotlinx.coroutines.launch
import net.kdt.pojavlaunch.NewJREUtil.InternalRuntime
import net.kdt.pojavlaunch.Tools
import net.kdt.pojavlaunch.multirt.MultiRTUtils
import net.kdt.pojavlaunch.prefs.LauncherPreferences
import net.kdt.pojavlaunch.progresskeeper.ProgressKeeper

internal class EngineRuntimes(
    private val context: Context,
    private val scope: CoroutineScope,
    private val tasks: TaskMonitor,
) : RuntimeRepository {
    private val _state = MutableStateFlow(RuntimesState())
    override val state: StateFlow<RuntimesState> = _state.asStateFlow()

    init {
        // The engine also installs some by itself: Java 8 at the first start, others when a game needs them.
        scope.launch(Dispatchers.IO) {
            tasks.tasks.map { isUnpacking() }.distinctUntilChanged().drop(1).filter { unpacking -> !unpacking }.collect { publish() }
        }
    }

    override fun refresh() {
        scope.launch(Dispatchers.IO) { publish() }
    }

    override fun setDefault(name: String) {
        scope.launch(Dispatchers.IO) {
            storeDefault(name)
            publish()
        }
    }

    override fun remove(name: String) = whenFree {
        MultiRTUtils.removeRuntimeNamed(name)
        if (LauncherPreferences.PREF_DEFAULT_RUNTIME == name) {
            storeDefault(MultiRTUtils.getInstalledRuntimes().filter { it.versionString != null }.maxByOrNull { it.javaVersion }?.name)
        }
    }

    override fun add(major: Int) = whenFree {
        // This also unpacks the ones that come with the app.
        MultiRTUtils.getRuntimesToDownload().firstOrNull { it.majorVersion == major }?.downloadRuntime(context)
    }

    override fun install(archive: Uri) = whenFree {
        val name = Tools.getFileName(context, archive).removeSuffix(".xz").removeSuffix(".tar")
        val stream = context.contentResolver.openInputStream(archive) ?: throw IOException("The file can't be opened")
        MultiRTUtils.installRuntimeNamed(Tools.NATIVE_LIB_DIR, stream, name)
        MultiRTUtils.postPrepare(name)
        if (MultiRTUtils.forceReread(name).versionString == null) {
            MultiRTUtils.removeRuntimeNamed(name)
            throw IOException("This file doesn't have a Java runtime")
        }
    }

    override fun acknowledgeProblem() = _state.update { it.copy(problem = null) }

    private fun whenFree(work: suspend () -> Unit) {
        if (ProgressKeeper.hasOngoingTasks()) {
            _state.update { it.copy(problem = RuntimeProblem.Busy) }
            return
        }
        scope.launch(Dispatchers.IO) {
            try {
                work()
            } catch (e: Exception) {
                // The engine reports these as plain RuntimeExceptions, with a message for the player.
                Log.e(TAG, "Failed to change the Java runtimes", e)
                _state.update { it.copy(problem = RuntimeProblem.Failed(e.localizedMessage)) }
            }
            publish()
        }
    }

    private fun publish() {
        val unpacking = isUnpacking()
        val installed = MultiRTUtils.getInstalledRuntimes()
            .map { JavaRuntime(name = it.name, version = it.versionString, major = it.javaVersion) }
            .filter { it.usable || !unpacking }
            .sortedWith(compareBy({ it.major }, { it.name }))
        if (installed.isNotEmpty() && installed.none { it.name == LauncherPreferences.PREF_DEFAULT_RUNTIME }) {
            storeDefault(installed.last().name)
        }
        _state.update {
            it.copy(
                loaded = true,
                installed = installed,
                available = MultiRTUtils.getRuntimesToDownload()
                    .map { runtime -> AvailableJava(runtime.majorVersion, comesWithApp(runtime.majorVersion)) },
                defaultName = LauncherPreferences.PREF_DEFAULT_RUNTIME?.ifEmpty { null },
            )
        }
    }

    private fun isUnpacking() = tasks.tasks.value.any { it.kind == TaskKind.UnpackRuntime }

    private fun comesWithApp(major: Int): Boolean =
        InternalRuntime.entries.any { it.majorVersion == major && it.getIncludedVersion(context.assets) != null }

    private fun storeDefault(name: String?) {
        LauncherPreferences.PREF_DEFAULT_RUNTIME = name.orEmpty()
        LauncherPreferences.DEFAULT_PREF.edit { if (name == null) remove(KEY) else putString(KEY, name) }
    }

    private companion object {
        const val TAG = "EngineRuntimes"
        const val KEY = "defaultRuntime"
    }
}
