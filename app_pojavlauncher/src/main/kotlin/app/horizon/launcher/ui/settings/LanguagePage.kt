package app.horizon.launcher.ui.settings

import androidx.appcompat.app.AppCompatDelegate
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.selection.selectableGroup
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Modifier
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.tooling.preview.Preview
import androidx.compose.ui.unit.dp
import androidx.core.os.LocaleListCompat
import app.horizon.launcher.ui.components.ChoiceRow
import app.horizon.launcher.ui.components.Group
import app.horizon.launcher.ui.components.ListPage
import app.horizon.launcher.ui.components.readableWidth
import app.horizon.launcher.ui.theme.LauncherTheme
import net.kdt.pojavlaunch.R

/**
 * The languages of the launcher, each with its own name. To add one, translate
 * res/values/launcher_strings.xml, and list the language here and in res/xml/locales_config.xml.
 */
enum class LauncherLanguage(val tag: String, val displayName: String) {
    English("en", "English"),
    German("de", "Deutsch"),
    Spanish("es", "Español"),
    French("fr", "Français"),
    Portuguese("pt-BR", "Português (Brasil)"),
    ;

    companion object {
        /** The language the player picked, or null when the launcher follows the system. */
        fun current(): LauncherLanguage? {
            val locale = AppCompatDelegate.getApplicationLocales()[0] ?: return null
            return entries.firstOrNull { it.tag == locale.toLanguageTag() }
                ?: entries.firstOrNull { it.tag.substringBefore('-') == locale.language }
        }

        /** Android remembers the choice, and also shows it in its own settings from Android 13 on. */
        fun apply(language: LauncherLanguage?) = AppCompatDelegate.setApplicationLocales(
            if (language == null) LocaleListCompat.getEmptyLocaleList() else LocaleListCompat.forLanguageTags(language.tag),
        )
    }
}

@Composable
fun LanguagePage(
    selected: LauncherLanguage?,
    modifier: Modifier = Modifier,
    onBack: (() -> Unit)? = null,
    onSelect: (LauncherLanguage?) -> Unit = {},
) {
    ListPage(title = stringResource(R.string.ui_settings_language), modifier = modifier, onBack = onBack) {
        item {
            Group(Modifier.readableWidth().selectableGroup()) {
                item { shapes ->
                    ChoiceRow(stringResource(R.string.ui_language_system), selected == null, { onSelect(null) }, shapes)
                }
                LauncherLanguage.entries.forEach { language ->
                    item { shapes ->
                        ChoiceRow(language.displayName, language == selected, { onSelect(language) }, shapes)
                    }
                }
            }
        }
        item {
            Text(
                stringResource(R.string.ui_language_note),
                modifier = Modifier.readableWidth().padding(16.dp),
                style = MaterialTheme.typography.bodyMedium,
                color = MaterialTheme.colorScheme.onSurfaceVariant,
            )
        }
    }
}

@Preview
@Composable
private fun LanguagePagePreview() = LauncherTheme { LanguagePage(LauncherLanguage.English, onBack = {}) }
