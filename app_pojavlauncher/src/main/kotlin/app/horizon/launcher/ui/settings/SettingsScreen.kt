package app.horizon.launcher.ui.settings

import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.material3.ListItemShapes
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.SegmentedListItem
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.tooling.preview.Preview
import androidx.compose.ui.unit.dp
import app.horizon.launcher.ui.components.Group
import app.horizon.launcher.ui.components.ListPage
import app.horizon.launcher.ui.components.Symbol
import app.horizon.launcher.ui.components.readableWidth
import app.horizon.launcher.ui.components.rowColors
import app.horizon.launcher.ui.navigation.SettingsPage
import app.horizon.launcher.ui.theme.LauncherTheme
import net.kdt.pojavlaunch.R

/** The list of settings pages. On wide screens the open page is next to it. */
@Composable
fun SettingsScreen(
    openPage: SettingsPage?,
    modifier: Modifier = Modifier,
    onOpen: (SettingsPage) -> Unit = {},
) {
    ListPage(title = stringResource(R.string.ui_nav_settings), modifier = modifier) {
        item {
            Column(Modifier.readableWidth(), verticalArrangement = Arrangement.spacedBy(16.dp)) {
                SettingsPage.entries.groupBy { it.section }.values.forEach { pages ->
                    Group {
                        pages.forEach { page ->
                            item { shapes -> PageRow(page, page == openPage, shapes, onClick = { onOpen(page) }) }
                        }
                    }
                }
            }
        }
    }
}

/** Pages of the same section are shown as one group. */
private val SettingsPage.section: Int
    get() = when (this) {
        SettingsPage.Appearance, SettingsPage.Language -> 0
        SettingsPage.Performance, SettingsPage.Controls, SettingsPage.Java, SettingsPage.Files -> 1
        SettingsPage.About -> 2
    }

@Composable
private fun PageRow(page: SettingsPage, selected: Boolean, shapes: ListItemShapes, onClick: () -> Unit) {
    SegmentedListItem(
        selected = selected,
        onClick = onClick,
        shapes = shapes,
        leadingContent = {
            Box(
                Modifier.size(40.dp).clip(CircleShape).background(MaterialTheme.colorScheme.primaryContainer),
                contentAlignment = Alignment.Center,
            ) {
                Symbol(page.icon, tint = MaterialTheme.colorScheme.onPrimaryContainer)
            }
        },
        supportingContent = { Text(stringResource(page.text)) },
        verticalAlignment = Alignment.CenterVertically,
        colors = rowColors(),
    ) { Text(stringResource(page.title)) }
}

@Preview
@Composable
private fun SettingsScreenPreview() = LauncherTheme { SettingsScreen(openPage = null) }
