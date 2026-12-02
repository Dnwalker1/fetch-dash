// Game Center for Fetch Dash: sign-in, achievements and leaderboards.
// See mobile/games.ts and docs/play-games.md.
//
// IDs are set in App Store Connect as "fetchdash.<key>", e.g.
// fetchdash.first_fetch (achievement) and fetchdash.trail_score (leaderboard).
// The app needs the Game Center capability (the config plugin adds the
// entitlement; EAS turns the capability on for the App ID).

import ExpoModulesCore
import GameKit
import UIKit

private let idPrefix = "fetchdash."

public class FetchGamesModule: Module {
  /** Game Center's own sign-in screen, kept until the player taps Sign in. */
  private var signInView: UIViewController?
  private var waiting: [Promise] = []
  private var handlerSet = false
  private let closer = Closer()

  public func definition() -> ModuleDefinition {
    Name("FetchGames")

    Function("service") { () -> String in "gamecenter" }

    // Off until the build carries the Game Center entitlement (app.json
    // withFetchGames gameCenter: true sets FetchDashGameCenter).
    Function("isConfigured") { () -> Bool in
      Bundle.main.object(forInfoDictionaryKey: "FetchDashGameCenter") as? Bool ?? false
    }

    // Asks Game Center who the player is. Never puts up a screen by itself:
    // if Game Center wants to show its sign-in, that waits for Sign in.
    AsyncFunction("start") { (promise: Promise) in
      let player = GKLocalPlayer.local
      if player.isAuthenticated {
        promise.resolve(true)
        return
      }
      self.waiting.append(promise)
      self.listen()
    }
    .runOnQueue(.main)

    AsyncFunction("signIn") { (promise: Promise) in
      if GKLocalPlayer.local.isAuthenticated {
        promise.resolve(true)
        return
      }
      guard let view = self.signInView, let top = self.appContext?.utilities?.currentViewController() else {
        // Game Center has no screen to show: the player turned it off in Settings
        promise.resolve(false)
        return
      }
      self.signInView = nil
      self.waiting.append(promise)
      top.present(view, animated: true)
    }
    .runOnQueue(.main)

    // An achievement's progress (steps > 1 shows as a percentage).
    // (GameKit is used from the main thread; these answer at once and send it there)
    Function("report") { (key: String, value: Int, steps: Int) -> Bool in
      guard value > 0 else { return false }
      DispatchQueue.main.async {
        guard GKLocalPlayer.local.isAuthenticated else { return }
        let a = GKAchievement(identifier: idPrefix + key)
        a.percentComplete = min(100, Double(value) * 100 / Double(max(1, steps)))
        a.showsCompletionBanner = true
        GKAchievement.report([a]) { _ in }
      }
      return true
    }

    Function("submitScore") { (key: String, score: Double) -> Bool in
      DispatchQueue.main.async {
        guard GKLocalPlayer.local.isAuthenticated else { return }
        GKLeaderboard.submitScore(Int(score), context: 0, player: GKLocalPlayer.local, leaderboardIDs: [idPrefix + key]) { _ in }
      }
      return true
    }

    // Game Center's own achievements or leaderboards screen.
    AsyncFunction("show") { (what: String, promise: Promise) in
      guard GKLocalPlayer.local.isAuthenticated, let top = self.appContext?.utilities?.currentViewController() else {
        promise.resolve(false)
        return
      }
      let view = GKGameCenterViewController(state: what == "achievements" ? .achievements : .leaderboards)
      view.gameCenterDelegate = self.closer
      top.present(view, animated: true)
      promise.resolve(true)
    }
    .runOnQueue(.main)
  }

  /** Game Center calls this once at the start and again whenever sign-in changes. */
  private func listen() {
    if handlerSet { return }
    handlerSet = true
    GKLocalPlayer.local.authenticateHandler = { [weak self] view, _ in
      guard let self = self else { return }
      if let view = view {
        // Wants to show its sign-in: keep it for when the player taps Sign in
        self.signInView = view
      }
      let signedIn = GKLocalPlayer.local.isAuthenticated
      let all = self.waiting
      self.waiting = []
      all.forEach { $0.resolve(signedIn) }
    }
  }
}

/** Closes Game Center's screen when the player taps Done. */
private class Closer: NSObject, GKGameCenterControllerDelegate {
  func gameCenterViewControllerDidFinish(_ gameCenterViewController: GKGameCenterViewController) {
    gameCenterViewController.dismiss(animated: true)
  }
}
