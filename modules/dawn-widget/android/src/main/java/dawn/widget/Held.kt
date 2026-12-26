package dawn.widget

import android.os.SystemClock

/**
 * What was just ticked keeps its place for a moment, struck through: a slip can be taken back
 * with a second tap, and the rows don't move under a finger that ticks several in a row.
 */
internal object Held {
  const val FOR = 2000L
  private class Places(val order: List<String>, val ids: LinkedHashSet<String>, val until: Long)
  private val places = HashMap<String, Places>()

  private fun of(kind: String) = places[kind]?.takeIf { SystemClock.elapsedRealtime() < it.until }

  /** `order`: the ids as they stood before the tick. */
  @Synchronized fun hold(kind: String, id: String, order: List<String>) {
    val now = of(kind)
    val ids = now?.ids ?: LinkedHashSet()
    ids.remove(id)
    ids.add(id)
    places[kind] = Places(now?.order ?: order, ids, SystemClock.elapsedRealtime() + FOR)
  }

  @Synchronized fun last(kind: String): String? = of(kind)?.ids?.lastOrNull()

  /** Closed ones go to the end, except those held. */
  @Synchronized fun <T> sink(kind: String, items: List<T>, id: (T) -> String, isClosed: (T) -> Boolean): List<T> {
    val held = of(kind)
    val placed = if (held == null) items else items.sortedBy { item -> held.order.indexOf(id(item)).let { if (it < 0) Int.MAX_VALUE else it } }
    val (last, first) = placed.partition { isClosed(it) && held?.ids?.contains(id(it)) != true }
    return first + last
  }
}
