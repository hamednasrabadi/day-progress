package dawn.widget

import android.app.PendingIntent
import android.appwidget.AppWidgetManager
import android.appwidget.AppWidgetProvider
import android.content.Context
import android.content.Intent
import android.os.Bundle
import android.widget.RemoteViews
import kotlin.math.min

/** Any widget of the app: whatever happens to one, all are drawn again. */
abstract class DawnWidget : AppWidgetProvider() {
  override fun onReceive(context: Context, intent: Intent) {
    when (intent.action) {
      Widgets.NEW_DAY, Intent.ACTION_TIME_CHANGED, Intent.ACTION_TIMEZONE_CHANGED -> Widgets.drawAll(context)
      else -> super.onReceive(context, intent)
    }
  }

  // Also after a restart and after an update of the app.
  override fun onUpdate(context: Context, manager: AppWidgetManager, ids: IntArray) = Widgets.drawAll(context)
  override fun onAppWidgetOptionsChanged(context: Context, manager: AppWidgetManager, id: Int, options: Bundle) = Widgets.drawAll(context)
  override fun onDisabled(context: Context) = Widgets.drawAll(context)
}

/** The first open intent of today's plan: tick it and the next one comes. */
class PlanWidget : DawnWidget()
class SmallPlanWidget : DawnWidget()

/** What stands in Today, to be ticked. */
class TasksWidget : DawnWidget()

/** The habits due today, each a circle to tap. */
class HabitsWidget : DawnWidget()

/** Today's done and total in a ring. Tapping it opens the app. It also hears of midnight and of a changed clock for all of them. */
open class DayWidget : DawnWidget() {
  companion object {
    /** Narrower than this, in dp, it is drawn for one cell. */
    private const val SMALL = 100
    /** The largest picture, in pixels: Android limits what a widget may hold. */
    private const val LARGEST = 720

    internal fun draw(context: Context, manager: AppWidgetManager, id: Int, day: Day) {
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
        views.setOnClickPendingIntent(android.R.id.background, PendingIntent.getActivity(context, 0, it, PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE))
      }
      manager.updateAppWidget(id, views)
    }
  }
}

class SmallDayWidget : DayWidget()
