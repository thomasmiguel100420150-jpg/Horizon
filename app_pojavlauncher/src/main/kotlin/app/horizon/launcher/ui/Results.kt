package app.horizon.launcher.ui

import androidx.activity.compose.LocalActivity
import androidx.compose.material3.SnackbarDuration
import androidx.compose.material3.SnackbarHostState
import androidx.compose.material3.SnackbarResult
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.rememberUpdatedState
import androidx.compose.ui.platform.LocalResources
import androidx.compose.ui.res.stringResource
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import app.horizon.launcher.engine.AccountKind
import app.horizon.launcher.engine.InstallProblem
import app.horizon.launcher.engine.InstallState
import app.horizon.launcher.engine.LaunchState
import app.horizon.launcher.engine.SignInPurpose
import app.horizon.launcher.engine.SignInState
import app.horizon.launcher.engine.asString
import app.horizon.launcher.ui.components.MessageDialog
import app.horizon.launcher.ui.components.title
import app.horizon.launcher.ui.home.HomeState
import app.horizon.launcher.ui.home.LaunchProblemDialog
import app.horizon.launcher.ui.navigation.Destination
import app.horizon.launcher.ui.navigation.TopLevel
import net.kdt.pojavlaunch.R

/** How launching, signing in and installing ended. They go on in the background, so any screen can be open. */
@Composable
internal fun Results(home: HomeState, actions: LauncherActions, messages: SnackbarHostState) {
    LaunchResult(home, actions)
    SignInResult(actions, messages)
    InstallResult(home, actions, messages)

    val resources by rememberUpdatedState(LocalResources.current)
    LaunchedEffect(actions) {
        actions.services.unexpectedErrors.collect { error ->
            val details = error.localizedMessage ?: error.javaClass.simpleName
            messages.showSnackbar(resources.getString(R.string.ui_unexpected_error, details), withDismissAction = true)
        }
    }
}

@Composable
private fun LaunchResult(home: HomeState, actions: LauncherActions) {
    val stopped = home.launch as? LaunchState.Stopped ?: return
    val game = actions.services.game
    val activity = LocalActivity.current
    LaunchProblemDialog(
        problem = stopped.problem,
        onDismiss = game::dismissProblem,
        onAddAccount = { actions.navigation.switchTo(TopLevel.Accounts) },
        onNewInstallation = actions::newInstallation,
        onUnlockGame = actions::unlockGame,
        onRetry = {
            // Without the list there is nothing to retry, so get that one first.
            if (home.catalog.versions.isEmpty()) actions.services.versions.refresh()
            stopped.installationId?.let(actions.play)
        },
        onRemoveSodium = {
            if (activity != null) stopped.installationId?.let { game.removeSodiumAndLaunch(activity, it) }
        },
        onOpenGameFolder = {
            actions.openGameFolder(home.installations.firstOrNull { it.id == stopped.installationId })
        },
    )
}

@Composable
private fun SignInResult(actions: LauncherActions, messages: SnackbarHostState) {
    val accounts = actions.services.accounts
    val state by accounts.signIn.collectAsStateWithLifecycle()
    when (val result = state) {
        SignInState.Idle, is SignInState.Working -> {}
        is SignInState.Done -> if (result.account.kind == AccountKind.Demo) {
            MessageDialog(
                icon = R.drawable.sym_info,
                title = stringResource(R.string.ui_demo_title),
                text = stringResource(R.string.ui_demo_text),
                confirmLabel = stringResource(R.string.ui_ok),
                onConfirm = accounts::acknowledgeSignIn,
                onDismiss = accounts::acknowledgeSignIn,
                dismissLabel = null,
            )
        } else {
            val text = when (result.purpose) {
                SignInPurpose.UnlockGame -> stringResource(R.string.ui_unlocked)
                else -> stringResource(R.string.ui_signed_in, result.account.name)
            }
            LaunchedEffect(result) {
                messages.showSnackbar(text)
                accounts.acknowledgeSignIn()
            }
        }
        is SignInState.Failed -> if (result.purpose == SignInPurpose.Renewal) {
            val text = result.message.asString()
            val signIn = stringResource(R.string.ui_sign_in)
            LaunchedEffect(result) {
                val answer = messages.showSnackbar(text, signIn, withDismissAction = true, SnackbarDuration.Long)
                accounts.acknowledgeSignIn()
                if (answer == SnackbarResult.ActionPerformed) actions.addAccount(result.kind)
            }
        } else {
            MessageDialog(
                icon = R.drawable.sym_error,
                title = stringResource(R.string.ui_sign_in_failed_title),
                text = listOfNotNull(result.message.asString(), result.details).joinToString("\n\n"),
                confirmLabel = stringResource(R.string.ui_try_again),
                onConfirm = {
                    accounts.acknowledgeSignIn()
                    actions.signIn(result.purpose)
                },
                onDismiss = accounts::acknowledgeSignIn,
            )
        }
    }
}

@Composable
private fun InstallResult(home: HomeState, actions: LauncherActions, messages: SnackbarHostState) {
    val loaders = actions.services.loaders
    val state by loaders.state.collectAsStateWithLifecycle()
    when (val result = state) {
        InstallState.Idle, is InstallState.Working, is InstallState.InstallerOpened -> {}
        is InstallState.Done -> {
            val installation = home.installations.firstOrNull { it.id == result.installationId } ?: return
            val text = stringResource(R.string.ui_ready_to_play, installation.title())
            LaunchedEffect(result) {
                // Only when the player is still waiting for it
                if (actions.navigation.current is Destination.NewInstallation) actions.navigation.returnHome()
                messages.showSnackbar(text)
                loaders.acknowledge()
            }
        }
        is InstallState.Failed -> MessageDialog(
            icon = R.drawable.sym_error,
            title = stringResource(R.string.ui_install_failed_title),
            text = stringResource(
                when (result.problem) {
                    InstallProblem.AccountRequired -> R.string.ui_mods_need_game
                    InstallProblem.Busy -> R.string.ui_problem_busy_text
                    InstallProblem.NotAvailable -> R.string.ui_install_failed_not_available
                    InstallProblem.Network -> R.string.ui_install_failed_network
                    InstallProblem.NotFinished -> R.string.ui_install_failed_not_finished
                },
            ),
            confirmLabel = stringResource(R.string.ui_ok),
            onConfirm = loaders::acknowledge,
            onDismiss = loaders::acknowledge,
            dismissLabel = null,
        )
    }
}
