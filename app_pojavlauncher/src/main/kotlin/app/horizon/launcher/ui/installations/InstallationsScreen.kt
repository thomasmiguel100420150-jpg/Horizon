package app.horizon.launcher.ui.installations

import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.lazy.itemsIndexed
import androidx.compose.foundation.lazy.rememberLazyListState
import androidx.compose.material3.ExtendedFloatingActionButton
import androidx.compose.material3.Icon
import androidx.compose.material3.ListItemDefaults
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.derivedStateOf
import androidx.compose.runtime.getValue
import androidx.compose.runtime.remember
import androidx.compose.ui.Modifier
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.tooling.preview.Preview
import androidx.compose.ui.unit.dp
import app.horizon.launcher.engine.Installation
import app.horizon.launcher.engine.VersionCatalogState
import app.horizon.launcher.ui.SampleData
import app.horizon.launcher.ui.components.InstallationRow
import app.horizon.launcher.ui.components.ListPage
import app.horizon.launcher.ui.components.Symbol
import app.horizon.launcher.ui.components.readableWidth
import app.horizon.launcher.ui.home.PlayRowButton
import app.horizon.launcher.ui.theme.LauncherTheme
import net.kdt.pojavlaunch.R

/** Every installation. Tapping one opens its details, next to the list when there is room. */
@Composable
fun InstallationsScreen(
    installations: List<Installation>,
    catalog: VersionCatalogState,
    /** The installation whose details are open next to the list. */
    openId: String?,
    canPlay: Boolean,
    modifier: Modifier = Modifier,
    onOpen: (installationId: String) -> Unit = {},
    onPlay: (installationId: String) -> Unit = {},
    onNew: () -> Unit = {},
) {
    val listState = rememberLazyListState()
    val atTop by remember { derivedStateOf { listState.firstVisibleItemIndex == 0 } }
    ListPage(
        title = stringResource(R.string.ui_nav_installations),
        modifier = modifier,
        listState = listState,
        bottomPadding = 96.dp,
        floatingActionButton = {
            val label = stringResource(R.string.ui_new_installation)
            ExtendedFloatingActionButton(
                text = { Text(label) },
                // Screen readers only get the icon of this button, so that is where the label has to be.
                icon = { Icon(painterResource(R.drawable.sym_add), contentDescription = label) },
                onClick = onNew,
                expanded = atTop,
            )
        },
    ) {
        itemsIndexed(installations, key = { _, it -> it.id }) { index, installation ->
            InstallationRow(
                installation = installation,
                catalog = catalog,
                shapes = ListItemDefaults.segmentedShapes(index, installations.size),
                onClick = { onOpen(installation.id) },
                modifier = Modifier
                    .animateItem()
                    .readableWidth()
                    .padding(bottom = ListItemDefaults.SegmentedGap),
                selected = installation.id == openId,
                trailing = { PlayRowButton(installation, enabled = canPlay, onPlay = onPlay) },
            )
        }
    }
}

@Preview
@Composable
private fun InstallationsScreenPreview() = LauncherTheme {
    InstallationsScreen(SampleData.installations, SampleData.catalog, openId = "modded", canPlay = true)
}
