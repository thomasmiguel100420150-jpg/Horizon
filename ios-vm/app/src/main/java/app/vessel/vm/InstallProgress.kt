package app.vessel.vm

import app.vessel.core.Installer.Step
import java.util.Locale

/** Turns the installer's counters into what the progress screen says. */
class InstallProgress(private val now: () -> Long = System::currentTimeMillis) {
    private var step: Step? = null
    private var began = 0L
    private var beganWith = 0L
    private var told = 0L

    /** Null when there's nothing new worth showing yet. */
    @Synchronized fun update(step: Step, done: Long, total: Long): Stage.Working? {
        val t = now()
        if (step == this.step && t - told < 1000 && done < total) return null
        if (step != this.step) { this.step = step; began = t; beganWith = done }
        told = t
        val (title, detail) = when (step) {
            Step.DOWNLOAD -> "Downloading iOS" to "%.1f of %.1f GB from Apple.%s".format(Locale.US, done / GB, total / GB, left(t, done, total))
            Step.UNPACK -> "Unpacking iOS" to "Putting every file in its place."
            Step.CHECK -> "Checking iOS" to "Making sure every part arrived intact."
        }
        return Stage.Working(title, "Step ${step.ordinal + 1} of 3. $detail You can leave the app; this keeps going.", if (total > 0) done.toFloat() / total else null)
    }

    private fun left(t: Long, done: Long, total: Long): String {
        if (t - began < 5_000 || done <= beganWith) return ""
        val minutes = (total - done) * (t - began) / (done - beganWith) / 60_000
        return when { minutes < 1 -> " Less than a minute left."; minutes < 60 -> " About $minutes min left."; else -> " About ${minutes / 60} h ${minutes % 60} min left." }
    }

    private companion object { const val GB = 1e9 }
}
