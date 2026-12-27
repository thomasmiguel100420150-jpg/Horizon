package app.horizon.launcher.ui.settings

import androidx.compose.foundation.text.input.TextFieldState
import androidx.compose.runtime.snapshotFlow
import androidx.lifecycle.ViewModel
import androidx.lifecycle.viewModelScope
import app.horizon.launcher.engine.GameSettings
import app.horizon.launcher.engine.SettingsStore
import kotlinx.coroutines.FlowPreview
import kotlinx.coroutines.flow.debounce
import kotlinx.coroutines.flow.launchIn
import kotlinx.coroutines.flow.onEach

/** Saves the Java arguments while they are typed. */
class JavaViewModel(private val settings: SettingsStore) : ViewModel() {
    val arguments = TextFieldState(settings.state.value[GameSettings.javaArguments])

    init {
        @OptIn(FlowPreview::class)
        snapshotFlow { arguments.text.toString() }
            .debounce(SAVE_DELAY_MS)
            .onEach { save() }
            .launchIn(viewModelScope)
    }

    override fun onCleared() = save()

    private fun save() {
        val new = arguments.text.toString().trim()
        if (new != settings.state.value[GameSettings.javaArguments]) settings.set(GameSettings.javaArguments, new)
    }

    private companion object {
        const val SAVE_DELAY_MS = 500L
    }
}
