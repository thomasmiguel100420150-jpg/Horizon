package app.vessel.ui

import android.view.WindowInsetsController
import androidx.activity.compose.BackHandler
import androidx.activity.compose.LocalActivity
import androidx.compose.animation.AnimatedVisibility
import androidx.compose.foundation.Image
import androidx.compose.foundation.background
import androidx.compose.foundation.isSystemInDarkTheme
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.semantics.LiveRegionMode
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.heading
import androidx.compose.ui.semantics.liveRegion
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.dp
import androidx.compose.ui.viewinterop.AndroidView
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import app.vessel.R
import app.vessel.core.Check
import app.vessel.core.Compatibility
import app.vessel.core.Verdict
import app.vessel.vm.AppInstall
import app.vessel.vm.Controller
import app.vessel.vm.IosTest
import app.vessel.vm.PhoneButton
import app.vessel.vm.PhoneLink
import app.vessel.vm.Problem
import app.vessel.vm.Stage
import kotlinx.coroutines.delay

internal val Dark = darkColorScheme(
    primary = Color(0xFFF4B860), onPrimary = Color(0xFF2B1C00), background = Color(0xFF101418), onBackground = Color(0xFFF2EFE8),
    surface = Color(0xFF101418), onSurface = Color(0xFFF2EFE8), surfaceVariant = Color(0xFF1C232A), onSurfaceVariant = Color(0xFFB4BCC2),
    surfaceContainerHigh = Color(0xFF1C232A), tertiary = Color(0xFF7FC8B2), error = Color(0xFFFF9B85), onError = Color(0xFF45100A))
internal val Light = lightColorScheme(
    primary = Color(0xFF7A5000), onPrimary = Color.White, background = Color(0xFFF6F7F7), onBackground = Color(0xFF14191D),
    surface = Color(0xFFF6F7F7), onSurface = Color(0xFF14191D), surfaceVariant = Color(0xFFE5E9EA), onSurfaceVariant = Color(0xFF4A545B),
    surfaceContainerHigh = Color(0xFFE5E9EA), tertiary = Color(0xFF1B6B57), error = Color(0xFFA83220), onError = Color.White)

@Composable
fun VesselUi(c: Controller, askNotifications: () -> Unit) {
    val stage by c.stage.collectAsStateWithLifecycle()
    val problem by c.problem.collectAsStateWithLifecycle()
    val install by c.install.collectAsStateWithLifecycle()
    MaterialTheme(if (isSystemInDarkTheme()) Dark else Light) {
        Surface(Modifier.fillMaxSize()) {
            Box {
                when (val s = stage) {
                    Stage.Checking -> Progress("Checking your phone", "Making sure it can run a virtual iPhone.", null, null)
                    is Stage.Welcome -> Welcome(s.report, { c.check() }) { askNotifications(); c.acceptWelcome() }
                    Stage.NeedsSystem -> InstallIos(c)
                    is Stage.Working -> Progress(s.title, s.detail, s.fraction) { c.cancelWork() }
                    Stage.Ready -> Home(c)
                    is Stage.Running -> { val test by c.test.collectAsStateWithLifecycle(); test?.let { Testing(c, it) } ?: Running(c, s) }
                    is Stage.Tested -> TestResult(s.result, { c.startTest() }, { c.leaveTest() }) { c.deleteTestFiles() }
                }
                install?.let { InstallCard(it, stage, { c.power() }, { c.dismissInstall() }, Modifier.align(Alignment.TopCenter)) }
            }
        }
        problem?.let { ProblemDialog(it) { c.dismissProblem() } }
    }
}

/** Shared layout: scrolling content above, the one main action pinned below. */
@Composable
private fun Page(title: String, lead: String, actions: @Composable ColumnScope.() -> Unit, content: @Composable ColumnScope.() -> Unit) {
    Column(Modifier.fillMaxSize().safeDrawingPadding().padding(horizontal = 24.dp), horizontalAlignment = Alignment.CenterHorizontally) {
        Column(Modifier.weight(1f).widthIn(max = 560.dp).verticalScroll(rememberScrollState())) {
            Image(painterResource(R.drawable.ic_mark), null, Modifier.padding(top = 24.dp).size(72.dp))
            Text(title, Modifier.semantics { heading() }, style = MaterialTheme.typography.headlineMedium, fontWeight = FontWeight.SemiBold)
            Text(lead, Modifier.padding(top = 8.dp, bottom = 24.dp), style = MaterialTheme.typography.bodyLarge, color = MaterialTheme.colorScheme.onSurfaceVariant)
            content()
        }
        Column(Modifier.widthIn(max = 560.dp).fillMaxWidth().padding(vertical = 16.dp), verticalArrangement = Arrangement.spacedBy(4.dp), content = actions)
    }
}

@Composable
private fun Main(text: String, enabled: Boolean = true, onClick: () -> Unit) =
    Button(onClick, Modifier.fillMaxWidth().heightIn(min = 56.dp), enabled) { Text(text, style = MaterialTheme.typography.titleMedium) }

@Composable
internal fun Welcome(r: Compatibility, retry: () -> Unit, go: () -> Unit) = Page(
    if (r.supported) "Your phone passes the checks" else "This phone won't work",
    if (r.supported) "Vessel runs a virtual iPhone 11 inside an app. It's experimental and slow, and nothing on your phone is changed."
    else "Something Vessel needs is missing. The details are below.",
    { if (r.supported) Main("Continue", onClick = go) else Main("Check again", onClick = retry) },
) { r.checks.forEach { CheckRow(it) } }

@Composable
private fun CheckRow(c: Check) = Row(Modifier.fillMaxWidth().padding(vertical = 10.dp).semantics(mergeDescendants = true) {}) {
    val (mark, word, color) = when (c.verdict) {
        Verdict.PASS -> Triple("✓", "OK", MaterialTheme.colorScheme.tertiary)
        Verdict.WARN -> Triple("!", "Note", MaterialTheme.colorScheme.primary)
        Verdict.FAIL -> Triple("✕", "Problem", MaterialTheme.colorScheme.error)
    }
    Text(mark, Modifier.width(32.dp).semantics { contentDescription = word }, color = color, style = MaterialTheme.typography.titleMedium, fontWeight = FontWeight.Bold)
    Column {
        Text(c.title, style = MaterialTheme.typography.titleMedium)
        Text(c.detail, style = MaterialTheme.typography.bodyMedium, color = MaterialTheme.colorScheme.onSurfaceVariant)
    }
}

@Composable
private fun InstallIos(c: Controller) {
    var started by remember { mutableStateOf(c.canContinueInstall) }
    InstallPage(started, { c.installSystem() }, { c.discardInstall(); started = false }) { c.startTest() }
}

@Composable
internal fun InstallPage(started: Boolean, install: () -> Unit, discard: () -> Unit, test: () -> Unit) = Page(
    if (started) "Continue installing iOS" else "Install iOS",
    if (started) "Part of iOS is already on this phone. Vessel carries on where it stopped." else "Vessel gets iOS 14.0 straight from Apple and sets it up right here. You don't need a computer.",
    { Main(if (started) "Continue" else "Install iOS", onClick = install) },
) {
    Step(1, "Download 5.2 GB from Apple. Use a fast connection; it can stop and carry on later.")
    Step(2, "Unpack it and put every file in its place.")
    Step(3, "Check every part against its checksum. Then the iPhone is ready to turn on.")
    if (started) TextButton(discard, contentPadding = PaddingValues(0.dp)) { Text("Delete the partial download", color = MaterialTheme.colorScheme.error) }
    Text("Want a quick try first?", Modifier.padding(top = 24.dp), style = MaterialTheme.typography.titleMedium)
    Text("See whether iOS starts on this phone. The test downloads about 120 MB and shows iOS's restore screen, not the Home Screen.",
        Modifier.padding(top = 4.dp, bottom = 12.dp), style = MaterialTheme.typography.bodyMedium, color = MaterialTheme.colorScheme.onSurfaceVariant)
    OutlinedButton(test, Modifier.heightIn(min = 48.dp)) { Text("Test iOS") }
}

@Composable
private fun Step(n: Int, text: String) = Row(Modifier.padding(vertical = 10.dp)) {
    Text("$n", Modifier.width(32.dp), color = MaterialTheme.colorScheme.primary, style = MaterialTheme.typography.titleMedium, fontWeight = FontWeight.Bold)
    Text(text, style = MaterialTheme.typography.bodyLarge)
}

@Composable
internal fun Progress(title: String, detail: String, fraction: Float?, cancel: (() -> Unit)?) = Page(title, detail,
    { if (cancel != null) TextButton(cancel, Modifier.fillMaxWidth().heightIn(min = 48.dp)) { Text("Cancel") } }) {
    Bar(fraction)
    if (fraction != null) Text("${(fraction * 100).toInt()}%", Modifier.padding(top = 12.dp).semantics { liveRegion = LiveRegionMode.Polite }, style = MaterialTheme.typography.titleMedium)
}

@Composable
private fun Bar(fraction: Float?) {
    val m = Modifier.fillMaxWidth().height(8.dp).clip(CircleShape)
    if (fraction == null) LinearProgressIndicator(m) else LinearProgressIndicator({ fraction }, m)
}

@Composable
private fun Home(c: Controller) {
    var network by remember { mutableStateOf(c.network) }
    var software by remember { mutableStateOf(c.softwareOnly) }
    var erasing by remember { mutableStateOf(false) }
    Page("Your iPhone is ready", "iPhone 11 with iOS ${c.iosVersion}. Starting takes several minutes.", { Main("Turn on") { c.power() } }) {
        Toggle("Internet access", "Shares this phone's connection with the iPhone.", network) { network = it; c.network = it }
        Toggle("Draw in software", "Use this if the screen looks wrong.", software) { software = it; c.softwareOnly = it }
        Text("To install an app, share its .ipa file to Vessel from your file manager. App Store downloads are encrypted and won't work.",
            Modifier.padding(vertical = 16.dp), style = MaterialTheme.typography.bodyMedium, color = MaterialTheme.colorScheme.onSurfaceVariant)
        TextButton({ erasing = true }, contentPadding = PaddingValues(0.dp)) { Text("Erase this iPhone", color = MaterialTheme.colorScheme.error) }
    }
    if (erasing) AlertDialog({ erasing = false }, title = { Text("Erase this iPhone?") }, text = { Text("Its apps and everything saved in it will be deleted. This can't be undone.") },
        confirmButton = { TextButton({ erasing = false; c.erase() }) { Text("Erase", color = MaterialTheme.colorScheme.error) } },
        dismissButton = { TextButton({ erasing = false }) { Text("Keep") } })
}

@Composable
private fun Toggle(title: String, detail: String, on: Boolean, set: (Boolean) -> Unit) = Row(Modifier.fillMaxWidth().padding(vertical = 8.dp), verticalAlignment = Alignment.CenterVertically) {
    Column(Modifier.weight(1f).padding(end = 16.dp)) {
        Text(title, style = MaterialTheme.typography.titleMedium)
        Text(detail, style = MaterialTheme.typography.bodyMedium, color = MaterialTheme.colorScheme.onSurfaceVariant)
    }
    Switch(on, set, Modifier.semantics { contentDescription = title })
}

@Composable
private fun Running(c: Controller, s: Stage.Running) {
    val frame by c.frame.collectAsStateWithLifecycle()
    val link by c.link.collectAsStateWithLifecycle()
    var controls by rememberSaveable { mutableStateOf(true) }
    var stopping by remember { mutableStateOf(false) }
    var showLog by rememberSaveable { mutableStateOf(false) }
    var first by remember { mutableStateOf(c.firstStart) }
    ImmersiveWhile(s.hasPicture)
    BackHandler { controls = !controls }
    Box(Modifier.fillMaxSize().background(Color.Black)) {
        AndroidView({ ScreenView(it, c.softwareOnly, c::touch) }, Modifier.fillMaxSize(), onRelease = { c.onFrame = null }) { v ->
            if (v.frame !== frame) v.frame = frame
            c.onFrame = v::frameArrived
        }
        if (!s.hasPicture) Surface(Modifier.fillMaxSize()) { Starting(s) { c.shutDown() } }
        else {
            if (first) FirstStart(Modifier.align(Alignment.TopCenter)) { first = false; c.firstStart = false }
            if (showLog) LogOverlay(c, Modifier.align(Alignment.TopStart))
            AnimatedVisibility(controls, Modifier.align(Alignment.BottomCenter)) { Controls(c, link, { controls = false }, { showLog = !showLog }) { stopping = true } }
        }
    }
    if (stopping) AlertDialog({ stopping = false }, title = { Text("Turn off the iPhone?") }, text = { Text("Anything unsaved in its open apps will be lost.") },
        confirmButton = { TextButton({ stopping = false; c.shutDown() }) { Text("Turn off") } }, dismissButton = { TextButton({ stopping = false }) { Text("Keep it on") } })
}

@Composable
internal fun FirstStart(modifier: Modifier, dismiss: () -> Unit) =
    Surface(modifier.safeDrawingPadding().padding(12.dp).widthIn(max = 420.dp), RoundedCornerShape(24.dp), MaterialTheme.colorScheme.surfaceVariant) {
        Column(Modifier.padding(start = 16.dp, top = 16.dp, end = 16.dp, bottom = 4.dp)) {
            Text("The first start is the longest", style = MaterialTheme.typography.titleMedium)
            Text("iOS sets itself up now, and that can take an hour or more here. The bar may seem stuck. Keep the charger connected; you can use other apps.\n\n" +
                "When iOS asks for a passcode, choose Passcode Options, then Don't Use Passcode. Passcodes don't work here yet.",
                Modifier.padding(top = 4.dp), style = MaterialTheme.typography.bodyMedium, color = MaterialTheme.colorScheme.onSurfaceVariant)
            TextButton(dismiss, Modifier.align(Alignment.End)) { Text("OK") }
        }
    }

private fun took(ms: Long) = (ms / 1000).let { if (it < 60) "$it s" else "${it / 60} min ${it % 60} s" }

@Composable
private fun TestSteps(t: IosTest, over: Boolean) = listOf(
    Triple("iOS started", t.kernel, false), Triple("Picture on screen", t.picture, false),
    Triple("iOS programs running", t.programs, false), Triple("Virtual cable (for app installs)", t.usb, true),
).forEach { (name, at, optional) ->
    // The cable is optional: iOS runs without it, so a missing cable is a muted dash, not a red cross.
    val mark = if (at != null) "✓" else if (!over) "…" else if (optional) "—" else "✕"
    Row(Modifier.fillMaxWidth().padding(vertical = 6.dp).semantics(mergeDescendants = true) {}) {
        Text(mark, Modifier.width(32.dp).semantics { contentDescription = if (at != null) "Done" else if (!over) "Waiting" else if (optional) "Optional, not reached" else "Not reached" },
            color = if (at != null) MaterialTheme.colorScheme.tertiary else if (over && !optional) MaterialTheme.colorScheme.error else MaterialTheme.colorScheme.onSurfaceVariant, fontWeight = FontWeight.Bold)
        Text(name, Modifier.weight(1f), style = MaterialTheme.typography.bodyLarge)
        if (at != null) Text(took(at), style = MaterialTheme.typography.bodyLarge, color = MaterialTheme.colorScheme.onSurfaceVariant)
    }
}

/** The iPhone's picture with the test's progress in a corner. */
@Composable
private fun Testing(c: Controller, t: IosTest) {
    val frame by c.frame.collectAsStateWithLifecycle()
    Box(Modifier.fillMaxSize().background(Color.Black)) {
        AndroidView({ ScreenView(it, c.softwareOnly, c::touch) }, Modifier.fillMaxSize(), onRelease = { c.onFrame = null }) { v ->
            if (v.frame !== frame) v.frame = frame
            c.onFrame = v::frameArrived
        }
        TestCard(t, { c.shutDown() }, Modifier.align(Alignment.BottomStart))
    }
}

@Composable
internal fun TestCard(t: IosTest, stop: () -> Unit, modifier: Modifier) {
    var now by remember { mutableLongStateOf(System.currentTimeMillis()) }
    LaunchedEffect(t.startedAt) { while (true) { now = System.currentTimeMillis(); delay(1_000) } }
    Surface(modifier.safeDrawingPadding().padding(12.dp).widthIn(max = 340.dp), RoundedCornerShape(24.dp), MaterialTheme.colorScheme.surfaceVariant) {
        Column(Modifier.padding(16.dp)) {
            Text(if (t.passed) "iOS starts on this phone" else if (t.problem != null) t.problem.title else "Testing iOS: ${took((now - t.startedAt).coerceAtLeast(0))}",
                Modifier.padding(bottom = 4.dp), style = MaterialTheme.typography.titleMedium)
            TestSteps(t, false)
            if (!t.passed && t.problem == null) Text("This can take many minutes.", style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.onSurfaceVariant)
            TextButton(stop, Modifier.align(Alignment.End)) { Text(if (t.passed || t.problem != null) "See result" else "Stop test") }
        }
    }
}

@Composable
internal fun TestResult(t: IosTest, again: () -> Unit, close: () -> Unit, delete: () -> Unit) {
    BackHandler(onBack = close)
    Page(when { t.passed -> "iOS starts on this phone"; t.problem != null -> t.problem.title; else -> "Test stopped" },
        when { t.passed -> "Apple's restore screen ran here. You can install the full iOS now; starting it takes longer than this test."; t.problem != null -> t.problem.detail; else -> "It was turned off before iOS finished starting." },
        { Main("Done", onClick = close); TextButton(again, Modifier.fillMaxWidth().heightIn(min = 48.dp)) { Text("Test again") } }) {
        TestSteps(t, true)
        if (t.passed && t.usb == null)
            Text("iOS ran fine. The virtual cable didn't come up, but it's only needed to install apps and share internet — not to run iOS. If you want app installs, send me a photo of the lines below.",
                Modifier.padding(top = 16.dp), style = MaterialTheme.typography.bodyMedium, color = MaterialTheme.colorScheme.onSurfaceVariant)
        val diag = (if (t.helperLog.isNotEmpty()) listOf("— helper —") + t.helperLog else emptyList()) +
            (if (t.log.isNotEmpty()) listOf("— iOS —") + t.log else emptyList())
        if (diag.isNotEmpty()) {
            Text(if (t.passed) "Cable details" else "Last lines from iOS", Modifier.padding(top = 16.dp, bottom = 4.dp), style = MaterialTheme.typography.titleMedium)
            Text(diag.joinToString("\n"), style = MaterialTheme.typography.bodySmall, fontFamily = FontFamily.Monospace, color = MaterialTheme.colorScheme.onSurfaceVariant)
        }
        TextButton(delete, contentPadding = PaddingValues(0.dp)) { Text("Delete the downloaded test files") }
    }
}

@Composable
private fun Starting(s: Stage.Running, stop: () -> Unit) {
    var minutes by remember { mutableIntStateOf(0) }
    LaunchedEffect(s.startedAt) { while (true) { minutes = ((System.currentTimeMillis() - s.startedAt) / 60_000).toInt(); delay(5_000) } }
    Progress("Starting iOS", when {
        minutes < 1 -> "This takes several minutes. You can use other apps while you wait."
        minutes < 20 -> "$minutes min so far. You can use other apps while you wait."
        else -> "$minutes min so far, which is longer than expected. It may be stuck; try turning it off and on."
    }, null, stop)
}

@Composable
private fun Controls(c: Controller, link: PhoneLink, hide: () -> Unit, log: () -> Unit, stop: () -> Unit) =
    Surface(Modifier.safeDrawingPadding().padding(12.dp), RoundedCornerShape(24.dp), MaterialTheme.colorScheme.surfaceVariant) {
        Column(Modifier.padding(horizontal = 12.dp, vertical = 8.dp), horizontalAlignment = Alignment.CenterHorizontally) {
            Row {
                HardKey(c, "Home", PhoneButton.HOME); HardKey(c, "Lock", PhoneButton.POWER); HardKey(c, "Mute", PhoneButton.RINGER)
                TextButton(log) { Text("Log") }
                TextButton(stop) { Text("Turn off") }
                TextButton(hide) { Text("Hide") }
            }
            Text(if (link == PhoneLink.PAIRED) "Press Back to show or hide these buttons" else "Unlock and tap Trust in iOS to allow app installs",
                Modifier.padding(bottom = 4.dp), style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.onSurfaceVariant)
        }
    }

/** A small overlay of the end of iOS's own log, so a boot that looks stuck can be read and sent in a screenshot. */
@Composable
private fun LogOverlay(c: Controller, modifier: Modifier) {
    var lines by remember { mutableStateOf(emptyList<String>()) }
    LaunchedEffect(Unit) { while (true) { lines = c.tailIosLog(); delay(2_000) } }
    Surface(modifier.safeDrawingPadding().padding(12.dp).widthIn(max = 520.dp), RoundedCornerShape(16.dp), MaterialTheme.colorScheme.surfaceVariant.copy(alpha = 0.92f)) {
        Column(Modifier.padding(12.dp)) {
            Text("iOS log (newest at the bottom)", style = MaterialTheme.typography.labelMedium, color = MaterialTheme.colorScheme.onSurfaceVariant)
            Text(if (lines.isEmpty()) "No log yet." else lines.joinToString("\n"), Modifier.padding(top = 4.dp),
                style = MaterialTheme.typography.bodySmall, fontFamily = FontFamily.Monospace, color = MaterialTheme.colorScheme.onSurface)
        }
    }
}

/** Sends real press and release, so holding Lock works like holding the side button. */
@Composable
private fun HardKey(c: Controller, label: String, b: PhoneButton) {
    val source = remember { androidx.compose.foundation.interaction.MutableInteractionSource() }
    LaunchedEffect(source) {
        source.interactions.collect {
            when (it) {
                is androidx.compose.foundation.interaction.PressInteraction.Press -> c.button(b, true)
                is androidx.compose.foundation.interaction.PressInteraction.Release, is androidx.compose.foundation.interaction.PressInteraction.Cancel -> c.button(b, false)
            }
        }
    }
    TextButton({}, interactionSource = source) { Text(label) }
}

@Composable
private fun ImmersiveWhile(on: Boolean) {
    val window = LocalActivity.current?.window ?: return
    DisposableEffect(on) {
        val bars = window.insetsController
        if (on) { bars?.systemBarsBehavior = WindowInsetsController.BEHAVIOR_SHOW_TRANSIENT_BARS_BY_SWIPE; bars?.hide(android.view.WindowInsets.Type.systemBars()) }
        onDispose { bars?.show(android.view.WindowInsets.Type.systemBars()) }
    }
}

@Composable
internal fun InstallCard(i: AppInstall, stage: Stage, power: () -> Unit, dismiss: () -> Unit, modifier: Modifier) {
    Surface(modifier.safeDrawingPadding().padding(12.dp).widthIn(max = 560.dp).fillMaxWidth(), RoundedCornerShape(20.dp), MaterialTheme.colorScheme.surfaceVariant, shadowElevation = 6.dp) {
        Column(Modifier.padding(16.dp).semantics { liveRegion = LiveRegionMode.Polite }, verticalArrangement = Arrangement.spacedBy(8.dp)) {
            val (title, detail) = when (i) {
                is AppInstall.Waiting -> i.name to when (stage) { is Stage.Running -> "Installs as soon as iOS is unlocked and trusts this phone."; Stage.Ready -> "Turn on the iPhone to install it."; else -> "Waiting to install." }
                is AppInstall.Running -> "Installing ${i.name}" to if (i.fraction == null) "Copying it to the iPhone" else "${(i.fraction * 100).toInt()}%"
                is AppInstall.Done -> "${i.name} is installed" to "Find it on the iPhone's Home Screen."
                is AppInstall.Failed -> i.problem.title to "${i.name}: ${i.problem.detail}"
            }
            Text(title, style = MaterialTheme.typography.titleMedium)
            Text(detail, style = MaterialTheme.typography.bodyMedium, color = MaterialTheme.colorScheme.onSurfaceVariant)
            if (i is AppInstall.Running) Bar(i.fraction)
            Row(Modifier.align(Alignment.End)) {
                if (i is AppInstall.Waiting && stage == Stage.Ready) TextButton(power) { Text("Turn on") }
                if (i is AppInstall.Done || i is AppInstall.Failed) TextButton(dismiss) { Text("OK") }
            }
        }
    }
}

@Composable
internal fun ProblemDialog(p: Problem, dismiss: () -> Unit) = AlertDialog(dismiss,
    title = { Text(p.title, textAlign = TextAlign.Start) }, text = { Text(p.detail) }, confirmButton = { TextButton(dismiss) { Text("OK") } })
