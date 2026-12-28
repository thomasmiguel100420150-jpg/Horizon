package app.horizon.launcher.engine

import android.net.Uri
import kotlinx.coroutines.flow.Flow
import kotlinx.coroutines.flow.StateFlow

/** A mod in the "mods" folder of an installation. */
data class InstalledMod(
    /** The name of its file while it is switched on. */
    val fileName: String,
    /** What the mod calls itself, or else the name of its file. */
    val name: String,
    val version: String? = null,
    /** The names that mod loaders know it by. */
    val ids: Set<String> = emptySet(),
    /** The mod loaders that it is made for, or nothing when it doesn't say. */
    val loaders: Set<ModLoader> = emptySet(),
    val enabled: Boolean = true,
    val size: Long = 0,
    /** Its picture, as something that the image library can load. */
    val icon: String? = null,
    /** Where the launcher got it. Null for a mod that the player added. */
    val origin: ModOrigin? = null,
)

data class ModOrigin(val mod: ModId, val versionId: String)

/** A mod that is being downloaded, or waits for its turn. */
data class ModDownload(
    val folder: String?,
    val mod: ModId,
    /** From 0 to 1, or null while it is unknown. */
    val progress: Float? = null,
)

data class ModsState(
    /**
     * What is installed, by [Installation.gameFolder], because installations can share a folder. A folder that nobody
     * looked at yet is missing.
     */
    val installed: Map<String?, List<InstalledMod>> = emptyMap(),
    val downloads: List<ModDownload> = emptyList(),
)

/** How adding a mod ended. */
sealed interface ModResult {
    /** [others] are the mods it needs that weren't there yet. */
    data class Added(val name: String, val others: List<String> = emptyList()) : ModResult

    data class Failed(val name: String, val problem: ModProblem) : ModResult

    /** Files that the player picked. */
    data class FilesAdded(val names: List<String>, val refused: List<String>) : ModResult
}

sealed interface ModProblem {
    data class Site(val site: ModSite, val problem: ModSiteProblem) : ModProblem

    /** There is no version of [mod] for this installation. */
    data class NoVersion(val mod: String, val target: ModTarget) : ModProblem

    /** The author of [mod] only allows downloads from the website. */
    data class OnlyOnWebsite(val mod: String, val website: String) : ModProblem

    /** The file doesn't match its checksum. */
    data object Damaged : ModProblem

    /** The device didn't let the launcher write the file. */
    data class NotSaved(val details: String) : ModProblem
}

/** The mods folders of the installations. */
interface ModRepository {
    val state: StateFlow<ModsState>

    /** Every result arrives once, also when the launcher was closed for a while. */
    val results: Flow<ModResult>

    /** Reads the mods folder of [installation]. */
    fun refresh(installation: Installation)

    /**
     * Adds a mod and what it needs, in place of the version that is there now. Without a [version] it takes
     * the best one.
     */
    fun add(installation: Installation, mod: Mod, version: ModVersion? = null)

    fun cancel(installation: Installation, mod: ModId)

    /** Adds .jar files from somewhere on the device. */
    fun addFiles(installation: Installation, files: List<Uri>)

    /** The game ignores a mod that is switched off, but its file stays. */
    fun setEnabled(installation: Installation, mod: InstalledMod, enabled: Boolean)

    fun remove(installation: Installation, mod: InstalledMod)
}
