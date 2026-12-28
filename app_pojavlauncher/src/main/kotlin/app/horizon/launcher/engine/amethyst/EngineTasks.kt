package app.horizon.launcher.engine.amethyst

import app.horizon.launcher.engine.EngineTask
import app.horizon.launcher.engine.TaskKind
import app.horizon.launcher.engine.TaskMonitor
import app.horizon.launcher.engine.UiText
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.flow.first
import kotlinx.coroutines.flow.update
import net.kdt.pojavlaunch.R
import net.kdt.pojavlaunch.progresskeeper.ProgressKeeper
import net.kdt.pojavlaunch.progresskeeper.ProgressListener

/** Turns the engine's progress callbacks, which come from any thread, into one flow. */
internal class EngineTasks : TaskMonitor {
    private val _tasks = MutableStateFlow<List<EngineTask>>(emptyList())
    override val tasks: StateFlow<List<EngineTask>> = _tasks.asStateFlow()

    init {
        TaskKind.entries.forEach { kind -> ProgressKeeper.addListener(kind.record, Listener(kind)) }
    }

    /** Waits for the files that the launcher unpacks by itself when it starts. */
    suspend fun awaitUnpacked() = await(TaskKind.ExtractFiles, TaskKind.ExtractComponents, TaskKind.UnpackRuntime)

    /** Waits until none of these [kinds] of work are going on. */
    suspend fun await(vararg kinds: TaskKind) {
        tasks.first { tasks -> tasks.none { it.kind in kinds } }
    }

    private inner class Listener(private val kind: TaskKind) : ProgressListener {
        override fun onProgressStarted() = put(EngineTask(kind))

        override fun onProgressUpdated(progress: Int, resid: Int, vararg va: Any?) {
            val message = if (resid != -1) UiText.Resource(resid, va.toList()) else (va.firstOrNull() as? String)?.let(UiText::Plain)
            // Unpacking always reports 100 %, and downloads report 0 % while they look for the files.
            val known = progress in 1..100 && resid != R.string.global_unpacking
            put(EngineTask(kind, if (known) progress / 100f else null, message))
        }

        override fun onProgressEnded() = _tasks.update { tasks -> tasks.filterNot { it.kind == kind } }

        private fun put(task: EngineTask) =
            _tasks.update { tasks -> (tasks.filterNot { it.kind == kind } + task).sortedBy { it.kind } }
    }
}
