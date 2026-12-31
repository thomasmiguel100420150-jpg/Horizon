package app.vessel.core

import java.io.File
import java.io.RandomAccessFile
import org.json.JSONObject

/** The installed virtual iPhone: a folder of disks plus boot files. */
class SystemImage(val dir: File) {
    data class Info(val version: String, val build: String)

    val info: Info get() = JSONObject(file(META).readText()).let { Info(it.getString("version"), it.getString("build")) }
    /** The description is written last, so a folder that has one is complete. */
    val isInstalled get() = file(META).exists() && root.exists() && Firmware.FILES.all { file(it).exists() }
    val root get() = file(ROOT)
    fun file(name: String) = File(dir, name)
    fun optional(name: String): File? = file(name).takeIf { it.exists() }

    companion object {
        const val META = "vessel.json"
        const val ROOT = "root.raw"
        const val TICKET = "ticket"

        /** Empty disks for the "Test iOS" run. Recreated every time, so one run can't affect the next. */
        fun blank(dir: File, ref: FirmwareRef): SystemImage {
            dir.mkdirs()
            val sizes = mapOf(ROOT to (8L shl 30), "firmware" to (8L shl 20), "syscfg" to (128L shl 10), "ctrl_bits" to 8192L,
                "nvram" to 8192L, "effaceable" to 4096L, "panic_log" to (1L shl 20))
            for ((name, size) in sizes) File(dir, name).let { f -> f.delete(); RandomAccessFile(f, "rw").use { it.setLength(size) } } // sparse
            return SystemImage(dir).apply { describe(ref) }
        }
    }

    fun describe(ref: FirmwareRef) = file(META).writeText(JSONObject().put("version", ref.version).put("build", ref.build).toString())
}
