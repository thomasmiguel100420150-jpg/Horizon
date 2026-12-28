package app.horizon.launcher.engine.rust

import android.app.PendingIntent
import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.content.IntentFilter
import android.content.pm.PackageInstaller
import android.content.pm.PackageManager
import android.os.Build
import androidx.core.content.ContextCompat
import androidx.core.content.IntentCompat
import java.io.File
import java.io.IOException
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.channels.Channel
import kotlinx.coroutines.withContext

/** Has Android install an app. */
internal class AppInstaller(private val context: Context) {
    sealed interface Result {
        data object Installed : Result

        /** The player doesn't want it, or not now. */
        data object Declined : Result

        data class Failed(val details: String?) : Result
    }

    private val installer = context.packageManager.packageInstaller

    /**
     * Installs [apk], or puts it over an older version of the same app. Android gives a screen to [ask] on which the
     * player has to agree. Nothing happens to the device when the coroutine is cancelled before that.
     */
    suspend fun install(apk: File, packageName: String, ask: (question: Intent) -> Unit): Result {
        val id = withContext(Dispatchers.IO) { prepare(apk, packageName) }
        val answers = Channel<Intent>(Channel.UNLIMITED)
        val receiver = object : BroadcastReceiver() {
            override fun onReceive(context: Context, intent: Intent) {
                answers.trySend(intent)
            }
        }
        val action = "${context.packageName}.INSTALL_RESULT"
        ContextCompat.registerReceiver(context, receiver, IntentFilter(action), ContextCompat.RECEIVER_NOT_EXPORTED)
        try {
            // Android adds its answer to this intent, so it has to be allowed to change it.
            val mutable = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) PendingIntent.FLAG_MUTABLE else 0
            val answer = PendingIntent.getBroadcast(
                context, id, Intent(action).setPackage(context.packageName), PendingIntent.FLAG_UPDATE_CURRENT or mutable,
            )
            installer.openSession(id).use { it.commit(answer.intentSender) }
            while (true) {
                val received = answers.receive()
                if (received.getIntExtra(PackageInstaller.EXTRA_SESSION_ID, id) != id) continue // From an earlier try
                when (received.getIntExtra(PackageInstaller.EXTRA_STATUS, PackageInstaller.STATUS_FAILURE)) {
                    PackageInstaller.STATUS_PENDING_USER_ACTION ->
                        IntentCompat.getParcelableExtra(received, Intent.EXTRA_INTENT, Intent::class.java)?.let(ask)
                    PackageInstaller.STATUS_SUCCESS -> return Result.Installed
                    PackageInstaller.STATUS_FAILURE_ABORTED -> return Result.Declined
                    else -> return Result.Failed(received.getStringExtra(PackageInstaller.EXTRA_STATUS_MESSAGE))
                }
            }
        } catch (e: CancellationException) {
            abandon(id)
            throw e
        } finally {
            context.unregisterReceiver(receiver)
        }
    }

    /** Gives Android the file, and returns the number of the session that has it. */
    private fun prepare(apk: File, packageName: String): Int {
        val params = PackageInstaller.SessionParams(PackageInstaller.SessionParams.MODE_FULL_INSTALL)
        params.setAppPackageName(packageName)
        installer.mySessions.forEach { abandon(it.sessionId) } // The launcher can have been closed during the last one
        params.setSize(apk.length())
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) params.setInstallReason(PackageManager.INSTALL_REASON_USER)
        val id = installer.createSession(params)
        try {
            installer.openSession(id).use { session ->
                session.openWrite(apk.name, 0, apk.length()).use { output ->
                    apk.inputStream().use { it.copyTo(output) }
                    session.fsync(output)
                }
            }
            return id
        } catch (e: IOException) {
            abandon(id)
            throw e
        }
    }

    private fun abandon(id: Int) {
        try {
            installer.abandonSession(id)
        } catch (_: SecurityException) {
            // It has just ended by itself.
        }
    }
}
