package app.horizon.launcher.ui.accounts

import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.heightIn
import androidx.compose.material3.Button
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.ExperimentalMaterial3ExpressiveApi
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Modifier
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.tooling.preview.Preview
import androidx.compose.ui.unit.dp
import app.horizon.launcher.engine.SignInPurpose
import app.horizon.launcher.ui.LauncherActions
import app.horizon.launcher.ui.components.MessageDialog
import app.horizon.launcher.ui.components.Notice
import app.horizon.launcher.ui.theme.LauncherTheme
import net.kdt.pojavlaunch.R

/** Says that the player only has the demo, and leads to the full game. */
@OptIn(ExperimentalMaterial3ExpressiveApi::class)
@Composable
internal fun DemoNotice(onUnlockGame: () -> Unit, modifier: Modifier = Modifier) {
    Notice(
        icon = R.drawable.sym_info,
        title = stringResource(R.string.ui_demo_playing),
        text = stringResource(R.string.ui_demo_playing_text),
        modifier = modifier.fillMaxWidth(),
    ) {
        Button(
            onClick = onUnlockGame,
            shapes = ButtonDefaults.shapes(),
            modifier = Modifier.heightIn(min = 48.dp),
        ) { Text(stringResource(R.string.ui_unlock_game)) }
    }
}

/**
 * Explains how to get the full game: one sign-in with the Microsoft account that owns it is enough for every
 * account. Everything in the launcher that isn't part of the demo ends up here.
 */
@Composable
internal fun UnlockGame(actions: LauncherActions) {
    if (!actions.unlocking) return
    MessageDialog(
        icon = R.drawable.sym_key,
        title = stringResource(R.string.ui_unlock_game),
        text = stringResource(R.string.ui_unlock_game_text),
        confirmLabel = stringResource(R.string.ui_sign_in_microsoft),
        onConfirm = {
            actions.unlocking = false
            actions.signIn(SignInPurpose.UnlockGame)
        },
        onDismiss = { actions.unlocking = false },
    )
}

@Preview
@Composable
private fun DemoNoticePreview() = LauncherTheme { DemoNotice(onUnlockGame = {}) }
