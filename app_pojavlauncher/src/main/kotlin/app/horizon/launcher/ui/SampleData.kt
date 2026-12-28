package app.horizon.launcher.ui

import app.horizon.launcher.engine.Account
import app.horizon.launcher.engine.AccountKind
import app.horizon.launcher.engine.EngineTask
import app.horizon.launcher.engine.GameVersion
import app.horizon.launcher.engine.Installation
import app.horizon.launcher.engine.InstalledMod
import app.horizon.launcher.engine.IsoDates
import app.horizon.launcher.engine.JavaRuntime
import app.horizon.launcher.engine.Mod
import app.horizon.launcher.engine.ModDetails
import app.horizon.launcher.engine.ModFile
import app.horizon.launcher.engine.ModId
import app.horizon.launcher.engine.ModLoader
import app.horizon.launcher.engine.ModNeed
import app.horizon.launcher.engine.ModOrigin
import app.horizon.launcher.engine.ModSite
import app.horizon.launcher.engine.ModVersion
import app.horizon.launcher.engine.ReleaseKind
import app.horizon.launcher.engine.RustRelease
import app.horizon.launcher.engine.RustState
import app.horizon.launcher.engine.TaskKind
import app.horizon.launcher.engine.UiText
import app.horizon.launcher.engine.VersionCatalogState
import app.horizon.launcher.engine.VersionChannel
import app.horizon.launcher.engine.VersionIds
import app.horizon.launcher.engine.modTarget
import app.horizon.launcher.ui.home.HomeState
import app.horizon.launcher.ui.mods.InstallationMods
import app.horizon.launcher.ui.mods.ModDetailsState
import java.util.concurrent.TimeUnit

/** Made up accounts, installations and mods for previews and tests. */
internal object SampleData {
    private fun ago(amount: Long, unit: TimeUnit): Long = System.currentTimeMillis() - unit.toMillis(amount)

    val microsoft = Account("RiverStone", AccountKind.Microsoft)
    val elyBy = Account("RiverStone", AccountKind.ElyBy, id = "RiverStone@ely.by")
    val offline = Account("OakAndIron", AccountKind.Offline)
    val demo = Account("JustLooking", AccountKind.Demo)
    val accounts = listOf(microsoft, elyBy, offline)

    val latest = Installation(
        id = "latest",
        name = "",
        versionId = VersionIds.LATEST_RELEASE,
        lastPlayedAt = ago(2, TimeUnit.HOURS),
    )
    val modded = Installation(
        id = "modded",
        name = "Modded with friends",
        versionId = "fabric-loader-0.16.10-1.21.4",
        lastPlayedAt = ago(3, TimeUnit.DAYS),
        gameFolder = "custom_instances/Modded with friends",
        rendererId = "opengles3_desktopgl_zink_kopper",
    )
    val classic = Installation(
        id = "classic",
        name = "The old survival world",
        versionId = "1.12.2-forge1.12.2-14.23.5.2859",
        lastPlayedAt = ago(40, TimeUnit.DAYS),
        runtimeName = "Internal-8",
        javaArguments = "-XX:+UseG1GC",
    )
    val snapshot = Installation(id = "snapshot", name = "", versionId = VersionIds.LATEST_SNAPSHOT)
    val installations = listOf(latest, modded, classic, snapshot)

    val rust = RustState(newest = RustRelease("0.9.3", size = 41_300_000, publishedAt = ago(8, TimeUnit.DAYS)))

    val catalog = VersionCatalogState(
        status = VersionCatalogState.Status.Ready,
        versions = listOf(
            version("1.21.5-rc1", VersionChannel.Snapshot, "2025-03-20"),
            version("25w10a", VersionChannel.Snapshot, "2025-03-04"),
            version("1.21.4", VersionChannel.Release, "2024-12-03"),
            version("1.21.3", VersionChannel.Release, "2024-10-23"),
            version("1.21.1", VersionChannel.Release, "2024-08-08"),
            version("1.20.6", VersionChannel.Release, "2024-04-29"),
            version("1.20.1", VersionChannel.Release, "2023-06-12"),
            version("1.19.4", VersionChannel.Release, "2023-03-14"),
            version("1.18.2", VersionChannel.Release, "2022-02-28"),
            version("1.16.5", VersionChannel.Release, "2021-01-14"),
            version("1.12.2", VersionChannel.Release, "2017-09-18"),
            version("1.8.9", VersionChannel.Release, "2015-12-03"),
            version("1.7.10", VersionChannel.Release, "2014-05-14"),
            version("b1.7.3", VersionChannel.OldBeta, "2011-07-07"),
            version("a1.2.6", VersionChannel.OldAlpha, "2010-12-02"),
        ),
        latestRelease = "1.21.4",
        latestSnapshot = "1.21.5-rc1",
        installed = setOf("1.21.4", "1.12.2", modded.versionId, classic.versionId),
    )

    val runtimes = listOf(JavaRuntime("Internal-21", "21.0.5", 21), JavaRuntime("Internal-8", "1.8.0_432", 8))

    val downloading =
        EngineTask(TaskKind.DownloadGame, progress = 0.42f, message = UiText.Plain("Downloading 1.21.4.jar (12.40 / 29.52 MB)"))

    val home = HomeState(
        loaded = true,
        account = microsoft,
        current = latest,
        installations = installations,
        catalog = catalog,
    )

    val mods = listOf(
        mod("Trail Map", "Quarry Works", 48_300_000, "Draws a map while you walk, with your own marks on it."),
        mod("Stone Core", "Quarry Works", 41_700_000, "Code that several other mods share."),
        mod("Far Fields", "Tamsin Vale", 23_900_000, "Shows land that is far away, without slowing the game down."),
        mod("Tidy Chests", "Boxwood", 17_200_000, "Sorts your chests and your backpack with one tap."),
        mod("Lantern Light", "Mira K.", 9_400_000, "Torches and lanterns light up the way while you carry them."),
        mod("Kelp Kitchen", "Saltwater Team", 6_100_000, "Forty new dishes, and the pots to cook them in."),
        mod("Copper Rails", "Ore & Iron", 2_800_000, "Faster minecarts, signals and stations for long railways."),
        mod("Turning Seasons", "Tamsin Vale", 1_300_000, "Leaves change their colours, and snow comes and goes."),
        mod("Soft Footsteps", "Mira K.", 870_000, "New sounds for every kind of ground."),
        mod("Blockwright", "Boxwood", 412_000, "Stairs, slabs and walls made of every block in the game."),
        mod("Bee Meadows", "Saltwater Team", 56_300, "More flowers, and bees that remember the way to your garden."),
        mod("Night Market", "Ore & Iron", 8_240, "Traders with lanterns come to your village after dark."),
    )

    val installedMods = listOf(
        InstalledMod(
            "big-backpacks-3.2.jar", "Big Backpacks", "3.2", setOf("big_backpacks"), setOf(ModLoader.Forge), size = 842_000,
        ),
        installed(mods[4], "1.9.0", enabled = false),
        installed(mods[1], "5.1.2"),
        installed(mods[0], "2.4.0"),
    )

    /** Trail Map has a newer version, and needs a mod that isn't there yet. */
    fun detailsOf(mod: Mod): ModDetails {
        val needs = listOf(mods[1], mods[2]).filter { it.name != mod.name }
        return ModDetails(
            mod = mod,
            versions = listOf(
                modVersion("2.5.0-beta.2", ReleaseKind.Beta, "2025-03-14", needs),
                modVersion("2.4.1", ReleaseKind.Release, "2025-02-02", needs),
                modVersion("2.4.0", ReleaseKind.Release, "2024-12-19", needs.take(1)),
                modVersion("2.4.0-alpha.1", ReleaseKind.Alpha, "2024-12-05", needs = emptyList()),
            ),
            needs = needs.associateBy { it.id },
        )
    }

    val modsOfModded = InstallationMods(modded, modded.modTarget, installed = installedMods)

    val trailMap = with(detailsOf(mods[0])) { ModDetailsState(mod.id, modsOfModded, mod, versions, needs) }

    private fun mod(name: String, author: String, downloads: Long, summary: String): Mod {
        val id = name.lowercase().replace(' ', '-')
        return Mod(
            id = ModId(ModSite.Modrinth, id),
            name = name,
            summary = summary,
            website = "https://example.com/$id",
            author = author,
            iconUrl = "https://example.com/$id.png",
            downloads = downloads,
            pictures = List(4) { "https://example.com/$id/$it.png" },
        )
    }

    private fun installed(mod: Mod, version: String, enabled: Boolean = true) = InstalledMod(
        fileName = "${mod.id.value}-$version.jar",
        name = mod.name,
        version = version,
        ids = setOf(mod.id.value),
        loaders = setOf(ModLoader.Fabric, ModLoader.Quilt),
        enabled = enabled,
        size = 1_340_000,
        icon = mod.iconUrl,
        origin = ModOrigin(mod.id, versionId = version),
    )

    private fun modVersion(name: String, kind: ReleaseKind, date: String, needs: List<Mod>) = ModVersion(
        id = name,
        name = name,
        kind = kind,
        publishedAt = IsoDates.parse(date),
        file = ModFile("$name.jar", "https://example.com/$name.jar", size = 1_340_000, sha1 = null),
        needs = needs.map { ModNeed(it.id) },
    )

    private fun version(id: String, channel: VersionChannel, date: String) = GameVersion(id, channel, IsoDates.parse(date))
}
