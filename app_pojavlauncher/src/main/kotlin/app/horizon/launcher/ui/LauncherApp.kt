package app.horizon.launcher.ui

import android.Manifest
import android.content.Intent
import android.graphics.Color
import android.net.Uri
import android.os.Build
import android.provider.Settings
import androidx.activity.ComponentActivity
import androidx.activity.SystemBarStyle
import androidx.activity.compose.LocalActivity
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.enableEdgeToEdge
import androidx.activity.result.contract.ActivityResultContracts.RequestMultiplePermissions
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Surface
import androidx.compose.runtime.Composable
import androidx.compose.runtime.DisposableEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.core.app.ActivityCompat
import androidx.lifecycle.compose.LifecycleResumeEffect
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import app.horizon.launcher.LauncherServices
import app.horizon.launcher.engine.BootState
import app.horizon.launcher.engine.ExternalScreens
import app.horizon.launcher.ui.navigation.Shortcut
import app.horizon.launcher.ui.start.StorageMissingScreen
import app.horizon.launcher.ui.start.StoragePermissionScreen
import app.horizon.launcher.ui.theme.LauncherTheme
import app.horizon.launcher.ui.theme.LocalDarkTheme
import app.horizon.launcher.ui.theme.pageColor
import kotlinx.coroutines.flow.Flow
import kotlinx.coroutines.flow.emptyFlow

/** The same that Android uses by itself. */
private val IconBackground = Color.argb(0x80, 0x1B, 0x1B, 0x1B)

/** The whole launcher: its theme, and either the first start or the main screen. */
@Composable
fun LauncherApp(
    services: LauncherServices,
    screens: ExternalScreens,
    shortcuts: Flow<Shortcut> = emptyFlow(),
) {
    val appearance by services.appearance.appearance.collectAsStateWithLifecycle()
    val boot by services.boot.state.collectAsStateWithLifecycle()
    LauncherTheme(appearance) {
        SystemBars(dark = LocalDarkTheme.current)
        Surface(Modifier.fillMaxSize(), color = MaterialTheme.colorScheme.pageColor) {
            when (boot) {
                // The splash screen is still on top.
                BootState.Starting -> {}
                BootState.NeedsStoragePermission -> StoragePermission(onAnswered = services.boot::start)
                BootState.StorageMissing -> StorageMissingScreen(onRetry = services.boot::start)
                BootState.Ready -> MainScreen(services, screens, shortcuts)
            }
        }
    }
}

/** Draws behind transparent system bars, with icons that stand out from the launcher's own theme. */
@Composable
private fun SystemBars(dark: Boolean) {
    val activity = LocalActivity.current as? ComponentActivity ?: return
    DisposableEffect(activity, dark) {
        // The icons of the navigation bar are always white before Android 8, so they need something dark behind them.
        val behindIcons = if (Build.VERSION.SDK_INT < Build.VERSION_CODES.O) IconBackground else Color.TRANSPARENT
        activity.enableEdgeToEdge(
            statusBarStyle = SystemBarStyle.auto(Color.TRANSPARENT, Color.TRANSPARENT) { dark },
            navigationBarStyle = SystemBarStyle.auto(behindIcons, behindIcons) { dark },
        )
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) activity.window.isNavigationBarContrastEnforced = false
        onDispose {}
    }
}

@Composable
private fun StoragePermission(onAnswered: () -> Unit) {
    val activity = LocalActivity.current ?: return
    var askInSettings by rememberSaveable { mutableStateOf(false) }
    val request = rememberLauncherForActivityResult(RequestMultiplePermissions()) { answers ->
        // After a few times "no", Android stops asking.
        askInSettings = answers.any { (permission, granted) ->
            !granted && !ActivityCompat.shouldShowRequestPermissionRationale(activity, permission)
        }
        onAnswered()
    }
    LifecycleResumeEffect(Unit) {
        // The player may have changed it in Android's settings.
        onAnswered()
        onPauseOrDispose {}
    }
    StoragePermissionScreen(
        askInSettings = askInSettings,
        onAllow = {
            request.launch(
                arrayOf(Manifest.permission.READ_EXTERNAL_STORAGE, Manifest.permission.WRITE_EXTERNAL_STORAGE),
            )
        },
        onOpenSettings = {
            val packageUri = Uri.fromParts("package", activity.packageName, null)
            activity.startActivity(Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS, packageUri))
        },
    )
}
