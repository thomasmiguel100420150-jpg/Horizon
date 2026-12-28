package app.horizon.launcher.engine

import android.net.Uri
import kotlinx.coroutines.flow.StateFlow

/** An installed copy of Java. */
data class JavaRuntime(
    val name: String,
    /** The full version, such as "21.0.5". Null when the files are damaged. */
    val version: String?,
    val major: Int,
) {
    val usable: Boolean get() = version != null
}

/** A Java version that isn't installed yet. */
data class AvailableJava(
    val major: Int,
    /** It comes with the app, so it only has to be unpacked. Otherwise it is downloaded. */
    val included: Boolean,
)

data class RuntimesState(
    val loaded: Boolean = false,
    val installed: List<JavaRuntime> = emptyList(),
    val available: List<AvailableJava> = emptyList(),
    val defaultName: String? = null,
    /** What went wrong with the last download or installation. */
    val problem: RuntimeProblem? = null,
)

sealed interface RuntimeProblem {
    data object Busy : RuntimeProblem
    data class Failed(val details: String?) : RuntimeProblem
}

interface RuntimeRepository {
    val state: StateFlow<RuntimesState>

    fun refresh()

    fun setDefault(name: String)

    fun remove(name: String)

    /** Installs one of the [RuntimesState.available] versions. */
    fun add(major: Int)

    /** Installs a runtime from a .tar.xz file. */
    fun install(archive: Uri)

    fun acknowledgeProblem()
}
