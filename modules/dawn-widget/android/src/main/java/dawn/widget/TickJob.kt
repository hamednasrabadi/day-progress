package dawn.widget

import android.app.job.JobInfo
import android.app.job.JobParameters
import android.app.job.JobScheduler
import android.app.job.JobService
import android.content.ComponentName
import android.content.Context
import android.os.Build
import com.facebook.react.ReactApplication
import com.facebook.react.ReactHost
import com.facebook.react.ReactInstanceEventListener
import com.facebook.react.bridge.Arguments
import com.facebook.react.bridge.ReactContext
import com.facebook.react.jstasks.HeadlessJsTaskConfig
import com.facebook.react.jstasks.HeadlessJsTaskContext
import com.facebook.react.jstasks.HeadlessJsTaskEventListener

/**
 * Runs the app's code without a screen (lib/widgetBackground.ts), so that a tick is saved and
 * the reminder it answers stays quiet. Where the phone holds this back, the tick waits in the
 * Store until the app is opened. Everything here happens on the main thread.
 */
class TickJob : JobService(), HeadlessJsTaskEventListener {
  private var job: JobParameters? = null
  private var tasks: HeadlessJsTaskContext? = null
  private var task = 0
  private var host: ReactHost? = null
  private val started = object : ReactInstanceEventListener {
    override fun onReactContextInitialized(context: ReactContext) {
      host?.removeReactInstanceEventListener(this)
      if (job != null) run(context)
    }
  }

  override fun onStartJob(params: JobParameters): Boolean {
    val host = (application as? ReactApplication)?.reactHost ?: return false
    this.host = host
    job = params
    running = true
    more = false
    val context = host.currentReactContext
    if (context != null) run(context) else {
      host.addReactInstanceEventListener(started)
      host.start()
    }
    return true
  }

  private fun run(context: ReactContext) {
    val tasks = HeadlessJsTaskContext.getInstance(context)
    this.tasks = tasks
    tasks.addTaskEventListener(this)
    task = tasks.startTask(HeadlessJsTaskConfig("DawnWidget", Arguments.createMap(), 30_000, true))
  }

  override fun onHeadlessJsTaskStart(taskId: Int) = Unit

  override fun onHeadlessJsTaskFinish(taskId: Int) {
    if (taskId != task) return
    val context = host?.currentReactContext
    leave()
    if (more && context != null) {
      more = false
      run(context)
      return
    }
    running = false
    job?.let { jobFinished(it, false) }
    job = null
  }

  /** Android wants it to end. True: try again later if something still waits. */
  override fun onStopJob(params: JobParameters): Boolean {
    leave()
    host?.removeReactInstanceEventListener(started)
    running = false
    job = null
    return Store(this).ticks().isNotEmpty()
  }

  private fun leave() {
    tasks?.removeTaskEventListener(this)
    tasks = null
  }

  companion object {
    private const val ID = 0xDA3
    private var running = false
    private var more = false

    fun start(context: Context) {
      // Asking again would end the one that runs.
      if (running) { more = true; return }
      val scheduler = context.getSystemService(Context.JOB_SCHEDULER_SERVICE) as JobScheduler
      val soon = { JobInfo.Builder(ID, ComponentName(context, TickJob::class.java)) }
      if (Build.VERSION.SDK_INT >= 31 && scheduler.schedule(soon().setExpedited(true).build()) == JobScheduler.RESULT_SUCCESS) return
      scheduler.schedule(soon().setOverrideDeadline(0).build())
    }
  }
}
