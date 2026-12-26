package dawn.widget

import android.content.Context
import android.graphics.Color
import org.json.JSONObject
import java.text.SimpleDateFormat
import java.util.Date
import java.util.Locale

/** What the app last sent (lib/dayWidget.ts), read for the day it is now. */
internal class Day private constructor(private val o: JSONObject) {
  private val counts = o.optJSONObject("days")?.optJSONArray(SimpleDateFormat("yyyy-MM-dd", Locale.ROOT).format(Date()))

  val done = counts?.optInt(0) ?: 0
  val total = counts?.optInt(1) ?: 0
  /** A day the app hasn't told about, or one with nothing in it. */
  val isEmpty get() = total <= 0
  val isFull get() = !isEmpty && done >= total
  val share get() = if (isEmpty) 0f else (done.toFloat() / total).coerceIn(0f, 1f)

  val ground get() = color("ground", "#1C1C20")
  val track get() = color("track", "#2C2C30")
  val arc get() = if (isFull) color("full", "#10B981") else color("arc", "#3B82F6")
  val text get() = color("text", "#F4F4F5")
  val sub get() = color("sub", "#8A8A92")
  val font: String get() = o.optString("font")

  val number get() = if (isEmpty) "–" else digits(done)
  val of get() = if (isEmpty) "" else fill(o.optString("of", "of {total}"))
  val spoken get() = if (isEmpty) "" else fill(o.optString("spoken", "{done} of {total}"))

  private fun fill(words: String) = words.replace("{done}", digits(done)).replace("{total}", digits(total))
  private fun digits(n: Int): String {
    val digits = o.optString("digits")
    return if (digits.length == 10) n.toString().map { digits[it - '0'] }.joinToString("") else n.toString()
  }
  private fun color(key: String, fallback: String) = runCatching { Color.parseColor(o.optString(key)) }.getOrElse { Color.parseColor(fallback) }

  companion object {
    private const val DATA = "data"
    private fun prefs(context: Context) = context.getSharedPreferences("dawn-widget", Context.MODE_PRIVATE)

    // Written at once: Android may end the process right after.
    fun save(context: Context, data: String) { prefs(context).edit().putString(DATA, data).commit() }
    fun now(context: Context) = Day(runCatching { JSONObject(prefs(context).getString(DATA, null) ?: "{}") }.getOrDefault(JSONObject()))
  }
}
