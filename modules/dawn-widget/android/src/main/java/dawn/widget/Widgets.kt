package dawn.widget

import android.app.AlarmManager
import android.app.PendingIntent
import android.appwidget.AppWidgetManager
import android.content.ComponentName
import android.content.Context
import android.content.Intent
import android.net.Uri
import android.os.Build
import android.os.Bundle
import android.os.Handler
import android.os.Looper
import android.util.SizeF
import android.widget.RemoteViews
import java.util.Calendar
import kotlin.math.min
import kotlin.math.sqrt

/** All widgets on the home screen: drawing them, again at midnight, and what a tap does. */
internal object Widgets {
  const val NEW_DAY = "dawn.widget.NEW_DAY"
  private const val UPDATE = PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE

  private val rings = listOf(DayWidget::class.java, SmallDayWidget::class.java)
  private val boards: Map<Class<*>, (Board) -> Unit> = mapOf(
    PlanWidget::class.java to Board::plan, SmallPlanWidget::class.java to Board::plan,
    TasksWidget::class.java to Board::tasks, HabitsWidget::class.java to Board::habits,
  )
  private val opens = mapOf<Class<*>, String>(TasksWidget::class.java to TASKS)
  private val main = Handler(Looper.getMainLooper())

  /** One at a time, each with the newest state: the app draws from its own thread, a tap from the main one. */
  @Synchronized fun drawAll(context: Context) {
    // Null on the few devices without widgets.
    val manager: AppWidgetManager = AppWidgetManager.getInstance(context) ?: return
    val day = Day.now(context)
    val ids = { widget: Class<*> -> manager.getAppWidgetIds(ComponentName(context, widget)).toList() }
    val ringIds = rings.flatMap(ids)
    ringIds.forEach { DayWidget.draw(context, manager, it, day) }
    val boardIds = boards.flatMap { (widget, draw) -> ids(widget).onEach { drawBoard(context, manager, it, day, opens[widget] ?: HABITS, draw) } }
    waitForMidnight(context, ringIds.isNotEmpty() || boardIds.isNotEmpty())
  }

  /** Ticks what was tapped, shows it at once and leaves the rest to the app. */
  fun change(context: Context, kind: String, id: String, drawnOn: String) {
    val day = Day.now(context)
    val store = Store(context)
    // Drawn yesterday and not redrawn yet: what was tapped is not what is due now.
    val isKnown = drawnOn == Day.today() && when (kind) {
      Day.TASK -> day.tasks.find { it.id == id }?.takeUnless { it.stays }?.also {
        Held.hold(kind, id, Held.sink(kind, day.tasks, { t -> t.id }, { t -> t.done }).map { t -> t.id })
        store.add(kind, id, drawnOn, !it.done, 0)
      } != null
      Day.PLAN -> day.plan.find { it.id == id }?.also {
        Held.hold(kind, id, day.plan.map { i -> i.id })
        store.add(kind, id, drawnOn, !it.done, 0)
      } != null
      Day.LATER -> day.plan.find { it.id == id && !it.done }?.also { store.add(kind, id, drawnOn, true, 0) } != null
      // The same as a tap on its circle in the app: once more, or all of it taken back.
      Day.HABIT -> day.habits.find { it.id == id }?.also {
        Held.hold(kind, id, Held.sink(kind, day.habits, { h -> h.id }, { h -> h.closed }).map { h -> h.id })
        store.add(kind, id, drawnOn, !it.done, if (it.done) 0 else it.count + 1)
      } != null
      else -> false
    }
    drawAll(context)
    if (!isKnown) return
    TickJob.start(context)
    val app = context.applicationContext
    main.removeCallbacksAndMessages(null)
    main.postDelayed({ drawAll(app) }, Held.FOR + 50)
  }

  private fun drawBoard(context: Context, manager: AppWidgetManager, id: Int, day: Day, target: String, draw: (Board) -> Unit) {
    val density = context.resources.displayMetrics.density
    val sizes = sizesOf(context, manager, id)
    // Android limits what the pictures of a widget may hold together to a screen and a half.
    val screen = context.resources.displayMetrics.run { widthPixels.toFloat() * heightPixels }
    val all = sizes.sumOf { (it.first * it.second * density * density).toDouble() }.toFloat()
    val scale = density * min(1f, sqrt(screen / all))
    val views = sizes.map { (wide, high) -> board(context, day, wide, high, scale, target, draw) }
    manager.updateAppWidget(id, when {
      Build.VERSION.SDK_INT >= 31 -> RemoteViews(sizes.mapIndexed { i, (wide, high) -> SizeF(wide, high) to views[i] }.toMap())
      views.size == 2 -> RemoteViews(views[1], views[0])
      else -> views[0]
    })
  }

  /** Every size the launcher may show it at, in dp: upright first, then on its side. */
  private fun sizesOf(context: Context, manager: AppWidgetManager, id: Int): List<Pair<Float, Float>> {
    val options: Bundle = manager.getAppWidgetOptions(id)
    if (Build.VERSION.SDK_INT >= 31) {
      @Suppress("DEPRECATION")
      val told = options.getParcelableArrayList<SizeF>(AppWidgetManager.OPTION_APPWIDGET_SIZES).orEmpty().filter { it.width > 0 && it.height > 0 }.distinct()
      if (told.isNotEmpty()) return told.map { it.width to it.height }
    }
    val size = { wide: String, high: String -> options.getInt(wide).toFloat() to options.getInt(high).toFloat() }
    val told = listOf(
      size(AppWidgetManager.OPTION_APPWIDGET_MIN_WIDTH, AppWidgetManager.OPTION_APPWIDGET_MAX_HEIGHT),
      size(AppWidgetManager.OPTION_APPWIDGET_MAX_WIDTH, AppWidgetManager.OPTION_APPWIDGET_MIN_HEIGHT),
    ).filter { it.first > 0 && it.second > 0 }.distinct()
    if (told.isNotEmpty()) return told
    // Some launchers tell nothing.
    val info = manager.getAppWidgetInfo(id)
    val density = context.resources.displayMetrics.density
    return listOf((info?.minWidth?.div(density) ?: 250f).coerceAtLeast(40f) to (info?.minHeight?.div(density) ?: 110f).coerceAtLeast(40f))
  }

  private fun board(context: Context, day: Day, wide: Float, high: Float, scale: Float, target: String, draw: (Board) -> Unit): RemoteViews {
    val pen = Pen(context, day, wide, high, scale)
    val board = Board(context, day, pen).also(draw)
    val views = RemoteViews(context.packageName, R.layout.dawn_board)
    views.setInt(R.id.dawn_board_ground, "setColorFilter", day.ground)
    views.setInt(R.id.dawn_board_edge, "setColorFilter", day.track)
    views.setImageViewBitmap(R.id.dawn_board_picture, pen.picture)
    views.setOnClickPendingIntent(android.R.id.background, intentOf(context, Tap.Open(target)))
    // A launcher may draw over the views it already has.
    views.removeAllViews(R.id.dawn_board_spots)
    val density = context.resources.displayMetrics.density
    for (spot in board.spots) {
      val view = RemoteViews(context.packageName, R.layout.dawn_board_spot)
      val left = if (day.isRtl) wide - spot.start - spot.width else spot.start
      val px = { dp: Float -> (dp * density).toInt().coerceAtLeast(0) }
      view.setViewPadding(R.id.dawn_board_spot_place, px(left), px(spot.top), px(wide - left - spot.width), px(high - spot.top - spot.height))
      view.setContentDescription(R.id.dawn_board_spot, spot.spoken)
      view.setOnClickPendingIntent(R.id.dawn_board_spot, intentOf(context, spot.tap))
      views.addView(R.id.dawn_board_spots, view)
    }
    return views
  }

  /** Android tells two of these apart by their address, not by what they carry. */
  private fun intentOf(context: Context, tap: Tap): PendingIntent = when (tap) {
    is Tap.Change -> {
      val address = Uri.Builder().scheme("dawn-widget").authority(tap.kind).appendPath(Day.today()).appendPath(tap.id).build()
      PendingIntent.getBroadcast(context, 0, Intent(context, TickReceiver::class.java).setData(address).addFlags(Intent.FLAG_RECEIVER_FOREGROUND), UPDATE)
    }
    is Tap.Open -> {
      val address = Uri.Builder().scheme("dawn-widget").authority("open").appendPath(tap.target).apply { tap.item?.let(::appendPath) }.build()
      PendingIntent.getActivity(context, 0, Intent(context, OpenActivity::class.java).setData(address), UPDATE)
    }
  }

  /** The next day starts its own lists. It doesn't wake the phone: it is early enough when someone looks. */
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
