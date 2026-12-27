package app.horizon.launcher.engine

import android.app.Activity
import kotlinx.coroutines.flow.StateFlow

sealed interface InstallState {
    data object Idle : InstallState

    data class Working(val loader: ModLoader) : InstallState

    /** The installation is ready and selected. */
    data class Done(val installationId: String) : InstallState

    /** Forge and NeoForge bring their own installer, which opens on top of the launcher. */
    data class InstallerOpened(val loader: ModLoader) : InstallState

    data class Failed(val problem: InstallProblem) : InstallState
}

enum class InstallProblem {
    /** Mod loaders need an account that owns the game. */
    AccountRequired,

    /** Something else is still downloading or installing. */
    Busy,

    /** This loader version has no installer. */
    NotAvailable,

    Network,

    /** The loader's own installer was closed before it was done. */
    NotFinished,
}

interface LoaderInstaller {
    val state: StateFlow<InstallState>

    /** Sets up a new installation with a mod loader. */
    fun install(
        activity: Activity,
        name: String,
        gameVersion: String,
        loader: ModLoader,
        version: LoaderVersion,
        ownFolder: Boolean,
    )

    /**
     * Call when the launcher is on screen again. Opens an installer that finished downloading in the
     * background, or completes the setup when the loader's own installer has just closed.
     */
    fun resume(activity: Activity)

    fun acknowledge()
}
