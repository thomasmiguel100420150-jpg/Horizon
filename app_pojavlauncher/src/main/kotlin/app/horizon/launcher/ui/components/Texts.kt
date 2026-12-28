package app.horizon.launcher.ui.components

import android.icu.text.CompactDecimalFormat
import android.icu.text.ListFormatter
import android.os.Build
import android.text.format.Formatter
import androidx.compose.runtime.Composable
import androidx.compose.runtime.remember
import androidx.compose.ui.platform.LocalConfiguration
import androidx.compose.ui.platform.LocalContext
import java.util.Locale

/** "48M" in English, and "48 Mio." in German. */
@Composable
fun compactNumberText(number: Long): String {
    val locale = LocalConfiguration.current.locales[0]
    return remember(number, locale) {
        CompactDecimalFormat.getInstance(locale, CompactDecimalFormat.CompactStyle.SHORT).format(number)
    }
}

/** "2.4 MB" */
@Composable
fun fileSizeText(bytes: Long): String {
    val context = LocalContext.current
    val locale = LocalConfiguration.current.locales[0]
    return remember(bytes, locale) { Formatter.formatShortFileSize(context, bytes) }
}

/** "A, B, and C" */
@Composable
fun listText(names: List<String>): String {
    val locale = LocalConfiguration.current.locales[0]
    return remember(names, locale) { formatList(names, locale) }
}

internal fun formatList(names: List<String>, locale: Locale): String =
    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
        ListFormatter.getInstance(locale).format(names)
    } else {
        names.joinToString(", ")
    }
