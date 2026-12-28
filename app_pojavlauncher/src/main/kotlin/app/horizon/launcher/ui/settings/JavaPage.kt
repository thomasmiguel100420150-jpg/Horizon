package app.horizon.launcher.ui.settings

import androidx.compose.foundation.layout.size
import androidx.compose.foundation.selection.selectableGroup
import androidx.compose.foundation.text.input.TextFieldState
import androidx.compose.foundation.text.input.rememberTextFieldState
import androidx.compose.material3.CircularWavyProgressIndicator
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.tooling.preview.Preview
import androidx.compose.ui.unit.dp
import app.horizon.launcher.engine.AvailableJava
import app.horizon.launcher.engine.EngineTask
import app.horizon.launcher.engine.JavaRuntime
import app.horizon.launcher.engine.RuntimeProblem
import app.horizon.launcher.engine.RuntimesState
import app.horizon.launcher.ui.SampleData
import app.horizon.launcher.ui.components.ActionIconButton
import app.horizon.launcher.ui.components.ChoiceRow
import app.horizon.launcher.ui.components.Group
import app.horizon.launcher.ui.components.LinkRow
import app.horizon.launcher.ui.components.MessageDialog
import app.horizon.launcher.ui.components.Notice
import app.horizon.launcher.ui.components.SEPARATOR
import app.horizon.launcher.ui.components.Symbol
import app.horizon.launcher.ui.components.title
import app.horizon.launcher.ui.home.text
import app.horizon.launcher.ui.installations.JavaArgumentsField
import app.horizon.launcher.ui.theme.LauncherTheme
import net.kdt.pojavlaunch.R

/** The copies of Java that run the game. Most players never need this page. */
@Composable
fun JavaPage(
    state: RuntimesState,
    /** The download or installation that is running now. */
    task: EngineTask?,
    javaArguments: TextFieldState,
    modifier: Modifier = Modifier,
    onBack: (() -> Unit)? = null,
    onDefault: (name: String) -> Unit = {},
    onRemove: (name: String) -> Unit = {},
    onAdd: (major: Int) -> Unit = {},
    onInstallFile: () -> Unit = {},
    onProblemSeen: () -> Unit = {},
) {
    var removing by rememberSaveable { mutableStateOf<String?>(null) }

    SettingsList(R.string.ui_settings_java, modifier, onBack) {
        Notice(icon = R.drawable.sym_info, text = stringResource(R.string.ui_java_note))
        if (state.installed.isNotEmpty()) {
            Group(Modifier.selectableGroup(), title = stringResource(R.string.ui_java_installed)) {
                state.installed.forEach { runtime ->
                    item { shapes ->
                        ChoiceRow(
                            title = runtime.title(),
                            text = listOfNotNull(runtime.version, runtime.name).joinToString(SEPARATOR),
                            selected = runtime.name == state.defaultName,
                            onClick = { onDefault(runtime.name) },
                            shapes = shapes,
                            enabled = runtime.usable,
                            trailing = {
                                ActionIconButton(
                                    R.drawable.sym_delete,
                                    stringResource(R.string.ui_remove_named, runtime.title()),
                                    { removing = runtime.name },
                                )
                            },
                        )
                    }
                }
            }
        }
        Group(title = stringResource(R.string.ui_java_add)) {
            state.available.forEach { java ->
                item { shapes ->
                    LinkRow(
                        title = stringResource(R.string.ui_java_version, java.major),
                        text = listOfNotNull(
                            javaUse(java.major)?.let { stringResource(it) },
                            if (java.included) stringResource(R.string.ui_java_included) else null,
                        ).joinToString("\n"),
                        icon = if (java.included) R.drawable.sym_unarchive else R.drawable.sym_download,
                        onClick = { onAdd(java.major) },
                        shapes = shapes,
                        enabled = task == null,
                    )
                }
            }
            item { shapes ->
                LinkRow(
                    title = stringResource(R.string.ui_java_from_file),
                    text = stringResource(R.string.ui_java_from_file_text),
                    icon = R.drawable.sym_upload_file,
                    onClick = onInstallFile,
                    shapes = shapes,
                    enabled = task == null,
                )
            }
            if (task != null) {
                item { shapes ->
                    LinkRow(
                        title = task.text(),
                        onClick = {},
                        shapes = shapes,
                        enabled = false,
                        trailing = { CircularWavyProgressIndicator(Modifier.size(28.dp)) },
                    )
                }
            }
        }
        JavaArgumentsField(javaArguments, supportingText = stringResource(R.string.ui_java_arguments_all))
    }

    removing?.let { name ->
        MessageDialog(
            icon = R.drawable.sym_delete,
            title = stringResource(R.string.ui_remove_named, name),
            text = stringResource(R.string.ui_java_remove_text),
            confirmLabel = stringResource(R.string.ui_remove),
            onConfirm = {
                removing = null
                onRemove(name)
            },
            onDismiss = { removing = null },
            destructive = true,
        )
    }
    state.problem?.let { problem ->
        MessageDialog(
            icon = R.drawable.sym_error,
            title = stringResource(R.string.ui_java_problem_title),
            text = when (problem) {
                RuntimeProblem.Busy -> stringResource(R.string.ui_problem_busy_text)
                is RuntimeProblem.Failed -> problem.details ?: stringResource(R.string.ui_problem_download_text)
            },
            confirmLabel = stringResource(R.string.ui_ok),
            onConfirm = onProblemSeen,
            onDismiss = onProblemSeen,
            dismissLabel = null,
        )
    }
}

/** Which Minecraft versions need this Java version. */
private fun javaUse(major: Int): Int? = when (major) {
    8 -> R.string.ui_java_8_use
    17 -> R.string.ui_java_17_use
    21 -> R.string.ui_java_21_use
    25 -> R.string.ui_java_25_use
    else -> null
}

@Preview
@Composable
private fun JavaPagePreview() = LauncherTheme {
    JavaPage(
        RuntimesState(
            loaded = true,
            installed = SampleData.runtimes + JavaRuntime("broken", null, 17),
            available = listOf(AvailableJava(17, included = true), AvailableJava(25, included = false)),
            defaultName = "Internal-21",
        ),
        task = null,
        javaArguments = rememberTextFieldState(),
        onBack = {},
    )
}
