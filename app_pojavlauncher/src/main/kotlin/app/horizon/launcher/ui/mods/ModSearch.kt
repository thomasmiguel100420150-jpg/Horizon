package app.horizon.launcher.ui.mods

import android.util.Log
import app.horizon.launcher.engine.Mod
import app.horizon.launcher.engine.ModCatalog
import app.horizon.launcher.engine.ModSite
import app.horizon.launcher.engine.ModSiteException
import app.horizon.launcher.engine.ModSiteProblem
import app.horizon.launcher.engine.ModTarget
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Job
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.flow.update
import kotlinx.coroutines.launch

data class ModSearchState(
    val mods: List<Mod> = emptyList(),
    /** True while a search is on its way. [mods] still has the ones from before. */
    val loading: Boolean = true,
    /** Why there are no mods, or not more of them. */
    val problem: ModSiteProblem? = null,
    /** Where the next mods start, or null when these are all of them. */
    val next: Int? = null,
) {
    val canLoadMore: Boolean get() = next != null && !loading && problem == null
}

/** Looks for mods on one website, and remembers them, so that nothing loads twice when the player looks at both. */
class ModSearch(private val catalog: ModCatalog, private val site: ModSite, private val scope: CoroutineScope) {
    private val _state = MutableStateFlow(ModSearchState())
    val state: StateFlow<ModSearchState> = _state.asStateFlow()

    private var wanted: Pair<String, ModTarget>? = null
    private var start = 0
    private var loading: Job? = null

    fun search(query: String, target: ModTarget) {
        if (wanted == query to target) return
        wanted = query to target
        load(from = 0)
    }

    fun loadMore() {
        if (_state.value.canLoadMore) _state.value.next?.let(::load)
    }

    fun retry() = load(start)

    /** Says why it can't even start to search. */
    fun fail(problem: ModSiteProblem) {
        loading?.cancel()
        wanted = null
        _state.value = ModSearchState(loading = false, problem = problem)
    }

    private fun load(from: Int) {
        val (query, target) = wanted ?: return
        start = from
        loading?.cancel()
        _state.update { it.copy(loading = true, problem = null) }
        loading = scope.launch {
            val before = if (from == 0) emptyList() else _state.value.mods
            _state.value = try {
                val page = catalog.search(site, query, target, from)
                // The lists can move between two pages.
                ModSearchState((before + page.mods).distinctBy { it.id }, loading = false, next = page.next)
            } catch (e: ModSiteException) {
                Log.w("ModSearch", "Failed to search ${site.title}", e)
                ModSearchState(before, loading = false, problem = e.problem, next = from)
            }
        }
    }
}
