package app.horizon.launcher.ui.mods

import app.horizon.launcher.LauncherServices
import app.horizon.launcher.engine.InstalledMod
import app.horizon.launcher.engine.Installation
import app.horizon.launcher.engine.Mod
import app.horizon.launcher.engine.ModDownload
import app.horizon.launcher.engine.ModId
import app.horizon.launcher.engine.ModTarget
import app.horizon.launcher.engine.modTarget
import kotlinx.coroutines.flow.Flow
import kotlinx.coroutines.flow.combine

/** What has to happen before an installation can get mods. */
enum class ModsHurdle { FullGame, ModLoader }

/** What the launcher does with a mod at the moment. */
sealed interface ModStatus {
    data object Missing : ModStatus
    data class Installed(val mod: InstalledMod) : ModStatus

    /** [progress] is null while it waits for its turn. */
    data class Downloading(val progress: Float?) : ModStatus
}

/** An installation with its mods, for the screens that look for more. */
data class InstallationMods(
    /** Null once it is deleted. */
    val installation: Installation? = null,
    /** What the mods have to work with. Null while nobody knows which version the latest one is. */
    val target: ModTarget? = null,
    /** Null when mods can be added. */
    val hurdle: ModsHurdle? = null,
    /** Null until the folder has been read. */
    val installed: List<InstalledMod>? = null,
    /** True when other installations load the same mods. */
    val isShared: Boolean = false,
    private val downloads: List<ModDownload> = emptyList(),
) {
    private val installedById = installed.orEmpty().filter { it.origin != null }.associateBy { it.origin?.mod }
    private val downloadsById = downloads.associateBy { it.mod }

    fun statusOf(mod: ModId): ModStatus {
        downloadsById[mod]?.let { return ModStatus.Downloading(it.progress) }
        return installedById[mod]?.let(ModStatus::Installed) ?: ModStatus.Missing
    }

    /** The mods in [needed] that still have to be added. */
    fun missing(needed: Collection<Mod>): List<Mod> =
        needed.filter { (statusOf(it.id) as? ModStatus.Installed)?.mod?.enabled != true }
}

internal fun LauncherServices.modsOf(installationId: String): Flow<InstallationMods> =
    combine(installations.state, versions.state, accounts.state, mods.state) { _, _, _, _ -> currentModsOf(installationId) }

internal fun LauncherServices.currentModsOf(installationId: String): InstallationMods {
    val all = installations.state.value.installations
    val installation = all.firstOrNull { it.id == installationId } ?: return InstallationMods()
    val gameVersion = installation.label.gameVersion ?: versions.state.value.resolve(installation.versionId)
    return InstallationMods(
        installation = installation,
        target = installation.modTarget ?: gameVersion?.let(ModTarget::suggestedFor),
        hurdle = when {
            !accounts.state.value.canUseMods -> ModsHurdle.FullGame
            installation.modTarget == null -> ModsHurdle.ModLoader
            else -> null
        },
        installed = mods.state.value.installed[installation.gameFolder],
        isShared = all.any { it.id != installationId && it.gameFolder == installation.gameFolder && it.modTarget != null },
        downloads = mods.state.value.downloads.filter { it.folder == installation.gameFolder },
    )
}
