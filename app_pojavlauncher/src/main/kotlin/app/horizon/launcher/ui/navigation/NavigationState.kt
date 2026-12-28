package app.horizon.launcher.ui.navigation

import androidx.compose.runtime.Composable
import androidx.compose.runtime.MutableState
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.saveable.rememberSerializable
import androidx.compose.runtime.setValue
import androidx.lifecycle.viewmodel.navigation3.rememberViewModelStoreNavEntryDecorator
import androidx.navigation3.runtime.NavBackStack
import androidx.navigation3.runtime.NavEntry
import androidx.navigation3.runtime.NavKey
import androidx.navigation3.runtime.rememberDecoratedNavEntries
import androidx.navigation3.runtime.rememberNavBackStack
import androidx.navigation3.runtime.rememberSaveableStateHolderNavEntryDecorator
import androidx.navigation3.runtime.serialization.NavKeySerializer

/**
 * Where the player is. Every top level destination keeps its own back stack, so that switching
 * between them loses nothing. This follows the "multiple back stacks" recipe of Navigation 3.
 */
@Composable
fun rememberNavigationState(): NavigationState {
    val topLevel = rememberSerializable(stateSerializer = NavKeySerializer<NavKey>()) {
        mutableStateOf<NavKey>(TopLevel.Home.destination)
    }
    val backStacks = TopLevel.entries.associateWith { rememberNavBackStack(it.destination) }
    return remember { NavigationState(topLevel, backStacks) }
}

class NavigationState(
    topLevelKey: MutableState<NavKey>,
    private val backStacks: Map<TopLevel, NavBackStack<NavKey>>,
) {
    private var topLevelKey by topLevelKey

    val topLevel: TopLevel get() = TopLevel.entries.first { it.destination == topLevelKey }
    val current: Destination get() = currentStack.last() as Destination
    private val currentStack: NavBackStack<NavKey> get() = backStacks.getValue(topLevel)

    fun switchTo(destination: TopLevel) {
        if (destination == topLevel) popToTop() else topLevelKey = destination.destination
    }

    /** Opens [destination] on top of the current one. */
    fun navigate(destination: Destination) {
        // A quick double tap must not open the same screen twice.
        if (currentStack.last() != destination) currentStack.add(destination)
    }

    /** Opens [destination] right after the top level one, in place of whatever was open there. */
    fun showDetail(destination: Destination, topLevel: TopLevel = this.topLevel) {
        topLevelKey = topLevel.destination
        if (currentStack.size == 2 && currentStack.last() == destination) return
        while (currentStack.size > 1) currentStack.removeAt(currentStack.lastIndex)
        currentStack.add(destination)
    }

    /** Opens a mod in place of the one that is open next to the list. */
    fun showMod(destination: Destination.ModDetails) {
        if (current is Destination.ModDetails && current != destination) currentStack.removeAt(currentStack.lastIndex)
        navigate(destination)
    }

    fun popToTop() {
        while (currentStack.size > 1) currentStack.removeAt(currentStack.lastIndex)
    }

    /** Goes to the first screen, and closes what was open here and there. */
    fun returnHome() {
        popToTop()
        topLevelKey = TopLevel.Home.destination
        popToTop()
    }

    fun goBack() {
        if (currentStack.size > 1) {
            currentStack.removeAt(currentStack.lastIndex)
        } else {
            topLevelKey = TopLevel.Home.destination
        }
    }

    /** What to show, bottom first. Home is always below the rest, so "back" leaves the app from there. */
    @Composable
    fun toDecoratedEntries(entryProvider: (NavKey) -> NavEntry<NavKey>): List<NavEntry<NavKey>> {
        val entries = backStacks.mapValues { (_, stack) ->
            rememberDecoratedNavEntries(
                backStack = stack,
                entryDecorators = listOf(
                    rememberSaveableStateHolderNavEntryDecorator(),
                    rememberViewModelStoreNavEntryDecorator(),
                ),
                entryProvider = entryProvider,
            )
        }
        val home = entries.getValue(TopLevel.Home)
        return if (topLevel == TopLevel.Home) home else home + entries.getValue(topLevel)
    }
}
