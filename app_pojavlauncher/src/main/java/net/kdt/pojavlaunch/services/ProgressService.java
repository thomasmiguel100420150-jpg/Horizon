package net.kdt.pojavlaunch.services;

import android.annotation.SuppressLint;
import android.app.Notification;
import android.app.PendingIntent;
import android.app.Service;
import android.content.Context;
import android.content.Intent;
import android.content.pm.ServiceInfo;
import android.os.Build;
import android.os.IBinder;
import android.os.Process;
import android.util.Log;

import androidx.annotation.Nullable;
import androidx.core.app.NotificationCompat;
import androidx.core.app.NotificationManagerCompat;

import net.kdt.pojavlaunch.R;
import net.kdt.pojavlaunch.Tools;
import net.kdt.pojavlaunch.progresskeeper.ProgressKeeper;
import net.kdt.pojavlaunch.progresskeeper.TaskCountListener;
import net.kdt.pojavlaunch.utils.NotificationUtils;

/**
 * Keeps the launcher alive while it works on something, and shows the number of tasks.
 * Stops by itself after the last one.
 */
public class ProgressService extends Service implements TaskCountListener {
    /** The next task often follows right away, so there is no point in starting over for it. */
    private static final long STOP_DELAY_MILLIS = 2000;
    private static volatile boolean sRunning;

    private NotificationManagerCompat notificationManagerCompat;

    /** Starts the service, unless it is running already or Android doesn't allow it. */
    public static void startService(Context context){
        if(sRunning) return; // It follows the number of tasks on its own
        try {
            // Not startForegroundService(): Android then ends the app if the notification takes more than a few
            // seconds, or if the service stops before showing it. Slow phones and short tasks run into both.
            context.startService(new Intent(context, ProgressService.class));
        }catch (IllegalStateException e) {
            // The launcher is in the background. The task goes on for as long as Android keeps the process.
            Log.w("ProgressService", "Not allowed to start now", e);
        }
    }

    private NotificationCompat.Builder mNotificationBuilder;
    private final Runnable mStop = this::stopWhenDone;

    @Override
    public void onCreate() {
        Tools.buildNotificationChannel(getApplicationContext());
        notificationManagerCompat = NotificationManagerCompat.from(getApplicationContext());
        Intent killIntent = new Intent(getApplicationContext(), ProgressService.class);
        killIntent.putExtra("kill", true);
        PendingIntent pendingKillIntent = PendingIntent.getService(this, NotificationUtils.PENDINGINTENT_CODE_KILL_PROGRESS_SERVICE
                , killIntent, Build.VERSION.SDK_INT >=23 ? PendingIntent.FLAG_IMMUTABLE : 0);
        mNotificationBuilder = new NotificationCompat.Builder(this, "channel_id")
                .setContentTitle(getString(R.string.app_name))
                .addAction(android.R.drawable.ic_menu_close_clear_cancel,  getString(R.string.notification_terminate), pendingKillIntent)
                .setSmallIcon(R.drawable.notif_icon)
                .setNotificationSilent();
    }

    @SuppressLint("StringFormatInvalid")
    @Override
    public int onStartCommand(Intent intent, int flags, int startId) {
        if(intent != null) {
            if(intent.getBooleanExtra("kill", false)) {
                stopSelf(); // otherwise Android tries to restart the service since it "crashed"
                Process.killProcess(Process.myPid());
                return START_NOT_STICKY;
            }
        }
        Log.d("ProgressService", "Started!");
        mNotificationBuilder.setContentText(getString(R.string.progresslayout_tasks_in_progress, ProgressKeeper.getTaskCount()));
        Notification notification = mNotificationBuilder.build();
        try {
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
                startForeground(NotificationUtils.NOTIFICATION_ID_PROGRESS_SERVICE, notification, ServiceInfo.FOREGROUND_SERVICE_TYPE_MANIFEST);
            } else {
                startForeground(NotificationUtils.NOTIFICATION_ID_PROGRESS_SERVICE, notification);
            }
        }catch (IllegalStateException e) {
            // The player left the launcher in the meantime, and since Android 12 that is too late
            Log.w("ProgressService", "Not allowed to show the notification now", e);
            stopSelf();
            return START_NOT_STICKY;
        }
        sRunning = true;
        ProgressKeeper.addTaskCountListener(this);

        return START_NOT_STICKY;
    }

    @Nullable
    @Override
    public IBinder onBind(Intent intent) {
        return null;
    }

    @Override
    public void onDestroy() {
        sRunning = false;
        ProgressKeeper.removeTaskCountListener(this);
        Tools.MAIN_HANDLER.removeCallbacks(mStop);
    }

    @Override
    public void onUpdateTaskCount(int taskCount) {
        Tools.MAIN_HANDLER.post(()->{
            if(!sRunning) return;
            Tools.MAIN_HANDLER.removeCallbacks(mStop);
            if(taskCount > 0) {
                mNotificationBuilder.setContentText(getString(R.string.progresslayout_tasks_in_progress, taskCount));
                notificationManagerCompat.notify(NotificationUtils.NOTIFICATION_ID_PROGRESS_SERVICE, mNotificationBuilder.build());
            }else{
                Tools.MAIN_HANDLER.postDelayed(mStop, STOP_DELAY_MILLIS);
            }
        });
    }

    private void stopWhenDone() {
        // The lock of ProgressKeeper: no task can start between the check and the end of this service
        synchronized (ProgressKeeper.class) {
            if(ProgressKeeper.hasOngoingTasks()) return;
            sRunning = false;
            ProgressKeeper.removeTaskCountListener(this);
        }
        stopSelf();
    }
}
