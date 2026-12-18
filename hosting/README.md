# app-ads.txt for Fetch Dash

AdMob pays full rates only when it can read `app-ads.txt` at the root of the
**developer website** in the Play and App Store listings. Wix can't serve a
file at the site root (Wix Help: "Request: Adding an App-Ads.txt File to Your
Site", still a feature request), so the file lives on a small Firebase Hosting
site instead, which is the route AdMob's own help suggests.

`public/app-ads.txt` holds the one line AdMob gives this account. The same
line covers Android and iPhone; nothing changes when the iOS app is added in
AdMob. `firebase.json` serves it as plain text and sends everything else at
`/` to goodwookie.com.

## Steps (Don, about 20 minutes)

1. In the [Firebase console](https://console.firebase.google.com), add Firebase
   to the existing **Fetch Dash** Google Cloud project (the Play Games one).
2. On a computer with Node: `npm i -g firebase-tools`, `firebase login`, then
   from this folder `firebase use --add` (pick the project) and
   `firebase deploy --only hosting`.
3. Check `https://<project-id>.web.app/app-ads.txt` shows the line.
4. Optional, nicer address: Firebase Hosting, **Add custom domain**,
   `apps.goodwookie.com`. Firebase shows DNS records; add them in Wix under
   Domains, goodwookie.com, Manage DNS records. Don't touch the records for
   `www` or the bare domain.
5. In Play Console (Store presence, Store settings, Contact details) and App
   Store Connect, set the **website** to that address
   (`https://apps.goodwookie.com` or the `web.app` one). Its root redirects
   to goodwookie.com, so players still land on the shop.
6. AdMob, Apps, app-ads.txt: press **Check for updates**. Play changes can
   take up to 24 hours to show.

AdMob crawls the hostname of the developer website, then one level up (for
`apps.goodwookie.com` it tries `apps.goodwookie.com`, then `goodwookie.com`),
so the subdomain is what counts.

## Seasonal event packs (Dec 2026)

`public/events/` holds the seasonal event packs the app downloads
(`docs/events.md`). `firebase.json` lets the game read them from any page
(CORS) and keeps `current.json` uncached, so a new event shows up at the
next launch.

The **Deploy apps.goodwookie.com** GitHub workflow
(`.github/workflows/deploy-hosting.yml`) checks the packs and publishes
`hosting/` whenever it changes on main, or when you press Run workflow. It
needs one secret, once (Don, about 5 minutes):

1. Firebase console, project **Fetch Dash** (fetch-dash-516713), gear icon,
   **Project settings**, **Service accounts**, **Generate new private key**.
   A JSON file downloads. Keep it private; never put it in the repo.
2. GitHub, Dnwalker1/fetch-dash, **Settings**, **Secrets and variables**,
   **Actions**, **New repository secret**. Name:
   `FIREBASE_SERVICE_ACCOUNT_FETCH_DASH`. Value: paste the whole JSON file.
3. Delete the downloaded file from the computer.
4. Actions, **Deploy apps.goodwookie.com**, **Run workflow** on main. Then
   `https://apps.goodwookie.com/app-ads.txt` should still show the AdMob
   line, and `https://apps.goodwookie.com/events/current.json` the list.

(Instead of a key, `firebase init hosting:github` from this folder sets up the
same secret by itself; it names it after the project, so rename it or change
the workflow to match.)
