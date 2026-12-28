package app.horizon.launcher.ui.mods

import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.foundation.text.input.TextFieldLineLimits
import androidx.compose.foundation.text.input.rememberTextFieldState
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.Button
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.ExperimentalMaterial3ExpressiveApi
import androidx.compose.material3.FilledTonalButton
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.focus.FocusRequester
import androidx.compose.ui.focus.focusRequester
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.text.input.ImeAction
import androidx.compose.ui.text.input.KeyboardType
import app.horizon.launcher.engine.ModSite
import app.horizon.launcher.engine.ModSiteProblem
import app.horizon.launcher.ui.components.EmptyContent
import app.horizon.launcher.ui.components.Symbol
import app.horizon.launcher.ui.installations.ButtonContent
import net.kdt.pojavlaunch.R

/** Why [site] doesn't show anything, and what the player can do about it. */
@OptIn(ExperimentalMaterial3ExpressiveApi::class)
@Composable
fun SiteProblemContent(
    site: ModSite,
    problem: ModSiteProblem,
    modifier: Modifier = Modifier,
    onRetry: () -> Unit = {},
    onKey: (String) -> Unit = {},
    onOpenWebsite: (url: String) -> Unit = {},
) {
    when (problem) {
        ModSiteProblem.NoConnection, ModSiteProblem.Unavailable -> {
            val offline = problem == ModSiteProblem.NoConnection
            EmptyContent(
                icon = R.drawable.sym_cloud_off,
                title = stringResource(
                    if (offline) R.string.ui_site_no_connection_title else R.string.ui_site_unavailable_title, site.title,
                ),
                text = stringResource(if (offline) R.string.ui_site_no_connection_text else R.string.ui_site_unavailable_text),
                modifier = modifier,
            ) {
                FilledTonalButton(onClick = onRetry, shapes = ButtonDefaults.shapes()) {
                    ButtonContent(R.drawable.sym_refresh, stringResource(R.string.ui_try_again))
                }
            }
        }
        ModSiteProblem.KeyNeeded, ModSiteProblem.KeyRefused -> {
            val refused = problem == ModSiteProblem.KeyRefused
            var entering by rememberSaveable { mutableStateOf(false) }
            EmptyContent(
                icon = R.drawable.sym_key,
                title = stringResource(if (refused) R.string.ui_curseforge_refused_title else R.string.ui_curseforge_key_title),
                text = stringResource(if (refused) R.string.ui_curseforge_refused_text else R.string.ui_curseforge_key_text),
                modifier = modifier,
            ) {
                Button(onClick = { entering = true }, shapes = ButtonDefaults.shapes()) {
                    ButtonContent(R.drawable.sym_edit, stringResource(R.string.ui_curseforge_enter_key))
                }
                TextButton(onClick = { onOpenWebsite(CURSEFORGE_KEYS) }, shapes = ButtonDefaults.shapes()) {
                    ButtonContent(R.drawable.sym_open_in_new, stringResource(R.string.ui_curseforge_get_key))
                }
            }
            if (entering) {
                KeyDialog(
                    onKey = {
                        entering = false
                        onKey(it)
                    },
                    onDismiss = { entering = false },
                )
            }
        }
    }
}

@OptIn(ExperimentalMaterial3Api::class, ExperimentalMaterial3ExpressiveApi::class)
@Composable
private fun KeyDialog(onKey: (String) -> Unit, onDismiss: () -> Unit) {
    val key = rememberTextFieldState()
    val typed = key.text.toString().trim()
    val focus = remember { FocusRequester() }
    AlertDialog(
        onDismissRequest = onDismiss,
        icon = { Symbol(R.drawable.sym_key) },
        title = { Text(stringResource(R.string.ui_curseforge_enter_key)) },
        text = {
            OutlinedTextField(
                state = key,
                modifier = Modifier.fillMaxWidth().focusRequester(focus),
                label = { Text(stringResource(R.string.ui_curseforge_key)) },
                lineLimits = TextFieldLineLimits.SingleLine,
                keyboardOptions =
                    KeyboardOptions(autoCorrectEnabled = false, keyboardType = KeyboardType.Ascii, imeAction = ImeAction.Done),
                onKeyboardAction = { if (typed.isNotEmpty()) onKey(typed) },
            )
        },
        confirmButton = {
            TextButton(onClick = { onKey(typed) }, shapes = ButtonDefaults.shapes(), enabled = typed.isNotEmpty()) {
                Text(stringResource(R.string.ui_save))
            }
        },
        dismissButton = {
            TextButton(onClick = onDismiss, shapes = ButtonDefaults.shapes()) { Text(stringResource(R.string.ui_cancel)) }
        },
    )
    LaunchedEffect(focus) { focus.requestFocus() }
}

private const val CURSEFORGE_KEYS = "https://console.curseforge.com/"
