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

    /** Keeps the counts and draws every widget on the home screen again. */
    AsyncFunction("show") { data: String ->
      Day.save(context, data)
      DayWidget.drawAll(context)
    }
  }
}
