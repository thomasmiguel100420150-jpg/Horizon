package app.horizon.launcher.engine

import android.content.Context
import android.content.res.Resources
import androidx.annotation.StringRes
import androidx.compose.runtime.Composable
import androidx.compose.ui.platform.LocalResources
import java.util.IllegalFormatException

/** Text that comes from the engine and is turned into words only when it is shown. */
sealed interface UiText {
    data class Plain(val value: String) : UiText

    data class Resource(@param:StringRes val id: Int, val args: List<Any?> = emptyList()) : UiText

    fun resolve(resources: Resources): String = when (this) {
        is Plain -> value
        is Resource -> try {
            resources.getString(id, *args.toTypedArray())
        } catch (_: IllegalFormatException) {
            // A translation with the wrong placeholders must not crash the launcher.
            resources.getString(id)
        }
    }

    fun resolve(context: Context): String = resolve(context.resources)

    companion object {
        operator fun invoke(@StringRes id: Int, vararg args: Any?): UiText = Resource(id, args.toList())
    }
}

@Composable
fun UiText.asString(): String = resolve(LocalResources.current)
