package app.vessel.vm

import org.json.JSONObject

/**
 * Progress of the "Test iOS" run: Apple's restore environment, which needs no installed system.
 * Times are milliseconds since the start; null means it hasn't happened.
 */
data class IosTest(
    val startedAt: Long, val kernel: Long? = null, val picture: Long? = null, val programs: Long? = null, val usb: Long? = null,
    val problem: Problem? = null,
    /** The end of iOS's own log, filled in once a test is over. */
    val log: List<String> = emptyList(),
    /** The end of the helper VM's log, filled in when the cable didn't come up, to show why. */
    val helperLog: List<String> = emptyList(),
) {
    /** The cable isn't required: it only matters for app installs. */
    val passed get() = kernel != null && picture != null && programs != null

    /** Reads one line of iOS's own log. */
    fun read(line: String, now: Long): IosTest {
        val at = now - startedAt
        return when {
            kernel == null && line.startsWith("iBoot version") -> copy(kernel = at)
            programs == null && "waiting for host to trigger start of restore" in line -> copy(programs = at)
            problem == null && !passed && line.startsWith("panic(cpu") -> copy(problem = Problem("iOS crashed while starting", line.substringAfter("): ").take(200)))
            else -> this
        }
    }

    fun toJson(): String = JSONObject().put("startedAt", startedAt).putOpt("kernel", kernel).putOpt("picture", picture)
        .putOpt("programs", programs).putOpt("usb", usb).toString()

    companion object {
        fun fromJson(s: String): IosTest = JSONObject(s).let { j ->
            fun time(k: String) = if (j.has(k)) j.getLong(k) else null
            IosTest(j.getLong("startedAt"), time("kernel"), time("picture"), time("programs"), time("usb"))
        }
    }
}
