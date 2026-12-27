# Game statistics and crash reports

Fetch Dash counts what happens in the game with **Firebase Analytics** and
reports crashes with **Firebase Crashlytics**, both in the Firebase project
`fetch-dash-516713`. There is no other analytics or crash service.

## How it fits together

- `src/analytics.ts` (the game): `track(name, params)` says what happened. It
  posts `{fd:'analytics', ...}` to the phone app. On the web nothing is sent.
- `mobile/analytics.ts` (the phone app): passes events to Firebase Analytics
  and the game's JavaScript errors to Crashlytics (as "GameError", at most 5
  per session). Native crashes are caught by Crashlytics itself.
- `mobile/firebase.json`: collection starts **off**, no advertising ID, no
  Android ID, no IDFV, ad consent off.
- `mobile/app.config.js`: Firebase is built in only when both config files
  are present. Without them the build is exactly as before and every call
  quietly does nothing.
- `mobile/plugins/withFirebaseConfigure.js`: starts Firebase on iPhone
  (react-native-firebase's own plugin can't find the spot in Expo 58's
  AppDelegate and prints a warning that can be ignored).

## Privacy rules (privacy policy, "Game statistics")

- Statistics are switched on only once the game knows the age band, and
  never for under-13s (`setAnalyticsCollectionEnabled(false)`).
- Nothing is used for ads: ad storage, ad user data and ad personalization
  consent are off; the iOS build has no ad ID support for Analytics.
- Only counts and level IDs are sent. Never a name, pet name, photo or email.
- Crash reports are on for everyone: what broke, phone model, app version.

## Events

| Event | Params | When |
|---|---|---|
| `level_start` | mode (level, boss, daily), level, view (3d; left out in 2D) | a run starts |
| `level_end` / `level_fail` | mode, level, boss, meters, treats, clean, view (3d; left out in 2D) | a run ends (a 3D run left with Quit sends neither) |
| `bonus_end` | treats | a bonus round ends |
| `video_reward` | placement (saveme, treats, run_end), earned | a rewarded video closes |
| `ad_between_runs` | | an interstitial closes |
| `store_tap` | product | a store button is tapped |
| `store_result` | product, result | the purchase finishes or is cancelled |
| `coupon_request` | | the player asks for a coupon |
| `portrait_made` | | a live portrait is painted |
| `feedback_open` | | Send feedback is tapped in Settings |
| `share_picture` | where (end, end-won, boss-won, daily, tower) | Share picture is tapped on an end card |
| `shop_click` | where (the link's utm_campaign) | a Design Your Pet link is tapped |
| `tutorial_begin` / `tutorial_complete` | | the first-run tutorial starts / is finished |
| `maker_step` | step (1-5), name (Pet, Photo, Body, Coat, Extras) | a pet maker step opens (once per step per visit) |
| `maker_done` / `maker_skip` | species (done only) | the pet maker is saved / "Skip, just play" |
| `card_open` | card (treats, merch, wardrobe, awards, missions, map, tower, pet) | a home-screen button opens a card |
| `save_me_offer` | level, video, treats (can pay with treats) | the Save me card opens |
| `save_me_treats` | level, price | Save me is paid with treats (videos: `video_reward` placement saveme) |
| `mission_claim` | mission, treats | a mission reward is claimed |
| `tower_start` / `tower_floor` / `tower_won` / `tower_lost` | floor | the Boss Tower |
| `backup_found` | | a fresh install found a saved game on goodwookie.com (cloud save) |
| `move_code_made` / `move_code_used` | | Settings: a move code is made on the old phone / used on the new one |
| `rating_ask` | why (boss, stars), n | the store's rating card was asked for (the store decides whether it shows) |
| `reminders` | on | the player switched reminders on or off (on: false also when the phone refused permission) |
| `ad_impression` | ad_platform, ad_source, ad_format (interstitial, rewarded), ad_unit_name, value, currency, precision | AdMob says what one ad showing earned (sent by the app, real-ads builds only) |

### Ad revenue

`ad_impression` is Analytics' standard ad revenue event, so Firebase shows
ad revenue per player and per day once it arrives. The app sends it from
AdMob's "paid" event (`mobile/ads.ts`). If AdMob is ever linked to this
Firebase project and DebugView shows two `ad_impression` events for one ad,
turn `ad_revenue_events` off in Remote Config (docs/remote-config.md).

### Funnels to set up (Firebase console, Analytics, Funnel exploration)

- First launch: `first_open` > `tutorial_begin` > `tutorial_complete` > `level_end` (level 1) > `level_end` (level 5)
- Pet maker: `maker_step` 1 > 2 > 3 > 4 > 5 > `maker_done`
- Treats: `card_open` (treats) > `store_tap` > `store_result` (ok)
- Merch: `card_open` (merch) > `shop_click`

Firebase also counts sessions, first opens, screen time, app version and
in-app purchases on its own.

## Setting up the builds (once)

The two Firebase config files are **never committed** (the repo is public;
they're in `mobile/.gitignore`). On expo.dev, project Fetch Dash,
Environment variables, add for the **preview** and **production**
environments:

- `GOOGLE_SERVICES_JSON`: type **File**, the `google-services.json` from the
  Firebase console (Android app `com.goodwookie.fetchdash`).
- `GOOGLE_SERVICE_INFO_PLIST`: type **File**, the `GoogleService-Info.plist`
  (iOS app).

Visibility: "Sensitive" is fine. For a local build, put the two files beside
`mobile/app.config.js`.

## Checking it works

- Firebase console, Analytics, **DebugView**: Android
  `adb shell setprop debug.firebase.analytics.app com.goodwookie.fetchdash`,
  then play a level (with an age band of 13 or over).
- Crashlytics shows the app after its first launch and the first report
  after the app is opened again following a crash.
