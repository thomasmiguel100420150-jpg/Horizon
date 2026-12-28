package app.horizon.launcher.ui.installations

import androidx.compose.foundation.text.input.TextFieldState
import androidx.lifecycle.ViewModel
import androidx.lifecycle.viewModelScope
import app.horizon.launcher.LauncherServices
import app.horizon.launcher.engine.LoaderVersion
import app.horizon.launcher.engine.ModLoader
import app.horizon.launcher.engine.VersionIds
import kotlinx.coroutines.Job
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.flow.update
import kotlinx.coroutines.launch
import java.io.IOException

/** The versions of the chosen mod loader. */
sealed interface LoaderVersions {
    data object Loading : LoaderVersions
    data class Ready(val versions: List<LoaderVersion>) : LoaderVersions

    /** The list couldn't be downloaded. */
    data object Unavailable : LoaderVersions
}

data class NewInstallationState(
    val loader: ModLoader = ModLoader.Vanilla,
    val loaderVersions: LoaderVersions = LoaderVersions.Ready(emptyList()),
    val loaderVersion: LoaderVersion? = null,
    val ownFolder: Boolean = false,
    /** The installation is being added. */
    val creating: Boolean = false,
) {
    val canCreate: Boolean get() = !creating && (loader == ModLoader.Vanilla || loaderVersion != null)
}

class NewInstallationViewModel(
    private val services: LauncherServices,
    private val versionId: String,
    loader: ModLoader = ModLoader.Vanilla,
) : ViewModel() {
    val name = TextFieldState()

    private val _state = MutableStateFlow(NewInstallationState())
    val state: StateFlow<NewInstallationState> = _state.asStateFlow()

    /** Mods can damage worlds from other versions, so modded installations get their own folder. */
    private var folderChosenByPlayer = false
    private var loading: Job? = null

    /** The loaders this version can be combined with. A version that already has one can't get another. */
    val loaders: List<ModLoader> = when {
        VersionIds.describe(versionId).loader != ModLoader.Vanilla -> emptyList()
        else -> ModLoader.installable
    }

    init {
        if (loader in loaders && services.accounts.state.value.canUseMods) setLoader(loader)
    }

    fun setLoader(loader: ModLoader) {
        if (loader == _state.value.loader) return
        _state.update {
            it.copy(
                loader = loader,
                loaderVersion = null,
                loaderVersions = LoaderVersions.Ready(emptyList()),
                ownFolder = if (folderChosenByPlayer) it.ownFolder else loader != ModLoader.Vanilla,
            )
        }
        loadVersions()
    }

    fun loadVersions() {
        loading?.cancel()
        val loader = _state.value.loader
        if (loader == ModLoader.Vanilla) return
        _state.update { it.copy(loaderVersions = LoaderVersions.Loading) }
        loading = viewModelScope.launch {
            val loaded = try {
                val gameVersion = services.versions.state.value.resolve(versionId) ?: throw IOException("Unknown version")
                LoaderVersions.Ready(services.versions.loaderVersions(loader, gameVersion))
            } catch (_: IOException) {
                LoaderVersions.Unavailable
            }
            val versions = (loaded as? LoaderVersions.Ready)?.versions.orEmpty()
            _state.update {
                it.copy(loaderVersions = loaded, loaderVersion = versions.firstOrNull { v -> v.stable } ?: versions.firstOrNull())
            }
        }
    }

    fun setLoaderVersion(version: LoaderVersion) = _state.update { it.copy(loaderVersion = version) }

    fun setOwnFolder(ownFolder: Boolean) {
        folderChosenByPlayer = true
        _state.update { it.copy(ownFolder = ownFolder) }
    }

    /** Adds an installation without a mod loader. The other ones are up to [app.horizon.launcher.engine.LoaderInstaller]. */
    fun createVanilla(onDone: (installationId: String) -> Unit) {
        if (!_state.value.canCreate) return
        _state.update { it.copy(creating = true) }
        viewModelScope.launch {
            onDone(services.installations.add(name.text.toString(), versionId, _state.value.ownFolder))
        }
    }
}
