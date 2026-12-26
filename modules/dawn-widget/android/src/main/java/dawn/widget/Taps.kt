package dawn.widget

import android.app.Activity
import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.os.Bundle

/** A tick on a widget: dawn-widget://<kind>/<day>/<id>. */
class TickReceiver : BroadcastReceiver() {
  override fun onReceive(context: Context, intent: Intent) {
    val address = intent.data ?: return
    val (day, id) = address.pathSegments.takeIf { it.size == 2 } ?: return
    Widgets.change(context, address.authority ?: return, id, day)
  }
}

/**
 * Opens the app from a widget and leaves word on what: dawn-widget://open/<tab>/<item>. Shows
 * nothing itself. An extra on the app's own intent would be lost when Android brings back an
 * app it had closed: that one starts with its old intent.
 */
class OpenActivity : Activity() {
  override fun onCreate(savedInstanceState: Bundle?) {
    super.onCreate(savedInstanceState)
    intent.data?.pathSegments?.let { if (it.isNotEmpty()) Store(this).leaveTap(it[0], it.getOrNull(1)) }
    packageManager.getLaunchIntentForPackage(packageName)?.let(::startActivity)
    finish()
  }
}
