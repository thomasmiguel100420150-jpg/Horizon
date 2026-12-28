package app.horizon.launcher.ui

import android.content.res.Resources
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
import app.horizon.launcher.engine.ModProblem
import app.horizon.launcher.engine.ModResult
import app.horizon.launcher.engine.ModSiteProblem
import app.horizon.launcher.engine.SignInPurpose
import app.horizon.launcher.engine.SignInState
import app.horizon.launcher.engine.asString
import app.horizon.launcher.engine.modTarget
import app.horizon.launcher.ui.components.MessageDialog
import app.horizon.launcher.ui.components.formatList
import app.horizon.launcher.ui.components.title
import app.horizon.launcher.ui.home.HomeState
import app.horizon.launcher.ui.home.LaunchProblemDialog
import app.horizon.launcher.ui.navigation.Destination
import app.horizon.launcher.ui.navigation.TopLevel
import kotlinx.coroutines.Job
import kotlinx.coroutines.cancelAndJoin
import kotlinx.coroutines.launch
import net.kdt.pojavlaunch.R

/** How launching, signing in and installing ended. They go on in the background, so any screen can be open. */
@Composable
internal fun Results(home: HomeState, actions: LauncherActions, messages: SnackbarHostState) {
    LaunchResult(home, actions)
    SignInResult(actions, messages)
    InstallResult(home, actions, messages)
    ModResults(actions, messages)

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
            val mods = stringResource(R.string.ui_mods).takeIf { installation.modTarget != null }
            LaunchedEffect(result) {
                // Only when the player is still waiting for it
                if (actions.navigation.current is Destination.NewInstallation) actions.navigation.returnHome()
                val answer = messages.showSnackbar(text, actionLabel = mods, duration = SnackbarDuration.Long)
                loaders.acknowledge()
                if (answer == SnackbarResult.ActionPerformed) actions.openMods(installation.id)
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

@Composable
private fun ModResults(actions: LauncherActions, messages: SnackbarHostState) {
    val resources by rememberUpdatedState(LocalResources.current)
    LaunchedEffect(actions, messages) {
        var showing: Job? = null
        var isProblem = false
        actions.services.mods.results.collect { result ->
            // Many mods can arrive one after the other. The player only has to read about each problem.
            if (isProblem) showing?.join() else showing?.cancelAndJoin()
            isProblem = result.isProblem
            showing = launch {
                val website = ((result as? ModResult.Failed)?.problem as? ModProblem.OnlyOnWebsite)?.website
                val answer = messages.showSnackbar(
                    message = result.text(resources),
                    actionLabel = if (website != null) resources.getString(R.string.ui_website) else null,
                    withDismissAction = isProblem,
                    duration = if (isProblem) SnackbarDuration.Long else SnackbarDuration.Short,
                )
                if (website != null && answer == SnackbarResult.ActionPerformed) actions.screens.openWebsite(website)
            }
        }
    }
}

private val ModResult.isProblem: Boolean
    get() = this is ModResult.Failed || (this is ModResult.FilesAdded && refused.isNotEmpty())

private fun ModResult.text(resources: Resources): String {
    val locale = resources.configuration.locales[0]
    return when (this) {
        is ModResult.Added -> if (others.isEmpty()) {
            resources.getString(R.string.ui_mod_added, name)
        } else {
            resources.getString(R.string.ui_mod_added_with, name, formatList(others, locale))
        }
        is ModResult.FilesAdded -> listOfNotNull(
            names.takeIf { it.isNotEmpty() }?.let { resources.getString(R.string.ui_mod_files_added, formatList(it, locale)) },
            refused.takeIf { it.isNotEmpty() }?.let { resources.getString(R.string.ui_mod_files_refused, formatList(it, locale)) },
        ).joinToString("\n")
        is ModResult.Failed -> when (val problem = problem) {
            is ModProblem.Site -> if (problem.problem == ModSiteProblem.NoConnection) {
                resources.getString(R.string.ui_mod_failed_connection, name)
            } else {
                resources.getString(R.string.ui_mod_failed_site, name, problem.site.title)
            }
            is ModProblem.NoVersion -> if (problem.mod == name) {
                resources.getString(R.string.ui_mod_no_version, name, problem.target.title)
            } else {
                resources.getString(R.string.ui_mod_need_has_no_version, name, problem.mod, problem.target.title)
            }
            is ModProblem.OnlyOnWebsite -> resources.getString(R.string.ui_mod_only_on_website, problem.mod)
            ModProblem.Damaged -> resources.getString(R.string.ui_mod_damaged, name)
            is ModProblem.NotSaved -> resources.getString(R.string.ui_mod_not_saved, name, problem.details)
        }
    }
}
