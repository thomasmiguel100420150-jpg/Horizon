package app.horizon.launcher

import android.app.Application
import androidx.activity.ComponentActivity
import androidx.annotation.StringRes
import androidx.compose.runtime.Composable
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.SemanticsProperties
import androidx.compose.ui.test.SemanticsMatcher
import androidx.compose.ui.test.SemanticsNodeInteraction
import androidx.compose.ui.test.hasAnyAncestor
import androidx.compose.ui.test.hasClickAction
import androidx.compose.ui.test.hasScrollToNodeAction
import androidx.compose.ui.test.hasText
import androidx.compose.ui.test.isDialog
import androidx.compose.ui.test.junit4.v2.createAndroidComposeRule
import androidx.compose.ui.test.onAllNodesWithText
import androidx.compose.ui.test.onFirst
import androidx.compose.ui.test.onNodeWithContentDescription
import androidx.compose.ui.test.onNodeWithText
import androidx.compose.ui.test.performClick
import androidx.compose.ui.test.performScrollTo
import androidx.compose.ui.test.performScrollToNode
import app.horizon.launcher.engine.Edition
import app.horizon.launcher.engine.Installation
import app.horizon.launcher.ui.LauncherApp
import app.horizon.launcher.ui.SampleData
import app.horizon.launcher.ui.navigation.Shortcut
import kotlinx.coroutines.flow.MutableSharedFlow
import net.kdt.pojavlaunch.R
import org.junit.Rule
import org.junit.rules.RuleChain
import org.junit.rules.TestRule
import org.junit.runner.RunWith
import org.junit.runners.model.Statement
import org.robolectric.ParameterizedRobolectricTestRunner
import org.robolectric.RuntimeEnvironment
import org.robolectric.annotation.Config
import org.robolectric.annotation.GraphicsMode

enum class Device(val qualifiers: String, val fontScale: Float = 1f) {
    Phone("en-w400dp-h860dp-port-xhdpi"),
    PhoneLandscape("en-w860dp-h400dp-land-xhdpi"),
    Foldable("en-w700dp-h840dp-port-hdpi"),
    Tablet("en-w1280dp-h800dp-land-hdpi"),

    /** Little room, long words and large text: if something gets cut off, it's here. */
    SmallPhone("de-w360dp-h720dp-port-xhdpi", fontScale = 1.3f),
}

/** Runs the whole launcher on top of [FakeServices]. */
@RunWith(ParameterizedRobolectricTestRunner::class)
@GraphicsMode(GraphicsMode.Mode.NATIVE)
@Config(application = Application::class, sdk = [35])
abstract class LauncherTest(private val device: Device) {
    protected val compose = createAndroidComposeRule<ComponentActivity>()
    protected val services by lazy { FakeServices(RuntimeEnvironment.getApplication()) }
    protected val screens = FakeScreens()
    protected val shortcuts = MutableSharedFlow<Shortcut>(extraBufferCapacity = 1)

    /** The screen size has to be set before the rule opens its activity. */
    @get:Rule
    val rules: TestRule = RuleChain
        .outerRule { base, _ ->
            object : Statement() {
                override fun evaluate() {
                    RuntimeEnvironment.setQualifiers(device.qualifiers)
                    RuntimeEnvironment.setFontScale(device.fontScale)
                    FakePictures.install(RuntimeEnvironment.getApplication())
                    base.evaluate()
                }
            }
        }
        .around(compose)

    @Composable
    protected fun Launcher() = LauncherApp(services, screens, shortcuts)

    protected fun start() = compose.setContent { Launcher() }

    protected fun back() = compose.runOnUiThread { compose.activity.onBackPressedDispatcher.onBackPressed() }

    protected fun text(@StringRes id: Int, vararg args: Any) = compose.activity.getString(id, *args)

    protected fun tap(@StringRes label: Int) = tap(text(label))

    protected fun tap(text: String) = compose.onAllNodesWithText(text).onFirst().tap()

    /** For buttons that share their text with something else, such as a title. */
    protected fun tapButton(@StringRes label: Int) = compose.onNode(isButton(label)).tap()

    protected fun isButton(@StringRes label: Int) =
        hasText(text(label)) and SemanticsMatcher.expectValue(SemanticsProperties.Role, Role.Button)

    protected fun tapIcon(description: String) = compose.onNodeWithContentDescription(description).tap()

    protected fun tapInDialog(@StringRes label: Int, vararg args: Any) =
        compose.onNode(hasText(text(label, *args)) and hasClickAction() and hasAnyAncestor(isDialog())).tap()

    private fun SemanticsNodeInteraction.tap() {
        performClick()
        compose.waitForIdle()
    }

    /** Looks for [text] in every list on screen, and scrolls the one that has it. */
    protected fun scrollTo(text: String) {
        val lists = compose.onAllNodes(hasScrollToNodeAction())
        val found = lists.fetchSemanticsNodes().indices.any { index ->
            runCatching { lists[index].performScrollToNode(hasText(text)) }.isSuccess
        }
        check(found) { "\"$text\" isn't in any list" }
    }

    protected fun openMods(installation: Installation = SampleData.modded) {
        services.installations.select(installation.id)
        compose.waitForIdle()
        compose.onNodeWithText(text(R.string.ui_mods_text)).performScrollTo()
        tap(R.string.ui_mods_text)
    }

    protected fun openNewInstallation() {
        tap(R.string.ui_nav_installations)
        tapIcon(text(R.string.ui_new_installation))
    }

    protected fun openRust() {
        openNewInstallation()
        tap(Edition.Rust.title)
    }

    protected fun openSettings(@StringRes page: Int) {
        tap(R.string.ui_nav_settings)
        scrollTo(text(page))
        tap(page)
    }
}
