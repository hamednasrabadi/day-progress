package dawn.alarm

import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent

/** Something is due, or the phone started again or the app was updated. */
class AlarmReceiver : BroadcastReceiver() {
  override fun onReceive(context: Context, intent: Intent) {
    val alarms = Alarms(context)
    when (intent.action) {
      RING -> if (alarms.takeDue()) {
        // A sound nobody can see or stop is worse than none.
        if (Notices.allowed(context)) AlarmService.start(context) else alarms.dismiss()
      }
      UNSNOOZE -> { intent.getStringExtra(ID)?.let(alarms::drop); return }
      else -> alarms.interrupted()
    }
    alarms.arm()
  }

  companion object {
    const val RING = "dawn.alarm.RING"
    const val UNSNOOZE = "dawn.alarm.UNSNOOZE"
    const val ID = "id"
  }
}
