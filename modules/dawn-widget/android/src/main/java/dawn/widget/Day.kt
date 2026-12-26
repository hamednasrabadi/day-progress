package dawn.widget

import android.content.Context
import android.graphics.Color
import org.json.JSONArray
import org.json.JSONObject
import java.text.SimpleDateFormat
import java.util.Date
import java.util.Locale

/** One row of the plan or of the tasks. `name` is null when names stay off the home screen. */
internal class Line(
  val id: String, val name: String?, val color: Int, val done: Boolean,
  val note: String = "", val isUrgent: Boolean = false, val level: Float = 0f,
  /** A repeating task that is done: its next date stands already, so the tick stays. */
  val stays: Boolean = false,
)

internal class Habit(val id: String, val name: String?, val color: Int, val icon: Int, val target: Int, val count: Int, val pause: Int, val streak: Int) {
  val done get() = count >= target
  /** Done, resting or skipped, like the counts in the app. */
  val closed get() = done || pause != 0
  val share get() = (count.toFloat() / target).coerceIn(0f, 1f)
}

/** What the app last sent (lib/dayWidget.ts), read for the day it is now, with the ticks it hasn't seen yet laid over it. */
internal class Day private constructor(private val o: JSONObject, ticks: List<Tick>) {
  private val lists = o.optJSONObject("days")?.optJSONObject(today())
  private val ticks = ticks.filter { it.day == today() }

  /** False when the app was never opened, or not for two weeks. */
  val isKnown = lists != null

  val plan: List<Line> = rows("plan").filter { row -> this.ticks.none { it.kind == LATER && it.id == row.getString(0) } }.map { row ->
    val id = row.getString(0)
    Line(id, about("plan", id).text(0), sub, last(PLAN, id)?.on ?: (row.getInt(1) == 1))
  }

  val tasks: List<Line> = rows("tasks").map { row ->
    val id = row.getString(0)
    val about = about("tasks", id)
    val done = last(TASK, id)?.on ?: (row.getInt(1) == 1)
    Line(id, about.text(0), parse(about.text(1), sub), done, row.getString(2), row.getInt(3) == 1, row.getDouble(4).toFloat(), stays = done && row.getInt(5) == 1)
  }

  val habits: List<Habit> = rows("habits").map { row ->
    val id = row.getString(0)
    val about = about("habits", id)
    val target = about.optInt(3, 1).coerceAtLeast(1)
    val tick = last(HABIT, id)
    val count = tick?.count ?: row.getInt(1)
    // The day itself is in the streak once it is done.
    val streak = row.getInt(3) + (if (count >= target) 1 else 0) - (if (row.getInt(1) >= target) 1 else 0)
    Habit(id, about.text(0), parse(about.text(1), sub), about.optInt(2), target, count, if (tick == null) row.getInt(2) else 0, streak)
  }

  val done = habits.count { it.closed } + tasks.count { it.done }
  val total = habits.size + tasks.size
  val isEmpty get() = total == 0
  val isFull get() = !isEmpty && done >= total
  val share get() = if (isEmpty) 0f else done.toFloat() / total

  val ground get() = color("ground", "#1C1C20")
  val page get() = color("page", "#121214")
  val track get() = color("track", "#2C2C30")
  val arc get() = if (isFull) color("full", "#10B981") else color("arc", "#3B82F6")
  val text get() = color("text", "#F4F4F5")
  val sub get() = color("sub", "#8A8A92")
  val danger get() = color("danger", "#F43F5E")
  val rest get() = color("rest", "#F59E0B")
  val font: String get() = o.optString("font")
  val isRtl get() = o.optBoolean("rtl")

  val number get() = if (isEmpty) "–" else digits(done)
  val of get() = if (isEmpty) "" else fill(word("of"), done, total)
  val spoken get() = if (isEmpty) "" else fill(word("spoken"), done, total)

  fun word(key: String): String = o.optJSONObject("words")?.optString(key).orEmpty()
  fun count(done: Int, total: Int) = fill(word("count"), done, total)
  fun digits(n: Int): String {
    val digits = o.optString("digits")
    return if (digits.length == 10) n.toString().map { digits[it - '0'] }.joinToString("") else n.toString()
  }

  private fun fill(words: String, done: Int, total: Int) = words.replace("{done}", digits(done)).replace("{total}", digits(total))
  private fun rows(list: String): List<JSONArray> = lists?.optJSONArray(list)?.let { all -> List(all.length()) { all.getJSONArray(it) } }.orEmpty()
  private fun about(list: String, id: String) = o.optJSONObject(list)?.optJSONArray(id) ?: JSONArray()
  private fun last(kind: String, id: String) = ticks.lastOrNull { it.kind == kind && it.id == id }
  private fun JSONArray.text(i: Int): String? = if (isNull(i)) null else optString(i)
  private fun color(key: String, fallback: String) = parse(o.optString(key), Color.parseColor(fallback))
  private fun parse(color: String?, fallback: Int) = runCatching { Color.parseColor(color) }.getOrDefault(fallback)

  companion object {
    const val PLAN = "plan"
    const val TASK = "task"
    const val HABIT = "habit"
    /** An intent moved to tomorrow. */
    const val LATER = "later"

    fun today(): String = SimpleDateFormat("yyyy-MM-dd", Locale.ROOT).format(Date())
    fun now(context: Context) = Store(context).run { Day(runCatching { JSONObject(data) }.getOrDefault(JSONObject()), ticks()) }
  }
}
