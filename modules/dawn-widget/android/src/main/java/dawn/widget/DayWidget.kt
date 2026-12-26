package dawn.widget

import android.app.AlarmManager
import android.app.PendingIntent
import android.appwidget.AppWidgetManager
import android.appwidget.AppWidgetProvider
import android.content.ComponentName
import android.content.Context
import android.content.Intent
import android.os.Build
import android.os.Bundle
import android.widget.RemoteViews
import java.util.Calendar
import kotlin.math.min

/** Today's done and total on the home screen. Tapping it opens the app. */
open class DayWidget : AppWidgetProvider() {
  override fun onReceive(context: Context, intent: Intent) {
    when (intent.action) {
      NEW_DAY, Intent.ACTION_TIME_CHANGED, Intent.ACTION_TIMEZONE_CHANGED -> drawAll(context)
      else -> super.onReceive(context, intent)
    }
  }

  // Also after a restart and after an update of the app.
  override fun onUpdate(context: Context, manager: AppWidgetManager, ids: IntArray) = drawAll(context)
  override fun onAppWidgetOptionsChanged(context: Context, manager: AppWidgetManager, id: Int, options: Bundle) = draw(context, manager, id, Day.now(context))
  override fun onDisabled(context: Context) = drawAll(context)

  companion object {
    private const val NEW_DAY = "dawn.widget.NEW_DAY"
    /** Narrower than this, in dp, it is drawn for one cell. */
    private const val SMALL = 100
    /** The largest picture, in pixels: Android limits what a widget may hold. */
    private const val LARGEST = 720

    private const val UPDATE = PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE

    internal fun drawAll(context: Context) {
      // Null on the few devices without widgets.
      val manager: AppWidgetManager = AppWidgetManager.getInstance(context) ?: return
      val ids = listOf(DayWidget::class.java, SmallDayWidget::class.java).flatMap { manager.getAppWidgetIds(ComponentName(context, it)).toList() }
      val day = Day.now(context)
      ids.forEach { draw(context, manager, it, day) }
      waitForMidnight(context, ids.isNotEmpty())
    }

    private fun draw(context: Context, manager: AppWidgetManager, id: Int, day: Day) {
      // Upright, a widget is as wide as MIN_WIDTH and as high as MAX_HEIGHT. Some launchers tell neither.
      val options = manager.getAppWidgetOptions(id)
      val info = manager.getAppWidgetInfo(id)
      val density = context.resources.displayMetrics.density
      val wide = options.getInt(AppWidgetManager.OPTION_APPWIDGET_MIN_WIDTH).takeIf { it > 0 } ?: ((info?.minWidth ?: 0) / density).toInt()
      val high = options.getInt(AppWidgetManager.OPTION_APPWIDGET_MAX_HEIGHT).takeIf { it > 0 } ?: wide
      val side = min(wide, high).coerceAtLeast(40)

      val views = RemoteViews(context.packageName, R.layout.dawn_widget)
      views.setImageViewBitmap(R.id.dawn_widget_ring, Ring.draw(context, day, (side * density).toInt().coerceAtMost(LARGEST), side < SMALL))
      views.setContentDescription(android.R.id.background, day.spoken.ifEmpty { context.getString(R.string.dawn_widget_name) })
      context.packageManager.getLaunchIntentForPackage(context.packageName)?.let {
        views.setOnClickPendingIntent(android.R.id.background, PendingIntent.getActivity(context, 0, it, UPDATE))
      }
      manager.updateAppWidget(id, views)
    }

    /** The next day starts its own count. It doesn't wake the phone: it is early enough when someone looks. */
    private fun waitForMidnight(context: Context, wanted: Boolean) {
      val manager = context.getSystemService(Context.ALARM_SERVICE) as AlarmManager
      val alarm = PendingIntent.getBroadcast(context, 0, Intent(context, DayWidget::class.java).setAction(NEW_DAY), UPDATE)
      if (!wanted) { manager.cancel(alarm); return }
      val midnight = Calendar.getInstance().apply {
        add(Calendar.DAY_OF_MONTH, 1)
        set(Calendar.HOUR_OF_DAY, 0); set(Calendar.MINUTE, 0); set(Calendar.SECOND, 1); set(Calendar.MILLISECOND, 0)
      }
      if (Build.VERSION.SDK_INT < 31 || manager.canScheduleExactAlarms()) manager.setExact(AlarmManager.RTC, midnight.timeInMillis, alarm)
      else manager.setWindow(AlarmManager.RTC, midnight.timeInMillis, 10 * 60_000L, alarm)
    }
  }
}

class SmallDayWidget : DayWidget()
