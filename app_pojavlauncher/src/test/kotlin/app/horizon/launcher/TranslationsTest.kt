package app.horizon.launcher

import app.horizon.launcher.ui.settings.LauncherLanguage
import com.google.common.truth.Truth.assertThat
import com.google.common.truth.Truth.assertWithMessage
import org.junit.Test
import org.w3c.dom.Element
import java.io.File
import javax.xml.parsers.DocumentBuilderFactory

/** A translation with a missing text or placeholder is easy to miss while reading it. */
class TranslationsTest {
    private val res = File("src/main/res")
    private val english = texts("values")

    private fun parse(file: File): Element =
        DocumentBuilderFactory.newInstance().newDocumentBuilder().parse(file).documentElement

    /** Every text by its name. Plurals are listed as "name#quantity". */
    private fun texts(folder: String): Map<String, String> = buildMap {
        val children = parse(File(res, "$folder/launcher_strings.xml")).childNodes
        for (element in (0 until children.length).map(children::item).filterIsInstance<Element>()) {
            val name = element.getAttribute("name")
            if (element.tagName == "string") {
                if (element.getAttribute("translatable") != "false") put(name, element.textContent)
            } else {
                val items = element.getElementsByTagName("item")
                for (index in 0 until items.length) {
                    val item = items.item(index) as Element
                    put("$name#${item.getAttribute("quantity")}", item.textContent)
                }
            }
        }
    }

    private fun placeholders(text: String) = Regex("""%(\d+\$)?[a-zA-Z]""").findAll(text).map { it.value }.toList().sorted()

    private val translations = LauncherLanguage.entries.filter { it != LauncherLanguage.English }

    /** "pt-BR" is in values-pt, so that players with other kinds of Portuguese get it as well. */
    private fun folder(language: LauncherLanguage) = "values-${language.tag.substringBefore('-')}"

    @Test
    fun `every language has every text`() {
        assertThat(english.size).isGreaterThan(250)
        for (language in translations) {
            val names = texts(folder(language)).keys.map { it.substringBefore('#') }.toSet()
            assertWithMessage("$language").that(names).isEqualTo(english.keys.map { it.substringBefore('#') }.toSet())
        }
    }

    @Test
    fun `every translation has the placeholders of the English text`() {
        for (language in translations) {
            for ((name, text) in texts(folder(language))) {
                // Languages can have more plural forms than English has. "One" may leave the number out.
                val original = english[name] ?: english.getValue(name.substringBefore('#') + "#other")
                if (name.endsWith("#one")) continue
                assertWithMessage("$language $name").that(placeholders(text)).isEqualTo(placeholders(original))
            }
        }
    }

    @Test
    fun `apostrophes are escaped and nothing is empty`() {
        for (folder in listOf("values") + translations.map(::folder)) {
            for ((name, text) in texts(folder)) {
                assertWithMessage("$folder $name").that(text.trim()).isNotEmpty()
                assertWithMessage("$folder $name").that(Regex("""(?<!\\)'""").containsMatchIn(text)).isFalse()
            }
        }
    }

    @Test
    fun `Android's own settings offer the same languages`() {
        val locales = parse(File(res, "xml/locales_config.xml")).getElementsByTagName("locale")
        val tags = (0 until locales.length).map { (locales.item(it) as Element).getAttribute("android:name") }
        assertThat(tags).containsExactlyElementsIn(LauncherLanguage.entries.map { it.tag })
    }
}
