package dawn.widget

import android.content.Context
import expo.modules.kotlin.exception.Exceptions
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition

/** What lib/dayWidget.ts can ask for. */
class DawnWidgetModule : Module() {
  private val context: Context get() = appContext.reactContext ?: throw Exceptions.ReactContextLost()

  override fun definition() = ModuleDefinition {
    Name("DawnWidget")

    /** Keeps the parts that changed, which hold every tick up to `seen`, and draws. False: `from` is not what is here, so all of them have to come. */
    AsyncFunction("merge") { parts: Map<String, String>, from: String, to: String, seen: Double ->
      Store(context).merge(parts, from, to, seen.toLong()).also { if (it) Widgets.drawAll(context) }
    }

    /** The same with everything in one text, for an app older than `merge`. */
    AsyncFunction("show") { data: String, seen: Double ->
      Store(context).save(data, seen.toLong())
      Widgets.drawAll(context)
    }

    /** The ticks the app hasn't taken yet. */
    Function("ticks") { Store(context).waiting }

    /** What was tapped to open the app, once. */
    Function("takeTap") { Store(context).takeTap() }
  }
}
