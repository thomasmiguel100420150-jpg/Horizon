package app.horizon.launcher.engine

import kotlinx.coroutines.flow.StateFlow

/** Whether the launcher can show its screens yet. */
enum class BootState {
    Starting,

    /** Android 7 to 9 ask the player before an app can use the shared storage. */
    NeedsStoragePermission,

    /** The phone's storage isn't there, for example because a computer is using it. */
    StorageMissing,

    Ready,
}

interface Boot {
    val state: StateFlow<BootState>

    /** Prepares the game's folders. Safe to call again, for example after a permission was given. */
    fun start()
}
