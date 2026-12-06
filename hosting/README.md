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
