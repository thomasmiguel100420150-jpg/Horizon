package app.horizon.launcher.engine.amethyst

import app.horizon.launcher.engine.GameVersion
import app.horizon.launcher.engine.IsoDates
import app.horizon.launcher.engine.LoaderVersion
import app.horizon.launcher.engine.ModLoader
import app.horizon.launcher.engine.VersionCatalog
import app.horizon.launcher.engine.VersionCatalogState
import app.horizon.launcher.engine.VersionChannel
import app.horizon.launcher.engine.VersionIds
import app.horizon.launcher.engine.VersionOrder
import java.io.File
import java.io.IOException
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.flow.update
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext
import net.kdt.pojavlaunch.JMinecraftVersionList
import net.kdt.pojavlaunch.Tools
import net.kdt.pojavlaunch.extra.ExtraConstants
import net.kdt.pojavlaunch.extra.ExtraCore
import net.kdt.pojavlaunch.fragments.NeoForgeInstallFragment
import net.kdt.pojavlaunch.modloaders.FabriclikeUtils
import net.kdt.pojavlaunch.modloaders.ForgeUtils
import net.kdt.pojavlaunch.tasks.AsyncVersionList

internal class EngineVersions(private val scope: CoroutineScope) : VersionCatalog {
    private val _state = MutableStateFlow(VersionCatalogState())
    override val state: StateFlow<VersionCatalogState> = _state.asStateFlow()

    override fun refresh() {
        refreshInstalled()
        _state.update { if (it.versions.isEmpty()) it.copy(status = VersionCatalogState.Status.Loading) else it }
        // The engine calls back twice when it had to throw away a damaged file: with null, then with the list.
        AsyncVersionList().getVersionList(::publish, false)
    }

    fun refreshInstalled() {
        scope.launch(Dispatchers.IO) {
            val installed = File(Tools.DIR_HOME_VERSION).listFiles().orEmpty()
                .filter { File(it, "${it.name}.json").length() > 0 }
                .mapTo(HashSet()) { it.name }
            _state.update { it.copy(installed = installed) }
        }
    }

    private fun publish(list: JMinecraftVersionList?) {
        val versions = list?.versions.orEmpty().mapNotNull { it?.toGameVersion() }
        if (list == null || versions.isEmpty()) {
            _state.update { if (it.versions.isEmpty()) it.copy(status = VersionCatalogState.Status.Unavailable) else it }
            return
        }
        // The engine looks versions up here when it downloads or starts the game.
        ExtraCore.setValue(ExtraConstants.RELEASE_TABLE, list)
        _state.update {
            it.copy(
                status = VersionCatalogState.Status.Ready,
                versions = versions,
                latestRelease = list.latest?.get("release"),
                latestSnapshot = list.latest?.get("snapshot"),
            )
        }
    }

    private fun JMinecraftVersionList.Version.toGameVersion(): GameVersion? {
        val channel = when (type) {
            "release" -> VersionChannel.Release
            "snapshot" -> VersionChannel.Snapshot
            "old_beta" -> VersionChannel.OldBeta
            "old_alpha" -> VersionChannel.OldAlpha
            else -> return null
        }
        return GameVersion(id ?: return null, channel, IsoDates.parse(releaseTime))
    }

    override suspend fun loaderVersions(loader: ModLoader, gameVersion: String): List<LoaderVersion> =
        withContext(Dispatchers.IO) {
            when (loader) {
                ModLoader.Vanilla, ModLoader.OptiFine -> emptyList()
                ModLoader.Fabric -> fabricLikeVersions(FabriclikeUtils.FABRIC_UTILS, gameVersion)
                ModLoader.Quilt -> fabricLikeVersions(FabriclikeUtils.QUILT_UTILS, gameVersion)
                ModLoader.Forge -> ForgeUtils.downloadForgeVersions().orUnreadable()
                    .filter { VersionIds.forgeGameVersion(it) == gameVersion }
                    .map { LoaderVersion(id = it, label = it.removePrefix("$gameVersion-").removeSuffix("-$gameVersion")) }
                ModLoader.NeoForge -> NeoForgeInstallFragment.downloadNeoForgeVersions().orUnreadable()
                    .filter { VersionIds.neoForgeGameVersion(it) == gameVersion }
                    .map { LoaderVersion(id = it, stable = !it.contains("alpha") && !it.contains("beta")) }
            }.sortedWith(compareByDescending(VersionOrder) { it.label })
        }

    private fun fabricLikeVersions(source: FabriclikeUtils, gameVersion: String): List<LoaderVersion> =
        source.downloadLoaderVersions(gameVersion)?.toList().orUnreadable()
            .map { LoaderVersion(id = it.version, stable = it.stable) }

    private fun <T> List<T>?.orUnreadable(): List<T> = this ?: throw IOException("The version list can't be read")
}
