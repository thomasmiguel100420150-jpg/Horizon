package app.horizon.launcher.ui.components

import androidx.compose.foundation.layout.Column
import androidx.compose.material3.ListItemShapes
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.SegmentedListItem
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.text.style.TextOverflow
import app.horizon.launcher.engine.Installation
import app.horizon.launcher.engine.ModLoader
import app.horizon.launcher.engine.VersionCatalogState
import app.horizon.launcher.engine.VersionIds
import app.horizon.launcher.engine.VersionLabel
import net.kdt.pojavlaunch.R

/** The name to show for an installation: the player's own, or else its version. */
@Composable
fun Installation.title(): String = name.ifBlank { versionTitle(versionId) }

/** "Latest release", "Minecraft 1.21.4" or "Fabric 1.21.4". */
@Composable
fun versionTitle(versionId: String): String = when (versionId) {
    VersionIds.LATEST_RELEASE -> stringResource(R.string.ui_latest_release)
    VersionIds.LATEST_SNAPSHOT -> stringResource(R.string.ui_latest_snapshot)
    else -> {
        val label = VersionIds.describe(versionId)
        val product = if (label.loader == ModLoader.Vanilla) MINECRAFT else label.loader.displayName
        "$product ${label.gameVersion ?: label.loaderVersion.orEmpty()}".trim()
    }
}

/** The line under the title: what exactly will run, without repeating the title. [short] is for lists. */
@Composable
fun Installation.subtitle(catalog: VersionCatalogState, short: Boolean = false): String {
    val named = name.isNotBlank()
    if (versionId == VersionIds.LATEST_RELEASE || versionId == VersionIds.LATEST_SNAPSHOT) {
        val number = catalog.resolve(versionId)
        return when {
            named -> listOfNotNull(versionTitle(versionId), number).joinToString(SEPARATOR)
            number != null -> "$MINECRAFT $number"
            else -> stringResource(R.string.ui_always_newest)
        }
    }
    val label = VersionIds.describe(versionId)
    if (label.loader == ModLoader.Vanilla) {
        return if (named) "$MINECRAFT ${label.gameVersion}" else stringResource(R.string.ui_vanilla)
    }
    val loader = label.loaderText()
    if (!named || label.gameVersion == null) return loader
    val game = if (short) label.gameVersion else "$MINECRAFT ${label.gameVersion}"
    return "$game$SEPARATOR$loader"
}

fun VersionLabel.loaderText(): String = listOfNotNull(loader.displayName, loaderVersion).joinToString(" ")

internal const val MINECRAFT = "Minecraft"
internal const val SEPARATOR = "  ·  "

/** One installation in a list. [trailing] usually holds its play button. */
@Composable
fun InstallationRow(
    installation: Installation,
    catalog: VersionCatalogState,
    shapes: ListItemShapes,
    onClick: () -> Unit,
    modifier: Modifier = Modifier,
    selected: Boolean = false,
    showLastPlayed: Boolean = true,
    trailing: @Composable (() -> Unit)? = null,
) {
    val subtitle = installation.subtitle(catalog, short = true)
    val lastPlayed = installation.lastPlayedAt?.takeIf { showLastPlayed }
        ?.let { stringResource(R.string.ui_last_played, relativeTimeText(it)) }
    SegmentedListItem(
        selected = selected,
        onClick = onClick,
        shapes = shapes,
        modifier = modifier,
        leadingContent = { InstallationTile(installation) },
        trailingContent = trailing,
        supportingContent = {
            Column {
                Text(subtitle, maxLines = 2, overflow = TextOverflow.Ellipsis)
                if (lastPlayed != null) Text(lastPlayed, maxLines = 2, overflow = TextOverflow.Ellipsis)
            }
        },
        verticalAlignment = Alignment.CenterVertically,
        colors = rowColors(),
    ) {
        Text(
            installation.title(),
            style = MaterialTheme.typography.titleMedium,
            maxLines = 2,
            overflow = TextOverflow.Ellipsis,
        )
    }
}
