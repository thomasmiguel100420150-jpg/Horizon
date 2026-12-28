package app.horizon.launcher.ui.mods

import android.util.Log
import androidx.lifecycle.ViewModel
import androidx.lifecycle.viewModelScope
import app.horizon.launcher.LauncherServices
import app.horizon.launcher.engine.InstalledMod
import app.horizon.launcher.engine.Mod
import app.horizon.launcher.engine.ModDetails
import app.horizon.launcher.engine.ModId
import app.horizon.launcher.engine.ModSiteException
import app.horizon.launcher.engine.ModSiteProblem
import app.horizon.launcher.engine.ModTarget
import app.horizon.launcher.engine.ModVersion
import app.horizon.launcher.engine.VersionCatalogState
import app.horizon.launcher.engine.best
import kotlinx.coroutines.Job
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.SharingStarted
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.combine
import kotlinx.coroutines.flow.launchIn
import kotlinx.coroutines.flow.stateIn
import kotlinx.coroutines.launch

data class ModDetailsState(
    val id: ModId,
    val mods: InstallationMods = InstallationMods(),
    /** Null while nothing is known about it. */
    val mod: Mod? = null,
    /** The versions for this installation, newest first. Null until they are here. */
    val versions: List<ModVersion>? = null,
    /** The mods that some of the [versions] need. */
    val needs: Map<ModId, Mod> = emptyMap(),
    /** Why there are no [versions]. */
    val problem: ModSiteProblem? = null,
) {
    val status: ModStatus = mods.statusOf(id)
    val installed: InstalledMod? = mods.installed?.firstOrNull { it.origin?.mod == id }

    /** The version that the player gets without picking one. */
    val best: ModVersion? = versions?.best()

    val canUpdate: Boolean
        get() {
            val best = best ?: return false
            val current = installed?.origin ?: return false
            if (best.id == current.versionId) return false
            // Whoever picked a preview doesn't want to go back to an older version.
            val currentDate = versions?.firstOrNull { it.id == current.versionId }?.publishedAt ?: 0
            return currentDate < (best.publishedAt ?: 0)
        }

    /** What comes along with [best]. */
    val extras: List<Mod> get() = mods.missing(best?.needs.orEmpty().mapNotNull { needs[it.mod] })
}

/** One mod on its website, and in the installation. */
class ModDetailsViewModel(
    private val services: LauncherServices,
    private val installationId: String,
    private val id: ModId,
) : ViewModel() {
    private val answer = MutableStateFlow<Result<ModDetails>?>(null)
    private var target: ModTarget? = null
    private var loading: Job? = null

    val state: StateFlow<ModDetailsState> =
        combine(services.modsOf(installationId), answer) { _, _ -> currentState() }
            .stateIn(viewModelScope, SharingStarted.Eagerly, currentState())

    init {
        combine(services.modsOf(installationId), services.versions.state) { mods, versions ->
            when {
                mods.target != null -> if (mods.target != target) load(mods.target)
                versions.status == VersionCatalogState.Status.Unavailable ->
                    answer.value = Result.failure(ModSiteException(ModSiteProblem.NoConnection, "There is no list of versions"))
            }
        }.launchIn(viewModelScope)
    }

    fun retry() {
        val target = target
        if (target == null) services.versions.refresh() else load(target)
    }

    fun setCurseForgeKey(key: String) {
        services.modCatalog.setCurseForgeKey(key)
        retry()
    }

    /** Without a [version] it's the best one. */
    fun add(version: ModVersion? = null) {
        val mod = state.value.mod ?: return
        state.value.mods.installation?.let { services.mods.add(it, mod, version) }
    }

    fun cancel() {
        state.value.mods.installation?.let { services.mods.cancel(it, id) }
    }

    fun remove() {
        val installed = state.value.installed ?: return
        state.value.mods.installation?.let { services.mods.remove(it, installed) }
    }

    private fun load(target: ModTarget) {
        this.target = target
        loading?.cancel()
        answer.value = null
        loading = viewModelScope.launch {
            answer.value = try {
                Result.success(services.modCatalog.details(id, target))
            } catch (e: ModSiteException) {
                Log.w("ModDetails", "Failed to load $id", e)
                Result.failure(e)
            }
        }
    }

    private fun currentState(): ModDetailsState {
        val details = answer.value?.getOrNull()
        return ModDetailsState(
            id = id,
            mods = services.currentModsOf(installationId),
            mod = details?.mod ?: services.modCatalog.remembered(id),
            versions = details?.versions,
            needs = details?.needs.orEmpty(),
            problem = (answer.value?.exceptionOrNull() as? ModSiteException)?.problem,
        )
    }
}
