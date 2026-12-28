package app.horizon.launcher.ui.accounts

import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.res.stringResource
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import androidx.lifecycle.viewmodel.compose.viewModel
import app.horizon.launcher.engine.AccountKind
import app.horizon.launcher.engine.SignInState
import app.horizon.launcher.ui.LauncherActions
import app.horizon.launcher.ui.components.MessageDialog
import app.horizon.launcher.ui.navigation.Destination
import net.kdt.pojavlaunch.R

/**
 * Adds an offline or an Ely.by account, from any screen. Someone who hasn't shown yet that they own the game
 * does that first, with Microsoft. What they wanted to add then opens by itself.
 */
@Composable
internal fun AddAccount(actions: LauncherActions) {
    val accounts = actions.services.accounts
    val state by accounts.state.collectAsStateWithLifecycle()
    val kind = actions.adding ?: return
    val done = { actions.adding = null }

    when {
        !state.loaded -> {}
        !state.ownsGame -> ConfirmOwnership(actions, onGiveUp = done)
        kind == AccountKind.ElyBy -> ElyBySignIn(
            model = viewModel { ElyByViewModel(accounts) },
            onRegister = { actions.screens.openWebsite(ELY_BY_REGISTRATION) },
            onDone = done,
        )
        else -> OfflineAccountDialog(
            existing = state.accounts.map { it.id },
            onAdd = {
                accounts.addOffline(it)
                done()
            },
            onDismiss = done,
        )
    }
}

/** Says why the Microsoft account is needed, and then waits for the player to sign in with it. */
@Composable
private fun ConfirmOwnership(actions: LauncherActions, onGiveUp: () -> Unit) {
    val accounts = actions.services.accounts
    val signIn by accounts.signIn.collectAsStateWithLifecycle()
    var started by rememberSaveable { mutableStateOf(false) }

    if (started) {
        val isOnPage = actions.navigation.current == Destination.MicrosoftSignIn
        LaunchedEffect(isOnPage, signIn) {
            val isWaiting = isOnPage || accounts.signIn.value is SignInState.Working || accounts.state.value.ownsGame
            // They went back, it didn't work, or that account doesn't have the game.
            if (!isWaiting) onGiveUp()
        }
    } else {
        MessageDialog(
            icon = R.drawable.sym_key,
            title = stringResource(R.string.ui_confirm_game_title),
            text = stringResource(R.string.ui_confirm_game_text),
            confirmLabel = stringResource(R.string.ui_sign_in_microsoft),
            onConfirm = {
                started = true
                actions.signIn()
            },
            onDismiss = onGiveUp,
        )
    }
}

private const val ELY_BY_REGISTRATION = "https://account.ely.by/register"
