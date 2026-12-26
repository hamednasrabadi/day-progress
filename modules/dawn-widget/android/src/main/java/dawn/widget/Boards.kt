package dawn.widget

import android.content.Context
import kotlin.math.max
import kotlin.math.min

/** A place on a widget that can be tapped, in dp from where reading starts. */
internal class Spot(val start: Float, val top: Float, val width: Float, val height: Float, val spoken: String, val tap: Tap)

internal sealed interface Tap {
  /** Ticks or un-ticks it, or moves an intent to tomorrow, without opening the app. */
  class Change(val kind: String, val id: String) : Tap
  /** Opens a tab, on one of its items if there is one. */
  class Open(val target: String, val item: String? = null) : Tap
}

internal const val HABITS = "/habits"
internal const val TASKS = "/todo"
/** The app knows it as NEW_TASK (lib/tappedItem.ts). */
private const val NEW = "new"

/** Draws one widget for its size and says where it can be tapped. All numbers are dp. */
internal class Board(private val context: Context, private val day: Day, private val pen: Pen) {
  val spots = ArrayList<Spot>()
  private val w = pen.width
  private val h = pen.height
  private val edge = if (w < 200) 14f else 18f

  private fun spoken(name: String?, done: Boolean) = listOfNotNull(name, day.word("done").takeIf { done }).joinToString(", ")

  /** Never opened, or left for two weeks. True when there is nothing else to draw. */
  private fun isUnknown(): Boolean {
    if (day.isKnown) return false
    quiet(day.word("open").ifEmpty { context.getString(R.string.dawn_widget_open) })
    return true
  }

  private fun quiet(words: String, top: Float = 0f) {
    pen.text(words, edge, w - 2 * edge, pen.paint(14f, 600, day.sub), y = top + (h - top) / 2, lines = 2, align = Pen.Align.CENTER)
  }

  /** The title with its count behind it, if there is room for all of it. */
  private fun header(title: String, done: Int, total: Int, y: Float, room: Float) {
    val wide = pen.text(title, edge, room, pen.paint(16f, 800, day.text), y = y)
    if (total > 0) count(day.count(done, total), edge + wide + 8, room - wide - 8, y + 1)
  }

  private fun count(words: String, start: Float, room: Float, y: Float) {
    val paint = pen.paint(12.5f, 600, day.sub)
    if (paint.measureText(words) <= room) pen.text(words, start, room, paint, y = y)
  }

  // ─── Tasks ───

  fun tasks() {
    if (isUnknown()) return
    val middle = 29f
    val rowsFrom = 51f
    header(day.word("tasks"), day.tasks.count { it.done }, day.tasks.size, middle, w - 2 * edge - 40)
    pen.disc(w - edge - 14, middle, 14f, day.track)
    pen.icon(Icon.PLUS, w - edge - 14, middle, 17f, day.text)
    spots += Spot(w - edge - 40, 0f, edge + 40, rowsFrom, day.word("add"), Tap.Open(TASKS, NEW))
    if (day.tasks.isEmpty()) { quiet(day.word("noTasks"), rowsFrom - 20); return }

    val room = h - rowsFrom - 8
    val fit = max(1, (room / 34).toInt())
    val high = (room / fit).coerceIn(30f, 42f)
    val rows = Held.sink(Day.TASK, day.tasks, { it.id }, { it.done }).take(fit)
    rows.forEachIndexed { i, task ->
      val top = rowsFrom + i * high
      row(task, top, high)
      if (i < rows.lastIndex) pen.hairline(edge + 33, w - edge, top + high, day.track)
    }
  }

  private fun row(task: Line, top: Float, high: Float) {
    val y = top + high / 2
    val ring = edge + 10
    val color = if (task.done) faded(task.color, 0.65f) else task.color
    if (task.done) pen.checkedRing(ring, y, 23f, color) else {
      pen.level(ring, y, 9.4f, task.level, color)
      pen.circle(ring, y, 9.6f, color, 1.9f)
    }
    val from = edge + 33
    var room = w - edge - from
    // Where it is narrow, the name needs the room more than a quiet note does.
    if (task.note.isNotEmpty() && w >= (if (task.isUrgent) 200 else 260)) {
      val paint = pen.paint(12f, 700, if (task.isUrgent) day.danger else day.sub)
      room -= pen.text(task.note, w - edge - 90, 90f, paint, y = y, align = Pen.Align.END) + 10
    }
    if (task.name == null) pen.hiddenName(task.id, from, room, y, day.track)
    else pen.text(task.name, from, room, pen.paint(14.5f, 600, if (task.done) faded(day.text, 0.5f) else day.text, task.done), y = y)
    spots += Spot(from, top, w - from, high, task.name ?: day.word("tasks"), Tap.Open(TASKS, task.id))
    spots += Spot(0f, top, from, high, spoken(task.name ?: day.word("tasks"), task.done), Tap.Change(Day.TASK, task.id))
  }

  // ─── Habits ───

  fun habits() {
    if (isUnknown()) return
    val all = day.habits
    val from = if (h >= 142) 48f else 10f
    if (from > 10) header(day.word("habits"), all.count { it.closed }, all.size, 29f, w - 2 * edge)
    if (all.isEmpty()) { quiet(day.word("noHabits"), from - 20); return }

    val side = 8f
    val room = h - from - 10
    val fit = { wide: Int -> max(1, ((w - 2 * side) / wide).toInt()) }
    val down = max(1, (room / 96).toInt())
    // A few share one row, spread out or a little closer. More get columns wide enough for their names.
    val across = if (all.size <= fit(68)) all.size else fit(78)
    // More than fit: what is still open comes first.
    val shown = (if (all.size <= across * down) all else Held.sink(Day.HABIT, all, { it.id }, { it.closed })).take(across * down)
    val rows = (shown.size + across - 1) / across
    val wide = (w - 2 * side) / across
    val high = min(room / rows, 124f)
    val top = from + (room - high * rows) / 2
    shown.forEachIndexed { i, habit -> cell(habit, side + (i % across) * wide, top + (i / across) * high, wide, high) }
  }

  private fun cell(habit: Habit, start: Float, top: Float, wide: Float, high: Float) {
    val words = high >= 72
    // The circle takes what the two lines under it leave.
    val radius = min(min(high - (if (words) 42 else 8), wide - 14), 62f) / 2
    val middle = start + wide / 2
    val block = 2 * radius + if (words) 41f else 0f
    val y = top + (high - block) / 2 + radius
    val thick = 4f
    val icon = radius * 0.8f
    when {
      habit.pause != 0 -> {
        val color = if (habit.pause == 2) day.danger else day.rest
        pen.circle(middle, y, radius - thick / 2, faded(color, 0.3f), thick)
        pen.icon(if (habit.pause == 2) Icon.CROSS else Icon.COFFEE, middle, y, icon, color)
      }
      habit.done -> {
        pen.disc(middle, y, radius, habit.color)
        pen.check(middle, y, radius * 1.05f, day.page)
      }
      else -> {
        pen.circle(middle, y, radius - thick / 2, faded(habit.color, 0.2f), thick)
        pen.arc(middle, y, radius - thick / 2, habit.share, habit.color, thick)
        pen.icon(habit.icon, middle, y, icon, habit.color)
      }
    }
    if (words) {
      val name = y + radius + 14
      if (habit.name == null) pen.hiddenName(habit.id, start + 8, wide - 16, name, day.track, isCentered = true)
      else pen.text(habit.name, start + 3, wide - 6, pen.paint(12.5f, 700, if (habit.closed) day.sub else day.text), y = name, align = Pen.Align.CENTER)
      if (habit.streak > 0) streak(habit.streak, middle, name + 18)
    }
    spots += Spot(start, top, wide, high, spoken(habit.name ?: day.word("habits"), habit.done), Tap.Change(Day.HABIT, habit.id))
  }

  /** The number and its unit side by side, centered together. */
  private fun streak(days: Int, middle: Float, y: Float) {
    val number = pen.paint(14f, 800, ORANGE)
    val unit = pen.paint(11.5f, 600, day.sub)
    val words = day.word(if (days == 1) "day" else "days")
    val wide = number.measureText(day.digits(days))
    val from = middle - (wide + 4 + unit.measureText(words)) / 2
    pen.text(day.digits(days), from, wide + 2, number, y = y)
    pen.text(words, from + wide + 4, 60f, unit, y = y + 0.5f)
  }

  // ─── Plan of the day ───

  fun plan() {
    if (isUnknown()) return
    val all = day.plan
    val held = Held.last(Day.PLAN)
    val now = all.firstOrNull { it.id == held } ?: all.firstOrNull { !it.done }
    val title = if (all.isEmpty()) day.word("noPlan") else now?.let { it.name ?: "" } ?: day.word("planDone")
    val count = if (all.isEmpty()) "" else day.count(all.count { it.done }, all.size)
    val done = now?.done ?: all.isNotEmpty()
    if (h >= (if (w < 220) 128 else 176)) square(now, title, count, done, all.isEmpty()) else wide(now, title, count, done, all.isEmpty())
  }

  private fun wide(now: Line?, title: String, count: String, done: Boolean, isEmpty: Boolean) {
    val y = h / 2
    val from = if (isEmpty) edge + 2 else edge + 42
    if (!isEmpty) box(edge + 2, y, done)
    val canMove = now != null && !done && w >= 220
    val room = w - from - (if (canMove) 52f else edge)
    val label = h >= 58
    val lift = if (label) 12f else 0f
    if (label) {
      val wide = pen.text(day.word("plan"), from, room, pen.paint(12.5f, 600, day.sub), y = y - lift - 1)
      count(count, from + wide + 8, room - wide - 8, y - lift - 1)
    }
    name(now, title, done, isEmpty, from, room, y + lift, 1)
    if (canMove) arrow(now!!, w - 28, y)
    if (now != null) spots += Spot(0f, 0f, from, h, spoken(now.name ?: day.word("plan"), done), Tap.Change(Day.PLAN, now.id))
  }

  private fun square(now: Line?, title: String, count: String, done: Boolean, isEmpty: Boolean) {
    pen.text(count, w - edge - 70, 70f, pen.paint(12.5f, 600, day.sub), y = 26f, align = Pen.Align.END)
    pen.text(day.word("plan"), edge, w - 2 * edge - 56, pen.paint(12.5f, 600, day.sub), y = 26f)
    val low = h - edge - 14
    val lines = ((low - 20 - 40) / 25).toInt().coerceIn(1, 5)
    if (now != null && now.name == null) pen.hiddenName(now.id, edge, w - 2 * edge, 54f, day.track)
    else pen.text(title, edge, w - 2 * edge, titlePaint(now, done, isEmpty), top = 40f, lines = lines)
    if (isEmpty) return
    box(edge, low, done)
    if (now != null && !done) arrow(now, w - edge - 10, low)
    if (now != null) spots += Spot(0f, low - 28, edge + 48, h - low + 28, spoken(now.name ?: day.word("plan"), done), Tap.Change(Day.PLAN, now.id))
  }

  private fun titlePaint(now: Line?, done: Boolean, isEmpty: Boolean) =
    pen.paint(17f, if (isEmpty) 600 else 800, if (isEmpty) day.sub else if (now != null && done) faded(day.text, 0.5f) else day.text, isStruck = now != null && done)

  private fun name(now: Line?, title: String, done: Boolean, isEmpty: Boolean, from: Float, room: Float, y: Float, lines: Int) {
    if (now != null && now.name == null) pen.hiddenName(now.id, from, room, y, day.track)
    else pen.text(title, from, room, titlePaint(now, done, isEmpty), y = y, lines = lines)
  }

  private fun box(start: Float, y: Float, done: Boolean) {
    if (!done) { pen.box(start, y, 26f, 7f, day.sub, 2f); return }
    pen.box(start, y, 26f, 7f, day.text, null)
    pen.check(start + 13, y, 17f, day.page)
  }

  private fun arrow(now: Line, middle: Float, y: Float) {
    pen.icon(if (day.isRtl) Icon.LEFT else Icon.RIGHT, middle, y, 20f, day.sub)
    spots += Spot(middle - 24, max(0f, y - 28), w - middle + 24, 56f, day.word("later"), Tap.Change(Day.LATER, now.id))
  }

  private companion object {
    /** The app's own colour for a streak (app/(tabs)/habits.tsx). */
    const val ORANGE = 0xFFFF8C00.toInt()
  }
}
