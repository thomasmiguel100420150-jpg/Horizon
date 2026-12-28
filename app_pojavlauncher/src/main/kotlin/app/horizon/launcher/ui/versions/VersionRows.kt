package app.horizon.launcher.ui.versions

import androidx.annotation.StringRes
import app.horizon.launcher.engine.ModLoader
import app.horizon.launcher.engine.VersionCatalogState
import app.horizon.launcher.engine.VersionChannel
import app.horizon.launcher.engine.VersionIds
import app.horizon.launcher.engine.VersionOrder
import net.kdt.pojavlaunch.R

enum class VersionFilter(@param:StringRes val label: Int) {
    Releases(R.string.ui_filter_releases),
    Snapshots(R.string.ui_filter_snapshots),
    Old(R.string.ui_filter_old),
    Installed(R.string.ui_filter_installed),
    ;

    companion object {
        /** The list that has [versionId] in it. */
        fun of(versionId: String?, catalog: VersionCatalogState): VersionFilter =
            when (catalog.versions.firstOrNull { it.id == versionId }?.channel) {
                VersionChannel.Snapshot -> Snapshots
                VersionChannel.OldBeta, VersionChannel.OldAlpha -> Old
                VersionChannel.Release -> Releases
                null -> if (versionId != null && versionId in catalog.installed) Installed else Releases
            }
    }
}

data class VersionRow(
    val id: String,
    val title: String,
    val releasedAt: Long?,
    val installed: Boolean,
)

/** The versions to list. A search looks at every version, whatever the filter is. */
fun versionRows(catalog: VersionCatalogState, filter: VersionFilter, query: String): List<VersionRow> {
    val listed = catalog.versions.associateBy { it.id }
    val fromCatalog = catalog.versions.map { version ->
        version.channel to VersionRow(version.id, version.id, version.releasedAt, version.id in catalog.installed)
    }
    // Versions made by mod loaders aren't in Mojang's list. Newest Minecraft version first.
    val others = catalog.installed.filter { it !in listed }
        .sortedWith(compareByDescending(VersionOrder) { VersionIds.describe(it).gameVersion ?: it })
        .map { VersionRow(it, titleOf(it), releasedAt = null, installed = true) }

    val words = query.trim().split(Regex("""\s+""")).filter { it.isNotEmpty() }
    if (words.isNotEmpty()) {
        return (others + fromCatalog.map { it.second }).filter { row ->
            words.all { row.title.contains(it, ignoreCase = true) || row.id.contains(it, ignoreCase = true) }
        }
    }
    return when (filter) {
        VersionFilter.Releases -> fromCatalog.filter { it.first == VersionChannel.Release }.map { it.second }
        VersionFilter.Snapshots -> fromCatalog.filter { it.first == VersionChannel.Snapshot }.map { it.second }
        VersionFilter.Old ->
            fromCatalog.filter { it.first == VersionChannel.OldBeta || it.first == VersionChannel.OldAlpha }.map { it.second }
        VersionFilter.Installed -> others + fromCatalog.map { it.second }.filter { it.installed }
    }
}

/** "Fabric 1.21.4 (0.16.10)" for a mod loader's version, and its id for all others. */
private fun titleOf(versionId: String): String {
    val label = VersionIds.describe(versionId)
    if (label.loader == ModLoader.Vanilla || label.gameVersion == null) return versionId
    return "${label.loader.displayName} ${label.gameVersion} (${label.loaderVersion})"
}
