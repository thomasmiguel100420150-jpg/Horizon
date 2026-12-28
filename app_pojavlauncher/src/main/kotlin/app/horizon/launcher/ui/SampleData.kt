package app.horizon.launcher.ui

import app.horizon.launcher.engine.Account
import app.horizon.launcher.engine.AccountKind
import app.horizon.launcher.engine.EngineTask
import app.horizon.launcher.engine.GameVersion
import app.horizon.launcher.engine.Installation
import app.horizon.launcher.engine.IsoDates
import app.horizon.launcher.engine.JavaRuntime
import app.horizon.launcher.engine.TaskKind
import app.horizon.launcher.engine.UiText
import app.horizon.launcher.engine.VersionCatalogState
import app.horizon.launcher.engine.VersionChannel
import app.horizon.launcher.engine.VersionIds
import app.horizon.launcher.ui.home.HomeState
import java.util.concurrent.TimeUnit

/** Made up accounts and installations for previews and tests. */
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

    private fun version(id: String, channel: VersionChannel, date: String) = GameVersion(id, channel, IsoDates.parse(date))
}
