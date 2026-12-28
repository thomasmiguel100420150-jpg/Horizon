package app.horizon.launcher.engine

import java.io.IOException
import kotlinx.serialization.Serializable

/** The websites that mods come from. */
enum class ModSite(val title: String) { Modrinth("Modrinth"), CurseForge("CurseForge") }

/** A mod's page on one website. A mod that is on both of them has two of these. */
@Serializable
data class ModId(val site: ModSite, val value: String)

/** What the mods of an installation have to work with. */
data class ModTarget(val gameVersion: String, val loader: ModLoader) {
    /** The mod loaders whose mods run here, best first. */
    val loaders: List<ModLoader>
        get() = when {
            loader == ModLoader.Quilt -> listOf(ModLoader.Quilt, ModLoader.Fabric)
            // The first NeoForge was still the same as Forge.
            loader == ModLoader.NeoForge && gameVersion == "1.20.1" -> listOf(ModLoader.NeoForge, ModLoader.Forge)
            else -> listOf(loader)
        }

    /** "Fabric 1.21.4" */
    val title: String get() = "${loader.displayName} $gameVersion"

    companion object {
        /** What to look for before there is a mod loader: the one that most mods for [gameVersion] are made for. */
        fun suggestedFor(gameVersion: String): ModTarget =
            ModTarget(gameVersion, if (VersionOrder.compare(gameVersion, "1.14") < 0) ModLoader.Forge else ModLoader.Fabric)
    }
}

/** Null when the installation can't load mods. */
val Installation.modTarget: ModTarget?
    get() {
        val version = label
        return when (version.loader) {
            ModLoader.Fabric, ModLoader.Quilt, ModLoader.Forge, ModLoader.NeoForge ->
                version.gameVersion?.let { ModTarget(it, version.loader) }
            ModLoader.Vanilla, ModLoader.OptiFine -> null
        }
    }

/** A mod as its website describes it. */
data class Mod(
    val id: ModId,
    val name: String,
    val summary: String,
    val website: String,
    val author: String? = null,
    val iconUrl: String? = null,
    val downloads: Long? = null,
    val pictures: List<String> = emptyList(),
) {
    /**
     * Sodium and what is built on it draw the world in a way that the launcher's renderers can't follow. The
     * launcher asks before it starts a game with them.
     */
    val isMadeForComputers: Boolean
        get() = name.contains("sodium", ignoreCase = true) || name.equals("Iris", true) || name.equals("Iris Shaders", true)
}

data class ModPage(
    val mods: List<Mod>,
    /** Where the next page starts, or null when this is the last one. */
    val next: Int? = null,
)

enum class ReleaseKind { Release, Beta, Alpha }

data class ModVersion(
    val id: String,
    val name: String,
    val kind: ReleaseKind,
    val publishedAt: Long?,
    val file: ModFile,
    /** The mods it doesn't work without. */
    val needs: List<ModNeed> = emptyList(),
)

data class ModFile(
    val name: String,
    /** Null when the author only allows downloads from the website. */
    val url: String?,
    val size: Long,
    val sha1: String?,
)

data class ModNeed(
    val mod: ModId,
    /** Set when only this version will do. */
    val versionId: String? = null,
)

/** The version to use when the player doesn't pick one: the newest finished one, or else the newest one. */
fun List<ModVersion>.best(): ModVersion? =
    ReleaseKind.entries.firstNotNullOfOrNull { kind -> firstOrNull { it.kind == kind } }

/** Everything on a mod's page. */
data class ModDetails(
    val mod: Mod,
    /** The versions for one [ModTarget], newest first. */
    val versions: List<ModVersion>,
    /** The mods that the versions need. */
    val needs: Map<ModId, Mod> = emptyMap(),
)

/** Why a website doesn't help. */
enum class ModSiteProblem {
    NoConnection,

    /** It answered with an error, or with something else than usual. */
    Unavailable,

    /** CurseForge only answers launchers that have a key. */
    KeyNeeded,

    /** CurseForge doesn't know the key. */
    KeyRefused,
}

class ModSiteException(val problem: ModSiteProblem, message: String, cause: Throwable? = null) : IOException(message, cause)

/** The mods on Modrinth and CurseForge. All of this throws a [ModSiteException] when a website doesn't help. */
interface ModCatalog {
    /** The mods that fit [target]. Without a [query] these are the most popular ones. */
    suspend fun search(site: ModSite, query: String, target: ModTarget, start: Int = 0): ModPage

    suspend fun details(id: ModId, target: ModTarget): ModDetails

    /** What is known about a mod without asking its website, because it was in a list before. */
    fun remembered(id: ModId): Mod?

    /** Uses the player's own key for CurseForge from now on. */
    fun setCurseForgeKey(key: String)
}
