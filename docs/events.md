# Seasonal events

A seasonal event runs for a few weeks. Its item (Spring Fling's blossom)
turns up in place of some treats on every trail. Players fill a reward track,
get one event mission a day, and earn a trophy. When the event ends, rewards
they reached are theirs, and leftover items turn into treats. Event rewards
are earned only; nothing in an event can be bought.

An event is a **pack**: `event.json` plus a few pictures, no code. Packs live
on apps.goodwookie.com, so a new event needs no store update and no app
review. The code that runs every event is already in the game.

## How it works

| Part | File |
| --- | --- |
| The event itself: dates, counting, rewards, the end-of-event payout | `src/season.ts` |
| Items on the trail and catching them | `src/scenes/game/season.ts` (horizon runs: `src/scenes/horizon.ts`) |
| Home button, event card, end-card line, end note | `src/ui/cards.ts` (`openEvent`) |
| Download on the phone | `mobile/events.ts` |
| Packs online | `hosting/public/events/` |
| Pack checker | `tools/check-events.mjs` (`npm run check-events`) |

- **Phone app.** At launch it reads `apps.goodwookie.com/events/current.json`
  (or `fetch-dash-516713.web.app`, the same site, if that address fails).
  A pack whose event is on, or starts within 3 days, is saved into the
  game's folder (`game/events/<id>/`) and shown only once every file has
  arrived. Ended packs are removed. With no network, the saved pack works.
- **Web game** in a browser fetches the pack itself from `VITE_EVENTS_BASE`
  (a built web game defaults to `https://apps.goodwookie.com`; the dev server
  fetches nothing unless it's set).
- **The game checks every value** in the pack and shows nothing it doesn't
  understand. File names must be plain (`blossom.webp`); pictures come only
  from the pack's own folder.
- **Kill switch.** Remote Config `event_off` = true stops an event at once,
  with no update (docs/remote-config.md). Items already counted stay.
- **Progress** is kept per event in `fetch-dash-events` (in cloud save), with
  a copy of the reward track, so the payout still works after the pack is gone.

## Numbers in a pack

| Key | Spring Fling 2027 | Meaning |
| --- | --- | --- |
| `start`, `end` | 2027-03-19, 2027-04-11 | first and last day, phone's own date |
| `perRun` | 15 | items on an average level (85-120% of it; 60% per trail in a Zoomies Run). They are spread over the whole run. |
| `starBonus` | 20 | added for 3 stars on a level |
| `double` | daily, endless | modes where each item counts twice |
| `track` | 100, 250, 500, 800, 1,200 | reward steps (`treats`, `item` = a wardrobe unlock id, `trophy`) |
| `dress` | Hometown, petals | worlds that get the event's weather when they have none |
| `mission` | 30 a day, reward 25 | one event mission a day (`#` in the text is the goal) |
| `payout` | 1 | treats per leftover item when the event ends |

Rough pace (an estimate, to check with analytics `event_step`): about 12
caught per level, the Daily Trail doubled, plus the mission. A few runs a
day (about 100 blossoms) reaches the trophy (1,200) in about two weeks; one
level and the Daily Trail a day (about 55) in about three. The blossom color
(250) comes within the first week either way.

A new wardrobe reward (like `color-blossom`) has to be in the game first
(`src/wardrobe.ts` kind `event`, plus the color in `src/art/specialColors.ts`),
so plan event items one release ahead. Treats and trophies need nothing new.

## Making the next event

1. Copy `hosting/public/events/spring-2027/` to a new id (`summer-2027`).
2. Edit `event.json`: id, name, tagline, dates, item, track, mission.
   Pictures: the item about 56 px (painted at twice game size, `.webp`), the
   icon 128 px. Keep the whole pack under 3 MB.
3. Add it to `current.json` with the same id, dates and `version` 1, listing
   every file. Raise `version` whenever the pack changes after it's out, or
   phones keep the old one.
4. `npm run check-events`, then try it: `npm run dev` with
   `VITE_EVENTS_BASE=http://127.0.0.1:5301` and a static server on
   `hosting/public` (it must send `Access-Control-Allow-Origin: *`), and open
   `?eventDate=<a day of the event>`.
5. Merge to main. The "Deploy apps.goodwookie.com" workflow checks the packs
   and publishes them. Do this at least 3 days before the start.
