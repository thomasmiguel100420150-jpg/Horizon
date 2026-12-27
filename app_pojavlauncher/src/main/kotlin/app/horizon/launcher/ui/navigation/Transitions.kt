package app.horizon.launcher.ui.navigation

import androidx.compose.animation.AnimatedContentTransitionScope
import androidx.compose.animation.AnimatedContentTransitionScope.SlideDirection
import androidx.compose.animation.ContentTransform
import androidx.compose.animation.core.FiniteAnimationSpec
import androidx.compose.animation.fadeIn
import androidx.compose.animation.fadeOut
import androidx.compose.animation.togetherWith
import androidx.compose.material3.MaterialTheme
import androidx.compose.runtime.Composable
import androidx.compose.runtime.remember
import androidx.compose.ui.unit.IntOffset
import androidx.navigation3.ui.NavDisplay

/** How one screen makes room for another. */
class Transitions(private val fade: FiniteAnimationSpec<Float>, private val move: FiniteAnimationSpec<IntOffset>) {
    /** The screens of the navigation bar only fade, because none of them comes after another. */
    val betweenTopLevel: Map<String, Any> =
        NavDisplay.transitionSpec { crossfade() } +
            NavDisplay.popTransitionSpec { crossfade() } +
            NavDisplay.predictivePopTransitionSpec { crossfade() }

    /** Going deeper moves to the side a little, in the direction of the language. */
    fun forward(scope: AnimatedContentTransitionScope<*>): ContentTransform = scope.slide(SlideDirection.Start)

    fun back(scope: AnimatedContentTransitionScope<*>): ContentTransform = scope.slide(SlideDirection.End)

    private fun crossfade() = fadeIn(fade) togetherWith fadeOut(fade)

    private fun AnimatedContentTransitionScope<*>.slide(direction: SlideDirection): ContentTransform {
        val enter = slideIntoContainer(direction, move) { it / MOVED_PART } + fadeIn(fade)
        val exit = slideOutOfContainer(direction, move) { it / MOVED_PART } + fadeOut(fade)
        return enter togetherWith exit
    }

    private companion object {
        /** A sixth of the screen is enough to see the direction. */
        const val MOVED_PART = 6
    }
}

@Composable
fun rememberTransitions(): Transitions {
    val motion = MaterialTheme.motionScheme
    return remember(motion) { Transitions(motion.defaultEffectsSpec(), motion.defaultSpatialSpec()) }
}
