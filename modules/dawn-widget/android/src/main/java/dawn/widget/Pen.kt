package dawn.widget

import android.content.Context
import android.graphics.Bitmap
import android.graphics.Canvas
import android.graphics.Color
import android.graphics.Paint
import android.graphics.Path
import android.graphics.RectF
import android.graphics.Typeface
import android.os.Build
import android.text.Layout
import android.text.StaticLayout
import android.text.TextDirectionHeuristics
import android.text.TextPaint
import android.text.TextUtils
import androidx.core.content.res.ResourcesCompat
import kotlin.math.ceil

/** The app's own fonts. A widget's text views may not use them, which is why widgets are drawn as pictures. */
internal object Fonts {
  private val loaded = HashMap<String, Typeface>()

  /** `name`: from the expo-font plugin in app.json. */
  fun text(context: Context, name: String, weight: Int): Typeface = synchronized(loaded) {
    loaded.getOrPut("$name $weight") {
      val id = if (name.isEmpty()) 0 else context.resources.getIdentifier(name, "font", context.packageName)
      val font = (if (id == 0) null else runCatching { ResourcesCompat.getFont(context, id) }.getOrNull()) ?: Typeface.DEFAULT
      if (Build.VERSION.SDK_INT >= 28) Typeface.create(font, weight, false) else Typeface.create(font, if (weight >= 600) Typeface.BOLD else Typeface.NORMAL)
    }
  }

  /** Feather, the icons of the app. */
  fun icons(context: Context): Typeface = synchronized(loaded) {
    loaded.getOrPut("icons") { runCatching { ResourcesCompat.getFont(context, R.font.dawn_feather) }.getOrNull() ?: Typeface.DEFAULT }
  }
}

/** Glyphs of Feather that don't come from the app's data. */
internal object Icon {
  const val PLUS = 61888
  const val LEFT = 61712
  const val RIGHT = 61714
  const val COFFEE = 61763
  const val CROSS = 61974
}

/** Draws on a picture of `width` by `height` dp. Every x is measured from where reading starts, so it is right in both directions. */
internal class Pen(private val context: Context, private val day: Day, val width: Float, val height: Float, scale: Float) {
  val picture: Bitmap = Bitmap.createBitmap(ceil(width * scale).toInt().coerceAtLeast(1), ceil(height * scale).toInt().coerceAtLeast(1), Bitmap.Config.ARGB_8888)
  private val canvas = Canvas(picture).apply { scale(scale, scale) }
  private val rtl = day.isRtl

  fun x(start: Float) = if (rtl) width - start else start

  private fun fill(color: Int) = Paint(Paint.ANTI_ALIAS_FLAG).apply { this.color = color }
  private fun line(color: Int, thick: Float) = fill(color).apply { style = Paint.Style.STROKE; strokeWidth = thick; strokeCap = Paint.Cap.ROUND; strokeJoin = Paint.Join.ROUND }

  fun disc(start: Float, y: Float, radius: Float, color: Int) = canvas.drawCircle(x(start), y, radius, fill(color))
  fun circle(start: Float, y: Float, radius: Float, color: Int, thick: Float) = canvas.drawCircle(x(start), y, radius, line(color, thick))

  /** From the top, the way a clock goes. */
  fun arc(start: Float, y: Float, radius: Float, share: Float, color: Int, thick: Float) {
    if (share > 0f) canvas.drawArc(around(start, y, radius), -90f, 360f * share, false, line(color, thick))
  }

  /** Filled from below, like the circle of a task with steps. */
  fun level(start: Float, y: Float, radius: Float, share: Float, color: Int) {
    if (share <= 0f) return
    canvas.save()
    canvas.clipRect(x(start) - radius, y + radius - 2 * radius * share, x(start) + radius, y + radius)
    disc(start, y, radius, color)
    canvas.restore()
  }

  fun box(start: Float, y: Float, side: Float, radius: Float, color: Int, thick: Float?) {
    val edge = around(start + side / 2, y, side / 2 - (thick ?: 0f) / 2)
    canvas.drawRoundRect(edge, radius, radius, if (thick == null) fill(color) else line(color, thick))
  }

  fun hairline(start: Float, end: Float, y: Float, color: Int) =
    canvas.drawLine(x(start), y, x(end), y, line(color, 1f).apply { strokeCap = Paint.Cap.BUTT })

  /** Feather's "check" in a square of `size`. A check mark is never mirrored. */
  fun check(start: Float, y: Float, size: Float, color: Int) = stroke(start, y, size, color, floatArrayOf(4f, 12f, 9f, 17f, 20f, 6f))

  /** Feather's "check-circle": the ring stays open where the check leaves it. */
  fun checkedRing(start: Float, y: Float, size: Float, color: Int) {
    canvas.drawArc(around(start, y, size * 10 / 24), -5.3f, 299.4f, false, line(color, size / 12))
    stroke(start, y, size, color, floatArrayOf(9f, 11f, 12f, 14f, 22f, 4f))
  }

  private fun stroke(start: Float, y: Float, size: Float, color: Int, points: FloatArray) {
    val unit = size / 24
    val path = Path()
    for (i in points.indices step 2) {
      val px = x(start) + (points[i] - 12) * unit
      val py = y + (points[i + 1] - 12) * unit
      if (i == 0) path.moveTo(px, py) else path.lineTo(px, py)
    }
    canvas.drawPath(path, line(color, 2 * unit))
  }

  fun icon(glyph: Int, start: Float, y: Float, size: Float, color: Int) {
    if (glyph == 0) return
    val paint = fill(color).apply { typeface = Fonts.icons(context); textSize = size; textAlign = Paint.Align.CENTER }
    canvas.drawText(String(Character.toChars(glyph)), x(start), y - (paint.ascent() + paint.descent()) / 2, paint)
  }

  fun paint(size: Float, weight: Int, color: Int, isStruck: Boolean = false) = TextPaint(Paint.ANTI_ALIAS_FLAG or Paint.SUBPIXEL_TEXT_FLAG or Paint.LINEAR_TEXT_FLAG).apply {
    typeface = Fonts.text(context, day.font, weight)
    textSize = size
    this.color = color
    isStrikeThruText = isStruck
  }

  /** A block of text whose middle is at `y`, or whose top is at `top`. Gives back how wide it became. */
  fun text(words: String, start: Float, room: Float, paint: TextPaint, y: Float? = null, top: Float = 0f, lines: Int = 1, align: Align = Align.START): Float {
    if (words.isEmpty() || room <= 0f) return 0f
    val wide = ceil(room).toInt()
    // A Persian name in the English app still stands at the start of its row, and the other way round.
    val readsRtl = TextDirectionHeuristics.FIRSTSTRONG_LTR.isRtl(words, 0, words.length)
    val layout = StaticLayout.Builder.obtain(words, 0, words.length, paint, wide)
      .setTextDirection(if (readsRtl) TextDirectionHeuristics.RTL else TextDirectionHeuristics.LTR)
      .setAlignment(if (align == Align.CENTER) Layout.Alignment.ALIGN_CENTER else if ((readsRtl == rtl) == (align == Align.START)) Layout.Alignment.ALIGN_NORMAL else Layout.Alignment.ALIGN_OPPOSITE)
      .setIncludePad(false).setMaxLines(lines).setEllipsize(TextUtils.TruncateAt.END).setEllipsizedWidth(wide)
      .build()
    canvas.save()
    canvas.translate(if (rtl) x(start) - wide else x(start), if (y == null) top else y - layout.height / 2f)
    layout.draw(canvas)
    canvas.restore()
    return (0 until layout.lineCount).maxOf { layout.getLineWidth(it) }
  }

  /** In place of a name that stays off the home screen. */
  fun hiddenName(id: String, start: Float, room: Float, y: Float, color: Int, isCentered: Boolean = false) {
    val long = room * (0.45f + (id.hashCode() and 0xF) / 15f * 0.35f)
    val from = if (isCentered) start + (room - long) / 2 else start
    canvas.drawRoundRect(minOf(x(from), x(from + long)), y - 4, maxOf(x(from), x(from + long)), y + 4, 4f, 4f, fill(color))
  }

  private fun around(start: Float, y: Float, radius: Float) = RectF(x(start) - radius, y - radius, x(start) + radius, y + radius)

  enum class Align { START, CENTER, END }
}

internal fun faded(color: Int, share: Float) = Color.argb((Color.alpha(color) * share).toInt(), Color.red(color), Color.green(color), Color.blue(color))
