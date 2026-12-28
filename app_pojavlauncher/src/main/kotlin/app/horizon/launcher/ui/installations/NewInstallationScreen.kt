package app.horizon.launcher.ui.installations

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.text.input.TextFieldState
import androidx.compose.foundation.text.input.rememberTextFieldState
import androidx.compose.material3.Button
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.CircularWavyProgressIndicator
import androidx.compose.material3.ExperimentalMaterial3ExpressiveApi
import androidx.compose.material3.FilterChip
import androidx.compose.material3.FilterChipDefaults
import androidx.compose.material3.ListItemShapes
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.SegmentedListItem
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.LiveRegionMode
import androidx.compose.ui.semantics.liveRegion
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.tooling.preview.Preview
import androidx.compose.ui.unit.dp
import app.horizon.launcher.engine.EngineTask
import app.horizon.launcher.engine.InstallState
import app.horizon.launcher.engine.LoaderVersion
import app.horizon.launcher.engine.ModLoader
import app.horizon.launcher.ui.components.Choice
import app.horizon.launcher.ui.components.ChoiceLinkRow
import app.horizon.launcher.ui.components.Group
import app.horizon.launcher.ui.components.GroupTitle
import app.horizon.launcher.ui.components.ListPage
import app.horizon.launcher.ui.components.Notice
import app.horizon.launcher.ui.components.SwitchRow
import app.horizon.launcher.ui.components.Symbol
import app.horizon.launcher.ui.components.readableWidth
import app.horizon.launcher.ui.components.rowColors
import app.horizon.launcher.ui.components.versionTitle
import app.horizon.launcher.ui.home.text
import app.horizon.launcher.ui.theme.LauncherTheme
import net.kdt.pojavlaunch.R

/** The second step of a new installation: its name, and mods or not. */
@Composable
fun NewInstallationScreen(
    versionId: String,
    state: NewInstallationState,
    name: TextFieldState,
    loaders: List<ModLoader>,
    /** Mod loaders need the full game. */
    canUseLoaders: Boolean,
    install: InstallState,
    installTask: EngineTask?,
    modifier: Modifier = Modifier,
    onBack: () -> Unit = {},
    onLoader: (ModLoader) -> Unit = {},
    onLoaderVersion: (LoaderVersion) -> Unit = {},
    onRetry: () -> Unit = {},
    onUnlockGame: () -> Unit = {},
    onOwnFolder: (Boolean) -> Unit = {},
    onCreate: () -> Unit = {},
) {
    val installing = install is InstallState.Working || install is InstallState.InstallerOpened || state.creating
    ListPage(title = stringResource(R.string.ui_new_installation), modifier = modifier, onBack = onBack) {
        item {
            Column(Modifier.readableWidth(), verticalArrangement = Arrangement.spacedBy(24.dp)) {
                Notice(
                    icon = R.drawable.sym_deployed_code,
                    title = versionTitle(versionId),
                    text = stringResource(R.string.ui_new_installation_version),
                )
                NameField(name, placeholder = versionTitle(versionId))
                if (loaders.isNotEmpty()) {
                    LoaderPicker(
                        state, loaders, canUseLoaders, enabled = !installing, onLoader, onLoaderVersion, onRetry, onUnlockGame,
                    )
                }
                Group {
                    item { shapes ->
                        SwitchRow(
                            title = stringResource(R.string.ui_own_folder),
                            text = stringResource(R.string.ui_own_folder_text),
                            icon = R.drawable.sym_folder_open,
                            checked = state.ownFolder,
                            onCheckedChange = onOwnFolder,
                            shapes = shapes,
                            enabled = !installing,
                        )
                    }
                }
                CreateButton(state, installing, install, installTask, onCreate)
            }
        }
    }
}

@OptIn(ExperimentalMaterial3ExpressiveApi::class)
@Composable
private fun LoaderPicker(
    state: NewInstallationState,
    loaders: List<ModLoader>,
    canUseLoaders: Boolean,
    enabled: Boolean,
    onLoader: (ModLoader) -> Unit,
    onLoaderVersion: (LoaderVersion) -> Unit,
    onRetry: () -> Unit,
    onUnlockGame: () -> Unit,
) {
    Column {
        GroupTitle(stringResource(R.string.ui_mod_loader))
        FlowRow(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
            loaders.forEach { loader ->
                val selected = loader == state.loader
                FilterChip(
                    selected = selected,
                    onClick = { onLoader(loader) },
                    label = { Text(loader.title()) },
                    shapes = FilterChipDefaults.shapes(),
                    enabled = enabled && (canUseLoaders || loader == ModLoader.Vanilla),
                    leadingIcon = if (selected) ({ Symbol(R.drawable.sym_check, Modifier.size(18.dp)) }) else null,
                )
            }
        }
        Text(
            stringResource(if (canUseLoaders) state.loader.description() else R.string.ui_mods_need_game),
            modifier = Modifier.padding(start = 16.dp, end = 16.dp, top = 8.dp, bottom = if (canUseLoaders) 16.dp else 0.dp),
            style = MaterialTheme.typography.bodyMedium,
            color = MaterialTheme.colorScheme.onSurfaceVariant,
        )
        if (!canUseLoaders) {
            TextButton(onClick = onUnlockGame, shapes = ButtonDefaults.shapes(), modifier = Modifier.padding(start = 4.dp)) {
                Text(stringResource(R.string.ui_unlock_game))
            }
        }
        if (state.loader != ModLoader.Vanilla) {
            Group { item { shapes -> LoaderVersionRow(state, enabled, shapes, onLoaderVersion, onRetry) } }
        }
    }
}

@OptIn(ExperimentalMaterial3ExpressiveApi::class)
@Composable
private fun LoaderVersionRow(
    state: NewInstallationState,
    enabled: Boolean,
    shapes: ListItemShapes,
    onLoaderVersion: (LoaderVersion) -> Unit,
    onRetry: () -> Unit,
) {
    val title = stringResource(R.string.ui_loader_version, state.loader.displayName)
    when (val versions = state.loaderVersions) {
        LoaderVersions.Loading -> SegmentedListItem(
            shapes = shapes,
            leadingContent = { CircularWavyProgressIndicator(Modifier.size(24.dp)) },
            supportingContent = { Text(stringResource(R.string.ui_loading)) },
            colors = rowColors(),
        ) { Text(title) }
        LoaderVersions.Unavailable -> SegmentedListItem(
            shapes = shapes,
            leadingContent = { Symbol(R.drawable.sym_cloud_off) },
            supportingContent = { Text(stringResource(R.string.ui_loader_versions_unavailable)) },
            trailingContent = {
                TextButton(onClick = onRetry, shapes = ButtonDefaults.shapes()) { Text(stringResource(R.string.ui_try_again)) }
            },
            colors = rowColors(),
        ) { Text(title) }
        is LoaderVersions.Ready -> if (versions.versions.isEmpty()) {
            SegmentedListItem(
                shapes = shapes,
                leadingContent = { Symbol(R.drawable.sym_info) },
                colors = rowColors(),
            ) { Text(stringResource(R.string.ui_loader_not_available, state.loader.displayName)) }
        } else {
            val preview = stringResource(R.string.ui_loader_preview)
            ChoiceLinkRow(
                title = title,
                choices = versions.versions.map { Choice<LoaderVersion?>(it, it.label, if (it.stable) null else preview) },
                selected = state.loaderVersion,
                onSelect = { if (it != null) onLoaderVersion(it) },
                shapes = shapes,
                icon = R.drawable.sym_extension,
                enabled = enabled,
                unknownTitle = "",
            )
        }
    }
}

@OptIn(ExperimentalMaterial3ExpressiveApi::class)
@Composable
private fun CreateButton(
    state: NewInstallationState,
    installing: Boolean,
    install: InstallState,
    task: EngineTask?,
    onCreate: () -> Unit,
) {
    val height = ButtonDefaults.MediumContainerHeight
    Column(verticalArrangement = Arrangement.spacedBy(12.dp)) {
        Button(
            onClick = onCreate,
            shapes = ButtonDefaults.shapesFor(height),
            modifier = Modifier.fillMaxWidth().heightIn(min = height),
            enabled = state.canCreate && !installing,
            contentPadding = ButtonDefaults.contentPaddingFor(height),
        ) {
            Text(
                stringResource(if (state.loader == ModLoader.Vanilla) R.string.ui_create else R.string.ui_install),
                style = ButtonDefaults.textStyleFor(height),
            )
        }
        if (state.loader == ModLoader.Forge || state.loader == ModLoader.NeoForge) {
            Text(
                stringResource(R.string.ui_forge_installer_note, state.loader.displayName),
                style = MaterialTheme.typography.bodyMedium,
                color = MaterialTheme.colorScheme.onSurfaceVariant,
            )
        }
        if (install is InstallState.Working) {
            Row(
                Modifier.semantics { liveRegion = LiveRegionMode.Polite },
                verticalAlignment = Alignment.CenterVertically,
            ) {
                val progress = task?.progress
                if (progress == null) {
                    CircularWavyProgressIndicator(Modifier.size(32.dp))
                } else {
                    CircularWavyProgressIndicator({ progress }, Modifier.size(32.dp))
                }
                Spacer(Modifier.width(16.dp))
                Text(task.text(), style = MaterialTheme.typography.bodyMedium)
            }
        }
    }
}

@Composable
private fun ModLoader.title(): String =
    if (this == ModLoader.Vanilla) stringResource(R.string.ui_vanilla) else displayName

private fun ModLoader.description(): Int = when (this) {
    ModLoader.Vanilla -> R.string.ui_loader_vanilla_text
    ModLoader.Fabric -> R.string.ui_loader_fabric_text
    ModLoader.Quilt -> R.string.ui_loader_quilt_text
    ModLoader.Forge -> R.string.ui_loader_forge_text
    ModLoader.NeoForge -> R.string.ui_loader_neoforge_text
    ModLoader.OptiFine -> R.string.ui_loader_optifine_text
}

@Preview
@Composable
private fun NewInstallationScreenPreview() = LauncherTheme {
    NewInstallationScreen(
        versionId = "1.21.4",
        state = NewInstallationState(
            loader = ModLoader.Fabric,
            loaderVersions = LoaderVersions.Ready(listOf(LoaderVersion("0.16.10"))),
            loaderVersion = LoaderVersion("0.16.10"),
            ownFolder = true,
        ),
        name = rememberTextFieldState(),
        loaders = ModLoader.installable,
        canUseLoaders = true,
        install = InstallState.Idle,
        installTask = null,
    )
}
