package app.horizon.launcher

import android.annotation.SuppressLint
import android.content.Context
import android.util.Log
import app.horizon.launcher.engine.AccountRepository
import app.horizon.launcher.engine.Boot
import app.horizon.launcher.engine.GameLauncher
import app.horizon.launcher.engine.InstallationRepository
import app.horizon.launcher.engine.LaunchState
import app.horizon.launcher.engine.LoaderInstaller
import app.horizon.launcher.engine.ModCatalog
import app.horizon.launcher.engine.ModRepository
import app.horizon.launcher.engine.RuntimeRepository
import app.horizon.launcher.engine.RustEdition
import app.horizon.launcher.engine.SettingsStore
import app.horizon.launcher.engine.TaskMonitor
import app.horizon.launcher.engine.VersionCatalog
import app.horizon.launcher.engine.amethyst.CurseForgeKey
import app.horizon.launcher.engine.amethyst.EngineAccounts
import app.horizon.launcher.engine.amethyst.EngineBoot
import app.horizon.launcher.engine.amethyst.EngineGameLauncher
import app.horizon.launcher.engine.amethyst.EngineInstallations
import app.horizon.launcher.engine.amethyst.EngineLoaderInstaller
import app.horizon.launcher.engine.amethyst.EngineMods
import app.horizon.launcher.engine.amethyst.EngineRuntimes
import app.horizon.launcher.engine.amethyst.EngineSettings
import app.horizon.launcher.engine.amethyst.EngineTasks
import app.horizon.launcher.engine.amethyst.EngineVersions
import app.horizon.launcher.engine.mods.ModWebsites
import app.horizon.launcher.engine.mods.modsHttpClient
import app.horizon.launcher.engine.rust.Starling
import app.horizon.launcher.ui.theme.AppearanceStore
import kotlinx.coroutines.CoroutineExceptionHandler
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.channels.BufferOverflow
import kotlinx.coroutines.flow.Flow
import kotlinx.coroutines.flow.MutableSharedFlow
import kotlinx.coroutines.flow.MutableStateFlow

/** Everything the screens use. Tests and previews have their own version of it. */
interface LauncherServices {
    val boot: Boot
    val appearance: AppearanceStore
    val accounts: AccountRepository
    val installations: InstallationRepository
    val versions: VersionCatalog
    val loaders: LoaderInstaller
    val modCatalog: ModCatalog
    val mods: ModRepository
    val rust: RustEdition
    val runtimes: RuntimeRepository
    val settings: SettingsStore
    val tasks: TaskMonitor
    val game: GameLauncher

    /** Reads everything again that another screen, such as a mod installer, can have changed. */
    fun refresh()

    /** Errors nobody expected, such as a full disk. */
    val unexpectedErrors: Flow<Throwable>
}

/**
 * Connects the screens to the game engine. There is one for the whole launcher process, so that
 * downloads go on when the screen is rotated or closed.
 */
internal class EngineServices private constructor(context: Context) : LauncherServices {
    private val errors = MutableSharedFlow<Throwable>(extraBufferCapacity = 1, onBufferOverflow = BufferOverflow.DROP_OLDEST)
    override val unexpectedErrors: Flow<Throwable> = errors

    private val scope = CoroutineScope(
        SupervisorJob() + Dispatchers.Main.immediate + CoroutineExceptionHandler { _, error ->
            Log.e("LauncherServices", "Unexpected error", error)
            errors.tryEmit(error)
        },
    )

    /** One thread at a time for the files that several parts of the launcher change. */
    private val filesDispatcher = Dispatchers.IO.limitedParallelism(1)
    private val launchState = MutableStateFlow<LaunchState>(LaunchState.Idle)
    private val modsHttp by lazy { modsHttpClient() }

    override val appearance = AppearanceStore(context)
    override val tasks = EngineTasks()
    override val accounts = EngineAccounts(context, scope, filesDispatcher, onFolderChange = { game.cancel() })
    override val installations =
        EngineInstallations(scope, filesDispatcher, isLaunching = { launchState.value is LaunchState.Preparing })
    override val versions = EngineVersions(scope)
    override val loaders = EngineLoaderInstaller(context, scope, installations, versions)
    override val modCatalog by lazy {
        val key = CurseForgeKey(context)
        ModWebsites(modsHttp, key.value, onNewCurseForgeKey = { key.value = it })
    }
    override val mods by lazy { EngineMods(context, scope, modCatalog, modsHttp) }
    override val rust by lazy { Starling(context, scope, modsHttp, ownsGame = { accounts.state.value.canUseMods }) }
    override val runtimes = EngineRuntimes(context, scope, tasks)
    override val settings = EngineSettings(context, scope, filesDispatcher)
    override val game: GameLauncher = EngineGameLauncher(scope, launchState, tasks, accounts, installations)
    override val boot: Boot = EngineBoot(context, scope, tasks) {
        installations.reload()
        accounts.refresh()
        settings.refresh()
        versions.refresh()
        runtimes.refresh()
        accounts.renewSessionIfNeeded()
    }

    override fun refresh() {
        installations.refresh()
        accounts.refresh()
        settings.refresh()
        versions.refreshInstalled()
        runtimes.refresh()
    }

    companion object {
        @SuppressLint("StaticFieldLeak") // It only holds the application context
        @Volatile
        private var instance: EngineServices? = null

        fun get(context: Context): EngineServices = instance ?: synchronized(this) {
            instance ?: EngineServices(context.applicationContext).also { instance = it }
        }
    }
}
