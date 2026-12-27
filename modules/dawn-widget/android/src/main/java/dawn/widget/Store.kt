package dawn.widget

import android.content.Context
import org.json.JSONArray
import org.json.JSONObject

/** Something ticked on a widget. It says how things should be, so doing it twice changes nothing (lib/widgetTicks.ts). */
internal class Tick(val n: Long, val kind: String, val id: String, val day: String, val at: Long, val on: Boolean, val count: Int) {
  constructor(o: JSONObject) : this(o.getLong("n"), o.getString("kind"), o.getString("id"), o.getString("day"), o.getLong("at"), o.getBoolean("on"), o.getInt("count"))

  fun toJson(): JSONObject = JSONObject().put("n", n).put("kind", kind).put("id", id).put("day", day).put("at", at).put("on", on).put("count", count)
}

/** What outlives the process: the app's data, the ticks it hasn't taken yet, and the tap that opened it. */
internal class Store(context: Context) {
  private val prefs = context.getSharedPreferences("dawn-widget", Context.MODE_PRIVATE)

  /** In one text, from an app older than `merge`: what is left after an update until the app is opened. */
  val data: String get() = prefs.getString(DATA, null) ?: "{}"
  /** One of the parts of lib/dayWidget.ts. Null while there is only `data`. */
  fun part(name: String): String? = prefs.getString(PART + name, null)
  val waiting: String get() = prefs.getString(TICKS, null) ?: "[]"

  fun ticks(): List<Tick> = runCatching { JSONArray(waiting).let { all -> List(all.length()) { Tick(all.getJSONObject(it)) } } }.getOrDefault(emptyList())

  // Everything is written at once: Android may end the process right after.

  /** What comes already holds every tick up to `seen`. Both change together, or one would show twice or not at all. */
  fun merge(parts: Map<String, String>, from: String, to: String, seen: Long): Boolean = synchronized(lock) {
    if (from.isNotEmpty() && from != prefs.getString(VERSION, null)) return@synchronized false
    val edit = prefs.edit().remove(DATA).putString(VERSION, to).putString(TICKS, json(ticks().filter { it.n > seen }))
    for ((name, text) in parts) edit.putString(PART + name, text)
    edit.commit()
    true
  }

  fun save(data: String, seen: Long) = synchronized(lock) {
    val edit = prefs.edit().putString(DATA, data).remove(VERSION).putString(TICKS, json(ticks().filter { it.n > seen }))
    prefs.all.keys.filter { it.startsWith(PART) }.forEach(edit::remove)
    edit.commit()
  }

  fun add(kind: String, id: String, day: String, on: Boolean, count: Int) = synchronized(lock) {
    val n = prefs.getLong(LAST, 0) + 1
    prefs.edit().putLong(LAST, n).putString(TICKS, json(ticks() + Tick(n, kind, id, day, System.currentTimeMillis(), on, count))).commit()
  }

  fun leaveTap(target: String, item: String?) {
    prefs.edit().putString(TAP, JSONObject().put("target", target).put("item", item ?: JSONObject.NULL).put("at", System.currentTimeMillis()).toString()).commit()
  }
  fun takeTap(): String? = prefs.getString(TAP, null)?.also { prefs.edit().remove(TAP).commit() }

  private fun json(ticks: List<Tick>) = JSONArray(ticks.map { it.toJson() }).toString()

  private companion object {
    const val DATA = "data"
    const val PART = "part:"
    /** What the parts are, by the name the app gave them. */
    const val VERSION = "version"
    const val TICKS = "ticks"
    const val LAST = "last"
    const val TAP = "tap"
    /** The app writes from its own thread, a tap from the main one. */
    val lock = Any()
  }
}
