# Treat store, Remove ads and the treat coupon

Built 4 Dec 2026; Don approved the choices on 6 Dec: prices Remove ads $2.99
one-time (rewarded videos stay as a choice), 1,000 treats $0.99, 3,000 $2.99,
10,000 $7.99; the coupon is 3,000 treats for $3 off (a minted Wix coupon, $25
order, one a month, 30 days); a video is worth 1 cent to the player, which is
10 treats; analytics is Firebase (Don sets up the project).

## What the player sees

The **Treats** card (the treat pill on every home card) is the store:

- **Treat rewards**: the coupon bar. At 3,000 treats, *Get my coupon* asks
  goodwookie.com for a code, then spends the treats and shows the code with
  Copy and Shop. The GoodWookie bandana unlocks with it. On since 8 Dec 2026
  (Don's testGameCoupon made a real code); a build with `VITE_COUPONS=0`
  shows "Coming soon" again.
- **Free treats**: watch a video for 10 treats, 5 a day (app only).
- **Treat packs** and **Remove ads**, with the store's own local prices, and
  **Restore purchases** (app only; Apple requires it).

The run end card has *Watch a video for 10 bonus treats* when a video is
ready (doubling a run would be worth 4 to 12 cents, over the 1 cent rule). All videos use the one rewarded unit Save me already uses, so AdMob
needs no new Android unit (iPhone needs its units anyway, a4).

Remove ads stops the ads between runs. Videos the player chooses stay.

## How it fits together

| Piece | File |
| --- | --- |
| Game: videos, purchases, coupon | `src/store.ts`, Treats card in `src/ui/cards.ts` |
| App: RevenueCat, grants, Remove ads | `mobile/store.ts`, `mobile/App.tsx`, `mobile/ads.ts` |
| Server: coupon codes | `wix-backend/backend/fetchDashCoupon.js` |

A pack's treats reach the game as a grant with the store's transaction ID.
The app keeps it until the game says it added it, so a pack is never lost if
the app closes, and never counted twice. A purchase that waits for a parent's
approval arrives the same way later. A reinstall doesn't hand old packs out
again; treats live on the phone, like the rest of the progress.

## Don: purchases (about an hour, once)

1. **Google Play Console**, Fetch Dash, Monetize, Products, In-app products.
   Create four, all active:
   `fd_remove_ads` ($2.99), `fd_treats_1000` ($0.99), `fd_treats_3000`
   ($2.99), `fd_treats_10000` ($7.99). Play also needs a payments profile
   (Setup, Payments profile) if it isn't set up yet.
2. **App Store Connect**, Fetch Dash, Monetization, In-App Purchases. The
   three packs as **Consumable** with the same IDs, and Remove ads as
   **Non-Consumable** with the ID **`fd_remove_ads2`** (the first
   `fd_remove_ads` was deleted on 6 Dec, and Apple never reuses a deleted ID;
   `mobile/store.ts` asks the App Store for `fd_remove_ads2`). Its description
   must not say it removes all ads: the reward videos stay. Sign the Paid Apps
   agreement (Business) if it isn't.
3. **RevenueCat** (free until $2,500 a month in revenue): make a project
   "Fetch Dash", add the Android app (package name and a Play service account
   key, as RevenueCat's setup page walks through) and the iOS app (bundle ID
   and an App Store Connect in-app purchase key). Import the four products.
   Create an **entitlement** (the project's is `fetch_dash_revenue`; the app
   also accepts `no_ads`) and attach Remove ads from both
   stores to it: `fd_remove_ads` (Play) and `fd_remove_ads2` (App Store).
   (7 Dec 2026: the first Play purchase went through but the row still
   showed $2.99. The app now also counts Remove ads as owned when the
   customer has bought the product itself, and treats Play's "You already
   own this item" as owned, so a missing attachment no longer leaves ads on.
   Still check the entitlement has both products attached.)
4. Copy the two **public SDK keys** (Project settings, API keys; they start
   `goog_` and `appl_`) into the Expo project's environment variables, for
   production and preview: `EXPO_PUBLIC_RC_ANDROID_KEY` and
   `EXPO_PUBLIC_RC_IOS_KEY`. Done 7 Dec 2026: both keys are in
   `mobile/eas.json` for every build profile. They are public SDK keys, made
   to ship inside the app, so they are safe in the repo (RevenueCat's secret
   `sk_` keys never go here).
5. Test with a Play licence tester account (Play Console, Settings, License
   testing) and an Apple sandbox tester. Test purchases aren't charged.

Without the keys every build works as before; the store rows say "loading".

## Don: the coupon on goodwookie.com (about 20 minutes; no live change until you do it)

Step-by-step paste file (Dec 7): `wix-backend-2026-12-07-coupon/PASTE-STEPS.md` in
project files. In short: install `@wix/marketing` and `@wix/essentials`; add the
**FetchDashCoupons** collection (private); add `backend/fetchDashCoupon.js` and
`backend/fetchDashCouponTools.js`; add `post_fetchDashCoupon` /
`options_fetchDashCoupon` to `http-functions.js` through its `handle()` (so the
coupon is counted by the same visitor ID as the player's other rows); add the
`nightlyCouponCleanup` job and the `removePlayerCoupons` line in
`deleteGamePlayerData`; publish and run `testGameCoupon` once. Done 8 Dec 2026 (code FD-SEK9-NW9Q,
tagged fetch-dash), so the game now has coupons on by default.

Wix takes either a scope or a minimum subtotal on a coupon, not both, so the
coupon has the $25 minimum and no scope (Wix Stores is the only shop).

Coupon tracking: `couponReportNow()` in `fetchDashCouponTools.js` gives coupons
made, used (one order each), open and expired, month by month.

Wix coupons can be limited to a product or a collection but not to a size,
so 4XL and 5XL can't be left out. The $25 minimum keeps every order
profitable with $3 off (a 5XL front print costs $18.68 with the sleeve logo).

## Numbers to watch

A rewarded video earns roughly 1 to 2 cents and gives 10 treats (1 cent of
value), so 300 videos make a $3 coupon and videos never cost more than they
earn. Watch the real eCPM in AdMob; if it runs well above 1 cent, the reward
can go up.
