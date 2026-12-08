// backend/fetchDashPets.js
// FETCH DASH: FREE HERO PORTRAITS PER PET (25 Nov 2026).
//
// Don's rule: 3 free portraits per pet, for up to 3 pets, so 9 per player.
// A pet is told apart by its name, the one lettered on the portrait: "Chewy",
// "chewy " and "CHEWY!" are one pet. Only portraits that came out count.
// Renaming one pet can reach 9 for it; the 9 cap is what holds the cost.
//
// Plain functions with no Wix imports, used by appBackend.js. The game has the
// same rule and the same petKey in src/hero/store.ts, so change both together.

export const PORTRAITS_PER_PET = 3;
export const MAX_PETS = 3;
export const TOTAL_PORTRAITS = PORTRAITS_PER_PET * MAX_PETS;

/** One pet, one key: lower case, letters and digits only. "" for no name. */
export function petKey(name) {
  return String(name ?? '')
    .normalize('NFKC')
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, '');
}

/** The pet a design request is for: `pet` from the game, or the lettered
 * name (`text`) from a game build older than this rule. */
export function petNameFrom(body) {
  const raw = typeof body?.pet === 'string' && body.pet.trim() ? body.pet : body?.text;
  return String(raw ?? '').replace(/\s+/g, ' ').trim().slice(0, 40);
}

/**
 * Counts the player's portraits per pet.
 *   designIds  - every portrait that came out (FetchDashPlayers.countedDesigns)
 *   namesById  - { designId: pet name } (FetchDashPlayers.designPets)
 * Returns { "chewy": { name: "Chewy", used: 2 }, ... }. A portrait with no
 * name on record is counted under "" so it still uses up the 9.
 */
export function tallyPets(designIds, namesById) {
  const pets = {};
  for (const id of designIds) {
    const name = String(namesById?.[id] ?? '').trim();
    const k = petKey(name);
    const p = pets[k] || (pets[k] = { name: '', used: 0 });
    // Keep the name as typed in the game ("Chewy") over the lettered one ("CHEWY")
    if (name && (!p.name || (p.name === p.name.toUpperCase() && name !== name.toUpperCase()))) p.name = name;
    p.used += 1;
  }
  return pets;
}

function used(pets) {
  return Object.values(pets).reduce((n, p) => n + p.used, 0);
}

/** Pets that take one of the 3 places. Unnamed earlier portraits don't. */
function named(pets) {
  return Object.entries(pets).filter(([k]) => k);
}

/**
 * Can this player make a portrait of this pet? null if yes, otherwise the
 * code the game shows its pop-up for:
 *   limit_game - all 9 used
 *   limit_pets - a new name, and 3 pets have portraits already
 *   limit_pet  - this pet has had its 3
 * With no pet name (an upload, before the name is known) only the 9 counts.
 */
export function portraitRefusal(pets, petName, videoEarned = 0) {
  const k = petKey(petName);
  // a new pet when 3 have portraits: no extra portrait opens a 4th place
  if (k && !pets[k] && named(pets).length >= MAX_PETS) return 'limit_pets';
  let code = null;
  if (used(pets) >= TOTAL_PORTRAITS) code = 'limit_game';
  else if (k && pets[k] && pets[k].used >= PORTRAITS_PER_PET) code = 'limit_pet';
  // an extra portrait earned with a video (one a week) covers either limit
  return code && videoLeft(pets, videoEarned) > 0 ? null : code;
}

// ----------------------------------------------------------------------------
// One extra portrait a week for watching a video (Don, 8 Dec 2026)
// ----------------------------------------------------------------------------
// FetchDashPlayers.videoPortraits holds the weeks (the Monday, UTC, as
// "2026-12-07") the player earned one in, as JSON text. Each week's is kept
// until used: an extra portrait goes past a pet's 3 or the 9, for one of the
// player's 3 pets. The video itself can't be checked by the server, the same
// as the game's other reward videos; once a week per phone is the cap.

export const VIDEO_PORTRAITS_PER_WEEK = 1;

/** The week a date is in: its Monday (UTC) as "2026-12-07". */
export function weekOf(now = new Date()) {
  const d = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));
  d.setUTCDate(d.getUTCDate() - ((d.getUTCDay() + 6) % 7));
  return d.toISOString().slice(0, 10);
}

/** The weeks on a FetchDashPlayers row (none if missing or unreadable). */
export function readVideoWeeks(row) {
  try {
    const v = JSON.parse(String(row?.videoPortraits || '[]'));
    return Array.isArray(v) ? v.filter((w) => typeof w === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(w)) : [];
  } catch (e) {
    return [];
  }
}

/** Extra portraits already made: past a pet's 3, or past the 9, whichever is more. */
function videoSpent(pets) {
  const overPets = named(pets).reduce((n, [, p]) => n + Math.max(0, p.used - PORTRAITS_PER_PET), 0);
  return Math.max(overPets, used(pets) - TOTAL_PORTRAITS);
}

/** Extra portraits earned and not used yet. */
export function videoLeft(pets, earned) {
  return Math.max(0, Number(earned || 0) - videoSpent(pets));
}

/** The weeks with this one added, or null if this week's is already earned. */
export function earnVideoWeek(weeks, now = new Date()) {
  const wk = weekOf(now);
  if (weeks.includes(wk)) return null;
  return [...weeks, wk].slice(-60);
}

/** When the next one can be earned: now, or next Monday 00:00 UTC. */
function nextVideoAt(weeks, now = new Date()) {
  if (!weeks.includes(weekOf(now))) return null;
  const d = new Date(weekOf(now) + 'T00:00:00Z');
  d.setUTCDate(d.getUTCDate() + 7);
  return d.toISOString();
}

export function refusalMessage(code, petName) {
  const name = String(petName || '').trim() || 'This pet';
  if (code === 'limit_pet') return `${name} has had all ${PORTRAITS_PER_PET} free hero portraits.`;
  if (code === 'limit_pets') return `That's free hero portraits for ${MAX_PETS} pets already.`;
  return `That's all ${TOTAL_PORTRAITS} free hero portraits for this game.`;
}

/** The game's part of the allowance (GET /allowance, GET /designs/<id>). */
export function allowanceFields(pets, videoWeeks = null, now = new Date()) {
  const n = used(pets);
  const video = Array.isArray(videoWeeks)
    ? {
        // extra portraits for a video: left to use, and whether this week's can be earned
        videoPortraitsLeft: videoLeft(pets, videoWeeks.length),
        videoPortraitReady: !videoWeeks.includes(weekOf(now)),
        videoPortraitNext: nextVideoAt(videoWeeks, now)
      }
    : {};
  return {
    ...video,
    portraitsUsed: n,
    portraitsLeft: Math.max(0, TOTAL_PORTRAITS - n),
    portraitsLimit: TOTAL_PORTRAITS,
    portraitsPerPet: PORTRAITS_PER_PET,
    maxPets: MAX_PETS,
    pets: named(pets).map(([, p]) => ({
      name: p.name,
      used: Math.min(p.used, PORTRAITS_PER_PET),
      left: Math.max(0, PORTRAITS_PER_PET - p.used)
    }))
  };
}

// ============================================================================
// SHIRT LINKS (8 Dec 2026)
// ============================================================================
// The game's end card links to the Design Your Pet page with ?design=<id>, so
// the player's own hero portrait opens ready to put on a shirt. Only a game
// portrait opens that way, only while the server still has it (7 days), and
// never one whose pet name is also a brand or character: the player ticked
// "for personal use only" for those, so they are never printed.

export const SHIRT_LINK_DAYS = 7;
const SHOWABLE = ['ready', 'flagged', 'ordered'];

/** Design IDs made after the "personal use only" tick (FetchDashPlayers.personalUseDesigns). */
export function readPersonalUse(row) {
  try {
    const v = JSON.parse(String(row?.personalUseDesigns || '[]'));
    return Array.isArray(v) ? v.map(String) : [];
  } catch (e) {
    return [];
  }
}

/** The list with this design added (kept to the last 60). */
export function addPersonalUse(list, designId) {
  const id = String(designId || '');
  if (!id) return list;
  return [...list.filter((x) => x !== id), id].slice(-60);
}

/**
 * Why a design can't be opened from a shirt link, or null if it can.
 * `design` is the PetDesigns row (or null), `isGame` whether its owner is a game player.
 */
export function shirtLinkProblem(design, { isGame = false, personalUse = [], now = new Date() } = {}) {
  if (!design || !isGame) return 'not_found';
  if (!SHOWABLE.includes(design.status) || !design.previewArtUrl) return 'not_ready';
  const age = now.getTime() - new Date(design._createdDate).getTime();
  if (!(age >= 0) || age > SHIRT_LINK_DAYS * 24 * 60 * 60 * 1000) return 'expired';
  if (personalUse.includes(String(design._id))) return 'personal_use';
  return null;
}

/** Words for the page, for each shirt link problem. */
export function shirtLinkMessage(code) {
  if (code === 'expired') return 'That hero portrait has expired. Make a new design below, or save the picture from the game.';
  if (code === 'personal_use') return "That hero portrait is for personal use only, so it can't go on a shirt. Make a new design below.";
  if (code === 'not_ready') return "That hero portrait isn't ready. Make a new design below.";
  return "We couldn't find that hero portrait. Make a new design below.";
}
