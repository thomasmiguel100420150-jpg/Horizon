package app.horizon.launcher.engine.amethyst

import android.app.Activity
import android.content.Context
import android.content.Intent
import android.content.SharedPreferences
import android.util.Log
import androidx.core.content.edit
import app.horizon.launcher.engine.InstallProblem
import app.horizon.launcher.engine.InstallState
import app.horizon.launcher.engine.LoaderInstaller
import app.horizon.launcher.engine.LoaderVersion
import app.horizon.launcher.engine.ModLoader
import app.horizon.launcher.engine.VersionIds
import java.io.File
import java.io.IOException
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.launch
import net.kdt.pojavlaunch.JavaGUILauncherActivity
import net.kdt.pojavlaunch.R
import net.kdt.pojavlaunch.Tools
import net.kdt.pojavlaunch.lifecycle.ContextExecutor
import net.kdt.pojavlaunch.lifecycle.ContextExecutorTask
import net.kdt.pojavlaunch.modloaders.FabriclikeUtils
import net.kdt.pojavlaunch.modloaders.ForgeDownloadTask
import net.kdt.pojavlaunch.modloaders.ForgeUtils
import net.kdt.pojavlaunch.modloaders.ModloaderDownloadListener
import net.kdt.pojavlaunch.modloaders.NeoForgeDownloadTask
import net.kdt.pojavlaunch.progresskeeper.ProgressKeeper
import net.kdt.pojavlaunch.utils.DownloadUtils
import net.kdt.pojavlaunch.utils.FileUtils
import org.json.JSONException
import org.json.JSONObject

internal class EngineLoaderInstaller(
    context: Context,
    private val scope: CoroutineScope,
    private val installations: EngineInstallations,
    private val versions: EngineVersions,
) : LoaderInstaller {
    private val requests = RequestStore(context.getSharedPreferences("loader_install", Context.MODE_PRIVATE))

    private val _state = MutableStateFlow<InstallState>(InstallState.Idle)
    override val state: StateFlow<InstallState> = _state.asStateFlow()

    /** An installer that finished downloading while the launcher was in the background. */
    @Volatile
    private var waitingInstaller: Intent? = null

    override fun install(
        activity: Activity,
        name: String,
        gameVersion: String,
        loader: ModLoader,
        version: LoaderVersion,
        ownFolder: Boolean,
    ) {
        if (_state.value is InstallState.Working) return
        val problem = when {
            !Tools.hasOnlineProfile() || Tools.isDemoProfile(activity) -> InstallProblem.AccountRequired
            ProgressKeeper.hasOngoingTasks() -> InstallProblem.Busy
            else -> null
        }
        if (problem != null) {
            _state.value = InstallState.Failed(problem)
            return
        }
        _state.value = InstallState.Working(loader)
        scope.launch(Dispatchers.IO) {
            when (loader) {
                ModLoader.Fabric -> installFabricLike(FabriclikeUtils.FABRIC_UTILS, name, gameVersion, version, ownFolder)
                ModLoader.Quilt -> installFabricLike(FabriclikeUtils.QUILT_UTILS, name, gameVersion, version, ownFolder)
                ModLoader.Forge, ModLoader.NeoForge -> {
                    val request = Request(name, loader, version.label, ownFolder, installations.ids())
                    val listener = InstallerListener(activity.applicationContext, request)
                    val download =
                        if (loader == ModLoader.Forge) ForgeDownloadTask(listener, version.id)
                        else NeoForgeDownloadTask(listener, version.id)
                    download.run()
                }
                ModLoader.Vanilla, ModLoader.OptiFine -> error("$loader is not installed this way")
            }
        }
    }

    /** Fabric and Quilt only need a version file, which their website makes for us. */
    private suspend fun installFabricLike(
        source: FabriclikeUtils,
        name: String,
        gameVersion: String,
        version: LoaderVersion,
        ownFolder: Boolean,
    ) {
        ProgressKeeper.submitProgress(RECORD, 0, R.string.fabric_dl_progress, source.name)
        val result = try {
            val json = DownloadUtils.downloadString(source.createJsonDownloadUrl(gameVersion, version.id))
            val versionId = JSONObject(json).getString("id")
            val file = File(Tools.DIR_HOME_VERSION, "$versionId/$versionId.json")
            FileUtils.ensureParentDirectory(file)
            Tools.write(file.absolutePath, json)
            InstallState.Done(installations.add(name, versionId, ownFolder))
        } catch (e: IOException) {
            Log.w(TAG, "Failed to install ${source.name}", e)
            InstallState.Failed(InstallProblem.Network)
        } catch (e: JSONException) {
            Log.w(TAG, "Unexpected answer from ${source.name}", e)
            InstallState.Failed(InstallProblem.NotAvailable)
        } finally {
            ProgressKeeper.submitProgress(RECORD, -1, -1)
        }
        versions.refreshInstalled()
        _state.value = result
    }

    private inner class InstallerListener(
        private val context: Context,
        private val request: Request,
    ) : ModloaderDownloadListener {
        override fun onDownloadFinished(installer: File) {
            val intent = Intent(context, JavaGUILauncherActivity::class.java)
            if (request.loader == ModLoader.Forge) {
                ForgeUtils.addAutoInstallArgs(intent, installer, true)
            } else {
                intent.putExtra("javaArgs", "-jar ${installer.absolutePath} --install-client")
                intent.putExtra("openLogOutput", true)
            }
            ContextExecutor.execute(object : ContextExecutorTask {
                override fun executeWithActivity(activity: Activity) = open(activity, intent, request)

                override fun executeWithApplication(context: Context) {
                    // Android doesn't let an app in the background open a screen.
                    requests.save(request)
                    waitingInstaller = intent
                }
            })
        }

        override fun onDataNotAvailable() {
            _state.value = InstallState.Failed(InstallProblem.NotAvailable)
        }

        override fun onDownloadError(e: Exception) {
            Log.w(TAG, "Failed to download the installer of ${request.loader}", e)
            _state.value = InstallState.Failed(InstallProblem.Network)
        }
    }

    private fun open(activity: Activity, installer: Intent, request: Request) {
        requests.save(request)
        _state.value = InstallState.InstallerOpened(request.loader)
        activity.startActivity(installer)
    }

    override fun resume(activity: Activity) {
        val request = requests.load() ?: return
        val installer = waitingInstaller
        if (installer != null) {
            waitingInstaller = null
            open(activity, installer, request)
            return
        }
        requests.clear()
        scope.launch(Dispatchers.IO) { _state.value = finish(request) }
    }

    /** Finds what the loader's own installer has made, and gives it the name the player picked. */
    private suspend fun finish(request: Request): InstallState {
        installations.reload()
        versions.refreshInstalled()
        val made = installations.state.value.installations
            .firstOrNull { it.id !in request.knownIds && it.label.loader == request.loader }
        if (made != null) {
            installations.adopt(made.id, request.name, request.ownFolder)
            return InstallState.Done(made.id)
        }
        val versionId = File(Tools.DIR_HOME_VERSION).list().orEmpty().firstOrNull { folder ->
            val label = VersionIds.describe(folder)
            label.loader == request.loader && label.loaderVersion == request.loaderVersion &&
                File(Tools.DIR_HOME_VERSION, "$folder/$folder.json").length() > 0
        }
        if (versionId != null) {
            return InstallState.Done(installations.add(request.name, versionId, request.ownFolder))
        }
        return InstallState.Failed(InstallProblem.NotFinished)
    }

    override fun acknowledge() {
        if (_state.value !is InstallState.Working) _state.value = InstallState.Idle
    }

    private class Request(
        val name: String,
        val loader: ModLoader,
        val loaderVersion: String,
        val ownFolder: Boolean,
        val knownIds: Set<String>,
    )

    /** The installer needs a lot of memory, so Android may close the launcher while it runs. */
    private class RequestStore(private val preferences: SharedPreferences) {
        fun save(request: Request) = preferences.edit(commit = true) {
            putString("name", request.name)
            putString("loader", request.loader.name)
            putString("loaderVersion", request.loaderVersion)
            putBoolean("ownFolder", request.ownFolder)
            putStringSet("knownIds", request.knownIds)
        }

        fun load(): Request? {
            val loader = ModLoader.entries.firstOrNull { it.name == preferences.getString("loader", null) } ?: return null
            return Request(
                name = preferences.getString("name", null).orEmpty(),
                loader = loader,
                loaderVersion = preferences.getString("loaderVersion", null).orEmpty(),
                ownFolder = preferences.getBoolean("ownFolder", false),
                knownIds = preferences.getStringSet("knownIds", null).orEmpty(),
            )
        }

        fun clear() = preferences.edit(commit = true) { clear() }
    }

    private companion object {
        const val TAG = "EngineLoaderInstaller"
        const val RECORD = "install_modpack"
    }
}
