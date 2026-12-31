package app.vessel.core

enum class Verdict { PASS, WARN, FAIL }

data class Check(val title: String, val detail: String, val verdict: Verdict)

/** Plain facts about the phone, separate from the rules so the rules can be tested. */
data class DeviceFacts(
    val abis: List<String>, val sdk: Int, val ramBytes: Long, val freeBytes: Long, val cores: Int,
    val engineRuns: Boolean, val engineError: String?, val glRenderer: String?,
    /** Once the iPhone is installed, it already has its space; only running room is needed. */
    val installed: Boolean = false,
    /** What an installation that was interrupted already takes up. */
    val writtenBytes: Long = 0,
)

data class Compatibility(val checks: List<Check>) {
    val supported get() = checks.none { it.verdict == Verdict.FAIL }
}

object DeviceCheck {
    private const val GB = 1L shl 30
    /** iOS takes about 7 GB, 0.4 GB more while installing, and grows as it finishes setting itself up. */
    const val INSTALL_BYTES = 10 * GB
    private val SOFTWARE_GL = listOf("swiftshader", "llvmpipe", "softpipe", "pixelflinger")

    fun isHardwareGl(renderer: String?) = renderer != null && SOFTWARE_GL.none { it in renderer.lowercase() }

    /** Free space needed to install, or to go on with an installation that already wrote [written]. */
    fun toInstall(written: Long) = (INSTALL_BYTES - written).coerceAtLeast(2 * GB)

    /** iOS memory: the most the emulated phone supports, scaled down so Android isn't forced to kill us. */
    fun guestRamMb(ram: Long) = when { ram >= 11 * GB -> 4096; ram >= 7 * GB -> 3072; else -> 2048 }

    fun evaluate(f: DeviceFacts) = Compatibility(listOf(
        if ("arm64-v8a" in f.abis) Check("Processor", "64-bit ARM", Verdict.PASS)
        else Check("Processor", "Vessel needs a 64-bit ARM phone. This one isn't.", Verdict.FAIL),
        when {
            f.ramBytes < 5 * GB -> Check("Memory", "${gb(f.ramBytes)}. iOS needs a phone with at least 6 GB.", Verdict.FAIL)
            f.ramBytes < 7 * GB -> Check("Memory", "${gb(f.ramBytes)}. It may close when you switch apps. 8 GB or more is better.", Verdict.WARN)
            else -> Check("Memory", gb(f.ramBytes), Verdict.PASS)
        },
        when {
            f.installed && f.freeBytes >= 2 * GB -> Check("Storage", "${gb(f.freeBytes)} free", Verdict.PASS)
            f.installed -> Check("Storage", "${gb(f.freeBytes)} free. The iPhone needs at least 2 GB to run.", Verdict.FAIL)
            f.freeBytes < toInstall(f.writtenBytes) ->
                Check("Storage", "${gb(f.freeBytes)} free. Free up space until you have at least ${gb(toInstall(f.writtenBytes))}.", Verdict.FAIL)
            f.freeBytes < 20 * GB -> Check("Storage", "${gb(f.freeBytes)} free. Enough to start, but tight for apps.", Verdict.WARN)
            else -> Check("Storage", "${gb(f.freeBytes)} free", Verdict.PASS)
        },
        if (f.engineRuns) Check("Virtual machine", "Runs on this phone", Verdict.PASS)
        else Check("Virtual machine", "The engine couldn't start here. ${f.engineError ?: ""}".trim(), Verdict.FAIL),
        if (isHardwareGl(f.glRenderer)) Check("Screen", "Accelerated by ${f.glRenderer}", Verdict.PASS)
        else Check("Screen", "No graphics acceleration. The screen will be drawn in software.", Verdict.WARN),
        if (f.cores >= 8) Check("Speed", "Expect slow. Every iPhone instruction is translated in software.", Verdict.WARN)
        else Check("Speed", "Very slow. This phone has only ${f.cores} processor cores.", Verdict.WARN),
    ))

    fun gb(b: Long) = "%.1f GB".format(java.util.Locale.US, b.toDouble() / GB).replace(".0 ", " ")
}
