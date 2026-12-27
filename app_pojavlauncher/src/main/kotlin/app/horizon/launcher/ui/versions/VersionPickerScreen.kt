package app.horizon.launcher.ui.versions

import androidx.annotation.DrawableRes
import androidx.compose.foundation.horizontalScroll
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.lazy.LazyListScope
import androidx.compose.foundation.lazy.itemsIndexed
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.foundation.text.input.TextFieldLineLimits
import androidx.compose.foundation.text.input.TextFieldState
import androidx.compose.foundation.text.input.clearText
import androidx.compose.foundation.text.input.rememberTextFieldState
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.CircularWavyProgressIndicator
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.ExperimentalMaterial3ExpressiveApi
import androidx.compose.material3.FilterChip
import androidx.compose.material3.FilterChipDefaults
import androidx.compose.material3.ListItemDefaults
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.SegmentedListItem
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.material3.TextField
import androidx.compose.material3.TextFieldDefaults
import androidx.compose.runtime.Composable
import androidx.compose.runtime.derivedStateOf
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.text.input.ImeAction
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.tooling.preview.Preview
import androidx.compose.ui.unit.dp
import app.horizon.launcher.engine.VersionCatalogState
import app.horizon.launcher.engine.VersionIds
import app.horizon.launcher.ui.SampleData
import app.horizon.launcher.ui.components.ActionIconButton
import app.horizon.launcher.ui.components.GroupTitle
import app.horizon.launcher.ui.components.ListPage
import app.horizon.launcher.ui.components.Notice
import app.horizon.launcher.ui.components.Symbol
import app.horizon.launcher.ui.components.dateText
import app.horizon.launcher.ui.components.readableWidth
import app.horizon.launcher.ui.components.rowColors
import app.horizon.launcher.ui.components.versionTitle
import app.horizon.launcher.ui.theme.LauncherTheme
import app.horizon.launcher.ui.theme.rowColor
import net.kdt.pojavlaunch.R

/** Every Minecraft version, with the newest ones on top. */
@Composable
fun VersionPickerScreen(
    catalog: VersionCatalogState,
    /** The version in use now, when there is one. */
    selected: String?,
    modifier: Modifier = Modifier,
    initialFilter: VersionFilter = VersionFilter.Releases,
    search: TextFieldState = rememberTextFieldState(),
    onBack: () -> Unit = {},
    onRetry: () -> Unit = {},
    onPick: (versionId: String) -> Unit = {},
) {
    var filter by rememberSaveable { mutableStateOf(initialFilter) }
    val query = search.text.toString()
    val rows by remember(catalog) { derivedStateOf { versionRows(catalog, filter, search.text.toString()) } }

    ListPage(title = stringResource(R.string.ui_choose_version), modifier = modifier, onBack = onBack) {
        item(key = "search") { SearchField(search, Modifier.readableWidth()) }
        item(key = "filters") { Filters(filter, { filter = it }, Modifier.readableWidth()) }
        if (query.isBlank() && filter != VersionFilter.Old && filter != VersionFilter.Installed) {
            latest(catalog, selected, onPick)
        }
        when {
            rows.isNotEmpty() -> {
                if (query.isBlank() && filter != VersionFilter.Installed) {
                    item(key = "all") { GroupTitle(stringResource(R.string.ui_all_versions), Modifier.readableWidth()) }
                }
                itemsIndexed(rows, key = { _, it -> it.id }) { index, row ->
                    VersionItem(
                        title = row.title,
                        text = row.releasedAt?.let { dateText(it) },
                        icon = null,
                        installed = row.installed,
                        selected = row.id == selected,
                        index = index,
                        count = rows.size,
                        onClick = { onPick(row.id) },
                    )
                }
            }
            catalog.status == VersionCatalogState.Status.Loading && filter != VersionFilter.Installed ->
                item(key = "loading") {
                    Box(Modifier.fillMaxWidth().padding(48.dp), contentAlignment = Alignment.Center) {
                        CircularWavyProgressIndicator()
                    }
                }
            catalog.status == VersionCatalogState.Status.Unavailable && filter != VersionFilter.Installed ->
                item(key = "unavailable") { ListUnavailable(onRetry, Modifier.readableWidth().padding(top = 16.dp)) }
            else -> item(key = "nothing") {
                Text(
                    stringResource(if (query.isBlank()) R.string.ui_versions_none_installed else R.string.ui_versions_none_found),
                    modifier = Modifier.readableWidth().padding(horizontal = 16.dp, vertical = 32.dp),
                    style = MaterialTheme.typography.bodyLarge,
                    color = MaterialTheme.colorScheme.onSurfaceVariant,
                )
            }
        }
    }
}

private fun LazyListScope.latest(catalog: VersionCatalogState, selected: String?, onPick: (String) -> Unit) {
    val versions = listOf(VersionIds.LATEST_RELEASE, VersionIds.LATEST_SNAPSHOT)
    itemsIndexed(versions, key = { _, id -> id }) { index, id ->
        val number = catalog.resolve(id)
        VersionItem(
            title = versionTitle(id),
            text = if (number == null) {
                stringResource(R.string.ui_always_newest)
            } else {
                stringResource(R.string.ui_always_newest_now, number)
            },
            icon = R.drawable.sym_star_fill,
            installed = false,
            selected = id == selected,
            index = index,
            count = versions.size,
            onClick = { onPick(id) },
        )
    }
}

@Composable
private fun VersionItem(
    title: String,
    text: String?,
    @DrawableRes icon: Int?,
    installed: Boolean,
    selected: Boolean,
    index: Int,
    count: Int,
    onClick: () -> Unit,
) {
    SegmentedListItem(
        selected = selected,
        onClick = onClick,
        shapes = ListItemDefaults.segmentedShapes(index, count),
        modifier = Modifier.readableWidth().padding(bottom = ListItemDefaults.SegmentedGap),
        leadingContent = icon?.let { { Symbol(it, tint = MaterialTheme.colorScheme.tertiary) } },
        supportingContent = text?.let { { Text(it) } },
        trailingContent = if (installed) ({ InstalledLabel() }) else null,
        verticalAlignment = Alignment.CenterVertically,
        colors = rowColors(),
    ) { Text(title, maxLines = 1, overflow = TextOverflow.Ellipsis) }
}

@Composable
private fun InstalledLabel() {
    Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(4.dp)) {
        Symbol(R.drawable.sym_check_circle_fill, Modifier.size(18.dp), tint = MaterialTheme.colorScheme.primary)
        Text(
            stringResource(R.string.ui_installed),
            style = MaterialTheme.typography.labelMedium,
            color = MaterialTheme.colorScheme.primary,
        )
    }
}

@OptIn(ExperimentalMaterial3Api::class)
@Composable
private fun SearchField(state: TextFieldState, modifier: Modifier) {
    TextField(
        state = state,
        modifier = modifier,
        placeholder = { Text(stringResource(R.string.ui_search_versions)) },
        leadingIcon = { Symbol(R.drawable.sym_search) },
        trailingIcon = {
            if (state.text.isNotEmpty()) {
                ActionIconButton(R.drawable.sym_close, stringResource(R.string.ui_clear), { state.clearText() })
            }
        },
        lineLimits = TextFieldLineLimits.SingleLine,
        keyboardOptions = KeyboardOptions(autoCorrectEnabled = false, imeAction = ImeAction.Search),
        shape = MaterialTheme.shapes.extraLarge,
        colors = TextFieldDefaults.colors(
            focusedContainerColor = MaterialTheme.colorScheme.rowColor,
            unfocusedContainerColor = MaterialTheme.colorScheme.rowColor,
            focusedIndicatorColor = Color.Transparent,
            unfocusedIndicatorColor = Color.Transparent,
        ),
    )
}

@Composable
private fun Filters(selected: VersionFilter, onSelect: (VersionFilter) -> Unit, modifier: Modifier) {
    Row(
        modifier.padding(vertical = 8.dp).horizontalScroll(rememberScrollState()),
        horizontalArrangement = Arrangement.spacedBy(8.dp),
    ) {
        VersionFilter.entries.forEach { filter ->
            FilterChip(
                selected = filter == selected,
                onClick = { onSelect(filter) },
                label = { Text(stringResource(filter.label)) },
                shapes = FilterChipDefaults.shapes(),
                leadingIcon = if (filter == selected) ({ Symbol(R.drawable.sym_check, Modifier.size(18.dp)) }) else null,
            )
        }
    }
}

@OptIn(ExperimentalMaterial3ExpressiveApi::class)
@Composable
private fun ListUnavailable(onRetry: () -> Unit, modifier: Modifier) {
    Notice(
        icon = R.drawable.sym_cloud_off,
        title = stringResource(R.string.ui_versions_unavailable_title),
        text = stringResource(R.string.ui_versions_unavailable_text),
        modifier = modifier,
        action = {
            TextButton(onClick = onRetry, shapes = ButtonDefaults.shapes()) { Text(stringResource(R.string.ui_try_again)) }
        },
    )
}

@Preview
@Composable
private fun VersionPickerScreenPreview() = LauncherTheme {
    VersionPickerScreen(SampleData.catalog, selected = VersionIds.LATEST_RELEASE)
}
