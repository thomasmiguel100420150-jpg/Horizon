package app.vessel.vm

import java.io.Closeable
import java.io.InputStream
import java.io.OutputStream

enum class PhoneLink { NONE, ATTACHED, VISIBLE, PAIRED }

sealed interface HelperEvent {
    data class Link(val state: PhoneLink) : HelperEvent
    data class Progress(val stage: String, val percent: Int) : HelperEvent
    data class Done(val what: String) : HelperEvent
    data class Failed(val code: String, val detail: String) : HelperEvent
    data object Ready : HelperEvent
    data object Network : HelperEvent
    data object Other : HelperEvent

    companion object {
        fun parse(line: String): HelperEvent {
            val w = line.trim().split(' ', limit = 3)
            return when (w[0]) {
                "ready" -> Ready
                "phone" -> Link(PhoneLink.entries.firstOrNull { it.name.equals(w.getOrNull(1), true) } ?: PhoneLink.NONE)
                "network" -> Network
                "progress" -> Progress(w.getOrElse(1) { "" }, w.getOrNull(2)?.toIntOrNull()?.coerceIn(0, 100) ?: 0)
                "done" -> Done(w.getOrElse(1) { "" })
                "error" -> Failed(w.getOrElse(1) { "" }, w.getOrElse(2) { "" })
                else -> Other
            }
        }
    }
}

/** Line-based control channel to the helper VM. */
class HelperLink(private val input: InputStream, private val out: OutputStream, private val onClose: () -> Unit) : Closeable {
    fun run(onEvent: (HelperEvent) -> Unit) = input.bufferedReader().forEachLine { onEvent(HelperEvent.parse(it)) }
    fun send(line: String) = synchronized(out) { out.write("$line\n".toByteArray()); out.flush() }
    override fun close() = onClose()
}
