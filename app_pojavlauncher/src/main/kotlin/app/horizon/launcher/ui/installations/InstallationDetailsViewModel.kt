package app.horizon.launcher.ui.installations

import androidx.compose.foundation.text.input.TextFieldState
import androidx.compose.runtime.snapshotFlow
import androidx.lifecycle.ViewModel
import androidx.lifecycle.viewModelScope
import app.horizon.launcher.LauncherServices
import app.horizon.launcher.engine.GameSettings
import app.horizon.launcher.engine.Installation
import app.horizon.launcher.engine.JavaRuntime
import app.horizon.launcher.engine.VersionCatalogState
import kotlinx.coroutines.FlowPreview
import kotlinx.coroutines.flow.SharingStarted
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.combine
import kotlinx.coroutines.flow.debounce
import kotlinx.coroutines.flow.launchIn
import kotlinx.coroutines.flow.onEach
import kotlinx.coroutines.flow.stateIn
import kotlinx.coroutines.launch

data class InstallationDetailsState(
    /** Null once it is deleted. */
    val installation: Installation?,
    val catalog: VersionCatalogState = VersionCatalogState(),
    val runtimes: List<JavaRuntime> = emptyList(),
    val rendererIds: List<String> = emptyList(),
    /** Used when the installation has no arguments of its own. */
    val defaultJavaArguments: String = "",
    val canDelete: Boolean = true,
)

/** Saves every change right away, so there is no "save" button to forget. */
class InstallationDetailsViewModel(
    private val services: LauncherServices,
    private val installationId: String,
) : ViewModel() {
    val state: StateFlow<InstallationDetailsState> = combine(
        services.installations.state,
        services.versions.state,
        services.runtimes.state,
        services.settings.state,
        services.settings.device,
    ) { _, _, _, _, _ -> currentState() }
        .stateIn(viewModelScope, SharingStarted.WhileSubscribed(5_000), currentState())

    val name = TextFieldState(state.value.installation?.name.orEmpty())
    val javaArguments = TextFieldState(state.value.installation?.javaArguments.orEmpty())

    init {
        @OptIn(FlowPreview::class)
        snapshotFlow { name.text.toString() to javaArguments.text.toString() }
            .debounce(SAVE_DELAY_MS)
            .onEach { saveTexts() }
            .launchIn(viewModelScope)
    }

    fun setRuntime(name: String?) = change { it.copy(runtimeName = name) }

    fun setRenderer(id: String?) = change { it.copy(rendererId = id) }

    fun duplicate(copyName: String, onDone: (newId: String) -> Unit) {
        saveTexts()
        viewModelScope.launch {
            services.installations.duplicate(installationId, copyName)?.let(onDone)
        }
    }

    fun delete() = services.installations.delete(installationId)

    override fun onCleared() = saveTexts()

    private fun saveTexts() {
        val current = find() ?: return
        val newName = name.text.toString().trim()
        val newArguments = javaArguments.text.toString().trim()
        if (newName == current.name && newArguments == current.javaArguments) return
        change { it.copy(name = newName, javaArguments = newArguments) }
    }

    private fun change(transform: (Installation) -> Installation) = services.installations.update(installationId, transform)

    private fun find() = services.installations.state.value.installations.firstOrNull { it.id == installationId }

    private fun currentState() = InstallationDetailsState(
        installation = find(),
        catalog = services.versions.state.value,
        runtimes = services.runtimes.state.value.installed,
        rendererIds = services.settings.device.value.rendererIds,
        defaultJavaArguments = services.settings.state.value[GameSettings.javaArguments],
        canDelete = services.installations.state.value.canDelete,
    )

    private companion object {
        const val SAVE_DELAY_MS = 500L
    }
}
