package app.horizon.launcher.engine

import android.app.Activity
import kotlinx.coroutines.flow.StateFlow

/** The kinds of Minecraft that the launcher installs. */
enum class Edition(val title: String) {
    /** The game itself, by Mojang. */
    Java("Java"),

    /** The same game rebuilt in another language, see [RustEdition]. */
    Rust("Rust"),
}

/** A version of Starling that runs on this device. */
data class RustRelease(val version: String, val size: Long, val publishedAt: Long? = null)

/** Starling as it is on this device. */
data class RustApp(
    val version: String,
    /** The [RustRelease.version] that it came from. Null when it wasn't the launcher that installed it. */
    val release: String? = null,
)

sealed interface RustStep {
    data object Idle : RustStep

    /** Asks the project's website for the newest version. */
    data object Looking : RustStep

    /** [progress] goes from 0 to 1. */
    data class Downloading(val progress: Float = 0f) : RustStep

    /** Android asks the player, and then installs the app. */
    data object Installing : RustStep
}

sealed interface RustProblem {
    data object NoConnection : RustProblem

    /** The website is there, but its answer is of no use. */
    data object Unavailable : RustProblem

    data object NotForThisDevice : RustProblem

    data object Damaged : RustProblem

    /** [details] come from Android, usually in English. */
    data class NotInstalled(val details: String?) : RustProblem
}

data class RustState(
    val installed: RustApp? = null,
    /** Null until the website has answered. */
    val newest: RustRelease? = null,
    /** Android first asks whether the launcher may install apps, and usually closes it when the player says yes. */
    val asksForPermission: Boolean = false,
    val step: RustStep = RustStep.Idle,
    val problem: RustProblem? = null,
) {
    val canUpdate: Boolean get() = installed != null && newest != null && installed.release != newest.version
}

/**
 * Minecraft: Java Edition rebuilt in Rust. The original project, Horizon, is for computers. On Android there is
 * Starling, an app of its own that runs without Java. The launcher downloads it from the project's website, and
 * Android asks the player before it installs it.
 */
interface RustEdition {
    val state: StateFlow<RustState>

    /** Looks for the newest version, unless the launcher has just done that. */
    fun refresh()

    /**
     * Installs the newest version, also over an older one. This is only for players who own the game, because
     * there is no demo of it.
     */
    fun install()

    /** Stops what is going on. A download starts from the beginning after that. */
    fun cancel()

    /** Starts the app. */
    fun open()

    /** Shows what had to wait until the launcher is on the screen again, such as Android's question. */
    fun resume(activity: Activity)

    companion object {
        /** The app's name. */
        const val APP = "Starling"
        const val WEBSITE = "https://github.com/starling-client/starling"
    }
}
