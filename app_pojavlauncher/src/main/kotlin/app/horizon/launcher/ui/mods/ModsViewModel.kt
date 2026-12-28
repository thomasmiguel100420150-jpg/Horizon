package app.horizon.launcher.ui.mods

import androidx.compose.foundation.text.input.TextFieldState
import androidx.compose.runtime.snapshotFlow
import androidx.lifecycle.SavedStateHandle
import androidx.lifecycle.ViewModel
import androidx.lifecycle.viewModelScope
import app.horizon.launcher.LauncherServices
import app.horizon.launcher.engine.Mod
import app.horizon.launcher.engine.ModSite
import app.horizon.launcher.engine.ModSiteProblem
import app.horizon.launcher.engine.VersionCatalogState
import kotlinx.coroutines.FlowPreview
import kotlinx.coroutines.flow.SharingStarted
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.combine
import kotlinx.coroutines.flow.debounce
import kotlinx.coroutines.flow.launchIn
import kotlinx.coroutines.flow.stateIn

/** The parts of the screen: two websites, and what is there already. */
enum class ModsPart(val site: ModSite?) {
    Modrinth(ModSite.Modrinth),
    CurseForge(ModSite.CurseForge),
    Installed(null),
}

class ModsViewModel(
    private val services: LauncherServices,
    private val installationId: String,
    private val saved: SavedStateHandle,
) : ViewModel() {
    val query = TextFieldState()
    val part: StateFlow<ModsPart> = saved.getStateFlow(PART, ModsPart.Modrinth)
    val mods: StateFlow<InstallationMods> =
        services.modsOf(installationId).stateIn(viewModelScope, SharingStarted.Eagerly, services.currentModsOf(installationId))

    private val searches = ModSite.entries.associateWith { ModSearch(services.modCatalog, it, viewModelScope) }

    fun search(site: ModSite): StateFlow<ModSearchState> = searches.getValue(site).state

    init {
        @OptIn(FlowPreview::class)
        val typed = snapshotFlow { query.text.toString().trim() }.debounce { if (it.isEmpty()) 0 else TYPING_PAUSE_MS }
        combine(part, typed, mods, services.versions.state) { shown, text, current, versions ->
            val search = searches[shown.site] ?: return@combine
            if (current.target != null) {
                search.search(text, current.target)
            } else if (versions.status == VersionCatalogState.Status.Unavailable) {
                search.fail(ModSiteProblem.NoConnection)
            }
        }.launchIn(viewModelScope)
    }

    fun show(part: ModsPart) {
        saved[PART] = part
    }

    fun refresh() {
        mods.value.installation?.let(services.mods::refresh)
    }

    fun add(mod: Mod) {
        mods.value.installation?.let { services.mods.add(it, mod) }
    }

    fun loadMore() = current { loadMore() }

    fun retry() {
        if (mods.value.target == null) services.versions.refresh() else current { retry() }
    }

    fun setCurseForgeKey(key: String) {
        services.modCatalog.setCurseForgeKey(key)
        searches.getValue(ModSite.CurseForge).retry()
    }

    private fun current(work: ModSearch.() -> Unit) {
        searches[part.value.site]?.work()
    }

    private companion object {
        const val PART = "part"

        /** Long enough to finish a word. */
        const val TYPING_PAUSE_MS = 350L
    }
}
