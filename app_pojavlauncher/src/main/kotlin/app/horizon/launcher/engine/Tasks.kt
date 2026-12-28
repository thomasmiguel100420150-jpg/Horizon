package app.horizon.launcher.engine

import kotlinx.coroutines.flow.StateFlow

/** The kinds of work the engine reports, with the name it uses for each. */
enum class TaskKind(val record: String) {
    DownloadGame("download_minecraft"),
    UnpackRuntime("unpack_runtime"),
    InstallLoader("install_modpack"),
    InstallMod("install_mod"),
    InstallRust("install_rust"),
    SignIn("authenticate_microsoft"),
    DownloadVersionList("download_verlist"),
    ExtractComponents("extract_components"),
    ExtractFiles("extract_single_files"),
}

data class EngineTask(
    val kind: TaskKind,
    /** From 0 to 1, or null when the engine can't tell. */
    val progress: Float? = null,
    val message: UiText? = null,
)

interface TaskMonitor {
    /** What the engine is doing now, most important first. */
    val tasks: StateFlow<List<EngineTask>>
}
