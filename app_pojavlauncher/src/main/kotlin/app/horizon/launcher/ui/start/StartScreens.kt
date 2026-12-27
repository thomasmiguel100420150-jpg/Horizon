package app.horizon.launcher.ui.start

import androidx.annotation.DrawableRes
import androidx.compose.foundation.layout.WindowInsets
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.safeDrawing
import androidx.compose.foundation.layout.windowInsetsPadding
import androidx.compose.material3.Button
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.ExperimentalMaterial3ExpressiveApi
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.ui.Modifier
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.tooling.preview.Preview
import androidx.compose.ui.unit.dp
import app.horizon.launcher.ui.components.EmptyState
import app.horizon.launcher.ui.theme.LauncherTheme
import net.kdt.pojavlaunch.R

/** Android 7 to 9: the game's folder is in the shared storage, which needs a permission there. */
@Composable
fun StoragePermissionScreen(
    /** Android doesn't ask any more, so the player has to go to its settings. */
    askInSettings: Boolean,
    onAllow: () -> Unit,
    onOpenSettings: () -> Unit,
) = StartScreen(
    icon = R.drawable.sym_folder_open,
    title = stringResource(R.string.ui_storage_permission_title),
    text = stringResource(if (askInSettings) R.string.ui_storage_permission_settings else R.string.ui_storage_permission_text),
    buttonLabel = stringResource(if (askInSettings) R.string.ui_open_settings else R.string.ui_allow),
    onClick = if (askInSettings) onOpenSettings else onAllow,
)

/** The phone's storage can't be read, for example while a computer uses it. */
@Composable
fun StorageMissingScreen(onRetry: () -> Unit) = StartScreen(
    icon = R.drawable.sym_warning,
    title = stringResource(R.string.ui_storage_missing_title),
    text = stringResource(R.string.ui_storage_missing_text),
    buttonLabel = stringResource(R.string.ui_try_again),
    onClick = onRetry,
)

/** Shown after the game stopped with an error. */
@Composable
fun GameStoppedScreen(
    code: Int,
    isSignal: Boolean,
    onShareLog: () -> Unit,
    onContinue: () -> Unit,
) = StartScreen(
    icon = R.drawable.sym_error,
    title = stringResource(R.string.ui_game_stopped_title),
    text = stringResource(R.string.ui_game_stopped_text) + "\n\n" +
        stringResource(if (isSignal) R.string.ui_game_stopped_signal else R.string.ui_game_stopped_code, code),
    buttonLabel = stringResource(R.string.ui_back_to_launcher),
    onClick = onContinue,
    secondLabel = stringResource(R.string.ui_share_log),
    onSecondClick = onShareLog,
)

@OptIn(ExperimentalMaterial3ExpressiveApi::class)
@Composable
private fun StartScreen(
    @DrawableRes icon: Int,
    title: String,
    text: String,
    buttonLabel: String,
    onClick: () -> Unit,
    secondLabel: String? = null,
    onSecondClick: () -> Unit = {},
) {
    EmptyState(icon, title, text, Modifier.windowInsetsPadding(WindowInsets.safeDrawing)) {
        val height = ButtonDefaults.MediumContainerHeight
        Button(
            onClick = onClick,
            shapes = ButtonDefaults.shapesFor(height),
            modifier = Modifier.heightIn(min = height),
            contentPadding = ButtonDefaults.contentPaddingFor(height),
        ) { Text(buttonLabel, style = ButtonDefaults.textStyleFor(height)) }
        if (secondLabel != null) {
            TextButton(onClick = onSecondClick, shapes = ButtonDefaults.shapes(), modifier = Modifier.padding(top = 8.dp)) {
                Text(secondLabel)
            }
        }
    }
}

@Preview
@Composable
private fun GameStoppedScreenPreview() = LauncherTheme { GameStoppedScreen(1, false, {}, {}) }
