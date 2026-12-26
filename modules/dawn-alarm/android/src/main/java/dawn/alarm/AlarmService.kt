package dawn.alarm

import android.app.NotificationManager
import android.app.PendingIntent
import android.app.Service
import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.content.IntentFilter
import android.content.pm.ServiceInfo
import android.os.Build
import android.os.Handler
import android.os.IBinder
import android.os.Looper
import android.os.PowerManager
import android.util.Log
import androidx.core.content.ContextCompat

/**
 * Rings for as long as an alarm is marked as ringing. A foreground service, because a
 * notification's own sound ends as soon as the shade is touched or the screen turned off.
 * Several alarms due together ring as one.
 */
class AlarmService : Service() {
  private val alarms by lazy { Alarms(this) }
  private val ringer by lazy { Ringer(this) }
  private var awake: PowerManager.WakeLock? = null
  private val screenOff = object : BroadcastReceiver() {
    // A moment later, or it is ended together with the rest.
    override fun onReceive(context: Context, intent: Intent) { Handler(Looper.getMainLooper()).postDelayed({ ringer.vibrate() }, 600) }
  }

  override fun onBind(intent: Intent?): IBinder? = null

  override fun onStartCommand(intent: Intent?, flags: Int, startId: Int): Int {
    active = true
    running = this
    when (intent?.action) {
      DISMISS -> alarms.dismiss()
      SNOOZE -> alarms.snooze(intent.getIntExtra(MINUTES, 5))
    }
    update()
    // Ended by the phone in the middle: start again and go on.
    return if (active) START_STICKY else START_NOT_STICKY
  }

  private fun update() {
    val ringing = alarms.ringing()
    // Also with nothing left to ring: Android expects it of every service started this way.
    val notice = Notices.ringing(this, ringing)
    try {
      if (Build.VERSION.SDK_INT >= 34) startForeground(Notices.RINGING_ID, notice, ServiceInfo.FOREGROUND_SERVICE_TYPE_SYSTEM_EXEMPTED)
      else startForeground(Notices.RINGING_ID, notice)
    } catch (e: RuntimeException) {
      Log.w("DawnAlarm", "Rings without the foreground", e)
      (getSystemService(NOTIFICATION_SERVICE) as NotificationManager).notify(Notices.RINGING_ID, notice)
    }
    if (ringing.isEmpty()) { finish(); return }
    if (awake == null) {
      awake = (getSystemService(POWER_SERVICE) as PowerManager).newWakeLock(PowerManager.PARTIAL_WAKE_LOCK, "dawn:alarm").apply { acquire() }
      ContextCompat.registerReceiver(this, screenOff, IntentFilter(Intent.ACTION_SCREEN_OFF), ContextCompat.RECEIVER_NOT_EXPORTED)
    }
    ringer.start()
    onChange?.invoke()
  }

  private fun finish() {
    quiet()
    stopForeground(STOP_FOREGROUND_REMOVE)
    (getSystemService(NOTIFICATION_SERVICE) as NotificationManager).cancel(Notices.RINGING_ID)
    stopSelf()
    onChange?.invoke()
  }

  private fun quiet() {
    active = false
    running = null
    ringer.stop()
    awake?.let { it.release(); unregisterReceiver(screenOff) }
    awake = null
  }

  override fun onDestroy() {
    if (running === this) quiet()
    super.onDestroy()
  }

  companion object {
    const val DISMISS = "dawn.alarm.DISMISS"
    const val SNOOZE = "dawn.alarm.SNOOZE"
    const val SHOW = "dawn.alarm.SHOW"
    private const val MINUTES = "minutes"

    /** From the moment it is asked to ring until it is quiet again. */
    @Volatile var active = false
      private set
    private var running: AlarmService? = null
    /** The open alarm screen. */
    internal var onChange: (() -> Unit)? = null

    private fun intent(context: Context, action: String?, minutes: Int = 0) = Intent(context, AlarmService::class.java).setAction(action).putExtra(MINUTES, minutes)

    internal fun pending(context: Context, action: String, minutes: Int = 0): PendingIntent =
      PendingIntent.getService(context, minutes, intent(context, action, minutes), PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE)

    internal fun start(context: Context) {
      active = true
      try {
        ContextCompat.startForegroundService(context, intent(context, null))
      } catch (e: IllegalStateException) {
        // Android refused the background start. Say it rather than lose it.
        active = false
        Log.w("DawnAlarm", "Could not ring", e)
        val alarms = Alarms(context)
        alarms.ringing().forEach { Notices.missed(context, it) }
        alarms.dismiss()
      }
    }

    internal fun answer(context: Context, action: String, minutes: Int = 0) { context.startService(intent(context, action, minutes)) }

    /** The list changed from outside: something ticked in the app stops ringing. */
    internal fun refresh() { Handler(Looper.getMainLooper()).post { running?.update() } }
  }
}
