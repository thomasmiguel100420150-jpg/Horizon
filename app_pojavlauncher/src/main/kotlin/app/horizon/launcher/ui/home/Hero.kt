package app.horizon.launcher.ui.home

import androidx.annotation.DrawableRes
import androidx.compose.animation.AnimatedContent
import androidx.compose.animation.Crossfade
import androidx.compose.animation.animateColorAsState
import androidx.compose.animation.core.LinearEasing
import androidx.compose.animation.core.animateFloat
import androidx.compose.animation.core.animateFloatAsState
import androidx.compose.animation.core.infiniteRepeatable
import androidx.compose.animation.core.rememberInfiniteTransition
import androidx.compose.animation.core.tween
import androidx.compose.animation.fadeIn
import androidx.compose.animation.fadeOut
import androidx.compose.animation.togetherWith
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.WindowInsets
import androidx.compose.foundation.layout.WindowInsetsSides
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.only
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.safeDrawing
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.layout.windowInsetsPadding
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.material3.Button
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.CircularWavyProgressIndicator
import androidx.compose.material3.ExperimentalMaterial3ExpressiveApi
import androidx.compose.material3.FilledTonalIconButton
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButtonDefaults
import androidx.compose.material3.LinearWavyProgressIndicator
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.rememberUpdatedState
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Shape
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.LiveRegionMode
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.heading
import androidx.compose.ui.semantics.liveRegion
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import app.horizon.launcher.engine.Account
import app.horizon.launcher.engine.AccountKind
import app.horizon.launcher.engine.EngineTask
import app.horizon.launcher.engine.LaunchState
import app.horizon.launcher.engine.asString
import app.horizon.launcher.ui.accounts.OtherAccountButtons
import app.horizon.launcher.ui.accounts.welcomeText
import app.horizon.launcher.ui.components.AccountAvatar
import app.horizon.launcher.ui.components.DEFAULT_SUN_HEIGHT
import app.horizon.launcher.ui.components.ShrinkingText
import app.horizon.launcher.ui.components.StrataArtwork
import app.horizon.launcher.ui.components.StrataColors
import app.horizon.launcher.ui.components.Symbol
import app.horizon.launcher.ui.components.WithTooltip
import app.horizon.launcher.ui.components.percentText
import app.horizon.launcher.ui.components.seed
import app.horizon.launcher.ui.components.strataColorsFor
import app.horizon.launcher.ui.components.subtitle
import app.horizon.launcher.ui.components.title
import app.horizon.launcher.ui.theme.rowColor
import net.kdt.pojavlaunch.R

/** The landscape shown before there is an installation. */
internal const val WELCOME_SEED = 20

/**
 * The installation that is up next, on top of its own landscape. While the game is being prepared,
 * the sun rises with the progress.
 */
@Composable
internal fun Hero(
    state: HomeState,
    shape: Shape,
    largeButton: Boolean,
    /** The hero reaches the top of the screen, so its content has to stay clear of the status bar. */
    behindStatusBar: Boolean,
    modifier: Modifier = Modifier,
    onPlay: (String) -> Unit,
    onCancel: () -> Unit,
    onSwitch: () -> Unit,
    onEdit: (String) -> Unit,
    onAddAccount: (AccountKind) -> Unit,
    onOpenAccounts: () -> Unit,
    onNewInstallation: () -> Unit,
) {
    val seed = state.current?.seed ?: WELCOME_SEED
    val colors = strataColorsFor(seed)
    val ground by animateColorAsState(colors.ground, MaterialTheme.motionScheme.slowEffectsSpec(), label = "ground")
    val topPadding = if (behindStatusBar) {
        Modifier.windowInsetsPadding(WindowInsets.safeDrawing.only(WindowInsetsSides.Top + WindowInsetsSides.Horizontal))
    } else {
        Modifier
    }

    // Before Android 13, clipping leaves rough edges when only some corners are round. On phones only the
    // ground reaches those corners, so filling the shape is enough there.
    Box(if (behindStatusBar) modifier.background(ground, shape) else modifier.clip(shape).background(ground)) {
        Column(Modifier.fillMaxSize()) {
            Landscape(seed, state, Modifier.weight(1f).fillMaxWidth())
            Column(
                Modifier
                    .then(if (behindStatusBar) Modifier.windowInsetsPadding(WindowInsets.safeDrawing.only(WindowInsetsSides.Horizontal)) else Modifier)
                    .padding(start = 24.dp, end = 24.dp, top = 4.dp, bottom = 24.dp),
            ) {
                HeroText(state, colors)
                Spacer(Modifier.height(if (largeButton) 24.dp else 16.dp))
                HeroActions(state, colors, largeButton, onPlay, onCancel, onSwitch, onAddAccount, onNewInstallation)
            }
        }
        Row(
            topPadding.padding(12.dp).fillMaxWidth(),
            horizontalArrangement = Arrangement.SpaceBetween,
            verticalAlignment = Alignment.CenterVertically,
        ) {
            if (state.account != null) AccountButton(state.account, onOpenAccounts) else Spacer(Modifier)
            if (state.current != null && state.account != null) {
                OverlayIconButton(
                    icon = R.drawable.sym_tune,
                    label = stringResource(R.string.ui_edit_installation),
                    onClick = { onEdit(state.current.id) },
                )
            }
        }
    }
}

@Composable
private fun Landscape(seed: Int, state: HomeState, modifier: Modifier) {
    val progress = state.launchTask?.progress
    val target = when (state.launch) {
        is LaunchState.Preparing -> 0.06f + 0.94f * (progress ?: 0f)
        is LaunchState.Starting -> 1f
        else -> DEFAULT_SUN_HEIGHT
    }
    val height = animateFloatAsState(target, MaterialTheme.motionScheme.slowSpatialSpec(), label = "sun height")
    val rotation = if (state.isLaunching) rememberTurningSun() else rememberUpdatedState(0f)
    Crossfade(seed, modifier, MaterialTheme.motionScheme.slowEffectsSpec(), label = "landscape") { shown ->
        StrataArtwork(
            seed = shown,
            modifier = Modifier.fillMaxSize(),
            sunHeight = { height.value },
            sunRotation = { rotation.value },
        )
    }
}

@Composable
private fun rememberTurningSun() = rememberInfiniteTransition(label = "sun").animateFloat(
    initialValue = 0f,
    targetValue = 360f,
    animationSpec = infiniteRepeatable(tween(durationMillis = 16_000, easing = LinearEasing)),
    label = "sun rotation",
)

@Composable
private fun HeroText(state: HomeState, colors: StrataColors) {
    val title: String
    val text: String
    when {
        !state.loaded -> {
            title = ""
            text = ""
        }
        state.account == null -> {
            title = stringResource(R.string.ui_welcome_title)
            text = welcomeText(state.ownsGame)
        }
        state.current == null -> {
            title = stringResource(R.string.ui_no_installations_title)
            text = stringResource(R.string.ui_no_installations_text)
        }
        else -> {
            title = state.current.title()
            text = state.current.subtitle(state.catalog)
        }
    }
    Text(
        title,
        modifier = Modifier.semantics { heading() },
        style = MaterialTheme.typography.headlineLargeEmphasized,
        color = colors.onGround,
        maxLines = 2,
        overflow = TextOverflow.Ellipsis,
    )
    Text(
        text,
        modifier = Modifier.padding(top = 4.dp),
        style = MaterialTheme.typography.bodyLarge,
        color = colors.onGroundVariant,
        maxLines = 3,
        overflow = TextOverflow.Ellipsis,
    )
}

private enum class ActionKind { None, SignIn, SigningIn, NewInstallation, Play, Progress }

@Composable
private fun HeroActions(
    state: HomeState,
    colors: StrataColors,
    large: Boolean,
    onPlay: (String) -> Unit,
    onCancel: () -> Unit,
    onSwitch: () -> Unit,
    onAddAccount: (AccountKind) -> Unit,
    onNewInstallation: () -> Unit,
) {
    val kind = when {
        !state.loaded -> ActionKind.None
        state.isSigningIn -> ActionKind.SigningIn
        state.account == null -> ActionKind.SignIn
        state.current == null -> ActionKind.NewInstallation
        state.isLaunching -> ActionKind.Progress
        else -> ActionKind.Play
    }
    AnimatedContent(
        targetState = kind,
        transitionSpec = { fadeIn() togetherWith fadeOut() },
        contentAlignment = Alignment.BottomStart,
        label = "actions",
    ) { shown ->
        when (shown) {
            ActionKind.None -> Spacer(Modifier.height(buttonHeight(large)))
            ActionKind.SignIn -> Column(Modifier.widthIn(max = 420.dp), horizontalAlignment = Alignment.CenterHorizontally) {
                BigButton(
                    label = stringResource(R.string.ui_sign_in_microsoft),
                    icon = R.drawable.sym_login,
                    colors = colors,
                    large = false,
                    onClick = { onAddAccount(AccountKind.Microsoft) },
                    modifier = Modifier.fillMaxWidth(),
                )
                OtherAccountButtons(onAddAccount, colors.overlayButton(), Modifier.padding(top = 8.dp))
            }
            ActionKind.SigningIn -> TaskLine(stringResource(R.string.ui_signing_in), colors, Modifier.height(buttonHeight(large)))
            ActionKind.NewInstallation -> BigButton(
                label = stringResource(R.string.ui_new_installation),
                icon = R.drawable.sym_add,
                colors = colors,
                large = false,
                onClick = onNewInstallation,
                modifier = Modifier.widthIn(max = 420.dp).fillMaxWidth(),
            )
            ActionKind.Play -> PlayActions(state, colors, large, onPlay, onSwitch)
            ActionKind.Progress -> LaunchProgress(state, colors, onCancel)
        }
    }
}

@Composable
private fun PlayActions(
    state: HomeState,
    colors: StrataColors,
    large: Boolean,
    onPlay: (String) -> Unit,
    onSwitch: () -> Unit,
) {
    val current = state.current ?: return
    Column(Modifier.widthIn(max = 640.dp)) {
        Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
            BigButton(
                label = stringResource(if (state.playsDemo) R.string.ui_play_demo else R.string.ui_play),
                icon = R.drawable.sym_play_arrow_fill,
                colors = colors,
                large = large,
                enabled = state.blockingTask == null,
                onClick = { onPlay(current.id) },
                modifier = Modifier.weight(1f),
            )
            SwitchButton(colors, large, onSwitch)
        }
        state.blockingTask?.let { TaskLine(it.text(), colors, Modifier.padding(top = 12.dp)) }
    }
}

/** Says what the launcher is busy with. */
@Composable
private fun TaskLine(text: String, colors: StrataColors, modifier: Modifier) {
    Row(
        modifier.semantics(mergeDescendants = true) { liveRegion = LiveRegionMode.Polite },
        verticalAlignment = Alignment.CenterVertically,
    ) {
        CircularWavyProgressIndicator(
            modifier = Modifier.size(24.dp),
            color = colors.onGround,
            trackColor = colors.onGround.copy(alpha = 0.24f),
        )
        Spacer(Modifier.width(12.dp))
        Text(text, style = MaterialTheme.typography.bodyMedium, color = colors.onGround)
    }
}

/** For the buttons that matter less than the big one. */
@Composable
private fun StrataColors.overlayButton() = ButtonDefaults.filledTonalButtonColors(
    containerColor = onGround.copy(alpha = 0.16f),
    contentColor = onGround,
)

private fun buttonHeight(large: Boolean) =
    if (large) ButtonDefaults.LargeContainerHeight else ButtonDefaults.MediumContainerHeight

@OptIn(ExperimentalMaterial3ExpressiveApi::class)
@Composable
private fun BigButton(
    label: String,
    @DrawableRes icon: Int,
    colors: StrataColors,
    large: Boolean,
    onClick: () -> Unit,
    modifier: Modifier = Modifier,
    enabled: Boolean = true,
) {
    val height = buttonHeight(large)
    Button(
        onClick = onClick,
        shapes = ButtonDefaults.shapesFor(height),
        modifier = modifier.heightIn(min = height),
        enabled = enabled,
        colors = ButtonDefaults.buttonColors(
            containerColor = colors.onGroundVariant,
            contentColor = colors.ground,
            disabledContainerColor = colors.onGround.copy(alpha = 0.16f),
            disabledContentColor = colors.onGround.copy(alpha = 0.6f),
        ),
        // It fills the width, so the usual large padding would only take room from long words.
        contentPadding = PaddingValues(horizontal = 24.dp),
    ) {
        Symbol(icon, Modifier.size(ButtonDefaults.iconSizeFor(height)))
        Spacer(Modifier.width(ButtonDefaults.iconSpacingFor(height)))
        ShrinkingText(label, ButtonDefaults.textStyleFor(height), minFontSize = 14.sp)
    }
}

/** Opens the list of installations. As tall as the play button next to it. */
@Composable
private fun SwitchButton(colors: StrataColors, large: Boolean, onClick: () -> Unit) {
    val label = stringResource(R.string.ui_choose_installation)
    WithTooltip(label, above = true) {
        FilledTonalIconButton(
            onClick = onClick,
            shapes = IconButtonDefaults.shapes(),
            modifier = Modifier.size(width = if (large) 72.dp else 56.dp, height = buttonHeight(large)),
            colors = IconButtonDefaults.filledTonalIconButtonColors(
                containerColor = colors.onGround.copy(alpha = 0.16f),
                contentColor = colors.onGround,
            ),
        ) {
            Icon(painterResource(R.drawable.sym_unfold_more), label, Modifier.size(28.dp))
        }
    }
}

@OptIn(ExperimentalMaterial3ExpressiveApi::class)
@Composable
private fun LaunchProgress(state: HomeState, colors: StrataColors, onCancel: () -> Unit) {
    val launch = state.launch
    val task = state.launchTask
    val progress by rememberUpdatedState(task?.progress)
    val track = colors.onGround.copy(alpha = 0.24f)
    val indicator = Modifier.fillMaxWidth().heightIn(min = 14.dp)
    Column(Modifier.widthIn(max = 640.dp)) {
        Row(Modifier.fillMaxWidth().padding(bottom = 12.dp), horizontalArrangement = Arrangement.spacedBy(16.dp)) {
            Text(
                text = when {
                    launch is LaunchState.Starting -> stringResource(R.string.ui_launch_starting)
                    (launch as? LaunchState.Preparing)?.cancelling == true -> stringResource(R.string.ui_launch_cancelling)
                    else -> task.text()
                },
                modifier = Modifier.weight(1f).semantics { liveRegion = LiveRegionMode.Polite },
                style = MaterialTheme.typography.bodyMedium,
                color = colors.onGround,
                minLines = 2,
            )
            progress?.let {
                Text(
                    percentText(it),
                    style = MaterialTheme.typography.titleLargeEmphasized,
                    color = colors.onGround,
                )
            }
        }
        if (progress != null) {
            LinearWavyProgressIndicator(
                progress = { progress ?: 0f },
                modifier = indicator,
                color = colors.onGroundVariant,
                trackColor = track,
            )
        } else {
            LinearWavyProgressIndicator(modifier = indicator, color = colors.onGroundVariant, trackColor = track)
        }
        TextButton(
            onClick = onCancel,
            shapes = ButtonDefaults.shapes(),
            enabled = state.canCancel,
            modifier = Modifier.padding(top = 4.dp).align(Alignment.End),
            colors = ButtonDefaults.textButtonColors(
                contentColor = colors.onGround,
                disabledContentColor = colors.onGround.copy(alpha = 0.4f),
            ),
        ) { Text(stringResource(R.string.ui_cancel)) }
    }
}

/** What the engine says about this work, or a general text when it says nothing. */
@Composable
internal fun EngineTask?.text(): String = this?.message?.asString() ?: stringResource(R.string.ui_launch_preparing)

@Composable
private fun AccountButton(account: Account, onClick: () -> Unit) {
    val description = stringResource(R.string.ui_account_named, account.name)
    Surface(
        onClick = onClick,
        shape = CircleShape,
        color = MaterialTheme.colorScheme.rowColor.copy(alpha = 0.92f),
        contentColor = MaterialTheme.colorScheme.onSurface,
        modifier = Modifier.semantics { contentDescription = description },
    ) {
        Row(
            Modifier.heightIn(min = 48.dp).padding(start = 8.dp, end = 16.dp, top = 6.dp, bottom = 6.dp),
            verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.spacedBy(10.dp),
        ) {
            AccountAvatar(account, size = 32.dp)
            Text(
                account.name,
                Modifier.widthIn(max = 180.dp),
                style = MaterialTheme.typography.titleMedium,
                maxLines = 1,
                overflow = TextOverflow.Ellipsis,
            )
        }
    }
}

@Composable
private fun OverlayIconButton(@DrawableRes icon: Int, label: String, onClick: () -> Unit) {
    WithTooltip(label) {
        FilledTonalIconButton(
            onClick = onClick,
            shapes = IconButtonDefaults.shapes(),
            modifier = Modifier.size(48.dp),
            colors = IconButtonDefaults.filledTonalIconButtonColors(
                containerColor = MaterialTheme.colorScheme.rowColor.copy(alpha = 0.92f),
                contentColor = MaterialTheme.colorScheme.onSurface,
            ),
        ) { Icon(painterResource(icon), label) }
    }
}
