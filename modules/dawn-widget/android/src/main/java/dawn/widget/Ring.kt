package dawn.widget

import android.content.Context
import android.graphics.Bitmap
import android.graphics.Canvas
import android.graphics.Paint
import android.graphics.Rect
import android.graphics.Typeface
import android.os.Build
import androidx.core.content.res.ResourcesCompat

/**
 * The card with the ring and the count in it, as a picture: a widget's own views can neither draw an arc
 * nor use the app's font. Everything is a share of `side`, so it is right at any size.
 */
internal object Ring {
  fun draw(context: Context, day: Day, side: Int, small: Boolean): Bitmap {
    val picture = Bitmap.createBitmap(side, side, Bitmap.Config.ARGB_8888)
    val canvas = Canvas(picture)
    val middle = side / 2f
    // At one cell it is a disc, like the icons beside it; larger, a square card. Never stretched
    // to the cells: on many launchers those are far taller than wide.
    val corner = if (small) middle else corner(context)
    canvas.drawRoundRect(0f, 0f, side.toFloat(), side.toFloat(), corner, corner, Paint(Paint.ANTI_ALIAS_FLAG).apply { color = day.ground })

    val width = side * (if (small) 0.075f else 0.06f)
    val edge = side * (if (small) 0.075f else 0.12f) + width / 2
    val line = Paint(Paint.ANTI_ALIAS_FLAG).apply { style = Paint.Style.STROKE; strokeWidth = width; strokeCap = Paint.Cap.ROUND }
    canvas.drawCircle(middle, middle, middle - edge, line.apply { color = day.track })
    if (day.share > 0f) canvas.drawArc(edge, edge, side - edge, side - edge, -90f, 360f * day.share, false, line.apply { color = day.arc })

    val room = (side - 2 * edge - width) * 0.8f
    val number = text(context, day, 800, side * (if (small) 0.34f else 0.27f), day.text)
    val of = text(context, day, 600, side * (if (small) 0.15f else 0.095f), day.sub)
    fit(number, day.number, room)
    fit(of, day.of, room * 0.85f)
    // Both lines together stand in the middle, by their ink: Persian and Latin digits differ in height.
    val top = ink(number, day.number)
    val bottom = ink(of, day.of)
    val gap = if (day.of.isEmpty()) 0f else side * 0.045f
    val start = middle - (top.height() + gap + bottom.height()) / 2
    canvas.drawText(day.number, middle, start - top.top, number)
    canvas.drawText(day.of, middle, start + top.height() + gap - bottom.top, of)
    return picture
  }

  /** The corner this phone gives every widget. */
  private fun corner(context: Context) =
    if (Build.VERSION.SDK_INT >= 31) context.resources.getDimension(android.R.dimen.system_app_widget_background_radius)
    else 24 * context.resources.displayMetrics.density

  private fun ink(paint: Paint, words: String) = Rect().also { paint.getTextBounds(words, 0, words.length, it) }
  private fun fit(paint: Paint, words: String, room: Float) { paint.measureText(words).let { if (it > room) paint.textSize *= room / it } }

  /** In the app's own font (the expo-font plugin in app.json). */
  private fun text(context: Context, day: Day, weight: Int, size: Float, ink: Int) = Paint(Paint.ANTI_ALIAS_FLAG or Paint.SUBPIXEL_TEXT_FLAG).apply {
    val id = if (day.font.isEmpty()) 0 else context.resources.getIdentifier(day.font, "font", context.packageName)
    val font = (if (id == 0) null else runCatching { ResourcesCompat.getFont(context, id) }.getOrNull()) ?: Typeface.DEFAULT
    typeface = if (Build.VERSION.SDK_INT >= 28) Typeface.create(font, weight, false) else Typeface.create(font, Typeface.BOLD)
    textSize = size
    textAlign = Paint.Align.CENTER
    color = ink
  }
}
