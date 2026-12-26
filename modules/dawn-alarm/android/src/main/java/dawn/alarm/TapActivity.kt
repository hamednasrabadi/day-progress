package dawn.alarm

import android.app.Activity
import android.os.Bundle

/**
 * Opens the app from the line of a snoozed or missed alarm and leaves word which one it was.
 * Shows nothing itself. An extra on the app's own intent would be lost when Android brings
 * back an app it had closed: that one starts with its old intent.
 */
class TapActivity : Activity() {
  override fun onCreate(savedInstanceState: Bundle?) {
    super.onCreate(savedInstanceState)
    Alarms(this).tapped = intent.getStringExtra(AlarmReceiver.ID)
    startActivity(Notices.appIntent(this))
    finish()
  }
}
