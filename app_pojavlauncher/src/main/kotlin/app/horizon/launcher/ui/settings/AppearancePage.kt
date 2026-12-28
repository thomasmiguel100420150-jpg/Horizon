package app.horizon.launcher.ui.settings

import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.BoxWithConstraints
import androidx.compose.foundation.layout.BoxWithConstraintsScope
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.IntrinsicSize
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxHeight
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.selection.selectableGroup
import androidx.compose.material3.ButtonGroupDefaults
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.material3.ToggleButton
import androidx.compose.material3.ToggleButtonDefaults
import androidx.compose.runtime.Composable
import androidx.compose.runtime.remember
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.role
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.tooling.preview.Preview
import androidx.compose.ui.unit.dp
import app.horizon.launcher.ui.components.GroupTitle
import app.horizon.launcher.ui.components.ListPage
import app.horizon.launcher.ui.components.StrataArtwork
import app.horizon.launcher.ui.components.Symbol
import app.horizon.launcher.ui.components.readableWidth
import app.horizon.launcher.ui.components.strataColors
import app.horizon.launcher.ui.theme.Appearance
import app.horizon.launcher.ui.theme.LauncherTheme
import app.horizon.launcher.ui.theme.LocalDarkTheme
import app.horizon.launcher.ui.theme.Palette
import app.horizon.launcher.ui.theme.ThemeMode
import app.horizon.launcher.ui.theme.colorScheme
import app.horizon.launcher.ui.theme.rowColor
import net.kdt.pojavlaunch.R

@Composable
fun AppearancePage(
    appearance: Appearance,
    modifier: Modifier = Modifier,
    onBack: (() -> Unit)? = null,
    onThemeMode: (ThemeMode) -> Unit = {},
    onPalette: (Palette) -> Unit = {},
) {
    ListPage(title = stringResource(R.string.ui_settings_appearance), modifier = modifier, onBack = onBack) {
        item {
            Column(Modifier.readableWidth(), verticalArrangement = Arrangement.spacedBy(24.dp)) {
                Column {
                    GroupTitle(stringResource(R.string.ui_theme))
                    ThemeModePicker(appearance.themeMode, onThemeMode)
                }
                Column {
                    GroupTitle(stringResource(R.string.ui_colors))
                    PalettePicker(appearance.palette, onPalette)
                    Text(
                        stringResource(R.string.ui_colors_text),
                        modifier = Modifier.padding(start = 16.dp, end = 16.dp, top = 12.dp),
                        style = MaterialTheme.typography.bodyMedium,
                        color = MaterialTheme.colorScheme.onSurfaceVariant,
                    )
                }
            }
        }
    }
}

private val ThemeMode.icon: Int
    get() = when (this) {
        ThemeMode.System -> R.drawable.sym_contrast
        ThemeMode.Light -> R.drawable.sym_light_mode
        ThemeMode.Dark -> R.drawable.sym_dark_mode
    }

@Composable
private fun ThemeModePicker(selected: ThemeMode, onSelect: (ThemeMode) -> Unit) {
    BoxWithConstraints {
        val showIcons = !isCramped()
        Row(
            Modifier.fillMaxWidth().selectableGroup(),
            horizontalArrangement = Arrangement.spacedBy(ButtonGroupDefaults.ConnectedSpaceBetween),
        ) {
            ThemeMode.entries.forEachIndexed { index, mode ->
                ToggleButton(
                    checked = mode == selected,
                    onCheckedChange = { onSelect(mode) },
                    modifier = Modifier.weight(1f).semantics { role = Role.RadioButton },
                    icon = if (showIcons) ({ Symbol(mode.icon) }) else null,
                    shapes = when (index) {
                        0 -> ButtonGroupDefaults.connectedLeadingButtonShapes()
                        ThemeMode.entries.lastIndex -> ButtonGroupDefaults.connectedTrailingButtonShapes()
                        else -> ButtonGroupDefaults.connectedMiddleButtonShapes()
                    },
                    colors = ToggleButtonDefaults.colors(containerColor = MaterialTheme.colorScheme.rowColor),
                ) { Text(stringResource(mode.shortLabel), maxLines = 1, overflow = TextOverflow.Ellipsis) }
            }
        }
    }
}

private val ThemeMode.shortLabel: Int
    get() = if (this == ThemeMode.System) R.string.ui_theme_system_short else label

/** Three names don't fit next to each other here: a small phone with large text. */
@Composable
private fun BoxWithConstraintsScope.isCramped() = maxWidth / LocalDensity.current.fontScale < 280.dp

@Composable
private fun PalettePicker(selected: Palette, onSelect: (Palette) -> Unit) {
    BoxWithConstraints(Modifier.selectableGroup()) {
        val columns = if (isCramped()) 2 else 3
        Column(verticalArrangement = Arrangement.spacedBy(12.dp)) {
            Palette.available.chunked(columns).forEach { palettes ->
                Row(Modifier.height(IntrinsicSize.Min), horizontalArrangement = Arrangement.spacedBy(12.dp)) {
                    palettes.forEach { palette ->
                        PaletteCard(palette, palette == selected, { onSelect(palette) }, Modifier.weight(1f).fillMaxHeight())
                    }
                    // Keeps the last row aligned with the ones above it.
                    repeat(columns - palettes.size) { Spacer(Modifier.weight(1f)) }
                }
            }
        }
    }
}

/** A small landscape in the colours of [palette]. */
@Composable
private fun PaletteCard(palette: Palette, selected: Boolean, onClick: () -> Unit, modifier: Modifier) {
    val dark = LocalDarkTheme.current
    val scheme = palette.colorScheme(dark)
    val colors = remember(scheme, dark) { scheme.strataColors(dark) }
    Surface(
        selected = selected,
        onClick = onClick,
        modifier = modifier.semantics { role = Role.RadioButton },
        shape = MaterialTheme.shapes.largeIncreased,
        color = colors.ground,
        contentColor = colors.onGround,
        border = if (selected) BorderStroke(3.dp, MaterialTheme.colorScheme.primary) else null,
    ) {
        Column {
            StrataArtwork(PREVIEW_SEED, Modifier.fillMaxWidth().height(72.dp), colors, stepSize = 7.dp)
            Row(
                Modifier.fillMaxWidth().padding(start = 12.dp, end = 8.dp, bottom = 10.dp).heightIn(min = 24.dp),
                horizontalArrangement = Arrangement.SpaceBetween,
                verticalAlignment = Alignment.CenterVertically,
            ) {
                Text(
                    stringResource(palette.label),
                    Modifier.weight(1f),
                    style = MaterialTheme.typography.labelLarge,
                    maxLines = 2,
                    overflow = TextOverflow.Ellipsis,
                )
                if (selected) Symbol(R.drawable.sym_check_circle_fill, Modifier.size(20.dp))
            }
        }
    }
}

private const val PREVIEW_SEED = 7

@Preview
@Composable
private fun AppearancePagePreview() = LauncherTheme { AppearancePage(Appearance(), onBack = {}) }
