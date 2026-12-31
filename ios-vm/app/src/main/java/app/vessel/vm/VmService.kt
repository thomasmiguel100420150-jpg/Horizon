package app.vessel.vm

import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.app.Service
import android.content.Context
import android.content.Intent
import android.content.pm.ServiceInfo
import android.os.Build
import android.os.IBinder
import android.os.PowerManager
import app.vessel.MainActivity
import app.vessel.R
import app.vessel.VesselApp
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.cancel
import kotlinx.coroutines.launch

/** Keeps the process alive, with a visible notification, while the iPhone runs or setup is busy. */
class VmService : Service() {
    private val scope = CoroutineScope(Dispatchers.Main)
    private var wake: PowerManager.WakeLock? = null
    private val controller get() = (application as VesselApp).controller

    override fun onBind(intent: Intent?): IBinder? = null

    override fun onCreate() {
        super.onCreate()
        getSystemService(NotificationManager::class.java)
            .createNotificationChannel(NotificationChannel(CHANNEL, "Virtual iPhone", NotificationManager.IMPORTANCE_LOW))
        val n = notification(controller.stage.value)
        if (Build.VERSION.SDK_INT >= 34) startForeground(1, n, ServiceInfo.FOREGROUND_SERVICE_TYPE_SPECIAL_USE) else startForeground(1, n)
        wake = getSystemService(PowerManager::class.java).newWakeLock(PowerManager.PARTIAL_WAKE_LOCK, "vessel:vm").apply { acquire() }
        scope.launch { controller.stage.collect { getSystemService(NotificationManager::class.java).notify(1, notification(it)) } }
    }

    override fun onStartCommand(intent: Intent?, flags: Int, startId: Int): Int {
        when (intent?.action) {
            ACTION_OFF -> controller.shutDown()
            ACTION_REFRESH -> if (!controller.isBusy) stopSelf()
        }
        return START_NOT_STICKY // A killed VM can't resume; don't come back as an empty shell.
    }

    override fun onDestroy() { scope.cancel(); wake?.release(); super.onDestroy() }

    private fun notification(stage: Stage): Notification {
        val open = PendingIntent.getActivity(this, 0, Intent(this, MainActivity::class.java), PendingIntent.FLAG_IMMUTABLE)
        val b = Notification.Builder(this, CHANNEL).setSmallIcon(R.drawable.ic_mark).setContentIntent(open).setOngoing(true)
        when (stage) {
            is Stage.Working -> b.setContentTitle(stage.title).setContentText(stage.detail).setProgress(100, ((stage.fraction ?: 0f) * 100).toInt(), stage.fraction == null)
            is Stage.Running -> b.setContentTitle("iPhone is on").setContentText("Tap to return to it").addAction(
                Notification.Action.Builder(null, "Turn off", PendingIntent.getService(this, 1, Intent(this, VmService::class.java).setAction(ACTION_OFF), PendingIntent.FLAG_IMMUTABLE)).build())
            else -> b.setContentTitle("Finishing up")
        }
        return b.build()
    }

    companion object {
        private const val CHANNEL = "vm"
        private const val ACTION_OFF = "off"
        private const val ACTION_REFRESH = "refresh"
        fun start(c: Context) { c.startForegroundService(Intent(c, VmService::class.java)) }
        /** Lets the service stop itself once nothing is running. */
        fun refresh(c: Context) { runCatching { c.startService(Intent(c, VmService::class.java).setAction(ACTION_REFRESH)) } }
    }
}
