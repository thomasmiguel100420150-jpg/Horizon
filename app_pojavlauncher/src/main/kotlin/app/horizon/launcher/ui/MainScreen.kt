package app.horizon.launcher.ui

import android.Manifest
import android.app.Activity
import android.content.pm.PackageManager
import android.os.Build
import androidx.activity.compose.LocalActivity
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.contract.ActivityResultContracts.RequestPermission
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.BoxScope
import androidx.compose.foundation.layout.WindowInsets
import androidx.compose.foundation.layout.WindowInsetsSides
import androidx.compose.foundation.layout.add
import androidx.compose.foundation.layout.consumeWindowInsets
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.only
import androidx.compose.foundation.layout.safeDrawing
import androidx.compose.foundation.layout.systemBars
import androidx.compose.foundation.layout.windowInsetsPadding
import androidx.compose.material3.LocalTextStyle
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.SnackbarHost
import androidx.compose.material3.SnackbarHostState
import androidx.compose.material3.WideNavigationRailDefaults
import androidx.compose.material3.adaptive.ExperimentalMaterial3AdaptiveApi
import androidx.compose.material3.adaptive.currentWindowAdaptiveInfoV2
import androidx.compose.material3.adaptive.layout.PaneScaffoldDirective
import androidx.compose.material3.adaptive.layout.calculatePaneScaffoldDirective
import androidx.compose.material3.adaptive.navigation3.rememberListDetailSceneStrategy
import androidx.compose.material3.adaptive.navigationsuite.NavigationSuiteDefaults
import androidx.compose.material3.adaptive.navigationsuite.NavigationSuiteItem
import androidx.compose.material3.adaptive.navigationsuite.NavigationSuiteScaffold
import androidx.compose.material3.adaptive.navigationsuite.NavigationSuiteType
import androidx.compose.material3.adaptive.navigationsuite.rememberNavigationSuiteScaffoldState
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.MutableState
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.rememberUpdatedState
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.input.InputMode
import androidx.compose.ui.platform.LocalInputModeManager
import androidx.compose.ui.platform.LocalResources
import androidx.compose.ui.platform.LocalWindowInfo
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.core.app.ActivityCompat
import androidx.core.content.ContextCompat
import androidx.lifecycle.compose.LifecycleResumeEffect
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import androidx.lifecycle.viewmodel.compose.viewModel
import androidx.navigation3.runtime.NavKey
import androidx.navigation3.runtime.entryProvider
import androidx.navigation3.ui.NavDisplay
import app.horizon.launcher.LauncherServices
import app.horizon.launcher.engine.AccountKind
import app.horizon.launcher.engine.ExternalScreens
import app.horizon.launcher.engine.Installation
import app.horizon.launcher.engine.ModTarget
import app.horizon.launcher.engine.SignInPurpose
import app.horizon.launcher.ui.accounts.AddAccount
import app.horizon.launcher.ui.accounts.UnlockGame
import app.horizon.launcher.ui.components.ShrinkingText
import app.horizon.launcher.ui.components.Symbol
import app.horizon.launcher.ui.home.HomeViewModel
import app.horizon.launcher.ui.navigation.Destination
import app.horizon.launcher.ui.navigation.NavigationState
import app.horizon.launcher.ui.navigation.Shortcut
import app.horizon.launcher.ui.navigation.TopLevel
import app.horizon.launcher.ui.navigation.isFocusedTask
import app.horizon.launcher.ui.navigation.rememberNavigationState
import app.horizon.launcher.ui.navigation.rememberTransitions
import app.horizon.launcher.ui.theme.barColor
import app.horizon.launcher.ui.theme.pageColor
import kotlinx.coroutines.flow.Flow
import kotlinx.coroutines.launch
import net.kdt.pojavlaunch.R

/** What the screens can do outside of themselves. */
internal class LauncherActions(
    val services: LauncherServices,
    val screens: ExternalScreens,
    val navigation: NavigationState,
    /** Shows a short message at the bottom. */
    val say: (text: Int) -> Unit,
    val play: (installationId: String) -> Unit,
    adding: MutableState<AccountKind?>,
    unlocking: MutableState<Boolean>,
) {
    /** The kind of account that the player is adding at the moment, see [AddAccount]. */
    var adding by adding

    /** Whether the player wants more than the demo, see [UnlockGame]. */
    var unlocking by unlocking

    fun signIn(purpose: SignInPurpose) = navigation.navigate(Destination.MicrosoftSignIn(purpose))

    fun addAccount(kind: AccountKind) {
        if (kind == AccountKind.Microsoft) signIn(SignInPurpose.AddAccount) else adding = kind
    }

    fun unlockGame() {
        unlocking = true
    }

    fun newInstallation() = navigation.navigate(Destination.VersionPicker())

    /** An installation that loads mods for [target]. */
    fun newInstallationFor(target: ModTarget?) = if (target == null) {
        newInstallation()
    } else {
        navigation.navigate(Destination.NewInstallation(target.gameVersion, target.loader))
    }

    fun playRust() {
        if (services.accounts.state.value.canUseMods) services.rust.open() else unlockGame()
    }

    fun openMods(installationId: String) = navigation.navigate(Destination.Mods(installationId))

    fun shareLog() {
        if (!screens.shareLog()) say(R.string.ui_no_log)
    }

    fun openGameFolder(installation: Installation?) {
        if (services.accounts.state.value.canUseMods) screens.openGameFolder(installation) else unlockGame()
    }
}

/** Everything after the first start: the navigation bar or rail, and the screen the player is on. */
@OptIn(ExperimentalMaterial3AdaptiveApi::class)
@Composable
internal fun MainScreen(services: LauncherServices, screens: ExternalScreens, shortcuts: Flow<Shortcut>) {
    val navigation = rememberNavigationState()
    val messages = remember { SnackbarHostState() }
    val home by viewModel { HomeViewModel(services) }.state.collectAsStateWithLifecycle()
    val actions = rememberActions(services, screens, navigation, messages)
    val transitions = rememberTransitions()
    val activity = LocalActivity.current

    LifecycleResumeEffect(activity) {
        services.refresh()
        if (activity != null) {
            services.loaders.resume(activity)
            services.rust.resume(activity)
        }
        onPauseOrDispose {}
    }
    LaunchedEffect(shortcuts) {
        shortcuts.collect { shortcut ->
            when (shortcut) {
                Shortcut.Home -> navigation.switchTo(TopLevel.Home)
                Shortcut.Installations -> navigation.switchTo(TopLevel.Installations)
                Shortcut.Accounts -> navigation.switchTo(TopLevel.Accounts)
                Shortcut.Settings -> navigation.switchTo(TopLevel.Settings)
                Shortcut.NewInstallation -> actions.newInstallation()
            }
        }
    }

    NavigationFrame(navigation) {
        NavDisplay(
            entries = navigation.toDecoratedEntries(
                entryProvider<NavKey> {
                    homeEntry(actions, transitions) { home }
                    installationEntries(actions, transitions) { home }
                    modEntries(actions)
                    accountEntries(actions, transitions)
                    settingsEntries(actions, transitions)
                },
            ),
            modifier = Modifier.fillMaxSize(),
            sceneStrategies = listOf(rememberListDetailSceneStrategy(directive = paneDirective())),
            transitionSpec = { transitions.forward(this) },
            popTransitionSpec = { transitions.back(this) },
            predictivePopTransitionSpec = { transitions.back(this) },
            onBack = navigation::goBack,
        )
        SnackbarHost(
            messages,
            Modifier.align(Alignment.BottomCenter).windowInsetsPadding(WindowInsets.safeDrawing),
        )
    }
    AddAccount(actions)
    UnlockGame(actions)
    Results(home, actions, messages)
}

/** How many screens fit next to each other. */
@OptIn(ExperimentalMaterial3AdaptiveApi::class)
@Composable
private fun paneDirective(): PaneScaffoldDirective {
    val usual = calculatePaneScaffoldDirective(currentWindowAdaptiveInfoV2())
    return PaneScaffoldDirective(
        maxHorizontalPartitions = usual.maxHorizontalPartitions,
        horizontalPartitionSpacerSize = 0.dp,
        maxVerticalPartitions = usual.maxVerticalPartitions,
        verticalPartitionSpacerSize = usual.verticalPartitionSpacerSize,
        defaultPanePreferredWidth = usual.defaultPanePreferredWidth,
        defaultPanePreferredHeight = usual.defaultPanePreferredHeight,
        excludedBounds = usual.excludedBounds,
        // Only for players with a keyboard. For everyone else it opens one on the screen, because the first thing on
        // a page that a finger can focus is a text field.
        shouldAutoFocusCurrentDestination = LocalInputModeManager.current.inputMode == InputMode.Keyboard,
    )
}

@Composable
private fun rememberActions(
    services: LauncherServices,
    screens: ExternalScreens,
    navigation: NavigationState,
    messages: SnackbarHostState,
): LauncherActions {
    val scope = rememberCoroutineScope()
    val resources by rememberUpdatedState(LocalResources.current)
    val startGame = rememberGameStarter(services)
    val adding = rememberSaveable { mutableStateOf<AccountKind?>(null) }
    val unlocking = rememberSaveable { mutableStateOf(false) }
    return remember(services, screens, navigation, messages) {
        LauncherActions(
            services,
            screens,
            navigation,
            say = { text -> scope.launch { messages.showSnackbar(resources.getString(text)) } },
            play = { installationId ->
                // The first screen shows the progress.
                services.installations.select(installationId)
                navigation.returnHome()
                startGame(installationId)
            },
            adding = adding,
            unlocking = unlocking,
        )
    }
}

/**
 * Starts a game. Before the first one it asks whether the launcher may show notifications, because
 * a download can go on for a while after the player left the launcher.
 */
@Composable
private fun rememberGameStarter(services: LauncherServices): (installationId: String) -> Unit {
    val activity by rememberUpdatedState(LocalActivity.current)
    var waiting by rememberSaveable { mutableStateOf<String?>(null) }
    val request = rememberLauncherForActivityResult(RequestPermission()) {
        // The answer doesn't matter for playing.
        val installationId = waiting
        val current = activity
        waiting = null
        if (installationId != null && current != null) services.game.launch(current, installationId)
    }
    return remember(services, request) {
        { installationId ->
            activity?.let { current ->
                if (current.shouldAskForNotifications()) {
                    waiting = installationId
                    request.launch(Manifest.permission.POST_NOTIFICATIONS)
                } else {
                    services.game.launch(current, installationId)
                }
            }
        }
    }
}

/** True until the player has answered once. */
private fun Activity.shouldAskForNotifications(): Boolean =
    Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU &&
        ContextCompat.checkSelfPermission(this, Manifest.permission.POST_NOTIFICATIONS) != PackageManager.PERMISSION_GRANTED &&
        !ActivityCompat.shouldShowRequestPermissionRationale(this, Manifest.permission.POST_NOTIFICATIONS)

/** A bar at the bottom of phones, and a rail on the side of everything wider or lower than that. */
@Composable
private fun NavigationFrame(navigation: NavigationState, content: @Composable BoxScope.() -> Unit) {
    val window = LocalWindowInfo.current.containerDpSize
    val hasBar = window.width < 600.dp && window.height >= 480.dp
    val type = if (hasBar) NavigationSuiteType.ShortNavigationBarCompact else NavigationSuiteType.WideNavigationRailCollapsed
    val hidden = hasBar && navigation.current.isFocusedTask
    val state = rememberNavigationSuiteScaffoldState()
    LaunchedEffect(hidden) { if (hidden) state.hide() else state.show() }

    NavigationSuiteScaffold(
        navigationItems = {
            TopLevel.entries.forEach { item ->
                val selected = item == navigation.topLevel
                NavigationSuiteItem(
                    selected = selected,
                    onClick = { navigation.switchTo(item) },
                    icon = { Symbol(if (selected) item.selectedIcon else item.icon) },
                    label = { ShrinkingText(stringResource(item.label), LocalTextStyle.current, minFontSize = 8.sp) },
                    navigationSuiteType = type,
                )
            }
        },
        navigationSuiteType = type,
        navigationSuiteColors = NavigationSuiteDefaults.colors(
            shortNavigationBarContainerColor = MaterialTheme.colorScheme.barColor,
            wideNavigationRailColors = WideNavigationRailDefaults.colors(containerColor = MaterialTheme.colorScheme.pageColor),
        ),
        containerColor = MaterialTheme.colorScheme.pageColor,
        state = state,
    ) {
        // The bar and the rail already keep clear of the edge they are on.
        val covered = when {
            hidden -> WindowInsets()
            hasBar -> WindowInsets.systemBars.only(WindowInsetsSides.Bottom).add(WindowInsets(bottom = NavigationBarHeight))
            else -> WindowInsets.safeDrawing.only(WindowInsetsSides.Start)
        }
        Box(Modifier.fillMaxSize().consumeWindowInsets(covered), content = content)
    }
}

private val NavigationBarHeight = 64.dp
