package app.horizon.launcher.ui.installations

import androidx.annotation.DrawableRes
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.foundation.text.input.TextFieldLineLimits
import androidx.compose.foundation.text.input.TextFieldState
import androidx.compose.foundation.text.input.rememberTextFieldState
import androidx.compose.material3.Button
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.ExperimentalMaterial3ExpressiveApi
import androidx.compose.material3.FilledTonalButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.text.input.KeyboardCapitalization
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.tooling.preview.Preview
import androidx.compose.ui.unit.dp
import app.horizon.launcher.engine.Installation
import app.horizon.launcher.engine.ModLoader
import app.horizon.launcher.engine.VersionCatalogState
import app.horizon.launcher.engine.VersionIds
import app.horizon.launcher.ui.SampleData
import app.horizon.launcher.ui.components.ActionIconButton
import app.horizon.launcher.ui.components.ChoiceLinkRow
import app.horizon.launcher.ui.components.EmptyState
import app.horizon.launcher.ui.components.Group
import app.horizon.launcher.ui.components.LinkRow
import app.horizon.launcher.ui.components.ListPage
import app.horizon.launcher.ui.components.MINECRAFT
import app.horizon.launcher.ui.components.MessageDialog
import app.horizon.launcher.ui.components.Page
import app.horizon.launcher.ui.components.SEPARATOR
import app.horizon.launcher.ui.components.StrataArtwork
import app.horizon.launcher.ui.components.Symbol
import app.horizon.launcher.ui.components.loaderText
import app.horizon.launcher.ui.components.readableWidth
import app.horizon.launcher.ui.components.relativeTimeText
import app.horizon.launcher.ui.components.rendererChoices
import app.horizon.launcher.ui.components.runtimeChoices
import app.horizon.launcher.ui.components.seed
import app.horizon.launcher.ui.components.strataColorsFor
import app.horizon.launcher.ui.components.subtitle
import app.horizon.launcher.ui.components.title
import app.horizon.launcher.ui.components.versionTitle
import app.horizon.launcher.ui.theme.LauncherTheme
import net.kdt.pojavlaunch.R

/** Everything about one installation. Changes are saved while they are made. */
@Composable
fun InstallationDetailsScreen(
    state: InstallationDetailsState,
    name: TextFieldState,
    javaArguments: TextFieldState,
    canPlay: Boolean,
    modifier: Modifier = Modifier,
    /** Null when the list is visible next to this screen. */
    onBack: (() -> Unit)? = null,
    onPlay: () -> Unit = {},
    onOpenFolder: () -> Unit = {},
    onOpenMods: () -> Unit = {},
    onChangeVersion: () -> Unit = {},
    onRuntime: (String?) -> Unit = {},
    onRenderer: (String?) -> Unit = {},
    onDuplicate: (copyName: String) -> Unit = {},
    onDelete: () -> Unit = {},
) {
    val installation = state.installation
    if (installation == null) {
        Page(title = "", modifier = modifier, onBack = onBack) {}
        return
    }
    var deleting by rememberSaveable { mutableStateOf(false) }
    val title = installation.title()
    val copyName = stringResource(R.string.ui_copy_name, title)

    ListPage(
        title = title,
        modifier = modifier,
        onBack = onBack,
        actions = {
            ActionIconButton(R.drawable.sym_content_copy, stringResource(R.string.ui_duplicate), { onDuplicate(copyName) })
            ActionIconButton(
                R.drawable.sym_delete,
                stringResource(R.string.ui_delete),
                { deleting = true },
                enabled = state.canDelete,
            )
        },
    ) {
        item { Banner(installation, state.catalog, canPlay, onPlay, onOpenFolder, Modifier.readableWidth()) }
        item {
            Column(Modifier.readableWidth().padding(top = 24.dp), verticalArrangement = Arrangement.spacedBy(24.dp)) {
                NameField(name, versionTitle(installation.versionId))
                Group(title = stringResource(R.string.ui_details_game)) {
                    item { shapes ->
                        LinkRow(
                            title = stringResource(R.string.ui_version),
                            text = if (installation.name.isBlank()) installation.subtitle(state.catalog) else installation.versionId.readable(),
                            icon = R.drawable.sym_deployed_code,
                            onClick = onChangeVersion,
                            shapes = shapes,
                            trailing = { Symbol(R.drawable.sym_chevron_right) },
                        )
                    }
                    item { shapes ->
                        LinkRow(
                            title = stringResource(R.string.ui_mods),
                            text = stringResource(R.string.ui_mods_text),
                            icon = R.drawable.sym_extension,
                            onClick = onOpenMods,
                            shapes = shapes,
                            trailing = { Symbol(R.drawable.sym_chevron_right) },
                        )
                    }
                    item { shapes ->
                        LinkRow(
                            title = stringResource(R.string.ui_game_folder),
                            text = installation.gameFolder ?: stringResource(R.string.ui_folder_shared),
                            icon = R.drawable.sym_folder_open,
                            onClick = onOpenFolder,
                            shapes = shapes,
                            trailing = { Symbol(R.drawable.sym_open_in_new) },
                        )
                    }
                }
                Group(title = stringResource(R.string.ui_details_advanced)) {
                    item { shapes ->
                        ChoiceLinkRow(
                            title = stringResource(R.string.ui_renderer),
                            choices = rendererChoices(state.rendererIds),
                            selected = installation.rendererId,
                            onSelect = onRenderer,
                            shapes = shapes,
                            icon = R.drawable.sym_layers,
                        )
                    }
                    item { shapes ->
                        ChoiceLinkRow(
                            title = stringResource(R.string.ui_java),
                            choices = runtimeChoices(state.runtimes),
                            selected = installation.runtimeName,
                            onSelect = onRuntime,
                            shapes = shapes,
                            icon = R.drawable.sym_coffee,
                        )
                    }
                }
                JavaArgumentsField(
                    javaArguments,
                    supportingText = stringResource(R.string.ui_java_arguments_installation),
                    placeholder = state.defaultJavaArguments,
                )
            }
        }
    }

    if (deleting) {
        MessageDialog(
            icon = R.drawable.sym_delete,
            title = stringResource(R.string.ui_delete_title, title),
            text = stringResource(R.string.ui_delete_text),
            confirmLabel = stringResource(R.string.ui_delete),
            onConfirm = {
                deleting = false
                onDelete()
            },
            onDismiss = { deleting = false },
            destructive = true,
        )
    }
}

@Composable
private fun String.readable(): String = versionTitle(this)

@OptIn(ExperimentalMaterial3ExpressiveApi::class)
@Composable
private fun Banner(
    installation: Installation,
    catalog: VersionCatalogState,
    canPlay: Boolean,
    onPlay: () -> Unit,
    onOpenFolder: () -> Unit,
    modifier: Modifier,
) {
    val colors = strataColorsFor(installation.seed)
    Surface(modifier, shape = MaterialTheme.shapes.extraLargeIncreased, color = colors.ground, contentColor = colors.onGround) {
        Column {
            StrataArtwork(installation.seed, Modifier.fillMaxWidth().height(132.dp), colors, stepSize = 10.dp)
            Column(Modifier.background(colors.ground).padding(start = 24.dp, end = 24.dp, bottom = 24.dp)) {
                val version = VersionIds.describe(catalog.resolve(installation.versionId) ?: installation.versionId)
                val loader = version.loaderText().takeIf { version.loader != ModLoader.Vanilla && version.gameVersion != null }
                val lastPlayed = installation.lastPlayedAt
                    ?.let { stringResource(R.string.ui_last_played, relativeTimeText(it)) }
                    ?: stringResource(R.string.ui_never_played)
                Text(
                    text = version.gameVersion?.let { "$MINECRAFT $it" } ?: installation.subtitle(catalog),
                    style = MaterialTheme.typography.titleLarge,
                    color = colors.onGround,
                )
                Text(
                    text = listOfNotNull(loader, lastPlayed).joinToString(SEPARATOR),
                    style = MaterialTheme.typography.bodyMedium,
                    color = colors.onGroundVariant,
                )
                Spacer(Modifier.height(16.dp))
                FlowRow(horizontalArrangement = Arrangement.spacedBy(8.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                    Button(
                        onClick = onPlay,
                        shapes = ButtonDefaults.shapes(),
                        enabled = canPlay,
                        colors = ButtonDefaults.buttonColors(
                            containerColor = colors.onGroundVariant,
                            contentColor = colors.ground,
                            disabledContainerColor = colors.onGround.copy(alpha = 0.16f),
                            disabledContentColor = colors.onGround.copy(alpha = 0.6f),
                        ),
                    ) { ButtonContent(R.drawable.sym_play_arrow_fill, stringResource(R.string.ui_play)) }
                    FilledTonalButton(
                        onClick = onOpenFolder,
                        shapes = ButtonDefaults.shapes(),
                        colors = ButtonDefaults.filledTonalButtonColors(
                            containerColor = colors.onGround.copy(alpha = 0.16f),
                            contentColor = colors.onGround,
                        ),
                    ) { ButtonContent(R.drawable.sym_folder_open, stringResource(R.string.ui_open_folder)) }
                }
            }
        }
    }
}

@Composable
fun ButtonContent(@DrawableRes icon: Int, label: String) {
    Symbol(icon, Modifier.size(ButtonDefaults.IconSize))
    Spacer(Modifier.width(ButtonDefaults.IconSpacing))
    Text(label, maxLines = 1, overflow = TextOverflow.Ellipsis)
}

@OptIn(ExperimentalMaterial3Api::class)
@Composable
internal fun NameField(state: TextFieldState, placeholder: String, modifier: Modifier = Modifier) {
    OutlinedTextField(
        state = state,
        modifier = modifier.fillMaxWidth(),
        label = { Text(stringResource(R.string.ui_name)) },
        placeholder = { Text(placeholder) },
        lineLimits = TextFieldLineLimits.SingleLine,
        keyboardOptions = KeyboardOptions(capitalization = KeyboardCapitalization.Sentences),
        shape = MaterialTheme.shapes.large,
    )
}

@OptIn(ExperimentalMaterial3Api::class)
@Composable
internal fun JavaArgumentsField(
    state: TextFieldState,
    supportingText: String,
    modifier: Modifier = Modifier,
    placeholder: String = "",
) {
    OutlinedTextField(
        state = state,
        modifier = modifier.fillMaxWidth(),
        label = { Text(stringResource(R.string.ui_java_arguments)) },
        placeholder = { if (placeholder.isNotEmpty()) Text(placeholder, maxLines = 1, overflow = TextOverflow.Ellipsis) },
        supportingText = { Text(supportingText) },
        textStyle = MaterialTheme.typography.bodyMedium.copy(fontFamily = FontFamily.Monospace),
        lineLimits = TextFieldLineLimits.MultiLine(maxHeightInLines = 6),
        keyboardOptions = KeyboardOptions(autoCorrectEnabled = false, keyboardType = KeyboardType.Ascii),
        shape = MaterialTheme.shapes.large,
    )
}

/** Shown next to the list when no installation is open. */
@Composable
fun NoInstallationOpen(modifier: Modifier = Modifier) {
    Box(modifier) {
        EmptyState(
            icon = R.drawable.sym_deployed_code,
            title = stringResource(R.string.ui_details_empty_title),
            text = stringResource(R.string.ui_details_empty_text),
        )
    }
}

@Preview
@Composable
private fun InstallationDetailsScreenPreview() = LauncherTheme {
    InstallationDetailsScreen(
        state = InstallationDetailsState(SampleData.modded, SampleData.catalog, SampleData.runtimes),
        name = rememberTextFieldState(SampleData.modded.name),
        javaArguments = rememberTextFieldState(),
        canPlay = true,
        onBack = {},
    )
}
