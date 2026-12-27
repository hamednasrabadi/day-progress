package dawn.launch

import android.os.Build
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition

/** Three frames: the one that uncovers has been shown by then. */
private const val UNCOVER_MS = 50L

/**
 * The launch screen is drawn by Android before any of the app's code runs, so the theme chosen
 * in the app has to be left with Android for the next time. It can hold one from Android 12 on.
 */
class DawnLaunchModule : Module() {
  override fun definition() = ModuleDefinition {
    Name("DawnLaunch")

    Events("left")

    /**
     * Lets it leave without a fade: the app has the same picture ready below. In a fade the mark would
     * dip, because Android draws the moving icon on a surface of its own, which goes first. For the same
     * reason ours is uncovered before that surface is given back. "left" says when it is gone: a little
     * after the app has drawn, as Android first hands it a copy.
     * False: this Android has no such screen, so nothing will be said.
     */
    Function("cut") {
      val screen = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) appContext.currentActivity?.splashScreen else null
      if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
        screen?.setOnExitAnimationListener { view ->
          view.alpha = 0f
          view.postDelayed({
            view.remove()
            sendEvent("left")
          }, UNCOVER_MS)
        }
      }
      screen != null
    }

    AsyncFunction("setTheme") { mode: String ->
      if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
        val style = when (mode) {
          "light" -> R.style.DawnLaunch_light
          "blue" -> R.style.DawnLaunch_blue
          "sovereign" -> R.style.DawnLaunch_sovereign
          else -> R.style.DawnLaunch_dark
        }
        appContext.currentActivity?.splashScreen?.setSplashScreenTheme(style)
      }
    }
  }
}
