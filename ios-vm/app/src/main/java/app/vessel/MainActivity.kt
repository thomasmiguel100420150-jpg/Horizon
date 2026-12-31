package app.vessel

import android.Manifest
import android.content.Intent
import android.net.Uri
import android.os.Build
import android.os.Bundle
import android.view.KeyEvent
import androidx.activity.ComponentActivity
import androidx.activity.compose.setContent
import androidx.activity.enableEdgeToEdge
import androidx.activity.result.contract.ActivityResultContracts
import app.vessel.ui.VesselUi
import app.vessel.vm.PhoneButton
import app.vessel.vm.Stage

class MainActivity : ComponentActivity() {
    private val controller get() = (application as VesselApp).controller
    private val askNotifications = registerForActivityResult(ActivityResultContracts.RequestPermission()) {}

    override fun onCreate(state: Bundle?) {
        super.onCreate(state)
        enableEdgeToEdge()
        setContent { VesselUi(controller, ::requestNotifications) }
        if (state == null) handle(intent)
    }

    override fun onNewIntent(intent: Intent) { super.onNewIntent(intent); handle(intent) }

    private fun requestNotifications() { if (Build.VERSION.SDK_INT >= 33) askNotifications.launch(Manifest.permission.POST_NOTIFICATIONS) }

    private fun handle(i: Intent) {
        val uri: Uri? = when (i.action) {
            Intent.ACTION_VIEW -> i.data
            Intent.ACTION_SEND -> if (Build.VERSION.SDK_INT >= 33) i.getParcelableExtra(Intent.EXTRA_STREAM, Uri::class.java) else @Suppress("DEPRECATION") i.getParcelableExtra(Intent.EXTRA_STREAM)
            else -> null
        }
        // Only content:// — a file:// path from another app could point at our own private files.
        if (uri?.scheme == "content" && uri.authority?.startsWith(packageName) != true) controller.installShared(uri)
    }

    /** While the iPhone is on, the phone's volume keys are the iPhone's volume keys. */
    private fun volumeKey(code: Int, e: KeyEvent): Boolean {
        val b = when (code) { KeyEvent.KEYCODE_VOLUME_UP -> PhoneButton.VOLUME_UP; KeyEvent.KEYCODE_VOLUME_DOWN -> PhoneButton.VOLUME_DOWN; else -> return false }
        if (controller.stage.value !is Stage.Running) return false
        if (e.repeatCount == 0) controller.button(b, e.action == KeyEvent.ACTION_DOWN)
        return true
    }
    override fun onKeyDown(keyCode: Int, event: KeyEvent) = volumeKey(keyCode, event) || super.onKeyDown(keyCode, event)
    override fun onKeyUp(keyCode: Int, event: KeyEvent) = volumeKey(keyCode, event) || super.onKeyUp(keyCode, event)
}
