package dawn.alarm

import android.app.Activity
import android.graphics.Typeface
import android.graphics.drawable.GradientDrawable
import android.graphics.drawable.RippleDrawable
import android.content.res.ColorStateList
import android.media.AudioManager
import android.os.Build
import android.os.Bundle
import android.os.Handler
import android.os.Looper
import android.text.TextUtils
import android.util.TypedValue
import android.view.Gravity
import android.view.View
import android.view.ViewGroup.LayoutParams.MATCH_PARENT
import android.view.ViewGroup.LayoutParams.WRAP_CONTENT
import android.view.WindowManager
import android.widget.LinearLayout
import android.widget.TextView
import androidx.core.content.res.ResourcesCompat
import androidx.core.graphics.ColorUtils
import androidx.core.view.ViewCompat
import androidx.core.view.WindowCompat
import androidx.core.view.WindowInsetsCompat

/**
 * The ringing screen: the time, what it is about, snooze and dismiss. Plain Android views,
 * so it is there the moment the phone rings; the app itself needs seconds to start.
 */
class AlarmActivity : Activity() {
  private val tick = Handler(Looper.getMainLooper())
  private lateinit var look: Look
  private var time: TextView? = null
  private val redraw = { draw() }
  private val text get() = look.color("text", "#F4F4F5")
  private val quiet get() = look.color("sub", "#8A8A92")
  private val ground get() = look.color("bg", "#121214")

  override fun onCreate(savedInstanceState: Bundle?) {
    super.onCreate(savedInstanceState)
    if (Build.VERSION.SDK_INT >= 27) { setShowWhenLocked(true); setTurnScreenOn(true) }
    else @Suppress("DEPRECATION") window.addFlags(WindowManager.LayoutParams.FLAG_SHOW_WHEN_LOCKED or WindowManager.LayoutParams.FLAG_TURN_SCREEN_ON)
    window.addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON)
    // The volume keys turn the alarm up and down, not the music.
    volumeControlStream = AudioManager.STREAM_ALARM
    WindowCompat.setDecorFitsSystemWindows(window, false)
    @Suppress("DEPRECATION") if (Build.VERSION.SDK_INT < 35) { window.statusBarColor = 0; window.navigationBarColor = 0 }
    AlarmService.onChange = redraw
    draw()
  }

  override fun onResume() { super.onResume(); draw(); clock() }
  override fun onPause() { tick.removeCallbacksAndMessages(null); super.onPause() }
  // The screen of the next alarm may be up already.
  override fun onDestroy() { if (AlarmService.onChange === redraw) AlarmService.onChange = null; super.onDestroy() }

  // Going back does not answer it; the two buttons do.
  @Deprecated("Deprecated in Java")
  override fun onBackPressed() {}

  private fun clock() {
    time?.text = look.clock(System.currentTimeMillis())
    tick.removeCallbacksAndMessages(null)
    tick.postDelayed(::clock, 1000 - System.currentTimeMillis() % 1000)
  }

  private fun draw() {
    if (isFinishing) return
    val alarms = Alarms(this)
    val ringing = alarms.ringing()
    if (ringing.isEmpty()) { finishAndRemoveTask(); return }
    look = alarms.look

    val page = column().apply {
      setBackgroundColor(ground)
      layoutDirection = if (look.rtl) View.LAYOUT_DIRECTION_RTL else View.LAYOUT_DIRECTION_LTR
      ViewCompat.setOnApplyWindowInsetsListener(this) { view, insets ->
        val bars = insets.getInsets(WindowInsetsCompat.Type.systemBars() or WindowInsetsCompat.Type.displayCutout())
        view.setPadding(dp(24) + bars.left, bars.top + dp(24), dp(24) + bars.right, bars.bottom + dp(24))
        insets
      }
    }
    val words = column().apply { gravity = Gravity.CENTER }
    time = label(look.clock(System.currentTimeMillis()), 76f, 300, text, 1).also { words.addView(it) }
    for (alarm in ringing.take(MOST)) {
      // The colour the habit or task has in the app.
      words.addView(View(this).apply { background = pill(colorOf(alarm.color, quiet)) }, LinearLayout.LayoutParams(dp(28), dp(4)).apply { topMargin = dp(if (alarm === ringing[0]) 28 else 20) })
      words.addView(label(alarm.title, if (ringing.size == 1) 28f else 21f, 700, text, if (ringing.size == 1) 4 else 2), wide(14))
      if (ringing.size == 1 && alarm.body.isNotEmpty()) words.addView(label(alarm.body, 16f, 400, quiet, 4), wide(8))
    }
    if (ringing.size > MOST) words.addView(label(look.digits("+${ringing.size - MOST}"), 16f, 600, quiet, 1), wide(14))
    page.addView(words, LinearLayout.LayoutParams(MATCH_PARENT, 0, 1f))

    val snoozes = LinearLayout(this)
    look.snoozes.forEachIndexed { i, (minutes, words) ->
      snoozes.addView(
        button(words, 16f, text, pill(0, ColorUtils.setAlphaComponent(quiet, 130))) { AlarmService.answer(this, AlarmService.SNOOZE, minutes) },
        LinearLayout.LayoutParams(0, dp(60), 1f).apply { if (i > 0) marginStart = dp(12) },
      )
    }
    page.addView(snoozes, wide(24))
    page.addView(button(look.text("dismiss", "Dismiss"), 18f, ground, pill(text)) { AlarmService.answer(this, AlarmService.DISMISS) }, LinearLayout.LayoutParams(MATCH_PARENT, dp(68)).apply { topMargin = dp(12) })
    setContentView(page)
    ViewCompat.requestApplyInsets(page)
  }

  // ─── Pieces ───
  private fun dp(n: Int) = TypedValue.applyDimension(TypedValue.COMPLEX_UNIT_DIP, n.toFloat(), resources.displayMetrics).toInt()
  private fun column() = LinearLayout(this).apply { orientation = LinearLayout.VERTICAL }
  private fun wide(top: Int) = LinearLayout.LayoutParams(MATCH_PARENT, WRAP_CONTENT).apply { topMargin = dp(top) }
  private fun pill(fill: Int, line: Int? = null) = GradientDrawable().apply { cornerRadius = dp(100).toFloat(); setColor(fill); line?.let { setStroke(dp(1), it) } }

  /** The app's own font (the expo-font plugin in app.json). */
  private val font: Typeface? by lazy {
    val id = resources.getIdentifier("xml_dawn_sans", "font", packageName)
    if (id == 0) null else runCatching { ResourcesCompat.getFont(this, id) }.getOrNull()
  }
  private fun weight(n: Int): Typeface =
    if (Build.VERSION.SDK_INT >= 28) Typeface.create(font ?: Typeface.DEFAULT, n, false) else Typeface.create(font ?: Typeface.DEFAULT, if (n >= 600) Typeface.BOLD else Typeface.NORMAL)

  private fun label(words: String, size: Float, weight: Int, color: Int, lines: Int) = TextView(this).apply {
    text = words
    textSize = size
    typeface = weight(weight)
    setTextColor(color)
    gravity = Gravity.CENTER
    textDirection = View.TEXT_DIRECTION_FIRST_STRONG
    includeFontPadding = false
    maxLines = lines
    ellipsize = TextUtils.TruncateAt.END
  }

  private fun button(words: String, size: Float, color: Int, shape: GradientDrawable, answer: () -> Unit) = label(words, size, 700, color, 1).apply {
    background = RippleDrawable(ColorStateList.valueOf(ColorUtils.setAlphaComponent(color, 50)), shape, pill(-1))
    isClickable = true
    isFocusable = true
    setPadding(dp(8), 0, dp(8), 0)
    setOnClickListener { answer() }
  }

  private companion object { const val MOST = 4 }
}
