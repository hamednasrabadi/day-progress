package dawn.alarm

import android.app.AlarmManager
import android.app.NotificationManager
import android.content.Context
import android.content.Intent
import android.net.Uri
import android.os.Build
import android.provider.Settings
import expo.modules.kotlin.exception.Exceptions
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition

/** What lib/alarms.ts can ask for. */
class DawnAlarmModule : Module() {
  private val context: Context get() = appContext.reactContext ?: throw Exceptions.ReactContextLost()

  override fun definition() = ModuleDefinition {
    Name("DawnAlarm")

    /** What the phone lets it do. */
    Function("access") {
      mapOf(
        "notifications" to Notices.allowed(context),
        "exact" to (Build.VERSION.SDK_INT < 31 || (context.getSystemService(Context.ALARM_SERVICE) as AlarmManager).canScheduleExactAlarms()),
        "fullScreen" to (Build.VERSION.SDK_INT < 34 || (context.getSystemService(Context.NOTIFICATION_SERVICE) as NotificationManager).canUseFullScreenIntent()),
      )
    }

    /** Every alarm it holds. `pending`: it has gone off and was not dismissed yet. */
    Function("held") {
      val now = System.currentTimeMillis()
      Alarms(context).all().map { mapOf("id" to it.id, "at" to it.at.toDouble(), "pending" to it.isPending(now)) }
    }

    AsyncFunction("set") { planned: String, drop: List<String>, look: String ->
      Alarms(context).set(Alarm.listFrom(planned), drop.toSet(), look)
      Notices.channels(context)
      AlarmService.refresh()
    }

    Function("openSettings") { which: String ->
      val app = Uri.parse("package:${context.packageName}")
      val intent = when {
        which == "exact" && Build.VERSION.SDK_INT >= 31 -> Intent(Settings.ACTION_REQUEST_SCHEDULE_EXACT_ALARM, app)
        which == "fullScreen" && Build.VERSION.SDK_INT >= 34 -> Intent(Settings.ACTION_MANAGE_APP_USE_FULL_SCREEN_INTENT, app)
        which == "notifications" && Build.VERSION.SDK_INT >= 26 -> Intent(Settings.ACTION_APP_NOTIFICATION_SETTINGS).putExtra(Settings.EXTRA_APP_PACKAGE, context.packageName)
        else -> Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS, app)
      }
      try {
        context.startActivity(intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK))
      } catch (e: android.content.ActivityNotFoundException) {
        context.startActivity(Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS, app).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK))
      }
    }

    /** The snoozed or missed alarm whose line opened the app. */
    Function("takeTap") { Alarms(context).run { tapped.also { if (it != null) tapped = null } } }
  }
}
