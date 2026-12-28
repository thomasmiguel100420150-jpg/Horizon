package app.horizon.launcher.ui.home

import androidx.annotation.DrawableRes
import androidx.compose.foundation.ScrollState
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.BoxWithConstraints
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.IntrinsicSize
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.WindowInsets
import androidx.compose.foundation.layout.WindowInsetsSides
import androidx.compose.foundation.layout.fillMaxHeight
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.only
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.safeDrawing
import androidx.compose.foundation.layout.statusBars
import androidx.compose.foundation.layout.windowInsetsPadding
import androidx.compose.foundation.layout.windowInsetsTopHeight
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.drawBehind
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.text.style.Hyphens
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.dp
import app.horizon.launcher.engine.AccountKind
import app.horizon.launcher.engine.Installation
import app.horizon.launcher.ui.accounts.DemoNotice
import app.horizon.launcher.ui.components.ActionIconButton
import app.horizon.launcher.ui.components.Group
import app.horizon.launcher.ui.components.InstallationRow
import app.horizon.launcher.ui.components.LinkRow
import app.horizon.launcher.ui.components.Symbol
import app.horizon.launcher.ui.components.title
import app.horizon.launcher.ui.theme.pageColor
import net.kdt.pojavlaunch.R

private const val RECENT_COUNT = 3
private val CardMargin = 16.dp
private val HeroCorner = 36.dp
private val ProtectionDistance = 48.dp

/** The first screen: what will be played, with everything needed to start it. */
@Composable
fun HomeScreen(
    state: HomeState,
    modifier: Modifier = Modifier,
    onPlay: (installationId: String) -> Unit = {},
    onCancel: () -> Unit = {},
    onSelect: (installationId: String) -> Unit = {},
    onEdit: (installationId: String) -> Unit = {},
    onNewInstallation: () -> Unit = {},
    onAddAccount: (AccountKind) -> Unit = {},
    onUnlockGame: () -> Unit = {},
    onOpenAccounts: () -> Unit = {},
    onOpenMods: (installationId: String) -> Unit = {},
    onOpenGameFolder: () -> Unit = {},
    onEditControls: () -> Unit = {},
    onShareLog: () -> Unit = {},
) {
    var choosing by rememberSaveable { mutableStateOf(false) }

    BoxWithConstraints(modifier.fillMaxSize()) {
        val sideBySide = maxWidth >= 760.dp || (maxHeight < 500.dp && maxWidth >= 480.dp)
        val fullWidth = !sideBySide && maxWidth < 600.dp
        val roomy = maxHeight >= 640.dp
        val hero: @Composable (Modifier) -> Unit = { heroModifier ->
            Hero(
                state = state,
                shape = if (fullWidth) {
                    RoundedCornerShape(bottomStart = HeroCorner, bottomEnd = HeroCorner)
                } else {
                    RoundedCornerShape(HeroCorner)
                },
                largeButton = roomy,
                behindStatusBar = fullWidth,
                modifier = heroModifier,
                onPlay = onPlay,
                onCancel = onCancel,
                onSwitch = { choosing = true },
                onEdit = onEdit,
                onAddAccount = onAddAccount,
                onOpenAccounts = onOpenAccounts,
                onNewInstallation = onNewInstallation,
            )
        }
        val rest: @Composable () -> Unit = {
            if (state.playsDemo) DemoNotice(onUnlockGame)
            Recent(state, onPlay, onSelect, onNewInstallation)
            Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                state.current?.let { current -> ModsTile(onClick = { onOpenMods(current.id) }) }
                Shortcuts(onOpenGameFolder, onEditControls, onShareLog)
            }
        }

        if (sideBySide) {
            Row(
                Modifier
                    .fillMaxSize()
                    .windowInsetsPadding(WindowInsets.safeDrawing.only(WindowInsetsSides.End + WindowInsetsSides.Vertical))
                    .padding(end = CardMargin),
                horizontalArrangement = Arrangement.spacedBy(CardMargin),
            ) {
                hero(Modifier.weight(1.35f).fillMaxHeight().padding(start = CardMargin).padding(vertical = CardMargin))
                Column(
                    Modifier.weight(1f).fillMaxHeight().verticalScroll(rememberScrollState()).padding(vertical = CardMargin),
                    verticalArrangement = Arrangement.spacedBy(24.dp),
                ) { rest() }
            }
        } else {
            val heroHeight = (this.maxHeight * 0.64f).coerceIn(340.dp, 640.dp)
            val scroll = rememberScrollState()
            Column(
                Modifier.fillMaxSize().verticalScroll(scroll),
                verticalArrangement = Arrangement.spacedBy(16.dp),
            ) {
                hero(
                    if (fullWidth) {
                        Modifier.fillMaxWidth().height(heroHeight)
                    } else {
                        Modifier
                            .windowInsetsPadding(WindowInsets.safeDrawing.only(WindowInsetsSides.Top + WindowInsetsSides.End))
                            .padding(start = CardMargin, top = CardMargin, end = CardMargin)
                            .fillMaxWidth()
                            .height(heroHeight)
                    },
                )
                Column(
                    Modifier
                        .windowInsetsPadding(WindowInsets.safeDrawing.only(WindowInsetsSides.Horizontal + WindowInsetsSides.Bottom))
                        .padding(PaddingValues(start = CardMargin, end = CardMargin, bottom = 24.dp)),
                    verticalArrangement = Arrangement.spacedBy(24.dp),
                ) { rest() }
            }
            StatusBarProtection(scroll)
        }
    }

    if (choosing) {
        InstallationSheet(
            state = state,
            onSelect = onSelect,
            onNewInstallation = onNewInstallation,
            onDismiss = { choosing = false },
        )
    }
}

/** Keeps the clock readable: its color suits the sky, but not the dark ground that scrolls behind it. */
@Composable
private fun StatusBarProtection(scroll: ScrollState) {
    val color = MaterialTheme.colorScheme.pageColor
    Spacer(
        Modifier
            .fillMaxWidth()
            .windowInsetsTopHeight(WindowInsets.statusBars)
            .drawBehind {
                val shown = (scroll.value / ProtectionDistance.toPx()).coerceAtMost(1f)
                val fade = Brush.verticalGradient(listOf(color, color.copy(alpha = 0.8f), Color.Transparent))
                drawRect(fade, size = Size(size.width, size.height * 1.2f), alpha = shown)
            },
    )
}

@Composable
private fun Recent(
    state: HomeState,
    onPlay: (String) -> Unit,
    onSelect: (String) -> Unit,
    onNewInstallation: () -> Unit,
) {
    if (!state.loaded) return
    val others = state.installations.filter { it.id != state.current?.id }.take(RECENT_COUNT)
    Group(title = stringResource(if (others.isEmpty()) R.string.ui_home_more else R.string.ui_home_recent)) {
        others.forEach { installation ->
            item { shapes ->
                InstallationRow(
                    installation = installation,
                    catalog = state.catalog,
                    shapes = shapes,
                    onClick = { onSelect(installation.id) },
                    trailing = { PlayRowButton(installation, enabled = state.canPlay, onPlay = onPlay) },
                )
            }
        }
        item { shapes ->
            LinkRow(
                title = stringResource(R.string.ui_new_installation),
                text = stringResource(R.string.ui_new_installation_text),
                icon = R.drawable.sym_add,
                onClick = onNewInstallation,
                shapes = shapes,
            )
        }
    }
}

@Composable
fun PlayRowButton(installation: Installation, enabled: Boolean, onPlay: (String) -> Unit) {
    ActionIconButton(
        icon = R.drawable.sym_play_arrow_fill,
        label = stringResource(R.string.ui_play_named, installation.title()),
        onClick = { onPlay(installation.id) },
        enabled = enabled,
        tooltipAbove = true,
    )
}

@Composable
private fun ModsTile(onClick: () -> Unit) {
    Surface(
        onClick = onClick,
        modifier = Modifier.fillMaxWidth(),
        shape = MaterialTheme.shapes.largeIncreased,
        color = MaterialTheme.colorScheme.tertiaryContainer,
        contentColor = MaterialTheme.colorScheme.onTertiaryContainer,
    ) {
        Row(
            Modifier.padding(16.dp),
            horizontalArrangement = Arrangement.spacedBy(16.dp),
            verticalAlignment = Alignment.CenterVertically,
        ) {
            Symbol(R.drawable.sym_extension)
            Column(Modifier.weight(1f)) {
                Text(stringResource(R.string.ui_mods), style = MaterialTheme.typography.titleMedium)
                Text(stringResource(R.string.ui_mods_text), style = MaterialTheme.typography.bodyMedium)
            }
            Symbol(R.drawable.sym_chevron_right)
        }
    }
}

@Composable
private fun Shortcuts(onOpenGameFolder: () -> Unit, onEditControls: () -> Unit, onShareLog: () -> Unit) {
    Row(Modifier.fillMaxWidth().height(IntrinsicSize.Min), horizontalArrangement = Arrangement.spacedBy(8.dp)) {
        val tile = Modifier.weight(1f).fillMaxHeight()
        Shortcut(R.drawable.sym_folder_open, stringResource(R.string.ui_game_folder), onOpenGameFolder, tile)
        Shortcut(R.drawable.sym_touch_app, stringResource(R.string.ui_touch_controls), onEditControls, tile)
        Shortcut(R.drawable.sym_description, stringResource(R.string.ui_share_log), onShareLog, tile)
    }
}

@Composable
private fun Shortcut(@DrawableRes icon: Int, label: String, onClick: () -> Unit, modifier: Modifier) {
    Surface(
        onClick = onClick,
        modifier = modifier.heightIn(min = 88.dp),
        shape = MaterialTheme.shapes.largeIncreased,
        color = MaterialTheme.colorScheme.secondaryContainer,
        contentColor = MaterialTheme.colorScheme.onSecondaryContainer,
    ) {
        Column(
            Modifier.padding(horizontal = 4.dp, vertical = 16.dp),
            horizontalAlignment = Alignment.CenterHorizontally,
            verticalArrangement = Arrangement.Center,
        ) {
            Symbol(icon)
            Spacer(Modifier.height(8.dp))
            Text(label, style = MaterialTheme.typography.labelLarge.copy(hyphens = Hyphens.Auto), textAlign = TextAlign.Center)
        }
    }
}
