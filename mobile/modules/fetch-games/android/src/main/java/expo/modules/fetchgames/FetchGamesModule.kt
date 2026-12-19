// Google Play Games (Play Games Services v2) for Fetch Dash: sign-in,
// achievements and leaderboards. See mobile/games.ts and docs/play-games.md.
//
// The IDs come from the file Play Console hands out ("Get resources"), which
// the config plugin (mobile/plugins/withFetchGames.js) copies into the app as
// res/values/games-ids.xml. Its app_id goes in the manifest; an achievement
// "First Fetch" is the string achievement_first_fetch. With no file in the
// build, isConfigured() is false and nothing here starts.
package expo.modules.fetchgames

import android.app.Activity
import android.content.Context
import android.content.Intent
import com.google.android.gms.games.PlayGames
import com.google.android.gms.games.PlayGamesSdk
import expo.modules.kotlin.Promise
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition

class FetchGamesModule : Module() {
  private var started = false

  private val context: Context?
    get() = appContext.reactContext

  /** The ID string from games-ids.xml, or null when this build doesn't have it
   *  (or has it left empty, as a leaderboard waiting for its Play Console ID). */
  private fun idFor(name: String): String? {
    val ctx = context ?: return null
    val res = ctx.resources.getIdentifier(name, "string", ctx.packageName)
    return if (res == 0) null else ctx.getString(res).trim().ifEmpty { null }
  }

  private fun configured(): Boolean = idFor("app_id")?.isNotBlank() == true

  private fun activity(): Activity? = appContext.currentActivity

  override fun definition() = ModuleDefinition {
    Name("FetchGames")

    Function("service") { "play" }

    Function("isConfigured") { configured() }

    // Starts Play Games (the first time) and answers whether the player is
    // signed in. Play Games signs players in by itself where it can.
    AsyncFunction("start") { promise: Promise ->
      val act = activity()
      if (act == null || !configured()) {
        promise.resolve(false)
      } else {
        if (!started) {
          PlayGamesSdk.initialize(act.applicationContext)
          started = true
        }
        PlayGames.getGamesSignInClient(act).isAuthenticated().addOnCompleteListener { task ->
          promise.resolve(task.isSuccessful && task.result.isAuthenticated())
        }
      }
    }

    // The player tapped Sign in: Play Games shows its own sign-in.
    AsyncFunction("signIn") { promise: Promise ->
      val act = activity()
      if (act == null || !started) {
        promise.resolve(false)
      } else {
        PlayGames.getGamesSignInClient(act).signIn().addOnCompleteListener { task ->
          promise.resolve(task.isSuccessful && task.result.isAuthenticated())
        }
      }
    }

    // An achievement's progress. steps > 1 is an incremental achievement.
    Function("report") { key: String, value: Int, steps: Int ->
      val act = activity() ?: return@Function false
      val id = idFor("achievement_$key") ?: return@Function false
      val client = PlayGames.getAchievementsClient(act)
      if (steps > 1) {
        if (value > 0) client.setSteps(id, value.coerceAtMost(steps))
      } else if (value >= 1) {
        client.unlock(id)
      }
      true
    }

    Function("submitScore") { key: String, score: Double ->
      val act = activity() ?: return@Function false
      val id = idFor("leaderboard_$key") ?: return@Function false
      PlayGames.getLeaderboardsClient(act).submitScore(id, score.toLong())
      true
    }

    // Play Games' own achievements or leaderboards screen.
    AsyncFunction("show") { what: String, promise: Promise ->
      val act = activity()
      if (act == null || !started) {
        promise.resolve(false)
      } else {
        val task =
          if (what == "achievements") PlayGames.getAchievementsClient(act).getAchievementsIntent()
          else PlayGames.getLeaderboardsClient(act).getAllLeaderboardsIntent()
        task
          .addOnSuccessListener { intent: Intent ->
            act.runOnUiThread { act.startActivityForResult(intent, SHOW_REQUEST) }
            promise.resolve(true)
          }
          .addOnFailureListener { promise.resolve(false) }
      }
    }
  }

  companion object {
    private const val SHOW_REQUEST = 9004
  }
}
