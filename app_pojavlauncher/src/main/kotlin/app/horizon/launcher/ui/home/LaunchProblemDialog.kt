package app.horizon.launcher.ui.home

import androidx.annotation.DrawableRes
import androidx.compose.runtime.Composable
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.tooling.preview.Preview
import app.horizon.launcher.engine.LaunchProblem
import app.horizon.launcher.ui.components.MessageDialog
import app.horizon.launcher.ui.components.versionTitle
import app.horizon.launcher.ui.theme.LauncherTheme
import net.kdt.pojavlaunch.R

/** Says why the game didn't start and, when there is a way out, offers it. */
@Composable
fun LaunchProblemDialog(
    problem: LaunchProblem,
    onDismiss: () -> Unit,
    onSignIn: () -> Unit = {},
    onNewInstallation: () -> Unit = {},
    onRetry: () -> Unit = {},
    onRemoveSodium: () -> Unit = {},
    onOpenGameFolder: () -> Unit = {},
) {
    val message = problem.message()
    val action: (() -> Unit)? = when (problem) {
        LaunchProblem.NoAccount -> onSignIn
        LaunchProblem.NoInstallation -> onNewInstallation
        LaunchProblem.SodiumFound -> onRemoveSodium
        LaunchProblem.VersionListMissing, is LaunchProblem.DownloadFailed -> onRetry
        is LaunchProblem.DuplicateMod -> onOpenGameFolder
        LaunchProblem.Busy, LaunchProblem.DemoVersion, is LaunchProblem.NotInstalled -> null
    }
    MessageDialog(
        icon = message.icon,
        title = message.title,
        text = message.text,
        confirmLabel = message.actionLabel ?: stringResource(R.string.ui_ok),
        onConfirm = {
            onDismiss()
            action?.invoke()
        },
        onDismiss = onDismiss,
        dismissLabel = if (action == null) null else stringResource(R.string.ui_cancel),
    )
}

private class ProblemMessage(
    @param:DrawableRes val icon: Int,
    val title: String,
    val text: String,
    val actionLabel: String? = null,
)

@Composable
private fun LaunchProblem.message(): ProblemMessage = when (this) {
    LaunchProblem.NoAccount -> ProblemMessage(
        R.drawable.sym_account_circle,
        stringResource(R.string.ui_problem_no_account_title),
        stringResource(R.string.ui_welcome_text),
        stringResource(R.string.ui_sign_in),
    )
    LaunchProblem.NoInstallation -> ProblemMessage(
        R.drawable.sym_deployed_code,
        stringResource(R.string.ui_no_installations_title),
        stringResource(R.string.ui_no_installations_text),
        stringResource(R.string.ui_new_installation),
    )
    LaunchProblem.Busy -> ProblemMessage(
        R.drawable.sym_schedule,
        stringResource(R.string.ui_problem_busy_title),
        stringResource(R.string.ui_problem_busy_text),
    )
    LaunchProblem.VersionListMissing -> ProblemMessage(
        R.drawable.sym_cloud_off,
        stringResource(R.string.ui_problem_list_title),
        stringResource(R.string.ui_problem_list_text),
        stringResource(R.string.ui_try_again),
    )
    is LaunchProblem.NotInstalled -> ProblemMessage(
        R.drawable.sym_download,
        stringResource(R.string.ui_problem_not_installed_title, versionTitle(versionId)),
        stringResource(
            if (offline) R.string.ui_problem_not_installed_offline else R.string.ui_problem_not_installed_account,
        ),
    )
    LaunchProblem.DemoVersion -> ProblemMessage(
        R.drawable.sym_info,
        stringResource(R.string.ui_problem_demo_title),
        stringResource(R.string.ui_problem_demo_text),
    )
    LaunchProblem.SodiumFound -> ProblemMessage(
        R.drawable.sym_extension,
        stringResource(R.string.ui_problem_sodium_title),
        stringResource(R.string.ui_problem_sodium_text),
        stringResource(R.string.ui_problem_sodium_action),
    )
    is LaunchProblem.DuplicateMod -> ProblemMessage(
        R.drawable.sym_extension,
        stringResource(R.string.ui_problem_duplicate_title, modName),
        stringResource(R.string.ui_problem_duplicate_text),
        stringResource(R.string.ui_open_game_folder),
    )
    is LaunchProblem.DownloadFailed -> ProblemMessage(
        R.drawable.sym_error,
        stringResource(R.string.ui_problem_download_title),
        stringResource(R.string.ui_problem_download_text) + "\n\n" + details,
        stringResource(R.string.ui_try_again),
    )
}

@Preview
@Composable
private fun LaunchProblemDialogPreview() = LauncherTheme { LaunchProblemDialog(LaunchProblem.SodiumFound, {}) }
