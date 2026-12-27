package app.horizon.launcher.engine

import kotlinx.coroutines.flow.StateFlow

sealed interface GameSetting {
    /** The name the engine stores this setting under. */
    val key: String
}

data class SwitchSetting(override val key: String, val default: Boolean = false) : GameSetting

data class NumberSetting(
    override val key: String,
    val default: Int,
    val range: IntRange,
    val step: Int = 1,
) : GameSetting

data class TextSetting(override val key: String, val default: String = "") : GameSetting

/**
 * The settings that the game reads when it starts. For some of them the engine picks a default that
 * suits the device, and [SettingsSnapshot] has that value.
 */
object GameSettings {
    // Performance
    val memory = NumberSetting("allocation", default = 1024, range = 256..2048, step = 8)
    val resolution = NumberSetting("resolutionRatio", default = 100, range = 25..100, step = 5)
    val sustainedPerformance = SwitchSetting("sustainedPerformance")
    val bigCores = SwitchSetting("bigCoreAffinity")
    val alternateSurface = SwitchSetting("alternate_surface")
    val forceVsync = SwitchSetting("force_vsync")
    val zinkVsync = SwitchSetting("vsync_in_zink", default = true)
    val systemVulkanDriver = SwitchSetting("zinkPreferSystemDriver")
    val ignoreNotch = SwitchSetting("ignoreNotch")

    // Touch controls
    val disableGestures = SwitchSetting("disableGestures")
    val disableDoubleTap = SwitchSetting("disableDoubleTap")
    val longPressDelay = NumberSetting("timeLongPressTrigger", default = 300, range = 100..1000, step = 10)
    val buttonSize = NumberSetting("buttonscale", default = 100, range = 80..250, step = 5)
    val buttonCapitals = SwitchSetting("buttonAllCaps", default = true)
    val keyboardPanning = SwitchSetting("keyboardPanning", default = true)

    // Mouse
    val mouseSize = NumberSetting("mousescale", default = 100, range = 25..300, step = 5)
    val mouseSpeed = NumberSetting("mousespeed", default = 100, range = 25..300, step = 5)
    val mouseAtStart = SwitchSetting("mouse_start")
    val grabMouse = SwitchSetting("always_grab_mouse")

    // Motion
    val gyro = SwitchSetting("enableGyro")
    val gyroSensitivity = NumberSetting("gyroSensitivity", default = 100, range = 25..300, step = 5)
    val gyroSampleRate = NumberSetting("gyroSampleRate", default = 16, range = 5..50)
    val gyroSmoothing = SwitchSetting("gyroSmoothing", default = true)
    val gyroInvertX = SwitchSetting("gyroInvertX")
    val gyroInvertY = SwitchSetting("gyroInvertY")

    // Controller
    val stickDeadZone = NumberSetting("gamepad_deadzone_scale", default = 100, range = 50..200, step = 5)
    val sdlController = SwitchSetting("gamepadPassthruForced")

    // Java
    val javaArguments = TextSetting("javaArgs")

    // Files and downloads
    val checkFiles = SwitchSetting("checkLibraries", default = true)
    val checkManifest = SwitchSetting("verifyManifest", default = true)
    val downloadSource = TextSetting("downloadSource", default = DownloadSource.OFFICIAL)
    val capes = SwitchSetting("arc_capes")
}

object DownloadSource {
    const val OFFICIAL = "default"
    const val BMCLAPI = "bmclapi"
}

/** The value of every setting at one moment. */
class SettingsSnapshot(private val values: Map<String, Any> = emptyMap()) {
    operator fun get(setting: SwitchSetting): Boolean = values[setting.key] as? Boolean ?: setting.default

    operator fun get(setting: NumberSetting): Int = values[setting.key] as? Int ?: setting.default

    operator fun get(setting: TextSetting): String = values[setting.key] as? String ?: setting.default

    override fun equals(other: Any?): Boolean = other is SettingsSnapshot && other.values == values

    override fun hashCode(): Int = values.hashCode()
}

/** What this device can do, so that the settings only offer what makes sense on it. */
data class DeviceTraits(
    val totalMemoryMb: Int = 4096,
    val memoryRangeMb: IntRange = GameSettings.memory.range,
    val hasGyroscope: Boolean = false,
    val hasNotch: Boolean = false,
    val hasVulkan: Boolean = false,
    /** The device can choose between its own Vulkan driver and the one in the launcher. */
    val canChooseVulkanDriver: Boolean = false,
    /** The renderers that work here, by the engine's id. */
    val rendererIds: List<String> = emptyList(),
)

interface SettingsStore {
    val state: StateFlow<SettingsSnapshot>
    val device: StateFlow<DeviceTraits>

    /** Reads the settings again. The engine's older screens can change them too. */
    fun refresh()

    fun set(setting: SwitchSetting, value: Boolean)

    fun set(setting: NumberSetting, value: Int)

    fun set(setting: TextSetting, value: String)
}
