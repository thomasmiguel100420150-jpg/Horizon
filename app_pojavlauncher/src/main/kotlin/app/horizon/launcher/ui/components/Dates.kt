package app.horizon.launcher.ui.components

import android.icu.text.DateFormat
import android.icu.text.NumberFormat
import android.icu.text.RelativeDateTimeFormatter
import android.icu.text.RelativeDateTimeFormatter.AbsoluteUnit
import android.icu.text.RelativeDateTimeFormatter.Direction
import android.icu.text.RelativeDateTimeFormatter.RelativeUnit
import androidx.compose.runtime.Composable
import androidx.compose.runtime.remember
import androidx.compose.ui.platform.LocalConfiguration
import java.util.Date
import java.util.Locale
import java.util.concurrent.TimeUnit

/** "3 Dec 2024", in the language of the launcher. */
@Composable
fun dateText(millis: Long): String {
    val locale = LocalConfiguration.current.locales[0]
    return remember(millis, locale) { formatDate(millis, locale) }
}

/** "5 minutes ago" for the last week, and the date before that. */
@Composable
fun relativeTimeText(millis: Long): String {
    val locale = LocalConfiguration.current.locales[0]
    return remember(millis, locale) { formatRelativeTime(millis, System.currentTimeMillis(), locale) }
}

private fun formatDate(millis: Long, locale: Locale): String =
    DateFormat.getPatternInstance("yMMMd", locale).format(Date(millis))

internal fun formatRelativeTime(then: Long, now: Long, locale: Locale): String {
    val elapsed = now - then
    val (unit, amount) = when {
        elapsed < TimeUnit.MINUTES.toMillis(1) -> null to 0L
        elapsed < TimeUnit.HOURS.toMillis(1) -> RelativeUnit.MINUTES to TimeUnit.MILLISECONDS.toMinutes(elapsed)
        elapsed < TimeUnit.DAYS.toMillis(1) -> RelativeUnit.HOURS to TimeUnit.MILLISECONDS.toHours(elapsed)
        elapsed < TimeUnit.DAYS.toMillis(7) -> RelativeUnit.DAYS to TimeUnit.MILLISECONDS.toDays(elapsed)
        else -> return formatDate(then, locale)
    }
    val formatter = RelativeDateTimeFormatter.getInstance(locale)
    return if (unit == null) {
        formatter.format(Direction.PLAIN, AbsoluteUnit.NOW)
    } else {
        formatter.format(amount.toDouble(), Direction.LAST, unit)
    }
}

/** "42 %" or "42%", as the language writes it. */
@Composable
fun percentText(fraction: Float): String {
    val locale = LocalConfiguration.current.locales[0]
    return remember(fraction, locale) { NumberFormat.getPercentInstance(locale).format(fraction.toDouble()) }
}
