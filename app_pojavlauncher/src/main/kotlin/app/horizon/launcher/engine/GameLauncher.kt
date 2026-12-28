package app.horizon.launcher.engine

import android.app.Activity
import kotlinx.coroutines.flow.StateFlow

sealed interface LaunchState {
    data object Idle : LaunchState

    /** Checking and downloading files. [TaskMonitor] has the details. */
    data class Preparing(val installationId: String, val cancelling: Boolean = false) : LaunchState

    /** The game's own screen is about to open. */
    data class Starting(val installationId: String) : LaunchState

    data class Stopped(val installationId: String?, val problem: LaunchProblem) : LaunchState
}

/** Why the game didn't start. */
sealed interface LaunchProblem {
    data object NoAccount : LaunchProblem
    data object NoInstallation : LaunchProblem

    /** Something else is still downloading or installing. */
    data object Busy : LaunchProblem

    /** Without the version list, nobody knows what "Latest release" is, or what has a demo. */
    data object VersionListMissing : LaunchProblem

    /** The version isn't on this device, and there is no connection to download it. */
    data class NotInstalled(val versionId: String) : LaunchProblem

    /** The demo only has plain versions from 1.3.1 on. */
    data object DemoVersion : LaunchProblem

    /** Sodium doesn't work with the launcher's renderers. */
    data object SodiumFound : LaunchProblem

    /** The mods folder has more than one copy of a mod that must be there only once. */
    data class DuplicateMod(val modName: String) : LaunchProblem

    data class DownloadFailed(val details: String) : LaunchProblem
}

interface GameLauncher {
    val state: StateFlow<LaunchState>

    /**
     * Downloads what [installationId] still needs and starts it with the current account. When all
     * goes well the launcher closes itself and the game opens.
     */
    fun launch(activity: Activity, installationId: String)

    /** Deletes Sodium and the mods that need it from this installation, then starts it. */
    fun removeSodiumAndLaunch(activity: Activity, installationId: String)

    /** Stops the download. Finished files are kept, so the next start continues from there. */
    fun cancel()

    fun dismissProblem()
}
