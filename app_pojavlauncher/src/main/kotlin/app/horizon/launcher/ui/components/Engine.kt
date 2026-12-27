package app.horizon.launcher.ui.components

import androidx.compose.runtime.Composable
import androidx.compose.ui.res.stringResource
import app.horizon.launcher.engine.JavaRuntime
import net.kdt.pojavlaunch.R

/** Turns a renderer's id into words the player can choose by. */
@Composable
fun rendererChoice(id: String): Choice<String?> = when (id) {
    "opengles_mobileglues" -> Choice(id, "MobileGlues", stringResource(R.string.ui_renderer_mobileglues_text))
    "opengles2" -> Choice(id, "Krypton Wrapper", stringResource(R.string.ui_renderer_krypton_text))
    "opengles3_desktopgl_zink_kopper" -> Choice(id, "Kopper Zink", stringResource(R.string.ui_renderer_kopper_text))
    "vulkan_zink" -> Choice(id, "Zink", stringResource(R.string.ui_renderer_zink_text))
    "opengles3_ltw" -> Choice(id, "LTW", stringResource(R.string.ui_renderer_ltw_text))
    else -> Choice(id, id)
}

/** The renderers of this device, after the choice to let the launcher decide. */
@Composable
fun rendererChoices(ids: List<String>): List<Choice<String?>> =
    listOf(
        Choice<String?>(null, stringResource(R.string.ui_automatic), stringResource(R.string.ui_renderer_automatic_text)),
    ) + ids.map { rendererChoice(it) }

/** The Java versions of this device, after the choice to let the launcher decide. */
@Composable
fun runtimeChoices(runtimes: List<JavaRuntime>): List<Choice<String?>> =
    listOf(
        Choice<String?>(null, stringResource(R.string.ui_automatic), stringResource(R.string.ui_java_automatic_text)),
    ) + runtimes.filter { it.usable }.map { Choice(it.name, it.title(), it.name) }

@Composable
fun JavaRuntime.title(): String =
    if (usable) stringResource(R.string.ui_java_version, major) else stringResource(R.string.ui_java_damaged)
