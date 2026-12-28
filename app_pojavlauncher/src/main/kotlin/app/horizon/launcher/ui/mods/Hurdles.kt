package app.horizon.launcher.ui.mods

import androidx.compose.material3.Button
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.ExperimentalMaterial3ExpressiveApi
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.res.stringResource
import app.horizon.launcher.engine.ModTarget
import app.horizon.launcher.ui.components.MessageDialog
import app.horizon.launcher.ui.components.Notice
import app.horizon.launcher.ui.components.title
import net.kdt.pojavlaunch.R

/** Says why this installation can't get mods, and what the player can do about it. Everybody can look around. */
@OptIn(ExperimentalMaterial3ExpressiveApi::class)
@Composable
internal fun HurdleNotice(
    mods: InstallationMods,
    onUnlockGame: () -> Unit,
    onNewInstallation: (ModTarget?) -> Unit,
    modifier: Modifier = Modifier,
) {
    when (mods.hurdle) {
        null -> {}
        ModsHurdle.FullGame -> Notice(
            icon = R.drawable.sym_info,
            text = stringResource(R.string.ui_mods_need_game),
            modifier = modifier,
            action = {
                Button(onClick = onUnlockGame, shapes = ButtonDefaults.shapes()) { Text(stringResource(R.string.ui_unlock_game)) }
            },
        )
        ModsHurdle.ModLoader -> Notice(
            icon = R.drawable.sym_info,
            title = stringResource(R.string.ui_mods_no_loader_title, mods.installation?.title().orEmpty()),
            text = stringResource(R.string.ui_mods_no_loader_text, mods.loaderName),
            modifier = modifier,
            action = {
                Button(onClick = { onNewInstallation(mods.target) }, shapes = ButtonDefaults.shapes()) {
                    Text(stringResource(R.string.ui_mods_new_installation, mods.loaderName))
                }
            },
        )
    }
}

/** Runs what it gets, or else explains why this installation can't get mods. */
@Composable
internal fun rememberHurdle(
    mods: InstallationMods,
    onUnlockGame: () -> Unit,
    onNewInstallation: (ModTarget?) -> Unit,
): (work: () -> Unit) -> Unit {
    var explaining by rememberSaveable { mutableStateOf(false) }
    if (explaining) {
        MessageDialog(
            icon = R.drawable.sym_extension,
            title = stringResource(R.string.ui_mods_no_loader_title, mods.installation?.title().orEmpty()),
            text = stringResource(R.string.ui_mods_no_loader_text, mods.loaderName),
            confirmLabel = stringResource(R.string.ui_mods_new_installation, mods.loaderName),
            onConfirm = {
                explaining = false
                onNewInstallation(mods.target)
            },
            onDismiss = { explaining = false },
        )
    }
    return { work ->
        when (mods.hurdle) {
            null -> work()
            ModsHurdle.FullGame -> onUnlockGame()
            ModsHurdle.ModLoader -> explaining = true
        }
    }
}

private val InstallationMods.loaderName: String get() = target?.loader?.displayName.orEmpty()
