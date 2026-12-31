package app.vessel.core

import java.io.File
import java.io.InputStream
import java.io.RandomAccessFile
import java.util.zip.ZipInputStream
import org.json.JSONObject

/** The installed virtual iPhone: a folder of disks plus boot files. */
class SystemImage(val dir: File) {
    data class Info(val version: String, val build: String, val url: String?, val bootArgs: String?)

    val info: Info get() = JSONObject(File(dir, META).readText()).let {
        Info(it.getString("version"), it.getString("build"), it.optString("url").ifEmpty { null }, it.optString("bootArgs").ifEmpty { null })
    }
    val isInstalled get() = File(dir, META).exists() && root != null
    val root: File? get() = listOf("root.qcow2", "root.raw").map { File(dir, it) }.firstOrNull { it.exists() }
    val hasBootFiles get() = Firmware.FILES.all { File(dir, it).exists() }
    fun file(name: String) = File(dir, name)
    fun optional(name: String): File? = file(name).takeIf { it.exists() }

    companion object {
        const val META = "vessel.json"
        /** Small disks every system needs. Missing any of these means a half-made system file. */
        val DISKS = listOf("firmware", "syscfg", "ctrl_bits", "nvram", "effaceable", "panic_log")
        private val OPTIONAL = listOf("root.qcow2", "root.raw", "ticket", "sep-rom", "sep-fw", "sep_nvram", "sep_ssc") + Firmware.FILES
        private val ALLOWED = (DISKS + OPTIONAL + META).toSet()

        /** Empty disks for the "Test iOS" run. Recreated every time, so one run can't affect the next. */
        fun blank(dir: File, ref: FirmwareRef): SystemImage {
            dir.mkdirs()
            val sizes = mapOf("root.raw" to (8L shl 30), "firmware" to (8L shl 20), "syscfg" to (128L shl 10), "ctrl_bits" to 8192L,
                "nvram" to 8192L, "effaceable" to 4096L, "panic_log" to (1L shl 20))
            for ((name, size) in sizes) File(dir, name).let { f -> f.delete(); RandomAccessFile(f, "rw").use { it.setLength(size) } } // sparse
            File(dir, META).writeText(JSONObject().put("version", ref.version).put("build", ref.build).toString())
            return SystemImage(dir)
        }

        /** Unpacks a .vessel file (a zip) into [dir], replacing it only once everything checked out. */
        fun import(input: InputStream, dir: File, freeBytes: () -> Long, progress: (Long) -> Unit, cancelled: () -> Boolean = { false }): SystemImage {
            val tmp = File(dir.parentFile, dir.name + ".new")
            tmp.deleteRecursively(); tmp.mkdirs()
            try {
                var total = 0L
                ZipInputStream(input.buffered(1 shl 20)).use { zip ->
                    while (true) {
                        val e = zip.nextEntry ?: break
                        // Fixed names only, so an archive can't write anywhere else.
                        if (e.name !in ALLOWED) continue
                        sparseCopy(zip, File(tmp, e.name), freeBytes, cancelled) { total += it; progress(total) }
                    }
                }
                val img = SystemImage(tmp)
                if (!File(tmp, META).exists()) throw UserError("Not a system file", "Choose the .vessel file made on your computer.")
                val missing = DISKS.filterNot { File(tmp, it).exists() } + listOfNotNull("root".takeIf { img.root == null })
                if (missing.isNotEmpty()) throw UserError("System file is incomplete", "It's missing: ${missing.joinToString()}. Make it again on your computer.")
                if ((img.optional("sep-rom") == null) != (img.optional("sep-fw") == null))
                    throw UserError("System file is incomplete", "It needs both sep-rom and sep-fw, or neither.")
                if (img.optional("sep-rom") != null && (img.optional("sep_nvram") == null || img.optional("sep_ssc") == null))
                    throw UserError("System file is incomplete", "It's missing sep_nvram or sep_ssc.")
                val major = img.info.version.substringBefore('.').toIntOrNull()
                if (major != 14) throw UserError("iOS ${img.info.version} isn't supported", "The engine is only known to reach the Home Screen with iOS 14.")
                dir.deleteRecursively()
                if (!tmp.renameTo(dir)) throw UserError("Couldn't save", "Vessel couldn't finish saving the system. Try again.")
                return SystemImage(dir)
            } finally { tmp.deleteRecursively() }
        }

        /** Copies while skipping zero blocks, so a mostly empty 32 GB disk takes only the space it uses. */
        fun sparseCopy(input: InputStream, dest: File, freeBytes: () -> Long, cancelled: () -> Boolean = { false }, progress: (Int) -> Unit = {}) {
            RandomAccessFile(dest, "rw").use { out ->
                out.setLength(0)
                val buf = ByteArray(1 shl 20)
                var at = 0L; var sinceCheck = 0L
                while (true) {
                    if (cancelled()) throw InterruptedException()
                    var n = 0
                    while (n < buf.size) { val r = input.read(buf, n, buf.size - n); if (r < 0) break; n += r }
                    if (n == 0) break
                    if ((0 until n).any { buf[it] != 0.toByte() }) {
                        if (sinceCheck == 0L && freeBytes() < 1L shl 30) throw UserError("Not enough storage", "Free up some space and try again.")
                        sinceCheck = (sinceCheck + n) % (64L shl 20)
                        out.seek(at); out.write(buf, 0, n)
                    }
                    at += n; progress(n)
                }
                out.setLength(at)
            }
        }
    }
}
