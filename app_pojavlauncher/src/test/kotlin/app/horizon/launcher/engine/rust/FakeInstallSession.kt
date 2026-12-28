package app.horizon.launcher.engine.rust

import android.content.Context
import android.content.Intent
import android.content.IntentSender
import android.content.pm.PackageInstaller
import java.io.ByteArrayOutputStream
import java.io.OutputStream
import org.robolectric.annotation.Implementation
import org.robolectric.annotation.Implements
import org.robolectric.shadows.ShadowPackageInstaller

/** Android's side of an installation. It keeps the file, and waits until a test has decided what happens. */
@Implements(PackageInstaller.Session::class)
class FakeInstallSession : ShadowPackageInstaller.ShadowSession() {
    @Implementation
    override fun openWrite(name: String, offset: Long, length: Long): OutputStream =
        ByteArrayOutputStream().also { files += it }

    @Implementation
    override fun fsync(output: OutputStream) = Unit

    @Implementation
    override fun commit(statusReceiver: IntentSender) {
        receiver = statusReceiver
    }

    companion object {
        private val files = mutableListOf<ByteArrayOutputStream>()

        @Volatile
        private var receiver: IntentSender? = null

        val received: List<String> get() = files.map { it.toString() }
        val isWaiting: Boolean get() = receiver != null

        fun reset() {
            files.clear()
            receiver = null
        }

        fun answer(context: Context, status: Int, extras: Intent.() -> Unit = {}) {
            val intent = Intent().putExtra(PackageInstaller.EXTRA_STATUS, status).apply(extras)
            receiver!!.sendIntent(context, 0, intent, null, null)
        }
    }
}
