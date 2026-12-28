package app.horizon.launcher.ui.versions

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.material3.Button
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.CircularWavyProgressIndicator
import androidx.compose.material3.ExperimentalMaterial3ExpressiveApi
import androidx.compose.material3.FilledTonalButton
import androidx.compose.material3.LinearWavyProgressIndicator
import androidx.compose.material3.ListItemShapes
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.SegmentedListItem
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.LiveRegionMode
import androidx.compose.ui.semantics.heading
import androidx.compose.ui.semantics.liveRegion
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.tooling.preview.Preview
import androidx.compose.ui.unit.dp
import app.horizon.launcher.engine.RustApp
import app.horizon.launcher.engine.RustEdition
import app.horizon.launcher.engine.RustProblem
import app.horizon.launcher.engine.RustRelease
import app.horizon.launcher.engine.RustState
import app.horizon.launcher.engine.RustStep
import app.horizon.launcher.ui.SampleData
import app.horizon.launcher.ui.components.ActionIconButton
import app.horizon.launcher.ui.components.Group
import app.horizon.launcher.ui.components.LinkRow
import app.horizon.launcher.ui.components.Notice
import app.horizon.launcher.ui.components.RustTile
import app.horizon.launcher.ui.components.SEPARATOR
import app.horizon.launcher.ui.components.Symbol
import app.horizon.launcher.ui.components.dateText
import app.horizon.launcher.ui.components.fileSizeText
import app.horizon.launcher.ui.components.rowColors
import app.horizon.launcher.ui.installations.ButtonContent
import app.horizon.launcher.ui.theme.LauncherTheme
import app.horizon.launcher.ui.theme.rowColor
import net.kdt.pojavlaunch.R

/** Minecraft in Rust. There are no versions to choose from: it is one app, and the player always gets the newest one. */
@Composable
fun RustContent(
    state: RustState,
    /** Only players who own the game can. */
    canInstall: Boolean,
    modifier: Modifier = Modifier,
    onInstall: () -> Unit = {},
    onCancel: () -> Unit = {},
    onRetry: () -> Unit = {},
    onPlay: () -> Unit = {},
    onUnlockGame: () -> Unit = {},
    onOpenWebsite: (url: String) -> Unit = {},
) {
    Column(modifier, verticalArrangement = Arrangement.spacedBy(24.dp)) {
        Surface(shape = MaterialTheme.shapes.extraLargeIncreased, color = MaterialTheme.colorScheme.rowColor) {
            Column(Modifier.fillMaxWidth().padding(24.dp), verticalArrangement = Arrangement.spacedBy(16.dp)) {
                Header(state)
                Text(stringResource(R.string.ui_rust_text, RustEdition.APP), style = MaterialTheme.typography.bodyLarge)
                when {
                    !canInstall -> NeedsGame(onUnlockGame)
                    state.step == RustStep.Idle -> Choices(state, onInstall, onRetry, onPlay)
                    else -> Progress(state.step, onCancel)
                }
            }
        }
        Group {
            item { shapes -> SeparateRow(shapes) }
            item { shapes ->
                LinkRow(
                    title = stringResource(R.string.ui_rust_project),
                    text = stringResource(R.string.ui_rust_project_text, RustEdition.APP),
                    icon = R.drawable.sym_language,
                    onClick = { onOpenWebsite(RustEdition.WEBSITE) },
                    shapes = shapes,
                    trailing = { Symbol(R.drawable.sym_open_in_new) },
                )
            }
        }
    }
}

@Composable
private fun Header(state: RustState) {
    Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(16.dp)) {
        RustTile(size = 72.dp)
        Column {
            Text(
                stringResource(R.string.ui_rust),
                modifier = Modifier.semantics { heading() },
                style = MaterialTheme.typography.titleLarge,
            )
            Detail(state.installed?.title ?: "${RustEdition.APP} ${state.newest?.version.orEmpty()}".trim())
            if (state.installed == null && state.newest != null) Detail(state.newest.facts())
        }
    }
}

@Composable
private fun Detail(text: String) =
    Text(text, style = MaterialTheme.typography.bodyMedium, color = MaterialTheme.colorScheme.onSurfaceVariant)

/** "Starling 0.9.3" */
private val RustApp.title: String get() = "${RustEdition.APP} $version".trim()

/** "96 MB  ·  20 Dec 2026" */
@Composable
private fun RustRelease.facts(): String =
    listOfNotNull(fileSizeText(size), publishedAt?.let { dateText(it) }).joinToString(SEPARATOR)

@OptIn(ExperimentalMaterial3ExpressiveApi::class)
@Composable
private fun NeedsGame(onUnlockGame: () -> Unit) {
    Notice(
        icon = R.drawable.sym_info,
        text = stringResource(R.string.ui_rust_needs_game),
        action = {
            Button(onClick = onUnlockGame, shapes = ButtonDefaults.shapes()) { Text(stringResource(R.string.ui_unlock_game)) }
        },
    )
}

@OptIn(ExperimentalMaterial3ExpressiveApi::class)
@Composable
private fun Choices(state: RustState, onInstall: () -> Unit, onRetry: () -> Unit, onPlay: () -> Unit) {
    val installed = state.installed != null
    // Without the newest version there is no update, but the player can still play.
    state.problem?.takeUnless { installed && state.newest == null }?.let { Problem(it) }
    FlowRow(horizontalArrangement = Arrangement.spacedBy(8.dp), verticalArrangement = Arrangement.spacedBy(4.dp)) {
        when {
            installed -> Button(onClick = onPlay, shapes = ButtonDefaults.shapes()) {
                ButtonContent(R.drawable.sym_play_arrow_fill, stringResource(R.string.ui_play))
            }
            state.newest != null -> Button(onClick = onInstall, shapes = ButtonDefaults.shapes()) {
                ButtonContent(R.drawable.sym_download, stringResource(R.string.ui_install))
            }
            state.problem != null && state.problem != RustProblem.NotForThisDevice ->
                FilledTonalButton(onClick = onRetry, shapes = ButtonDefaults.shapes()) {
                    ButtonContent(R.drawable.sym_refresh, stringResource(R.string.ui_try_again))
                }
        }
        if (state.canUpdate) {
            FilledTonalButton(onClick = onInstall, shapes = ButtonDefaults.shapes()) {
                ButtonContent(R.drawable.sym_download, stringResource(R.string.ui_mod_update))
            }
        }
    }
    if (state.canUpdate && state.newest != null) Detail(state.newest.version + SEPARATOR + state.newest.facts())
    if (!installed && state.newest != null && state.asksForPermission) Detail(stringResource(R.string.ui_rust_permission))
}

@Composable
private fun Problem(problem: RustProblem) {
    val app = RustEdition.APP
    val (icon, title, text) = when (problem) {
        RustProblem.NoConnection -> Triple(
            R.drawable.sym_cloud_off,
            stringResource(R.string.ui_site_no_connection_title, GITHUB),
            stringResource(R.string.ui_site_no_connection_text),
        )
        RustProblem.Unavailable -> Triple(
            R.drawable.sym_cloud_off,
            stringResource(R.string.ui_site_unavailable_title, GITHUB),
            stringResource(R.string.ui_site_unavailable_text),
        )
        RustProblem.NotForThisDevice -> Triple(R.drawable.sym_info, null, stringResource(R.string.ui_rust_not_for_device, app))
        RustProblem.Damaged -> Triple(R.drawable.sym_error, null, stringResource(R.string.ui_mod_damaged, app))
        is RustProblem.NotInstalled -> {
            val sentence = stringResource(R.string.ui_rust_not_installed, app)
            Triple(R.drawable.sym_error, sentence.takeIf { problem.details != null }, problem.details ?: sentence)
        }
    }
    Notice(icon, text, Modifier.semantics { liveRegion = LiveRegionMode.Polite }, title)
}

private const val GITHUB = "GitHub"

@OptIn(ExperimentalMaterial3ExpressiveApi::class)
@Composable
private fun Progress(step: RustStep, onCancel: () -> Unit) {
    Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(16.dp)) {
        if (step is RustStep.Downloading) {
            LinearWavyProgressIndicator({ step.progress }, Modifier.weight(1f))
        } else {
            CircularWavyProgressIndicator(Modifier.size(32.dp))
            Text(
                stringResource(if (step == RustStep.Looking) R.string.ui_rust_looking else R.string.ui_rust_installing),
                modifier = Modifier.weight(1f).semantics { liveRegion = LiveRegionMode.Polite },
                style = MaterialTheme.typography.bodyMedium,
            )
        }
        if (step != RustStep.Looking) {
            TextButton(onClick = onCancel, shapes = ButtonDefaults.shapes()) { Text(stringResource(R.string.ui_cancel)) }
        }
    }
}

@Composable
private fun SeparateRow(shapes: ListItemShapes) {
    SegmentedListItem(
        shapes = shapes,
        leadingContent = { Symbol(R.drawable.sym_widgets) },
        supportingContent = { Text(stringResource(R.string.ui_rust_separate_text)) },
        verticalAlignment = Alignment.CenterVertically,
        colors = rowColors(),
    ) { Text(stringResource(R.string.ui_rust_separate)) }
}

/** Minecraft in Rust among the installations. */
@Composable
fun RustRow(app: RustApp, shapes: ListItemShapes, onClick: () -> Unit, onPlay: () -> Unit, modifier: Modifier = Modifier) {
    val title = stringResource(R.string.ui_rust)
    SegmentedListItem(
        onClick = onClick,
        shapes = shapes,
        modifier = modifier,
        leadingContent = { RustTile() },
        trailingContent = {
            ActionIconButton(R.drawable.sym_play_arrow_fill, stringResource(R.string.ui_play_named, title), onPlay, tooltipAbove = true)
        },
        supportingContent = { Text(app.title, maxLines = 2, overflow = TextOverflow.Ellipsis) },
        verticalAlignment = Alignment.CenterVertically,
        colors = rowColors(),
    ) { Text(title, style = MaterialTheme.typography.titleMedium, maxLines = 2, overflow = TextOverflow.Ellipsis) }
}

@Preview
@Composable
private fun RustContentPreview() = LauncherTheme { RustContent(SampleData.rust, canInstall = true) }
