package dawn.alarm

import android.app.AlarmManager
import android.app.PendingIntent
import android.content.Context
import android.content.Intent
import org.json.JSONArray
import org.json.JSONObject

internal enum class State { SET, SNOOZED, RINGING }

internal data class Alarm(
  val id: String,
  /** The moment it was planned for. The app knows it by this and the id. */
  val at: Long,
  /** When it sounds next: `at`, or later after a snooze. */
  val ringAt: Long,
  val title: String,
  val body: String,
  val color: String,
  val state: State = State.SET,
) {
  /** Has gone off, or is about to: the app no longer plans it, so only the app may take it away. */
  fun isPending(now: Long) = state != State.SET || ringAt <= now

  fun toJson(): JSONObject = JSONObject()
    .put("id", id).put("at", at).put("ringAt", ringAt).put("title", title).put("body", body).put("color", color).put("state", state.name)

  companion object {
    fun from(o: JSONObject) = Alarm(
      o.getString("id"), o.getLong("at"), o.optLong("ringAt", o.getLong("at")), o.optString("title"), o.optString("body"), o.optString("color"),
      runCatching { State.valueOf(o.optString("state")) }.getOrDefault(State.SET),
    )

    fun listFrom(json: String?): List<Alarm> = runCatching { JSONArray(json ?: "[]").let { a -> List(a.length()) { from(a.getJSONObject(it)) } } }.getOrDefault(emptyList())
  }
}

/**
 * The alarms, on the phone's own storage so they ring without the app's JavaScript. Android
 * is only ever asked for the next one; when it goes off, or anything changes, the one after
 * it is set. Everything here may run on any thread.
 */
internal class Alarms(context: Context) {
  private val app = context.applicationContext
  private val prefs = app.getSharedPreferences("dawn-alarms", Context.MODE_PRIVATE)

  val look get() = Look(prefs.getString(LOOK, null))
  /** The alarm whose line was tapped last, until the app takes it. */
  var tapped: String?
    get() = prefs.getString(TAPPED, null)
    set(id) { prefs.edit().putString(TAPPED, id).commit() }

  fun all(): List<Alarm> = Alarm.listFrom(prefs.getString(LIST, null))
  fun ringing() = all().filter { it.state == State.RINGING }

  // Written at once: Android may end the process right after.
  private fun edit(change: (List<Alarm>) -> List<Alarm>) = synchronized(LOCK) {
    prefs.edit().putString(LIST, JSONArray(change(all()).map { it.toJson() }).toString()).commit()
  }

  /** What the app plans from now on. Those that already went off stay, except the ones in `drop`. */
  fun set(planned: List<Alarm>, drop: Set<String>, look: String) {
    prefs.edit().putString(LOOK, look).commit()
    val now = System.currentTimeMillis()
    edit { list ->
      val pending = list.filter { it.isPending(now) && it.id !in drop }
      val taken = pending.map { it.id }.toSet()
      pending + planned.filter { it.id !in taken }
    }
    drop.forEach { Notices.clear(app, it) }
    interrupted()
    arm()
  }

  /** Moves what is due to ringing. True when something rings. */
  fun takeDue(): Boolean {
    val now = System.currentTimeMillis()
    var missed = emptyList<Alarm>()
    edit { list ->
      val due = list.filter { it.state != State.RINGING && it.ringAt <= now }.toSet()
      // The phone was off, or the app was stopped: hours late, a line says more than noise.
      missed = due.filter { now - it.ringAt > TOO_LATE }
      list - due + (due - missed.toSet()).map { it.copy(state = State.RINGING) }
    }
    missed.forEach { Notices.missed(app, it) }
    return ringing().isNotEmpty()
  }

  fun dismiss() = edit { list -> list.filter { it.state != State.RINGING } }

  fun snooze(minutes: Int) {
    val until = System.currentTimeMillis() + minutes * 60_000L
    edit { list -> list.map { if (it.state == State.RINGING) it.copy(state = State.SNOOZED, ringAt = until) else it } }
    all().filter { it.state == State.SNOOZED && it.ringAt == until }.forEach { Notices.snoozed(app, it) }
    arm()
  }

  /** Takes back a snooze. */
  fun drop(id: String) {
    edit { list -> list.filter { it.id != id } }
    Notices.clear(app, id)
    arm()
  }

  /** Marked as ringing with nothing sounding: the phone or the app went off in the middle. Due again. */
  fun interrupted() {
    if (!AlarmService.active) edit { list -> list.map { if (it.state == State.RINGING) it.copy(state = State.SNOOZED) else it } }
  }

  /** Asks Android for the next one. A moment already past goes off right away. */
  fun arm() {
    val manager = app.getSystemService(Context.ALARM_SERVICE) as AlarmManager
    val ring = PendingIntent.getBroadcast(app, 0, Intent(app, AlarmReceiver::class.java).setAction(AlarmReceiver.RING), PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE)
    val next = all().filter { it.state != State.RINGING }.minOfOrNull { it.ringAt }
    if (next == null) { manager.cancel(ring); return }
    try {
      manager.setAlarmClock(AlarmManager.AlarmClockInfo(next, Notices.openApp(app, null)), ring)
    } catch (e: SecurityException) {
      // "Alarms & reminders" was just switched off. The app turns these into notifications when it next opens.
      manager.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, next, ring)
    }
  }

  companion object {
    private const val LIST = "alarms"
    private const val LOOK = "look"
    private const val TAPPED = "tapped"
    const val TOO_LATE = 10 * 60_000L
    private val LOCK = Any()
  }
}

/** The app's words, digits and colours, as it last sent them (lib/alarms.ts). */
internal class Look(json: String?) {
  private val o = runCatching { JSONObject(json ?: "{}") }.getOrDefault(JSONObject())

  fun text(key: String, fallback: String): String = o.optString(key).ifEmpty { fallback }
  fun color(key: String, fallback: String): Int = colorOf(o.optString(key), colorOf(fallback, 0))
  val rtl get() = o.optBoolean("rtl")
  /** Minutes and the words for them. */
  val snoozes: List<Pair<Int, String>> get() = o.optJSONArray("snoozes")
    ?.let { a -> List(a.length()) { a.getJSONObject(it).let { s -> s.getInt("minutes") to s.getString("label") } } }
    ?: listOf(5 to "Snooze 5 min", 10 to "Snooze 10 min")

  fun digits(text: String): String {
    val digits = o.optString("digits")
    return if (digits.length == 10) text.map { if (it in '0'..'9') digits[it - '0'] else it }.joinToString("") else text
  }
  fun clock(at: Long): String = digits(java.text.SimpleDateFormat("HH:mm", java.util.Locale.ROOT).format(java.util.Date(at)))
}

internal fun colorOf(hex: String?, fallback: Int): Int = runCatching { android.graphics.Color.parseColor(hex) }.getOrDefault(fallback)
