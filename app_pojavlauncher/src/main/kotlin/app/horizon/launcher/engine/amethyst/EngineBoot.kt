package app.horizon.launcher.engine.amethyst

import android.Manifest
import android.content.Context
import android.content.pm.PackageManager
import android.os.Build
import androidx.core.content.ContextCompat
import app.horizon.launcher.engine.Boot
import app.horizon.launcher.engine.BootState
import app.horizon.launcher.engine.TaskKind
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.Job
import kotlinx.coroutines.delay
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext
import net.kdt.pojavlaunch.Tools
import net.kdt.pojavlaunch.modloaders.modpacks.imagecache.IconCacheJanitor
import net.kdt.pojavlaunch.prefs.LauncherPreferences
import net.kdt.pojavlaunch.tasks.AsyncAssetManager

internal class EngineBoot(
    private val context: Context,
    private val scope: CoroutineScope,
    tasks: EngineTasks,
    /** Fills the engine's folders with what comes along in the app. */
    private val unpack: suspend () -> Unit = { unpackFiles(context, tasks) },
    /** Reads accounts, installations and settings. The engine's folders are known by then. */
    private val loadData: suspend () -> Unit,
) : Boot {
    private val _state = MutableStateFlow(BootState.Starting)
    override val state: StateFlow<BootState> = _state.asStateFlow()

    private var started = false
    private var waiting: Job? = null

    override fun start() {
        if (started) return
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.Q && !canUseStorage()) {
            _state.value = BootState.NeedsStoragePermission
            return
        }
        waiting?.cancel()
        waiting = scope.launch {
            // Right after the device was turned on, the storage can take a while.
            while (!withContext(Dispatchers.IO) { Tools.checkStorageRoot(context) }) {
                _state.value = BootState.StorageMissing
                delay(STORAGE_CHECK_MS)
            }
            started = true
            _state.value = BootState.Starting
            unpack()
            loadData()
            _state.value = BootState.Ready
        }
    }

    private fun canUseStorage(): Boolean =
        listOf(Manifest.permission.READ_EXTERNAL_STORAGE, Manifest.permission.WRITE_EXTERNAL_STORAGE)
            .all { ContextCompat.checkSelfPermission(context, it) == PackageManager.PERMISSION_GRANTED }

    private companion object {
        const val STORAGE_CHECK_MS = 1_000L

        suspend fun unpackFiles(context: Context, tasks: EngineTasks) {
            withContext(Dispatchers.IO) {
                // Sets every folder that the rest of the engine uses, so it has to come first.
                LauncherPreferences.loadPreferences(context)
                AsyncAssetManager.unpackComponents(context)
                AsyncAssetManager.unpackSingleFiles(context)
                IconCacheJanitor.runJanitor()
            }
            // The first installation comes from one of these files.
            tasks.await(TaskKind.ExtractFiles)
        }
    }
}
