package app.horizon.launcher.engine

import java.util.Calendar
import java.util.GregorianCalendar
import java.util.Locale
import java.util.TimeZone

/**
 * The dates that Minecraft's files use, such as "2024-12-03T10:12:57+00:00". java.time does this
 * too, but it needs Android 8.
 */
object IsoDates {
    private val pattern =
        Regex("""(\d{4})-(\d{2})-(\d{2})(?:T(\d{2}):(\d{2})(?::(\d{2})(?:\.\d+)?)?(?:Z|([+-])(\d{2}):?(\d{2}))?)?""")

    /** Milliseconds since 1970, or null when [text] isn't a date. Dates before 1970 count as missing. */
    fun parse(text: String?): Long? {
        val match = pattern.matchEntire(text?.trim() ?: return null) ?: return null
        val numbers = match.groupValues.map { it.toIntOrNull() ?: 0 }
        val calendar = GregorianCalendar(TimeZone.getTimeZone("UTC"), Locale.ROOT).apply {
            clear()
            set(numbers[1], numbers[2] - 1, numbers[3], numbers[4], numbers[5], numbers[6])
        }
        val offsetMinutes = (numbers[8] * 60 + numbers[9]) * (if (match.groupValues[7] == "-") -1 else 1)
        return (calendar.timeInMillis - offsetMinutes * 60_000L).takeIf { it > 0 }
    }

    fun format(millis: Long): String {
        val calendar = GregorianCalendar(TimeZone.getTimeZone("UTC"), Locale.ROOT).apply { timeInMillis = millis }
        return String.format(
            Locale.ROOT,
            "%04d-%02d-%02dT%02d:%02d:%02d.%03dZ",
            calendar.get(Calendar.YEAR),
            calendar.get(Calendar.MONTH) + 1,
            calendar.get(Calendar.DAY_OF_MONTH),
            calendar.get(Calendar.HOUR_OF_DAY),
            calendar.get(Calendar.MINUTE),
            calendar.get(Calendar.SECOND),
            calendar.get(Calendar.MILLISECOND),
        )
    }
}
