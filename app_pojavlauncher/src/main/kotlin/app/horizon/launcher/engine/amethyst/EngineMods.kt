package app.horizon.launcher.engine.amethyst

import android.content.Context
import android.net.Uri
import android.util.Log
import androidx.core.content.edit
import app.horizon.launcher.engine.InstalledMod
import app.horizon.launcher.engine.Installation
import app.horizon.launcher.engine.Mod
import app.horizon.launcher.engine.ModCatalog
import app.horizon.launcher.engine.ModDownload
import app.horizon.launcher.engine.ModId
import app.horizon.launcher.engine.ModProblem
import app.horizon.launcher.engine.ModRepository
import app.horizon.launcher.engine.ModResult
import app.horizon.launcher.engine.ModVersion
import app.horizon.launcher.engine.ModsState
import app.horizon.launcher.engine.TaskKind
import app.horizon.launcher.engine.modTarget
import app.horizon.launcher.engine.mods.ModInstaller
import app.horizon.launcher.engine.mods.ModJar
import app.horizon.launcher.engine.mods.ModsFolder
import java.io.File
import java.io.IOException
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.CoroutineStart
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.Job
import kotlinx.coroutines.NonCancellable
import kotlinx.coroutines.channels.Channel
import kotlinx.coroutines.flow.Flow
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.flow.receiveAsFlow
import kotlinx.coroutines.flow.update
import kotlinx.coroutines.launch
import kotlinx.coroutines.sync.Mutex
import kotlinx.coroutines.sync.withLock
import kotlinx.coroutines.withContext
import net.kdt.pojavlaunch.R
import net.kdt.pojavlaunch.Tools
import net.kdt.pojavlaunch.prefs.LauncherPreferences
import net.kdt.pojavlaunch.progresskeeper.ProgressKeeper
import okhttp3.OkHttpClient

/** What CurseForge wants from every launcher: the player's own key, or else the one that the app was built with. */
internal class CurseForgeKey(private val context: Context) {
    var value: String?
        get() = LauncherPreferences.DEFAULT_PREF.getString(NAME, null)
            ?: context.getString(R.string.curseforge_api_key).trim().takeUnless { it.isEmpty() || it == "DUMMY" }
        set(value) = LauncherPreferences.DEFAULT_PREF.edit { putString(NAME, value) }

    private companion object {
        const val NAME = "curseforge_key"
    }
}

internal class EngineMods(
    private val context: Context,
    private val scope: CoroutineScope,
    catalog: ModCatalog,
    http: OkHttpClient,
) : ModRepository {
    private val _state = MutableStateFlow(ModsState())
    override val state: StateFlow<ModsState> = _state.asStateFlow()

    private val _results = Channel<ModResult>(Channel.UNLIMITED)
    override val results: Flow<ModResult> = _results.receiveAsFlow()

    /** Changes one thing at a time. Reading many mods takes a while, so the launcher's other files don't wait for it. */
    private val disk = Dispatchers.IO.limitedParallelism(1)
    private val installer = ModInstaller(catalog, http, disk)

    /** Lets the downloads take turns, in the order in which the player asked for them. */
    private val queue = Mutex()
    private val downloads = mutableMapOf<ModDownload, Job>()

    /** The folders without leftovers from the last time, when the launcher was stopped during a download. */
    private val tidied = mutableSetOf<File>()

    override fun refresh(installation: Installation) {
        scope.launch(disk) { publish(installation) }
    }

    override fun add(installation: Installation, mod: Mod, version: ModVersion?) {
        val target = installation.modTarget ?: return
        val download = ModDownload(installation.gameFolder, mod.id)
        if (download in downloads) return
        _state.update { it.copy(downloads = it.downloads + download) }
        val job = scope.launch(start = CoroutineStart.LAZY) {
            try {
                queue.withLock {
                    val folder = withContext(disk) { modsFolder(installation) }
                    val result = downloading(mod) { report ->
                        installer.install(folder, target, mod, version?.id) { percent ->
                            _state.update { it.with(download.copy(progress = percent / 100f)) }
                            report(percent)
                        }
                    }
                    _results.send(result)
                }
            } finally {
                withContext(NonCancellable) {
                    // It can already be there when the player cancels it.
                    withContext(disk) { publish(installation) }
                    downloads -= download
                    _state.update { state -> state.copy(downloads = state.downloads.filterNot { it.isSameAs(download) }) }
                }
            }
        }
        downloads[download] = job
        job.start()
    }

    private fun ModsState.with(download: ModDownload) =
        copy(downloads = downloads.map { if (it.isSameAs(download)) download else it })

    private fun ModDownload.isSameAs(other: ModDownload) = folder == other.folder && mod == other.mod

    /** Tells the engine about [work]. Until it is done, no game starts, and Android keeps the launcher in the background. */
    private inline fun <T> downloading(mod: Mod, work: (report: (percent: Int) -> Unit) -> T): T {
        val report = { percent: Int ->
            ProgressKeeper.submitProgress(TaskKind.InstallMod.record, percent, R.string.ui_mod_adding, mod.name)
        }
        try {
            report(0)
            return work(report)
        } finally {
            ProgressKeeper.submitProgress(TaskKind.InstallMod.record, -1, -1)
        }
    }

    override fun cancel(installation: Installation, mod: ModId) {
        downloads[ModDownload(installation.gameFolder, mod)]?.cancel()
    }

    override fun addFiles(installation: Installation, files: List<Uri>) {
        scope.launch(disk) {
            val folder = modsFolder(installation)
            val added = mutableListOf<String>()
            val refused = mutableListOf<String>()
            for (file in files) {
                val name = Tools.getFileName(context, file) ?: file.lastPathSegment.orEmpty()
                try {
                    val part = folder.newPart()
                    try {
                        val input = context.contentResolver.openInputStream(file) ?: throw IOException("$file can't be opened")
                        input.use { part.outputStream().use(input::copyTo) }
                        val jar = ModJar.read(part)
                        if (jar == null || !name.endsWith(".jar", ignoreCase = true)) {
                            refused += name
                        } else {
                            folder.add(part, name)
                            added += jar.name ?: name.dropLast(".jar".length)
                        }
                    } finally {
                        part.delete()
                    }
                } catch (e: IOException) {
                    _results.send(notSaved(name, e))
                }
            }
            publish(installation)
            if (added.isNotEmpty() || refused.isNotEmpty()) _results.send(ModResult.FilesAdded(added, refused))
        }
    }

    override fun setEnabled(installation: Installation, mod: InstalledMod, enabled: Boolean) =
        change(installation, mod) { it.setEnabled(mod.fileName, enabled) }

    override fun remove(installation: Installation, mod: InstalledMod) =
        change(installation, mod) { it.remove(mod.fileName) }

    private fun change(installation: Installation, mod: InstalledMod, change: (ModsFolder) -> Unit) {
        scope.launch(disk) {
            try {
                change(modsFolder(installation))
            } catch (e: IOException) {
                _results.send(notSaved(mod.name, e))
            }
            publish(installation)
        }
    }

    private fun notSaved(name: String, error: IOException): ModResult {
        Log.w("EngineMods", "Failed to change $name", error)
        return ModResult.Failed(name, ModProblem.NotSaved(error.localizedMessage ?: error.toString()))
    }

    private fun publish(installation: Installation) {
        val mods = modsFolder(installation).list()
        _state.update { it.copy(installed = it.installed + (installation.gameFolder to mods)) }
    }

    /** Only for [disk]. */
    private fun modsFolder(installation: Installation): ModsFolder {
        val folder = installation.folder
        return ModsFolder(folder).also { if (tidied.add(folder)) it.deleteParts() }
    }
}
