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

    /** Keeps the data, which holds every tick up to `seen`, and draws all widgets again. */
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
