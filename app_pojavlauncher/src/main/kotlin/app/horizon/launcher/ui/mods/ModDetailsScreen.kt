package app.horizon.launcher.ui.mods

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.lazy.LazyListScope
import androidx.compose.foundation.lazy.itemsIndexed
import androidx.compose.material3.Button
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.ExperimentalMaterial3ExpressiveApi
import androidx.compose.material3.FilledTonalButton
import androidx.compose.material3.LinearWavyProgressIndicator
import androidx.compose.material3.ListItemDefaults
import androidx.compose.material3.ListItemShapes
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.SegmentedListItem
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.material3.carousel.HorizontalMultiBrowseCarousel
import androidx.compose.material3.carousel.rememberCarouselState
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.tooling.preview.Preview
import androidx.compose.ui.unit.dp
import app.horizon.launcher.engine.ModTarget
import app.horizon.launcher.engine.ModVersion
import app.horizon.launcher.engine.ReleaseKind
import app.horizon.launcher.ui.SampleData
import app.horizon.launcher.ui.components.ActionIconButton
import app.horizon.launcher.ui.components.GroupTitle
import app.horizon.launcher.ui.components.ListPage
import app.horizon.launcher.ui.components.Notice
import app.horizon.launcher.ui.components.SEPARATOR
import app.horizon.launcher.ui.components.dateText
import app.horizon.launcher.ui.components.fileSizeText
import app.horizon.launcher.ui.components.listText
import app.horizon.launcher.ui.components.readableWidth
import app.horizon.launcher.ui.components.rowColors
import app.horizon.launcher.ui.installations.ButtonContent
import app.horizon.launcher.ui.theme.LauncherTheme
import app.horizon.launcher.ui.theme.rowColor
import net.kdt.pojavlaunch.R

/** What a mod does, and all of its versions for one installation. */
@Composable
fun ModDetailsScreen(
    state: ModDetailsState,
    modifier: Modifier = Modifier,
    /** Null when the list is visible next to this screen. */
    onBack: (() -> Unit)? = null,
    onAdd: (ModVersion?) -> Unit = {},
    onCancel: () -> Unit = {},
    onRemove: () -> Unit = {},
    onRetry: () -> Unit = {},
    onKey: (String) -> Unit = {},
    onOpenWebsite: (url: String) -> Unit = {},
    onUnlockGame: () -> Unit = {},
    onNewInstallation: (ModTarget?) -> Unit = {},
) {
    var removing by rememberSaveable { mutableStateOf(false) }
    val whenPossible = rememberHurdle(state.mods, onUnlockGame, onNewInstallation)
    val name = state.mod?.name ?: state.installed?.name.orEmpty()
    val pictures = state.mod?.pictures.orEmpty()

    ListPage(
        title = name,
        modifier = modifier,
        onBack = onBack,
        actions = {
            state.mod?.let { mod ->
                val label = stringResource(R.string.ui_mod_open_website, mod.id.site.title)
                ActionIconButton(R.drawable.sym_open_in_new, label, onClick = { onOpenWebsite(mod.website) })
            }
        },
    ) {
        item(key = "about") {
            About(
                state,
                onAdd = { whenPossible { onAdd(null) } },
                onCancel, onRemove = { removing = true }, Modifier.readableWidth(),
            )
        }
        if (state.mod?.isMadeForComputers == true) {
            item(key = "computers") {
                Notice(
                    icon = R.drawable.sym_warning,
                    text = stringResource(R.string.ui_mod_for_computers),
                    modifier = Modifier.readableWidth().padding(top = 16.dp),
                    containerColor = MaterialTheme.colorScheme.errorContainer,
                    contentColor = MaterialTheme.colorScheme.onErrorContainer,
                )
            }
        }
        if (pictures.isNotEmpty()) {
            item(key = "pictures") { Pictures(pictures, Modifier.readableWidth().padding(top = 16.dp)) }
        }
        if (state.problem != null) {
            item(key = "problem") {
                SiteProblemContent(state.id.site, state.problem, Modifier, onRetry, onKey, onOpenWebsite)
            }
        } else {
            versions(state, name, onAdd = { version -> whenPossible { onAdd(version) } })
        }
    }

    state.installed?.takeIf { removing }?.let { mod ->
        RemoveModDialog(mod, onRemove, onDismiss = { removing = false })
    }
}

@Composable
private fun About(
    state: ModDetailsState,
    onAdd: () -> Unit,
    onCancel: () -> Unit,
    onRemove: () -> Unit,
    modifier: Modifier,
) {
    val mod = state.mod
    Surface(modifier, shape = MaterialTheme.shapes.extraLargeIncreased, color = MaterialTheme.colorScheme.rowColor) {
        Column(Modifier.padding(24.dp), verticalArrangement = Arrangement.spacedBy(16.dp)) {
            Row(verticalAlignment = Alignment.CenterVertically) {
                ModPicture(mod?.iconUrl ?: state.installed?.icon, size = 72.dp, shape = MaterialTheme.shapes.largeIncreased)
                Spacer(Modifier.width(16.dp))
                Column {
                    Text(
                        mod?.author ?: state.id.site.title,
                        style = MaterialTheme.typography.titleMedium,
                        maxLines = 2,
                        overflow = TextOverflow.Ellipsis,
                    )
                    Text(
                        modFacts(author = null, mod?.downloads),
                        style = MaterialTheme.typography.bodyMedium,
                        color = MaterialTheme.colorScheme.onSurfaceVariant,
                    )
                }
            }
            if (!mod?.summary.isNullOrEmpty()) Text(mod.summary, style = MaterialTheme.typography.bodyLarge)
            if (state.status is ModStatus.Downloading) {
                Downloading(state.status, onCancel)
            } else {
                Buttons(state, onAdd, onRemove)
            }
        }
    }
}

@OptIn(ExperimentalMaterial3ExpressiveApi::class)
@Composable
private fun Downloading(status: ModStatus.Downloading, onCancel: () -> Unit) {
    Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(16.dp)) {
        val bar = Modifier.weight(1f)
        if (status.progress == null) {
            LinearWavyProgressIndicator(bar)
        } else {
            LinearWavyProgressIndicator({ status.progress }, bar)
        }
        TextButton(onClick = onCancel, shapes = ButtonDefaults.shapes()) { Text(stringResource(R.string.ui_cancel)) }
    }
}

@OptIn(ExperimentalMaterial3ExpressiveApi::class)
@Composable
private fun Buttons(state: ModDetailsState, onAdd: () -> Unit, onRemove: () -> Unit) {
    val installed = state.installed != null
    Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
        FlowRow(horizontalArrangement = Arrangement.spacedBy(8.dp), verticalArrangement = Arrangement.spacedBy(4.dp)) {
            when {
                !installed -> Button(onClick = onAdd, shapes = ButtonDefaults.shapes(), enabled = state.best != null) {
                    ButtonContent(R.drawable.sym_add, stringResource(R.string.ui_add))
                }
                state.canUpdate -> Button(onClick = onAdd, shapes = ButtonDefaults.shapes()) {
                    ButtonContent(R.drawable.sym_download, stringResource(R.string.ui_mod_update))
                }
            }
            if (installed) {
                FilledTonalButton(onClick = onRemove, shapes = ButtonDefaults.shapes()) {
                    ButtonContent(R.drawable.sym_delete, stringResource(R.string.ui_remove))
                }
            }
        }
        if ((!installed || state.canUpdate) && state.extras.isNotEmpty()) {
            Text(
                stringResource(R.string.ui_mod_needs, listText(state.extras.map { it.name })),
                style = MaterialTheme.typography.bodyMedium,
                color = MaterialTheme.colorScheme.onSurfaceVariant,
            )
        }
    }
}

@Composable
private fun Pictures(addresses: List<String>, modifier: Modifier) {
    HorizontalMultiBrowseCarousel(
        state = rememberCarouselState { addresses.size },
        preferredItemWidth = 280.dp,
        modifier = modifier.height(172.dp),
        itemSpacing = 8.dp,
    ) { index ->
        RemotePicture(addresses[index], Modifier.fillMaxSize().maskClip(MaterialTheme.shapes.extraLarge))
    }
}

private fun LazyListScope.versions(state: ModDetailsState, name: String, onAdd: (ModVersion) -> Unit) {
    val versions = state.versions
    if (versions == null) {
        item(key = "loading") { Loading(Modifier.padding(48.dp)) }
        return
    }
    item(key = "versions") {
        GroupTitle(
            stringResource(
                if (versions.isEmpty()) R.string.ui_mod_no_versions else R.string.ui_mod_versions, state.mods.target?.title.orEmpty(),
            ),
            Modifier.readableWidth().padding(top = 16.dp),
        )
    }
    itemsIndexed(versions, key = { _, version -> version.id }, contentType = { _, _ -> "version" }) { index, version ->
        VersionRow(
            modName = name,
            version = version,
            isInstalled = version.id == state.installed?.origin?.versionId,
            canAdd = state.status !is ModStatus.Downloading,
            shapes = ListItemDefaults.segmentedShapes(index, versions.size),
            onAdd = { onAdd(version) },
            modifier = Modifier.readableWidth().padding(bottom = ListItemDefaults.SegmentedGap),
        )
    }
}

@Composable
private fun VersionRow(
    modName: String,
    version: ModVersion,
    isInstalled: Boolean,
    canAdd: Boolean,
    shapes: ListItemShapes,
    onAdd: () -> Unit,
    modifier: Modifier,
) {
    SegmentedListItem(
        shapes = shapes,
        modifier = modifier,
        trailingContent = {
            when {
                isInstalled -> InstalledMark()
                canAdd -> AddButton("$modName ${version.name}", onAdd)
            }
        },
        supportingContent = {
            Text(
                listOfNotNull(
                    version.kind.title(),
                    version.publishedAt?.let { dateText(it) },
                    version.file.size.takeIf { it > 0 }?.let { fileSizeText(it) },
                ).joinToString(SEPARATOR),
            )
        },
        verticalAlignment = Alignment.CenterVertically,
        colors = rowColors(),
    ) { Text(version.name, maxLines = 2, overflow = TextOverflow.Ellipsis) }
}

@Composable
private fun ReleaseKind.title(): String? = when (this) {
    ReleaseKind.Release -> null
    ReleaseKind.Beta -> stringResource(R.string.ui_mod_beta)
    ReleaseKind.Alpha -> stringResource(R.string.ui_mod_alpha)
}

@Preview
@Composable
private fun ModDetailsScreenPreview() = LauncherTheme { ModDetailsScreen(SampleData.trailMap, onBack = {}) }
