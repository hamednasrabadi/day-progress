package dawn.alarm

import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.content.Context
import android.content.Intent
import android.os.Build
import androidx.core.app.NotificationCompat
import androidx.core.app.NotificationManagerCompat

/** What the alarm shows in the shade: one line while it rings, a quiet one for a snooze or a miss. */
internal object Notices {
  const val RINGING_ID = 7401
  private const val QUIET_ID = 7402
  // Silent on purpose: AlarmService makes the sound, on the alarm volume and without an end.
  private const val CHANNEL = "alarm"
  private const val QUIET = "alarm-quiet"

  private const val UPDATE = PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE

  private fun manager(context: Context) = context.getSystemService(Context.NOTIFICATION_SERVICE) as NotificationManager

  fun channels(context: Context) {
    if (Build.VERSION.SDK_INT < 26) return
    val look = Alarms(context).look
    manager(context).createNotificationChannel(NotificationChannel(CHANNEL, look.text("channel", "Alarms"), NotificationManager.IMPORTANCE_HIGH).apply {
      setSound(null, null)
      enableVibration(false)
      lockscreenVisibility = Notification.VISIBILITY_PUBLIC
    })
    manager(context).createNotificationChannel(NotificationChannel(QUIET, look.text("quietChannel", "Snoozed and missed alarms"), NotificationManager.IMPORTANCE_LOW))
  }

  /** Whether the ringing alarm can be shown at all. */
  fun allowed(context: Context): Boolean =
    NotificationManagerCompat.from(context).areNotificationsEnabled() &&
      (Build.VERSION.SDK_INT < 26 || manager(context).getNotificationChannel(CHANNEL)?.importance != NotificationManager.IMPORTANCE_NONE)

  fun appIntent(context: Context): Intent = context.packageManager.getLaunchIntentForPackage(context.packageName) ?: Intent()

  /** Opens the app, on the habit or task of this alarm if there is one. */
  fun openApp(context: Context, id: String?): PendingIntent = PendingIntent.getActivity(
    context, id.hashCode(), if (id == null) appIntent(context) else Intent(context, TapActivity::class.java).putExtra(AlarmReceiver.ID, id), UPDATE)

  private fun builder(context: Context, channel: String): NotificationCompat.Builder {
    channels(context)
    // Made by the expo-notifications plugin; the launcher icon would be a blank square.
    val icon = context.resources.getIdentifier("notification_icon", "drawable", context.packageName)
    return NotificationCompat.Builder(context, channel).setSmallIcon(if (icon != 0) icon else context.applicationInfo.icon)
  }

  fun ringing(context: Context, alarms: List<Alarm>): Notification {
    val look = Alarms(context).look
    val screen = PendingIntent.getActivity(context, 0, Intent(context, AlarmActivity::class.java).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK), UPDATE)
    val first = alarms.firstOrNull()
    return builder(context, CHANNEL)
      .setContentTitle(alarms.joinToString(if (look.rtl) "، " else ", ") { it.title })
      .setContentText(if (alarms.size == 1) first?.body else null)
      .setColor(colorOf(first?.color, 0))
      .setCategory(NotificationCompat.CATEGORY_ALARM)
      .setPriority(NotificationCompat.PRIORITY_MAX)
      .setVisibility(NotificationCompat.VISIBILITY_PUBLIC)
      .setForegroundServiceBehavior(NotificationCompat.FOREGROUND_SERVICE_IMMEDIATE)
      .setOngoing(true)
      .setShowWhen(false)
      .setContentIntent(screen)
      // A locked or dark phone opens this by itself; one in use shows the banner with the buttons.
      .setFullScreenIntent(screen, true)
      // From Android 14 on it can be swiped away: it comes back for as long as it rings.
      .setDeleteIntent(AlarmService.pending(context, AlarmService.SHOW))
      .addAction(0, look.text("dismiss", "Dismiss"), AlarmService.pending(context, AlarmService.DISMISS))
      .apply { look.snoozes.take(2).forEach { (minutes, label) -> addAction(0, label, AlarmService.pending(context, AlarmService.SNOOZE, minutes)) } }
      .build()
  }

  fun snoozed(context: Context, alarm: Alarm) {
    val look = Alarms(context).look
    val stop = Intent(context, AlarmReceiver::class.java).setAction(AlarmReceiver.UNSNOOZE).putExtra(AlarmReceiver.ID, alarm.id)
    show(context, alarm.id, builder(context, QUIET)
      .setContentTitle(alarm.title)
      .setContentText(look.text("snoozed", "Rings again at {time}").replace("{time}", look.clock(alarm.ringAt)))
      .setColor(colorOf(alarm.color, 0))
      .setContentIntent(openApp(context, alarm.id))
      .addAction(0, look.text("dismiss", "Dismiss"), PendingIntent.getBroadcast(context, alarm.id.hashCode(), stop, UPDATE)))
  }

  fun missed(context: Context, alarm: Alarm) {
    val look = Alarms(context).look
    show(context, alarm.id, builder(context, QUIET)
      .setContentTitle(alarm.title)
      .setContentText(look.text("missed", "Alarm missed at {time}").replace("{time}", look.clock(alarm.ringAt)))
      .setColor(colorOf(alarm.color, 0))
      .setAutoCancel(true)
      .setContentIntent(openApp(context, alarm.id)))
  }

  private fun show(context: Context, id: String, notice: NotificationCompat.Builder) = manager(context).notify(id, QUIET_ID, notice.build())

  fun clear(context: Context, id: String) = manager(context).cancel(id, QUIET_ID)
}
