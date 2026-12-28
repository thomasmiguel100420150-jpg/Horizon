package app.horizon.launcher.ui.accounts

import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import androidx.lifecycle.viewmodel.compose.viewModel
import app.horizon.launcher.engine.AccountKind
import app.horizon.launcher.ui.LauncherActions

/** Adds an offline or an Ely.by account, from any screen. */
@Composable
internal fun AddAccount(actions: LauncherActions) {
    val accounts = actions.services.accounts
    val state by accounts.state.collectAsStateWithLifecycle()
    val done = { actions.adding = null }

    when (actions.adding) {
        AccountKind.ElyBy -> ElyBySignIn(
            model = viewModel { ElyByViewModel(accounts) },
            ownsGame = state.ownsGame,
            onRegister = { actions.screens.openWebsite(ELY_BY_REGISTRATION) },
            onDone = done,
        )
        AccountKind.Offline -> OfflineAccountDialog(
            existing = state.accounts.map { it.id },
            ownsGame = state.ownsGame,
            onAdd = {
                accounts.addOffline(it)
                done()
            },
            onDismiss = done,
        )
        AccountKind.Microsoft, AccountKind.Demo, null -> {}
    }
}

private const val ELY_BY_REGISTRATION = "https://account.ely.by/register"
