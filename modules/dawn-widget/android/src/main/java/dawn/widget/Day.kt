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

/** An item on a day. What is known about it (name, colour and so on) starts at `at` in `about`; its state starts at 1 in `state`, where a note may be a place in `texts`. */
internal class Row(val id: String, val name: String?, private val about: JSONArray, private val at: Int, private val state: List<String>, private val texts: JSONArray? = null) {
  fun aboutText(i: Int): String? = if (about.isNull(at + i)) null else about.optString(at + i)
  fun aboutInt(i: Int, fallback: Int = 0) = about.optInt(at + i, fallback)
  /** Zeros at the end are left out. */
  fun int(i: Int) = state.getOrNull(i)?.toIntOrNull() ?: 0
  fun float(i: Int) = state.getOrNull(i)?.toFloatOrNull() ?: 0f
  fun note(i: Int): String = if (texts == null) state.getOrNull(i).orEmpty() else int(i).let { if (it == 0) "" else texts.optString(it - 1) }
}

/** What the app last sent (lib/dayWidget.ts). `rows` are those of a day, null when nothing is known about it. */
internal abstract class Sent {
  abstract val look: JSONObject
  abstract fun rows(kind: String, day: String): List<Row>?

  /** In parts, as lib/widgetParts.ts writes them: each text, item and row once, and which rows a day has. */
  class Parts(private val part: (String) -> String?) : Sent() {
    override val look = read("look")
    override fun rows(kind: String, day: String): List<Row>? {
      val o = read(kind)
      val on = o.optJSONObject("days")?.let { if (it.has(day)) it.getString(day) else null } ?: return null
      if (on.isEmpty()) return emptyList()
      val texts = o.getJSONArray("texts")
      val items = o.getJSONArray("items")
      val rows = o.getJSONArray("rows")
      return on.split(',').map { at ->
        val state = rows.getString(at.toInt()).split(',')
        val item = items.getJSONArray(state[0].toInt())
        Row(item.getString(0), item.getInt(1).let { if (it < 0) null else texts.getString(it) }, item, 1, state, texts)
      }
    }
    private fun read(name: String) = runCatching { JSONObject(part(name) ?: "{}") }.getOrDefault(JSONObject())
  }

  /** In one text, from an app older than the parts. */
  class Whole(data: String) : Sent() {
    override val look = runCatching { JSONObject(data) }.getOrDefault(JSONObject())
    override fun rows(kind: String, day: String): List<Row>? {
      val lists = look.optJSONObject("days")?.optJSONObject(day) ?: return null
      val rows = lists.optJSONArray(kind) ?: return emptyList()
      return List(rows.length()) {
        val state = rows.getJSONArray(it).let { row -> List(row.length()) { i -> row.optString(i) } }
        val about = look.optJSONObject(kind)?.optJSONArray(state[0]) ?: JSONArray()
        Row(state[0], if (about.isNull(0)) null else about.optString(0), about, 0, state)
      }
    }
  }
}

/** What the app last sent, read for the day it is now, with the ticks it hasn't seen yet laid over it. */
internal class Day(sent: Sent, ticks: List<Tick>, today: String = today()) {
  private val o = sent.look
  private val ticks = ticks.filter { it.day == today }
  private val planRows = sent.rows("plan", today)

  /** False when the app was never opened, or not for two weeks. */
  val isKnown = planRows != null

  val plan: List<Line> = planRows.orEmpty().filter { row -> this.ticks.none { it.kind == LATER && it.id == row.id } }.map { row ->
    Line(row.id, row.name, sub, last(PLAN, row.id)?.on ?: (row.int(1) == 1))
  }

  val tasks: List<Line> = sent.rows("tasks", today).orEmpty().map { row ->
    val done = last(TASK, row.id)?.on ?: (row.int(1) == 1)
    Line(row.id, row.name, parse(row.aboutText(1), sub), done, row.note(2), row.int(3) == 1, row.float(4), stays = done && row.int(5) == 1)
  }

  val habits: List<Habit> = sent.rows("habits", today).orEmpty().map { row ->
    val target = row.aboutInt(3, 1).coerceAtLeast(1)
    val tick = last(HABIT, row.id)
    val counted = row.int(1)
    val count = tick?.count ?: counted
    // The day itself is in the streak once it is done.
    val streak = row.int(3) + (if (count >= target) 1 else 0) - (if (counted >= target) 1 else 0)
    Habit(row.id, row.name, parse(row.aboutText(1), sub), row.aboutInt(2), target, count, if (tick == null) row.int(2) else 0, streak)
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
  private fun last(kind: String, id: String) = ticks.lastOrNull { it.kind == kind && it.id == id }
  private fun color(key: String, fallback: String) = parse(o.optString(key), Color.parseColor(fallback))
  private fun parse(color: String?, fallback: Int) = runCatching { Color.parseColor(color) }.getOrDefault(fallback)

  companion object {
    const val PLAN = "plan"
    const val TASK = "task"
    const val HABIT = "habit"
    /** An intent moved to tomorrow. */
    const val LATER = "later"

    fun today(): String = SimpleDateFormat("yyyy-MM-dd", Locale.ROOT).format(Date())
    fun now(context: Context) = Store(context).run { Day(if (part("look") != null) Sent.Parts { part(it) } else Sent.Whole(data), ticks()) }
  }
}
