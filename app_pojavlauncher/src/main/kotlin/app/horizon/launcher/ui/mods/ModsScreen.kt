package app.horizon.launcher.ui.mods

import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.lazy.LazyListScope
import androidx.compose.foundation.lazy.LazyListState
import androidx.compose.foundation.lazy.itemsIndexed
import androidx.compose.foundation.lazy.rememberLazyListState
import androidx.compose.foundation.text.input.TextFieldState
import androidx.compose.foundation.text.input.rememberTextFieldState
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.ExperimentalMaterial3ExpressiveApi
import androidx.compose.material3.ExtendedFloatingActionButton
import androidx.compose.material3.FilledTonalButton
import androidx.compose.material3.Icon
import androidx.compose.material3.ListItemDefaults
import androidx.compose.material3.ListItemShapes
import androidx.compose.material3.LoadingIndicator
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.SegmentedListItem
import androidx.compose.material3.Switch
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberUpdatedState
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.runtime.snapshotFlow
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.alpha
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.tooling.preview.Preview
import androidx.compose.ui.unit.dp
import app.horizon.launcher.engine.InstalledMod
import app.horizon.launcher.engine.Mod
import app.horizon.launcher.engine.ModId
import app.horizon.launcher.engine.ModSite
import app.horizon.launcher.engine.ModTarget
import app.horizon.launcher.ui.SampleData
import app.horizon.launcher.ui.components.ActionIconButton
import app.horizon.launcher.ui.components.Choice
import app.horizon.launcher.ui.components.ChoiceButtons
import app.horizon.launcher.ui.components.EmptyContent
import app.horizon.launcher.ui.components.EmptyState
import app.horizon.launcher.ui.components.ListPage
import app.horizon.launcher.ui.components.Notice
import app.horizon.launcher.ui.components.Page
import app.horizon.launcher.ui.components.SEPARATOR
import app.horizon.launcher.ui.components.SearchField
import app.horizon.launcher.ui.components.listText
import app.horizon.launcher.ui.components.readableWidth
import app.horizon.launcher.ui.components.rowColors
import app.horizon.launcher.ui.components.title
import app.horizon.launcher.ui.installations.ButtonContent
import app.horizon.launcher.ui.theme.LauncherTheme
import kotlinx.coroutines.flow.filter
import net.kdt.pojavlaunch.R

/** Mods from Modrinth and CurseForge for one installation, and the ones that it has. */
@Composable
fun ModsScreen(
    mods: InstallationMods,
    part: ModsPart,
    /** What the website of this [part] has. */
    search: ModSearchState,
    query: TextFieldState,
    modifier: Modifier = Modifier,
    /** The mod whose details are open next to the list. */
    openId: ModId? = null,
    onBack: (() -> Unit)? = null,
    onPart: (ModsPart) -> Unit = {},
    onOpen: (ModId) -> Unit = {},
    onAdd: (Mod) -> Unit = {},
    onCancel: (ModId) -> Unit = {},
    onLoadMore: () -> Unit = {},
    onRetry: () -> Unit = {},
    onKey: (String) -> Unit = {},
    onOpenWebsite: (url: String) -> Unit = {},
    onUnlockGame: () -> Unit = {},
    onNewInstallation: (ModTarget?) -> Unit = {},
    onOpenFolder: () -> Unit = {},
    onAddFiles: () -> Unit = {},
    onEnable: (InstalledMod, Boolean) -> Unit = { _, _ -> },
    onRemove: (InstalledMod) -> Unit = {},
) {
    val title = stringResource(R.string.ui_mods)
    val installation = mods.installation
    if (installation == null) {
        Page(title, modifier, onBack) {}
        return
    }
    val listState = rememberLazyListState()
    var removing by rememberSaveable { mutableStateOf<String?>(null) }
    val whenPossible = rememberHurdle(mods, onUnlockGame, onNewInstallation)
    val typed = query.text.toString().trim()
    val installed = remember(mods.installed, typed) {
        mods.installed?.filter { it.name.contains(typed, ignoreCase = true) || it.fileName.contains(typed, ignoreCase = true) }
    }

    ListPage(
        title = title,
        subtitle = listOfNotNull(installation.title(), mods.target?.title.takeIf { mods.hurdle != ModsHurdle.ModLoader })
            .distinct().joinToString(SEPARATOR),
        modifier = modifier,
        onBack = onBack,
        actions = { ActionIconButton(R.drawable.sym_folder_open, stringResource(R.string.ui_open_folder), onOpenFolder) },
        floatingActionButton = {
            if (part == ModsPart.Installed && !mods.installed.isNullOrEmpty()) AddFilesButton(onClick = { whenPossible(onAddFiles) })
        },
        bottomPadding = if (part == ModsPart.Installed) 96.dp else 24.dp,
        listState = listState,
    ) {
        if (mods.hurdle != null) {
            item(key = "hurdle") {
                HurdleNotice(mods, onUnlockGame, onNewInstallation, Modifier.readableWidth().padding(bottom = 16.dp))
            }
        }
        item(key = "search") {
            SearchField(
                query,
                stringResource(R.string.ui_mods_search),
                Modifier.readableWidth(),
                busy = part.site != null && search.loading && search.mods.isNotEmpty(),
            )
        }
        item(key = "parts") {
            ChoiceButtons(
                choices = ModsPart.entries.map { Choice(it, it.site?.title ?: stringResource(R.string.ui_mods_installed)) },
                selected = part,
                onSelect = onPart,
                modifier = Modifier.readableWidth().padding(vertical = 16.dp),
            )
        }
        if (part.site != null) {
            found(
                part.site, mods, search, openId, onOpen,
                onAdd = { mod -> whenPossible { onAdd(mod) } },
                onCancel, onRetry, onKey, onOpenWebsite,
            )
        } else if (installed != null) {
            installed(
                mods, installed, openId, onOpen,
                onAddFiles = { whenPossible(onAddFiles) },
                onCancel, onEnable,
                onAskToRemove = { removing = it.fileName },
            )
        }
    }
    LoadMore(listState, enabled = part.site != null && search.canLoadMore, onLoadMore)

    mods.installed?.firstOrNull { it.fileName == removing }?.let { mod ->
        RemoveModDialog(mod, onRemove = { onRemove(mod) }, onDismiss = { removing = null })
    }
}

/** Asks for more before the player reaches the end of the list. */
@Composable
private fun LoadMore(listState: LazyListState, enabled: Boolean, onLoadMore: () -> Unit) {
    val loadMore by rememberUpdatedState(onLoadMore)
    LaunchedEffect(listState, enabled) {
        if (!enabled) return@LaunchedEffect
        snapshotFlow {
            val lastShown = listState.layoutInfo.visibleItemsInfo.lastOrNull()?.index ?: 0
            lastShown >= listState.layoutInfo.totalItemsCount - ROWS_AHEAD
        }.filter { it }.collect { loadMore() }
    }
}

private const val ROWS_AHEAD = 10

private fun LazyListScope.found(
    site: ModSite,
    mods: InstallationMods,
    search: ModSearchState,
    openId: ModId?,
    onOpen: (ModId) -> Unit,
    onAdd: (Mod) -> Unit,
    onCancel: (ModId) -> Unit,
    onRetry: () -> Unit,
    onKey: (String) -> Unit,
    onOpenWebsite: (String) -> Unit,
) {
    when {
        search.mods.isNotEmpty() -> {
            itemsIndexed(search.mods, key = { _, mod -> mod.id.toString() }, contentType = { _, _ -> "found" }) { index, mod ->
                FoundRow(
                    mod = mod,
                    status = mods.statusOf(mod.id),
                    shapes = ListItemDefaults.segmentedShapes(index, search.mods.size),
                    selected = mod.id == openId,
                    onClick = { onOpen(mod.id) },
                    onAdd = { onAdd(mod) },
                    onCancel = { onCancel(mod.id) },
                    modifier = Modifier.readableWidth().padding(bottom = ListItemDefaults.SegmentedGap),
                )
            }
            if (search.problem != null) {
                item(key = "failed") {
                    LoadMoreFailed(site, onRetry, Modifier.readableWidth().padding(top = 16.dp))
                }
            } else if (search.next != null) {
                item(key = "more") { Loading(Modifier.padding(16.dp)) }
            }
        }
        search.problem != null ->
            item(key = "problem $site") { SiteProblemContent(site, search.problem, Modifier, onRetry, onKey, onOpenWebsite) }
        search.loading -> item(key = "loading") { Loading(Modifier.padding(48.dp)) }
        else -> item(key = "nothing") {
            EmptyContent(
                icon = R.drawable.sym_search,
                title = stringResource(R.string.ui_mods_none_found_title),
                text = stringResource(R.string.ui_mods_none_found_text, mods.target?.title.orEmpty()),
            )
        }
    }
}

@OptIn(ExperimentalMaterial3ExpressiveApi::class)
@Composable
internal fun Loading(modifier: Modifier = Modifier) {
    Box(modifier.fillMaxWidth(), contentAlignment = Alignment.Center) { LoadingIndicator() }
}

@OptIn(ExperimentalMaterial3ExpressiveApi::class)
@Composable
private fun LoadMoreFailed(site: ModSite, onRetry: () -> Unit, modifier: Modifier) {
    Notice(
        icon = R.drawable.sym_cloud_off,
        text = stringResource(R.string.ui_site_no_connection_title, site.title),
        modifier = modifier,
        action = {
            TextButton(onClick = onRetry, shapes = ButtonDefaults.shapes()) { Text(stringResource(R.string.ui_try_again)) }
        },
    )
}

@Composable
private fun FoundRow(
    mod: Mod,
    status: ModStatus,
    shapes: ListItemShapes,
    selected: Boolean,
    onClick: () -> Unit,
    onAdd: () -> Unit,
    onCancel: () -> Unit,
    modifier: Modifier,
) {
    SegmentedListItem(
        selected = selected,
        onClick = onClick,
        shapes = shapes,
        modifier = modifier,
        leadingContent = { ModPicture(mod.iconUrl) },
        trailingContent = { ModStatusButton(mod.name, status, onAdd, onCancel) },
        supportingContent = {
            Column {
                Text(modFacts(mod.author, mod.downloads), maxLines = 2, overflow = TextOverflow.Ellipsis)
                Text(mod.summary, Modifier.padding(top = 4.dp), maxLines = 2, overflow = TextOverflow.Ellipsis)
            }
        },
        verticalAlignment = Alignment.CenterVertically,
        colors = rowColors(),
    ) {
        Text(mod.name, style = MaterialTheme.typography.titleMedium, maxLines = 2, overflow = TextOverflow.Ellipsis)
    }
}

private fun LazyListScope.installed(
    mods: InstallationMods,
    /** The ones that the player looks for. */
    shown: List<InstalledMod>,
    openId: ModId?,
    onOpen: (ModId) -> Unit,
    onAddFiles: () -> Unit,
    onCancel: (ModId) -> Unit,
    onEnable: (InstalledMod, Boolean) -> Unit,
    onAskToRemove: (InstalledMod) -> Unit,
) {
    if (mods.installed.isNullOrEmpty()) {
        item(key = "none") { NoMods(onAddFiles) }
        return
    }
    if (shown.isEmpty()) {
        item(key = "no match") {
            Text(
                stringResource(R.string.ui_mods_none_match),
                modifier = Modifier.readableWidth().padding(horizontal = 16.dp, vertical = 32.dp),
                style = MaterialTheme.typography.bodyLarge,
                color = MaterialTheme.colorScheme.onSurfaceVariant,
            )
        }
        return
    }
    itemsIndexed(shown, key = { _, mod -> mod.fileName }, contentType = { _, _ -> "installed" }) { index, mod ->
        val id = mod.origin?.mod
        InstalledRow(
            mod = mod,
            // Without a mod loader nothing fits yet, and that's what the notice on top is about.
            target = mods.target.takeIf { mods.hurdle != ModsHurdle.ModLoader },
            status = id?.let(mods::statusOf),
            shapes = ListItemDefaults.segmentedShapes(index, shown.size),
            selected = id != null && id == openId,
            onClick = { if (id != null) onOpen(id) else onAskToRemove(mod) },
            onEnable = { onEnable(mod, it) },
            onCancel = { id?.let(onCancel) },
            modifier = Modifier.animateItem().readableWidth().padding(bottom = ListItemDefaults.SegmentedGap),
        )
    }
    if (mods.isShared) {
        item(key = "shared") {
            Text(
                stringResource(R.string.ui_mods_shared),
                modifier = Modifier.readableWidth().padding(horizontal = 16.dp, vertical = 8.dp),
                style = MaterialTheme.typography.bodyMedium,
                color = MaterialTheme.colorScheme.onSurfaceVariant,
            )
        }
    }
}

@Composable
private fun InstalledRow(
    mod: InstalledMod,
    target: ModTarget?,
    status: ModStatus?,
    shapes: ListItemShapes,
    selected: Boolean,
    onClick: () -> Unit,
    onEnable: (Boolean) -> Unit,
    onCancel: () -> Unit,
    modifier: Modifier,
) {
    val fits = target == null || mod.loaders.isEmpty() || mod.loaders.any { it in target.loaders }
    SegmentedListItem(
        selected = selected,
        onClick = onClick,
        shapes = shapes,
        modifier = modifier,
        leadingContent = { ModPicture(mod.icon, Modifier.alpha(if (mod.enabled) 1f else SWITCHED_OFF)) },
        trailingContent = {
            if (status is ModStatus.Downloading) {
                ModStatusButton(mod.name, status, onAdd = {}, onCancel = onCancel)
            } else {
                Switch(mod.enabled, onEnable, Modifier.semantics { contentDescription = mod.name })
            }
        },
        supportingContent = {
            if (fits) {
                Text(mod.version ?: mod.fileName, maxLines = 1, overflow = TextOverflow.Ellipsis)
            } else {
                val loaders = listText(mod.loaders.map { it.displayName })
                Text(stringResource(R.string.ui_mod_made_for, loaders), color = MaterialTheme.colorScheme.error)
            }
        },
        verticalAlignment = Alignment.CenterVertically,
        colors = rowColors(),
    ) {
        Text(mod.name, style = MaterialTheme.typography.titleMedium, maxLines = 2, overflow = TextOverflow.Ellipsis)
    }
}

private const val SWITCHED_OFF = 0.4f

@OptIn(ExperimentalMaterial3ExpressiveApi::class)
@Composable
private fun NoMods(onAddFiles: () -> Unit) {
    EmptyContent(
        icon = R.drawable.sym_extension,
        title = stringResource(R.string.ui_mods_none_title),
        text = stringResource(R.string.ui_mods_none_text),
    ) {
        FilledTonalButton(onClick = onAddFiles, shapes = ButtonDefaults.shapes()) {
            ButtonContent(R.drawable.sym_upload_file, stringResource(R.string.ui_mods_add_files))
        }
    }
}

@Composable
private fun AddFilesButton(onClick: () -> Unit) {
    val label = stringResource(R.string.ui_mods_add_files)
    ExtendedFloatingActionButton(
        text = { Text(label) },
        // Screen readers only get the icon of this button, so that is where the label has to be.
        icon = { Icon(painterResource(R.drawable.sym_upload_file), contentDescription = label) },
        onClick = onClick,
    )
}

/** Shown next to the list when no mod is open. */
@Composable
fun NoModOpen(modifier: Modifier = Modifier) {
    Box(modifier) {
        EmptyState(
            icon = R.drawable.sym_extension,
            title = stringResource(R.string.ui_mods_pick_title),
            text = stringResource(R.string.ui_mods_pick_text),
        )
    }
}

@Preview
@Composable
private fun ModsScreenPreview() = LauncherTheme {
    ModsScreen(
        mods = SampleData.modsOfModded,
        part = ModsPart.Modrinth,
        search = ModSearchState(SampleData.mods, loading = false),
        query = rememberTextFieldState(),
        onBack = {},
    )
}

@Preview
@Composable
private fun InstalledModsPreview() = LauncherTheme {
    ModsScreen(
        mods = SampleData.modsOfModded,
        part = ModsPart.Installed,
        search = ModSearchState(),
        query = rememberTextFieldState(),
        onBack = {},
    )
}
