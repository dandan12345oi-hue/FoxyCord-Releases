package foxy.background;

import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.app.Service;
import android.content.Intent;
import android.os.Build;
import android.os.Handler;
import android.os.IBinder;
import android.os.Looper;
import android.os.PowerManager;

public final class BotService extends Service {
    private static final String CHANNEL = "foxy_background";
    private static final String STOP = "foxy.background.STOP";
    private static final int NOTIFICATION = 531;
    static volatile boolean running;
    static volatile String status = "Serviço desligado";
    private final Handler main = new Handler(Looper.getMainLooper());
    private volatile Thread worker;
    private PowerManager.WakeLock wake;
    private String notified;

    @Override public int onStartCommand(Intent intent, int flags, int startId) {
        if (intent != null && STOP.equals(intent.getAction())) {
            stopSelf();
            return START_NOT_STICKY;
        }
        if (worker != null) {
            update("Pare o serviço para aplicar a nova configuração");
            return START_NOT_STICKY;
        }
        if (Build.VERSION.SDK_INT >= 26) {
            NotificationChannel channel = new NotificationChannel(CHANNEL, "IA em segundo plano",
                    NotificationManager.IMPORTANCE_LOW);
            getSystemService(NotificationManager.class).createNotificationChannel(channel);
        }
        status = "Conectando ao bot do Discord…";
        startForeground(NOTIFICATION, notification(status));
        notified = status;
        wake = getSystemService(PowerManager.class).newWakeLock(PowerManager.PARTIAL_WAKE_LOCK,
                "FoxyCord:BackgroundAI");
        wake.setReferenceCounted(false);
        // Hold only while the user-started service is active.
        wake.acquire();
        running = true;
        worker = new Thread(this::work, "FoxyBot");
        worker.start();
        return START_NOT_STICKY;
    }

    private void work() {
        Thread current = Thread.currentThread();
        String result;
        try {
            Settings settings = Settings.read(this);
            result = settings == null ? "Configure o bot antes de ligar"
                    : new BotLoop(settings, () -> worker == current && !current.isInterrupted(),
                            message -> main.post(() -> {
                                if (worker == current) update(message);
                            })).run();
        } catch (InterruptedException ignored) {
            return;
        } catch (Exception ignored) {
            result = "Não foi possível iniciar a IA";
        }
        String reason = result;
        main.post(() -> {
            if (worker != current) return;
            status = reason;
            stopSelf();
        });
    }

    private void update(String message) {
        status = message;
        if (message.equals(notified)) return;
        notified = message;
        getSystemService(NotificationManager.class).notify(NOTIFICATION, notification(message));
    }

    private Notification notification(String message) {
        Intent open = new Intent(this, SetupActivity.class).addFlags(Intent.FLAG_ACTIVITY_SINGLE_TOP);
        Intent stop = new Intent(this, BotService.class).setAction(STOP);
        int flags = PendingIntent.FLAG_IMMUTABLE | PendingIntent.FLAG_UPDATE_CURRENT;
        Notification.Builder builder = Build.VERSION.SDK_INT >= 26
                ? new Notification.Builder(this, CHANNEL) : new Notification.Builder(this);
        return builder.setSmallIcon(android.R.drawable.stat_notify_chat)
                .setContentTitle("Foxy IA em segundo plano").setContentText(message)
                .setContentIntent(PendingIntent.getActivity(this, 0, open, flags))
                .addAction(new Notification.Action.Builder(null, "Parar",
                        PendingIntent.getService(this, 1, stop, flags)).build())
                .setOngoing(true).setOnlyAlertOnce(true)
                .setVisibility(Notification.VISIBILITY_PRIVATE).build();
    }

    @Override public void onDestroy() {
        Thread old = worker;
        worker = null;
        if (old != null) old.interrupt();
        if (wake != null && wake.isHeld()) wake.release();
        running = false;
        stopForeground(STOP_FOREGROUND_REMOVE);
        super.onDestroy();
    }

    @Override public IBinder onBind(Intent intent) { return null; }
}
