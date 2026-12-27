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
    private val tasks: EngineTasks,
    /** Reads accounts, installations and settings. The engine's folders are known by then. */
    private val loadData: suspend () -> Unit,
) : Boot {
    private val _state = MutableStateFlow(BootState.Starting)
    override val state: StateFlow<BootState> = _state.asStateFlow()

    private var started = false

    override fun start() {
        if (started) return
        val needsPermission = Build.VERSION.SDK_INT < Build.VERSION_CODES.Q && !canUseStorage()
        if (needsPermission || !Tools.checkStorageRoot(context)) {
            _state.value = if (needsPermission) BootState.NeedsStoragePermission else BootState.StorageMissing
            return
        }
        started = true
        _state.value = BootState.Starting
        scope.launch {
            withContext(Dispatchers.IO) {
                // Sets every folder that the rest of the engine uses, so it has to come first.
                LauncherPreferences.loadPreferences(context)
                AsyncAssetManager.unpackComponents(context)
                AsyncAssetManager.unpackSingleFiles(context)
                IconCacheJanitor.runJanitor()
            }
            // The first installation comes from one of these files.
            tasks.await(TaskKind.ExtractFiles)
            loadData()
            _state.value = BootState.Ready
        }
    }

    private fun canUseStorage(): Boolean =
        listOf(Manifest.permission.READ_EXTERNAL_STORAGE, Manifest.permission.WRITE_EXTERNAL_STORAGE)
            .all { ContextCompat.checkSelfPermission(context, it) == PackageManager.PERMISSION_GRANTED }
}
