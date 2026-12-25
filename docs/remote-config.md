# Settings you can change without a store update

Fetch Dash reads a few settings from **Firebase Remote Config** (Firebase
project `fetch-dash-516713`). Change one in the Firebase console and
players get it the next time they open the app (the app checks at most
every 12 hours). Nothing else changes and no build is needed.

Only builds made after 13 Dec 2026 with the Firebase files read them
(`mobile/remote.ts`, `src/remote.ts`). Older builds keep the values below.

## How to change a setting

1. Firebase console, project Fetch Dash, **Remote Config** (under Run or
   Engage).
2. **Add parameter**. The key must be exactly as in the table, the data type
   as listed, and the default value what you want players to get.
3. **Publish changes**. Firebase keeps every version, so you can roll back
   any time.

Leave a key out to keep the game's own value. A value that's the wrong
type or out of range is ignored (the game keeps its own) or held to the
range limit.

## The settings

| Key | Type | Game's value | Range | What it does |
|---|---|---|---|---|
| `ad_min_gap_seconds` | Number | 180 | 60 to 1800 | Shortest time between two between-runs ads |
| `ad_free_breaks` | Number | 2 | 1 to 10 | Breaks between runs each launch before the first ad can show |
| `ad_revenue_events` | Boolean | true | | Sends each ad's earnings to Analytics as `ad_impression` (turn off if they're counted twice) |
| `save_me_treats` | Number | 200 | 0 to 2000 | What Save me costs in treats |
| `video_treats` | Number | 10 | 1 to 100 | Treats for one "watch a video" (Treats card, run end card) |
| `videos_per_day` | Number | 5 | 0 to 20 | Videos a day on the Treats card |
| `coupons_on` | Boolean | true | | false hides "Get my coupon" (to pause coupons). It can't turn coupons on in a build without them |
| `event_off` | Boolean | false | | true stops the seasonal event that is running (src/season.ts): its button, items and decorations go at the next launch. Rewards already earned stay |
| `three_d_on` | Boolean | true | | false hides the "3D ▶" button on the trail map (if the 3D levels cause trouble on players' phones). The 2D levels stay. Builds from 1.3.0 on |
| `home_message` | String | (empty) | 140 characters | A short note at the top of the home screen. Closed, it stays away until the text changes. Plain text only. The getting-started note goes first while a player still has it |

## Ideas for using them

- A weekend event: `video_treats` 20 and `home_message` "Double video
  treats this weekend!", then set them back on Monday.
- Fewer ads if reviews complain: `ad_min_gap_seconds` 300.
- Test a cheaper Save me with some players: Remote Config **Conditions**
  (for example by country or a random percentile) or **A/B Testing**.

## Privacy

Remote Config uses the Firebase installation ID to fetch settings. It
doesn't send names, pet names, photos or ages, and it's not used for ads.
It runs for every player (as crash reports do), since the settings shape
the game itself.
