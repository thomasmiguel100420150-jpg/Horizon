package app.horizon.launcher.ui.settings

import androidx.annotation.StringRes
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.runtime.Composable
import androidx.compose.ui.Modifier
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.tooling.preview.Preview
import androidx.compose.ui.unit.dp
import app.horizon.launcher.engine.DeviceTraits
import app.horizon.launcher.engine.DownloadSource
import app.horizon.launcher.engine.GameSettings
import app.horizon.launcher.engine.NumberSetting
import app.horizon.launcher.engine.SettingsSnapshot
import app.horizon.launcher.engine.SwitchSetting
import app.horizon.launcher.engine.TextSetting
import app.horizon.launcher.ui.components.Choice
import app.horizon.launcher.ui.components.ChoiceLinkRow
import app.horizon.launcher.ui.components.Group
import app.horizon.launcher.ui.components.GroupScope
import app.horizon.launcher.ui.components.LinkRow
import app.horizon.launcher.ui.components.ListPage
import app.horizon.launcher.ui.components.SliderRow
import app.horizon.launcher.ui.components.SwitchRow
import app.horizon.launcher.ui.components.Symbol
import app.horizon.launcher.ui.components.percentText
import app.horizon.launcher.ui.components.readableWidth
import app.horizon.launcher.ui.theme.LauncherTheme
import net.kdt.pojavlaunch.R

/** The current settings, and the ways to change them. */
class SettingsForm(
    val settings: SettingsSnapshot,
    val device: DeviceTraits,
    val setSwitch: (SwitchSetting, Boolean) -> Unit = { _, _ -> },
    val setNumber: (NumberSetting, Int) -> Unit = { _, _ -> },
    val setText: (TextSetting, String) -> Unit = { _, _ -> },
)

@Composable
fun PerformancePage(form: SettingsForm, modifier: Modifier = Modifier, onBack: (() -> Unit)? = null) {
    SettingsList(R.string.ui_settings_performance, modifier, onBack) {
        Group {
            slider(
                form,
                GameSettings.memory,
                R.string.ui_memory,
                R.string.ui_memory_text,
                range = form.device.memoryRangeMb,
                valueText = { stringResource(R.string.ui_megabytes, it) },
            )
            percent(form, GameSettings.resolution, R.string.ui_resolution, R.string.ui_resolution_text)
        }
        Group(title = stringResource(R.string.ui_graphics)) {
            switch(form, GameSettings.alternateSurface, R.string.ui_alternate_surface, R.string.ui_alternate_surface_text)
            if (form.settings[GameSettings.alternateSurface]) {
                switch(form, GameSettings.forceVsync, R.string.ui_force_vsync, R.string.ui_force_vsync_text)
            }
            if (form.device.hasVulkan) {
                switch(form, GameSettings.zinkVsync, R.string.ui_zink_vsync, R.string.ui_zink_vsync_text)
            }
            if (form.device.canChooseVulkanDriver) {
                switch(form, GameSettings.systemVulkanDriver, R.string.ui_system_vulkan, R.string.ui_system_vulkan_text)
            }
            if (form.device.hasNotch) {
                switch(form, GameSettings.ignoreNotch, R.string.ui_ignore_notch, R.string.ui_ignore_notch_text)
            }
        }
        Group(title = stringResource(R.string.ui_processor)) {
            switch(form, GameSettings.sustainedPerformance, R.string.ui_sustained, R.string.ui_sustained_text)
            switch(form, GameSettings.bigCores, R.string.ui_big_cores, R.string.ui_big_cores_text)
        }
    }
}

@Composable
fun ControlsPage(
    form: SettingsForm,
    modifier: Modifier = Modifier,
    onBack: (() -> Unit)? = null,
    onEditControls: () -> Unit = {},
) {
    val settings = form.settings
    SettingsList(R.string.ui_settings_controls, modifier, onBack) {
        Group(title = stringResource(R.string.ui_controls_touch)) {
            item { shapes ->
                LinkRow(
                    title = stringResource(R.string.ui_edit_controls),
                    text = stringResource(R.string.ui_edit_controls_text),
                    icon = R.drawable.sym_edit,
                    onClick = onEditControls,
                    shapes = shapes,
                    trailing = { Symbol(R.drawable.sym_open_in_new) },
                )
            }
            percent(form, GameSettings.buttonSize, R.string.ui_button_size)
            switch(form, GameSettings.buttonCapitals, R.string.ui_button_capitals, R.string.ui_button_capitals_text)
            switch(form, GameSettings.disableGestures, R.string.ui_gestures, R.string.ui_gestures_text, inverted = true)
            if (!settings[GameSettings.disableGestures]) {
                switch(form, GameSettings.disableDoubleTap, R.string.ui_double_tap, R.string.ui_double_tap_text, inverted = true)
                slider(
                    form,
                    GameSettings.longPressDelay,
                    R.string.ui_long_press,
                    R.string.ui_long_press_text,
                    valueText = { stringResource(R.string.ui_milliseconds, it) },
                )
            }
            switch(form, GameSettings.keyboardPanning, R.string.ui_keyboard_panning, R.string.ui_keyboard_panning_text)
        }
        Group(title = stringResource(R.string.ui_controls_mouse)) {
            percent(form, GameSettings.mouseSpeed, R.string.ui_mouse_speed)
            percent(form, GameSettings.mouseSize, R.string.ui_mouse_size)
            switch(form, GameSettings.mouseAtStart, R.string.ui_mouse_start, R.string.ui_mouse_start_text)
            switch(form, GameSettings.grabMouse, R.string.ui_grab_mouse, R.string.ui_grab_mouse_text)
        }
        if (form.device.hasGyroscope) {
            Group(title = stringResource(R.string.ui_controls_motion)) {
                switch(form, GameSettings.gyro, R.string.ui_gyro, R.string.ui_gyro_text)
                if (settings[GameSettings.gyro]) {
                    percent(form, GameSettings.gyroSensitivity, R.string.ui_gyro_sensitivity)
                    slider(
                        form,
                        GameSettings.gyroSampleRate,
                        R.string.ui_gyro_rate,
                        R.string.ui_gyro_rate_text,
                        valueText = { stringResource(R.string.ui_milliseconds, it) },
                    )
                    switch(form, GameSettings.gyroSmoothing, R.string.ui_gyro_smoothing)
                    switch(form, GameSettings.gyroInvertX, R.string.ui_gyro_invert_x)
                    switch(form, GameSettings.gyroInvertY, R.string.ui_gyro_invert_y)
                }
            }
        }
        Group(title = stringResource(R.string.ui_controls_controller)) {
            percent(form, GameSettings.stickDeadZone, R.string.ui_dead_zone, R.string.ui_dead_zone_text)
            switch(form, GameSettings.sdlController, R.string.ui_sdl, R.string.ui_sdl_text)
        }
    }
}

@Composable
fun FilesPage(
    form: SettingsForm,
    modifier: Modifier = Modifier,
    onBack: (() -> Unit)? = null,
    onOpenGameFolder: () -> Unit = {},
    onShareLog: () -> Unit = {},
) {
    SettingsList(R.string.ui_settings_files, modifier, onBack) {
        Group {
            item { shapes ->
                LinkRow(
                    title = stringResource(R.string.ui_open_game_folder),
                    text = stringResource(R.string.ui_open_game_folder_text),
                    icon = R.drawable.sym_folder_open,
                    onClick = onOpenGameFolder,
                    shapes = shapes,
                )
            }
            item { shapes ->
                LinkRow(
                    title = stringResource(R.string.ui_share_log),
                    text = stringResource(R.string.ui_share_log_text),
                    icon = R.drawable.sym_share,
                    onClick = onShareLog,
                    shapes = shapes,
                )
            }
        }
        Group(title = stringResource(R.string.ui_downloads)) {
            item { shapes ->
                ChoiceLinkRow(
                    title = stringResource(R.string.ui_download_source),
                    choices = listOf(
                        Choice(
                            DownloadSource.OFFICIAL,
                            stringResource(R.string.ui_source_official),
                            stringResource(R.string.ui_source_official_text),
                        ),
                        Choice(DownloadSource.BMCLAPI, "BMCLAPI", stringResource(R.string.ui_source_bmclapi_text)),
                    ),
                    selected = form.settings[GameSettings.downloadSource],
                    onSelect = { form.setText(GameSettings.downloadSource, it) },
                    shapes = shapes,
                )
            }
            switch(form, GameSettings.checkManifest, R.string.ui_check_manifest, R.string.ui_check_manifest_text)
            switch(form, GameSettings.checkFiles, R.string.ui_check_files, R.string.ui_check_files_text)
            switch(form, GameSettings.capes, R.string.ui_capes, R.string.ui_capes_text)
        }
    }
}

@Composable
internal fun SettingsList(
    @StringRes title: Int,
    modifier: Modifier,
    onBack: (() -> Unit)?,
    content: @Composable () -> Unit,
) {
    ListPage(title = stringResource(title), modifier = modifier, onBack = onBack) {
        item {
            Column(Modifier.readableWidth(), verticalArrangement = Arrangement.spacedBy(24.dp)) { content() }
        }
    }
}

private fun GroupScope.switch(
    form: SettingsForm,
    setting: SwitchSetting,
    @StringRes title: Int,
    @StringRes text: Int? = null,
    /** For settings that the engine stores as "disable ...". */
    inverted: Boolean = false,
) = item { shapes ->
    SwitchRow(
        title = stringResource(title),
        text = text?.let { stringResource(it) },
        checked = form.settings[setting] != inverted,
        onCheckedChange = { form.setSwitch(setting, it != inverted) },
        shapes = shapes,
    )
}

private fun GroupScope.percent(
    form: SettingsForm,
    setting: NumberSetting,
    @StringRes title: Int,
    @StringRes text: Int? = null,
) = slider(form, setting, title, text, valueText = { percentText(it / 100f) })

private fun GroupScope.slider(
    form: SettingsForm,
    setting: NumberSetting,
    @StringRes title: Int,
    @StringRes text: Int? = null,
    range: IntRange = setting.range,
    valueText: @Composable (Int) -> String,
) = item { shapes ->
    SliderRow(
        title = stringResource(title),
        text = text?.let { stringResource(it) },
        value = form.settings[setting].coerceIn(range),
        range = range,
        step = setting.step,
        onValueChange = { form.setNumber(setting, it) },
        valueText = valueText,
        shapes = shapes,
    )
}

@Preview
@Composable
private fun PerformancePagePreview() = LauncherTheme {
    PerformancePage(SettingsForm(SettingsSnapshot(), DeviceTraits(hasVulkan = true)), onBack = {})
}

@Preview
@Composable
private fun ControlsPagePreview() = LauncherTheme {
    ControlsPage(SettingsForm(SettingsSnapshot(), DeviceTraits(hasGyroscope = true)), onBack = {})
}
