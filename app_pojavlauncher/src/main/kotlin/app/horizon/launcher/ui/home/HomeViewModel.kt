package app.horizon.launcher.ui.home

import androidx.lifecycle.ViewModel
import androidx.lifecycle.viewModelScope
import app.horizon.launcher.LauncherServices
import app.horizon.launcher.engine.Account
import app.horizon.launcher.engine.AccountsState
import app.horizon.launcher.engine.EngineTask
import app.horizon.launcher.engine.Installation
import app.horizon.launcher.engine.LaunchState
import app.horizon.launcher.engine.TaskKind
import app.horizon.launcher.engine.VersionCatalogState
import kotlinx.coroutines.flow.SharingStarted
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.combine
import kotlinx.coroutines.flow.stateIn

data class HomeState(
    val loaded: Boolean = false,
    val account: Account? = null,
    /** The player has shown that they own the game, see [AccountsState.ownsGame]. */
    val ownsGame: Boolean = true,
    val playsDemo: Boolean = false,
    val current: Installation? = null,
    /** Every installation, most recently played first. */
    val installations: List<Installation> = emptyList(),
    val catalog: VersionCatalogState = VersionCatalogState(),
    val launch: LaunchState = LaunchState.Idle,
    val tasks: List<EngineTask> = emptyList(),
) {
    val isLaunching: Boolean get() = launch is LaunchState.Preparing || launch is LaunchState.Starting

    /** The work that belongs to the start of the game. */
    val launchTask: EngineTask? get() = tasks.firstOrNull().takeIf { isLaunching }

    /** Work that has to end before the game can start, when it isn't part of starting it. */
    val blockingTask: EngineTask? get() = tasks.firstOrNull { it.kind in BlockingKinds }.takeIf { !isLaunching }

    /** True when a play button would do something. */
    val canPlay: Boolean get() = account != null && !isLaunching && blockingTask == null

    val isSigningIn: Boolean get() = account == null && tasks.any { it.kind == TaskKind.SignIn }

    /** Unpacking Java can't be interrupted. */
    val canCancel: Boolean
        get() = (launch as? LaunchState.Preparing)?.cancelling == false && tasks.none { it.kind == TaskKind.UnpackRuntime }

    private companion object {
        val BlockingKinds =
            setOf(TaskKind.DownloadGame, TaskKind.UnpackRuntime, TaskKind.InstallLoader, TaskKind.InstallMod, TaskKind.InstallRust)
    }
}

class HomeViewModel(private val services: LauncherServices) : ViewModel() {
    val state: StateFlow<HomeState> = combine(
        services.accounts.state,
        services.installations.state,
        services.versions.state,
        services.game.state,
        services.tasks.tasks,
    ) { _, _, _, _, _ -> currentState() }
        .stateIn(viewModelScope, SharingStarted.WhileSubscribed(STOP_AFTER_MS), currentState())

    fun select(installationId: String) = services.installations.select(installationId)

    private fun currentState(): HomeState {
        val accounts = services.accounts.state.value
        val installations = services.installations.state.value
        return HomeState(
            loaded = accounts.loaded && installations.loaded,
            account = accounts.current,
            ownsGame = accounts.ownsGame,
            playsDemo = accounts.playsDemo,
            current = installations.current ?: installations.installations.firstOrNull(),
            installations = installations.installations,
            catalog = services.versions.state.value,
            launch = services.game.state.value,
            tasks = services.tasks.tasks.value,
        )
    }

    private companion object {
        /** Keeps the state alive while the screen rotates. */
        const val STOP_AFTER_MS = 5_000L
    }
}
