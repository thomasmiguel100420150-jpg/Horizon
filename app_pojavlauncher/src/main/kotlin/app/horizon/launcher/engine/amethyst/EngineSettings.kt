package app.horizon.launcher.engine.amethyst

import android.content.Context
import androidx.core.content.edit
import app.horizon.launcher.engine.DeviceTraits
import app.horizon.launcher.engine.GameSettings
import app.horizon.launcher.engine.NumberSetting
import app.horizon.launcher.engine.SettingsSnapshot
import app.horizon.launcher.engine.SettingsStore
import app.horizon.launcher.engine.SwitchSetting
import app.horizon.launcher.engine.TextSetting
import kotlin.math.roundToInt
import kotlinx.coroutines.CoroutineDispatcher
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.flow.update
import kotlinx.coroutines.launch
import net.kdt.pojavlaunch.Architecture
import net.kdt.pojavlaunch.Tools
import net.kdt.pojavlaunch.prefs.LauncherPreferences
import net.kdt.pojavlaunch.utils.GLInfoUtils

/** The settings stay in the engine's preferences, because the game's own process reads them there. */
internal class EngineSettings(
    private val context: Context,
    private val scope: CoroutineScope,
    private val dispatcher: CoroutineDispatcher,
) : SettingsStore {
    private val _state = MutableStateFlow(SettingsSnapshot())
    override val state: StateFlow<SettingsSnapshot> = _state.asStateFlow()

    private val _device = MutableStateFlow(DeviceTraits())
    override val device: StateFlow<DeviceTraits> = _device.asStateFlow()

    override fun refresh() {
        scope.launch(dispatcher) {
            publish()
            _device.value = readDevice()
        }
    }

    /** The size of the notch is only known once the launcher has a window. */
    fun refreshNotch() = _device.update { it.copy(hasNotch = LauncherPreferences.PREF_NOTCH_SIZE > 0) }

    override fun set(setting: SwitchSetting, value: Boolean) = store { putBoolean(setting.key, value) }

    override fun set(setting: NumberSetting, value: Int) = store { putInt(setting.key, value) }

    override fun set(setting: TextSetting, value: String) = store { putString(setting.key, value) }

    private fun store(change: android.content.SharedPreferences.Editor.() -> Unit) {
        scope.launch(dispatcher) {
            LauncherPreferences.DEFAULT_PREF.edit { change() }
            LauncherPreferences.loadPreferences(context)
            publish()
        }
    }

    private fun publish() {
        val stored = LauncherPreferences.DEFAULT_PREF.all.filterValues { it != null }.mapValues { it.value as Any }
        // Defaults that the engine works out for this device
        val chosenByEngine = mapOf<String, Any>(
            GameSettings.memory.key to LauncherPreferences.PREF_RAM_ALLOCATION,
            GameSettings.resolution.key to (LauncherPreferences.PREF_SCALE_FACTOR * 100).roundToInt(),
            GameSettings.sustainedPerformance.key to LauncherPreferences.PREF_SUSTAINED_PERFORMANCE,
            GameSettings.alternateSurface.key to LauncherPreferences.PREF_USE_ALTERNATE_SURFACE,
            GameSettings.forceVsync.key to LauncherPreferences.PREF_FORCE_VSYNC,
        )
        _state.value = SettingsSnapshot(chosenByEngine + stored)
    }

    private fun readDevice(): DeviceTraits {
        val memory = Tools.getTotalDeviceMemory(context)
        val hasVulkan = Tools.checkVulkanSupport(context.packageManager)
        return DeviceTraits(
            totalMemoryMb = memory,
            memoryRangeMb = GameSettings.memory.range.first..highestMemory(memory, Architecture.is32BitsDevice()),
            hasGyroscope = Tools.deviceSupportsGyro(context),
            hasNotch = LauncherPreferences.PREF_NOTCH_SIZE > 0,
            hasVulkan = hasVulkan,
            canChooseVulkanDriver = hasVulkan && GLInfoUtils.getGlInfo().isAdreno,
            rendererIds = Tools.getCompatibleRenderers(context).rendererIds.toList(),
        )
    }

    companion object {
        /** Leaves enough memory for Android, using the same limits as the engine's own settings screen. */
        fun highestMemory(totalMb: Int, is32Bit: Boolean): Int {
            val highest = when {
                is32Bit || totalMb < 2048 -> minOf(1024, totalMb)
                totalMb < 3064 -> totalMb - 800
                else -> totalMb - 1024
            }
            val steps = (highest - GameSettings.memory.range.first) / GameSettings.memory.step
            return GameSettings.memory.range.first + maxOf(steps, 1) * GameSettings.memory.step
        }
    }
}
