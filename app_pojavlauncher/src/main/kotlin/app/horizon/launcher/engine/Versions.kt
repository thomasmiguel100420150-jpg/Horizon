package app.horizon.launcher.engine

import kotlinx.coroutines.flow.StateFlow

enum class ModLoader(val displayName: String) {
    Vanilla("Vanilla"),
    Fabric("Fabric"),
    Quilt("Quilt"),
    Forge("Forge"),
    NeoForge("NeoForge"),
    OptiFine("OptiFine");

    companion object {
        /** The loaders the "New installation" screen can set up. */
        val installable: List<ModLoader> = listOf(Vanilla, Fabric, Quilt, Forge, NeoForge)
    }
}

enum class VersionChannel { Release, Snapshot, OldBeta, OldAlpha }

data class GameVersion(
    val id: String,
    val channel: VersionChannel,
    /** Milliseconds since 1970, or null when the version list doesn't say. */
    val releasedAt: Long? = null,
)

data class VersionCatalogState(
    val status: Status = Status.Loading,
    /** Every version Mojang lists, newest first. */
    val versions: List<GameVersion> = emptyList(),
    val latestRelease: String? = null,
    val latestSnapshot: String? = null,
    /** Names of the version folders on this device, including the ones made by mod loaders. */
    val installed: Set<String> = emptySet(),
) {
    enum class Status { Loading, Ready, Unavailable }

    /** Turns "latest-release" and "latest-snapshot" into a real version. Null while unknown. */
    fun resolve(versionId: String): String? = when (versionId) {
        VersionIds.LATEST_RELEASE -> latestRelease
        VersionIds.LATEST_SNAPSHOT -> latestSnapshot
        else -> versionId
    }
}

data class LoaderVersion(
    /** What the engine needs to install this version. */
    val id: String,
    /** The short number to show, such as "0.16.10". */
    val label: String = id,
    val stable: Boolean = true,
)

interface VersionCatalog {
    val state: StateFlow<VersionCatalogState>

    /** Reads the version list again. The engine downloads a new one at most once a day. */
    fun refresh()

    /**
     * Versions of [loader] that work with [gameVersion], newest first, or an empty list when
     * there are none.
     *
     * @throws java.io.IOException when the list can't be downloaded
     */
    suspend fun loaderVersions(loader: ModLoader, gameVersion: String): List<LoaderVersion>
}

/** What a version's name says about it. */
data class VersionLabel(
    /** The Minecraft version, such as "1.21.4". Null for the "latest" versions. */
    val gameVersion: String?,
    val loader: ModLoader = ModLoader.Vanilla,
    val loaderVersion: String? = null,
)

/** Reads the version names that Minecraft and the mod loaders use for their folders. */
object VersionIds {
    const val LATEST_RELEASE = "latest-release"
    const val LATEST_SNAPSHOT = "latest-snapshot"

    // fabric-loader-0.16.10-1.21.4, quilt-loader-0.27.0-beta.1-1.21
    private val fabricLike = Regex("""^(fabric|quilt)-loader-(\d[\d.]*(?:-(?:alpha|beta|pre|rc)[\d.]*)?)-(.+)$""")

    // neoforge-21.1.77
    private val neoForge = Regex("""^neoforge-(.+)$""", RegexOption.IGNORE_CASE)

    // 1.20.1-forge-47.2.0, 1.12.2-forge1.12.2-14.23.5.2859, 1.7.10-Forge10.13.4.1614-1.7.10
    private val forge = Regex("""^(.+?)-forge-?(.+)$""", RegexOption.IGNORE_CASE)

    // 1.20.1-OptiFine_HD_U_I6
    private val optiFine = Regex("""^(.+?)-OptiFine_(.+)$""", RegexOption.IGNORE_CASE)

    fun describe(versionId: String): VersionLabel {
        if (versionId == LATEST_RELEASE || versionId == LATEST_SNAPSHOT) return VersionLabel(gameVersion = null)

        fabricLike.matchEntire(versionId)?.destructured?.let { (name, loaderVersion, gameVersion) ->
            val loader = if (name == "quilt") ModLoader.Quilt else ModLoader.Fabric
            return VersionLabel(gameVersion, loader, loaderVersion)
        }
        neoForge.matchEntire(versionId)?.destructured?.let { (loaderVersion) ->
            return VersionLabel(neoForgeGameVersion(loaderVersion), ModLoader.NeoForge, loaderVersion)
        }
        optiFine.matchEntire(versionId)?.destructured?.let { (gameVersion, loaderVersion) ->
            return VersionLabel(gameVersion, ModLoader.OptiFine, loaderVersion.replace('_', ' '))
        }
        forge.matchEntire(versionId)?.destructured?.let { (gameVersion, rest) ->
            val loaderVersion = rest.removePrefix("$gameVersion-").removeSuffix("-$gameVersion")
            return VersionLabel(gameVersion, ModLoader.Forge, loaderVersion)
        }
        return VersionLabel(versionId)
    }

    /** "1.20.1-47.2.0" is Forge 47.2.0 for Minecraft 1.20.1. */
    fun forgeGameVersion(forgeVersion: String): String = forgeVersion.substringBefore('-')

    /**
     * NeoForge leaves out the leading "1.": 21.1.77 is for Minecraft 1.21.1 and 21.0.1 is for 1.21.
     * Since Minecraft numbers its versions by year, NeoForge uses the same numbers and adds its
     * own at the end: 26.1.0.5 is for Minecraft 26.1 and 26.1.2.3 is for 26.1.2.
     * April Fools versions look like 0.25w14craftmine.3.
     */
    fun neoForgeGameVersion(neoForgeVersion: String): String? {
        val numbers = neoForgeVersion.substringBefore('-').substringBefore('+').split('.')
        if (numbers.size < 2) return null
        val major = numbers[0].toIntOrNull() ?: return null
        if (major == 0) return numbers[1]
        val yearly = major >= FIRST_YEAR_VERSION
        val patch = if (yearly) numbers.getOrNull(2) else numbers[1]
        val release = (if (yearly) "$major.${numbers[1]}" else "1.$major") +
            (if (patch == null || patch == "0") "" else ".$patch")
        // 26.1.0.0-alpha.3+snapshot-2 is for Minecraft 26.1-snapshot-2
        val preview = neoForgeVersion.substringAfter('+', missingDelimiterValue = "")
        return if (preview.isEmpty()) release else "$release-$preview"
    }

    private const val FIRST_YEAR_VERSION = 26
}

/** Compares version numbers part by part, so that 0.16.10 comes after 0.16.9 and after 0.16.10-beta.1. */
object VersionOrder : Comparator<String> {
    private val part = Regex("""\d+|[a-zA-Z]+""")

    override fun compare(a: String, b: String): Int {
        val left = part.findAll(a).map { it.value }.toList()
        val right = part.findAll(b).map { it.value }.toList()
        for (index in 0 until maxOf(left.size, right.size)) {
            val order = compareParts(left.getOrNull(index), right.getOrNull(index))
            if (order != 0) return order
        }
        return 0
    }

    private fun compareParts(a: String?, b: String?): Int {
        val rank = rank(a).compareTo(rank(b))
        if (rank != 0 || a == null || b == null) return rank
        val numberA = a.toLongOrNull()
        val numberB = b.toLongOrNull()
        return if (numberA != null && numberB != null) numberA.compareTo(numberB) else a.compareTo(b, ignoreCase = true)
    }

    /** Words such as "beta" come before the plain version, and more numbers come after it. */
    private fun rank(part: String?): Int = when {
        part == null -> 1
        part[0].isDigit() -> 2
        else -> 0
    }
}
