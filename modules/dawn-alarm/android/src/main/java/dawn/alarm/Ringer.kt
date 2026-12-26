package dawn.alarm

import android.content.Context
import android.media.AudioAttributes
import android.media.AudioFocusRequest
import android.media.AudioManager
import android.media.MediaPlayer
import android.media.RingtoneManager
import android.net.Uri
import android.os.Build
import android.os.VibrationAttributes
import android.os.VibrationEffect
import android.os.Vibrator
import android.provider.Settings
import android.util.Log

/** The phone's own alarm sound on the alarm volume, over and over, and a vibration with it. */
internal class Ringer(private val context: Context) {
  private val audio = context.getSystemService(Context.AUDIO_SERVICE) as AudioManager
  @Suppress("DEPRECATION")
  private val vibrator = context.getSystemService(Context.VIBRATOR_SERVICE) as Vibrator
  private val asAlarm = AudioAttributes.Builder().setUsage(AudioAttributes.USAGE_ALARM).setContentType(AudioAttributes.CONTENT_TYPE_SONIFICATION).build()
  private val focus by lazy { AudioFocusRequest.Builder(AudioManager.AUDIOFOCUS_GAIN_TRANSIENT).setAudioAttributes(asAlarm).build() }
  private var player: MediaPlayer? = null
  private var on = false

  fun start() {
    if (on) return
    on = true
    // Music pauses. Whatever takes the sound afterwards does not silence the alarm.
    if (Build.VERSION.SDK_INT >= 26) audio.requestAudioFocus(focus)
    else @Suppress("DEPRECATION") audio.requestAudioFocus(null, AudioManager.STREAM_ALARM, AudioManager.AUDIOFOCUS_GAIN_TRANSIENT)
    play(sounds())
    vibrate()
  }

  fun stop() {
    if (!on) return
    on = false
    player?.release()
    player = null
    vibrator.cancel()
    if (Build.VERSION.SDK_INT >= 26) audio.abandonAudioFocusRequest(focus)
    else @Suppress("DEPRECATION") audio.abandonAudioFocus(null)
  }

  /** The chosen alarm sound first. It may be set to none or sit on a card that is gone. */
  private fun sounds(): List<Uri> = listOfNotNull(
    RingtoneManager.getActualDefaultRingtoneUri(context, RingtoneManager.TYPE_ALARM),
    Settings.System.DEFAULT_ALARM_ALERT_URI,
    RingtoneManager.getValidRingtoneUri(context),
    Settings.System.DEFAULT_RINGTONE_URI,
    Settings.System.DEFAULT_NOTIFICATION_URI,
    Uri.parse("android.resource://${context.packageName}/raw/pop"),
  ).distinct()

  private fun play(sounds: List<Uri>) {
    val rest = sounds.drop(1)
    val sound = sounds.firstOrNull() ?: run { Log.w("DawnAlarm", "No sound to play; it only vibrates"); return }
    val next = MediaPlayer()
    try {
      next.setAudioAttributes(asAlarm)
      next.setDataSource(context, sound)
      next.isLooping = true
      next.setOnErrorListener { broken, _, _ -> broken.release(); if (player === broken) player = null; if (on) play(rest); true }
      next.prepare()
      // During a call it stays in the background.
      if (audio.mode == AudioManager.MODE_IN_CALL || audio.mode == AudioManager.MODE_IN_COMMUNICATION) next.setVolume(0.15f, 0.15f)
      next.start()
      player = next
    } catch (e: Exception) {
      Log.w("DawnAlarm", "Could not play $sound", e)
      next.release()
      play(rest)
    }
  }

  /** Also when the screen goes dark: Android ends every vibration then. */
  fun vibrate() {
    if (!on) return
    val beat = longArrayOf(0, 600, 900)
    when {
      Build.VERSION.SDK_INT >= 33 -> vibrator.vibrate(VibrationEffect.createWaveform(beat, 0), VibrationAttributes.createForUsage(VibrationAttributes.USAGE_ALARM))
      Build.VERSION.SDK_INT >= 26 -> @Suppress("DEPRECATION") vibrator.vibrate(VibrationEffect.createWaveform(beat, 0), asAlarm)
      else -> @Suppress("DEPRECATION") vibrator.vibrate(beat, 0, asAlarm)
    }
  }
}
