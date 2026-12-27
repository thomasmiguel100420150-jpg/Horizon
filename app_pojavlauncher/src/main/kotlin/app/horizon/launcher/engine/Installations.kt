package app.horizon.launcher.engine

import kotlinx.coroutines.flow.StateFlow

/** A game version with its own name and settings. The engine calls these "profiles". */
data class Installation(
    val id: String,
    /** What the player called it. Can be empty: use [app.horizon.launcher.ui.components.title]. */
    val name: String,
    /** A version folder name, "latest-release" or "latest-snapshot". */
    val versionId: String,
    /** Milliseconds since 1970, or null when it was never played. */
    val lastPlayedAt: Long? = null,
    /** Folder for worlds, mods and settings, inside the launcher's folder. Null is the shared one. */
    val gameFolder: String? = null,
    /** Name of the Java runtime. Null lets the launcher choose. */
    val runtimeName: String? = null,
    val javaArguments: String = "",
    /** Null uses the default renderer. */
    val rendererId: String? = null,
) {
    val label: VersionLabel get() = VersionIds.describe(versionId)
}

data class InstallationsState(
    val loaded: Boolean = false,
    /** Most recently played first. */
    val installations: List<Installation> = emptyList(),
    val currentId: String? = null,
) {
    val current: Installation? get() = installations.firstOrNull { it.id == currentId }

    /** The engine needs at least one installation. */
    val canDelete: Boolean get() = installations.size > 1
}

interface InstallationRepository {
    val state: StateFlow<InstallationsState>

    /** Reads the installations from disk again. Installers can add some while the launcher is away. */
    fun refresh()

    /** Makes this the installation that "Play" starts. */
    fun select(id: String)

    /** Changes an installation. [change] gets its newest version, so quick edits don't undo each other. */
    fun update(id: String, change: (Installation) -> Installation)

    /** Adds an installation, selects it and returns its id. */
    suspend fun add(name: String, versionId: String, ownFolder: Boolean): String

    /** Copies an installation's settings. Worlds and mods stay where they are. */
    suspend fun duplicate(id: String, name: String): String?

    /** Removes the installation from the list. Its worlds and mods are kept. */
    fun delete(id: String)

    fun markPlayed(id: String)
}

/** A folder name made from [name] that is safe on every file system. */
fun folderNameFor(name: String): String {
    val safe = name.trim()
        .replace(Regex("""[^\p{L}\p{N} ._-]"""), "")
        .replace(Regex("""\s+"""), " ")
        .trim(' ', '.')
        .take(48)
        .trim(' ', '.')
    return safe.ifEmpty { "installation" }
}
