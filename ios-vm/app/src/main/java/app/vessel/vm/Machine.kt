package app.vessel.vm

import android.net.LocalSocket
import android.net.LocalSocketAddress
import android.os.SystemClock
import java.io.File
import java.io.IOException
import java.util.concurrent.TimeUnit

/** One running engine process. */
class Machine(engine: File, args: List<String>, workDir: File, private val log: File, onLine: (String) -> Unit = {}) {
    private val process: Process = ProcessBuilder(listOf(engine.path) + args).directory(workDir).redirectErrorStream(true)
        .apply { environment()["TMPDIR"] = workDir.path }.start()
    private val tail = ArrayDeque<String>()

    /** The reason the engine gave for stopping, or else iOS's own. Other "error" lines in iOS's log are routine. */
    val lastError: String? get() = synchronized(tail) {
        tail.lastOrNull { "libvesselengine" in it || it.startsWith("ERROR:") || it.startsWith("../") } ?: tail.lastOrNull { it.startsWith("panic(cpu") }
    }
    val alive get() = process.isAlive

    init {
        Thread({
            runCatching {
                log.bufferedWriter().use { w ->
                    var written = 0L
                    process.inputStream.bufferedReader().forEachLine { line ->
                        onLine(line)
                        synchronized(tail) { tail += line; if (tail.size > 200) tail.removeFirst() }
                        if (written < 8 shl 20) { w.appendLine(line); w.flush(); written += line.length + 1 }
                    }
                }
            }
        }, "engine-log").start()
    }

    fun onExit(block: (Int) -> Unit) { Thread({ block(process.waitFor()) }, "engine-wait").start() }

    fun stop(graceMs: Long) { if (!process.waitFor(graceMs, TimeUnit.MILLISECONDS)) { process.destroy(); if (!process.waitFor(2, TimeUnit.SECONDS)) process.destroyForcibly() } }

    /** Connects to one of the engine's sockets, waiting while the engine is still starting. */
    fun connect(path: File, timeoutMs: Long = 30_000): LocalSocket {
        val end = SystemClock.elapsedRealtime() + timeoutMs
        while (true) {
            if (!alive) throw IOException(lastError ?: "The engine stopped (code ${process.exitValue()}).")
            val s = LocalSocket()
            try { s.connect(LocalSocketAddress(path.path, LocalSocketAddress.Namespace.FILESYSTEM)); return s } catch (e: IOException) {
                s.close()
                if (SystemClock.elapsedRealtime() > end) throw IOException("The engine didn't answer in time.", e)
                Thread.sleep(100)
            }
        }
    }
}
