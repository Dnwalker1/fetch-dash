// Cloud save (13 Dec 2026, review action 3). A reinstall or a new phone
// should never cost a player their levels, their wardrobe or the treats they
// paid for.
//
// What: the game's own saved settings (the keys in BACKED_UP) as one small
// JSON copy, without pictures: any text longer than MAX_TEXT (a portrait or a
// My Pet picture) is left out, so a copy is a few kilobytes.
//
// Where: goodwookie.com (backend/fetchDashSave.js), under the same player ID
// the free portraits use. On Android that ID survives a reinstall, and on
// iPhone it's kept in the Keychain, so the same phone finds its copy again.
// A new phone gets the copy with a move code (Settings, "Move to a new phone").
//
// When: a minute after something changes, and when the app goes to the
// background. Nothing is sent until this install has checked for an older
// copy, so a fresh install can't wipe a good copy before the player is asked.
//
// The routes only exist once Don has pasted the site pack
// (/mnt/project-files/wix-backend-2026-12-13-cloud-save/). Until then every
// call quietly fails and the game plays as before.

import { LIVE, call, type Json } from './hero/api';
import { track } from './analytics';

/** The saved settings that make up a player's game. Not: pictures, caches, daily counters. */
const BACKED_UP = [
  'fetch-dash-progress',
  'fetch-dash-progress-before-lap',
  'fetch-dash-best',
  'fetch-dash-wardrobe',
  'fetch-dash-topper',
  'fetch-dash-missions',
  'fetch-dash-events',
  'fetch-dash-races',
  'fetch-dash-access',
  'fetch-dash-awards',
  'fetch-dash-coupons',
  'fetch-dash-purchases',
  'fetch-dash-packs',
  'fetch-dash-letter-replay',
  'fetch-dash-tutorial-done',
  'fetch-dash-pet',
  'fetch-dash-sloth',
  'fetch-dash-hero',
  'fetch-dash-pets',
  'fetch-dash-pet-heroes',
  'fetch-dash-pet-designed',
  'fetch-dash-name-ack',
  'fetch-dash-age',
  'fetch-dash-age-asked',
  'fetch-dash-muted',
  'fetch-dash-music',
] as const;

/** Longer text than this is a picture (a data: address), and stays on the phone. */
const MAX_TEXT = 2000;
/** The most the server keeps for one player. */
const MAX_COPY = 100_000;
const CHECKED_KEY = 'fetch-dash-backup-checked';
const SENT_KEY = 'fetch-dash-backup-sent';
const EVERY_MS = 60_000;
const ASK_MS = 6000;

export interface Copy {
  v: 1;
  keys: Record<string, string>;
}

/** What a copy holds, for the "Welcome back" card. */
export interface CopySummary {
  level: number;
  levelsDone: number;
  treats: number;
  pet: string;
  savedAt?: string;
}

function get(k: string): string | null {
  try {
    return localStorage.getItem(k);
  } catch {
    return null;
  }
}

function set(k: string, v: string): void {
  try {
    localStorage.setItem(k, v);
  } catch {
    // storage full or blocked
  }
}

/** Leaves pictures out of a saved value (any string longer than MAX_TEXT). */
function slim(v: unknown): unknown {
  if (typeof v === 'string') return v.length > MAX_TEXT ? undefined : v;
  if (Array.isArray(v)) return v.map(slim);
  if (v && typeof v === 'object') {
    const o: Record<string, unknown> = {};
    for (const [k, x] of Object.entries(v)) {
      const s = slim(x);
      if (s !== undefined) o[k] = s;
    }
    return o;
  }
  return v;
}

/** This phone's game as a copy. */
export function makeCopy(): Copy {
  const keys: Record<string, string> = {};
  for (const k of BACKED_UP) {
    const raw = get(k);
    if (raw === null) continue;
    let v = raw;
    try {
      v = JSON.stringify(slim(JSON.parse(raw)));
    } catch {
      // plain text ("1", "18+"): kept as it is
      if (raw.length > MAX_TEXT) continue;
    }
    keys[k] = v;
  }
  return { v: 1, keys };
}

function isCopy(c: unknown): c is Copy {
  if (!c || typeof c !== 'object') return false;
  const keys = (c as Copy).keys;
  return (c as Copy).v === 1 && !!keys && typeof keys === 'object' && Object.values(keys).every((x) => typeof x === 'string');
}

function parse(data: unknown): Copy | undefined {
  try {
    const c = typeof data === 'string' ? JSON.parse(data) : data;
    return isCopy(c) ? c : undefined;
  } catch {
    return undefined;
  }
}

export function summarize(c: Copy): CopySummary {
  let p: { current?: number; done?: number[]; bonusTreats?: number } = {};
  let pet = '';
  try {
    p = JSON.parse(c.keys['fetch-dash-progress'] ?? '{}');
  } catch {
    // an empty copy
  }
  try {
    pet = String(JSON.parse(c.keys['fetch-dash-hero'] ?? '{}').name ?? '');
  } catch {
    // no name
  }
  return {
    level: Number(p.current) || 1,
    levelsDone: Array.isArray(p.done) ? p.done.length : 0,
    treats: Number(p.bonusTreats) || 0,
    pet,
  };
}

/** How much a game holds, to tell a real game from a new install. */
function weight(c: Copy): number {
  const s = summarize(c);
  return s.levelsDone * 1000 + s.treats;
}

/** Puts a copy on this phone. The page reloads after, so every part of the game reads it fresh. */
export function applyCopy(c: Copy): void {
  for (const k of BACKED_UP) {
    const v = c.keys[k];
    if (typeof v === 'string') set(k, v);
  }
  set(CHECKED_KEY, '1');
  // what's on the phone now is what the server has: no need to send it back
  set(SENT_KEY, JSON.stringify(makeCopy()));
}

let timer: number | undefined;
let sending = false;

/** Sends this phone's game if it changed since the last copy. */
export async function backupNow(force = false): Promise<boolean> {
  if (!LIVE || sending || get(CHECKED_KEY) !== '1') return false;
  const data = JSON.stringify(makeCopy());
  if (data.length > MAX_COPY) return false;
  if (!force && data === get(SENT_KEY)) return true;
  sending = true;
  try {
    const r = await call('/fetchDashSave', { method: 'POST', body: JSON.stringify({ data }) });
    if (r.ok !== true) return false;
    set(SENT_KEY, data);
    return true;
  } catch {
    return false;
  } finally {
    sending = false;
  }
}

/** The copy the server holds for this phone, if any (undefined when it can't be asked). */
async function serverCopy(): Promise<{ copy: Copy | null; savedAt?: string } | undefined> {
  try {
    const r = (await Promise.race([
      call('/fetchDashSave', { method: 'GET' }),
      new Promise<Json>((resolve) => setTimeout(() => resolve({}), ASK_MS)),
    ])) as Json;
    if (r.ok !== true) return undefined;
    return { copy: parse(r.data) ?? null, savedAt: typeof r.savedAt === 'string' ? r.savedAt : undefined };
  } catch {
    return undefined;
  }
}

/**
 * At launch, before anything else (GameScene): has this phone checked for an
 * older copy yet? If not, and the server holds one with more in it than the
 * phone, `offer` is called with it, to ask the player. `done` runs after,
 * either way. Then copies start going up.
 */
export function checkBackup(offer: (c: Copy, s: CopySummary, done: () => void) => void, done: () => void): void {
  if (!LIVE || get(CHECKED_KEY) === '1') {
    startBackups();
    return done();
  }
  void serverCopy().then((r) => {
    // couldn't ask (offline, or the site pack isn't pasted yet): ask again next launch
    if (!r) return done();
    const here = makeCopy();
    if (r.copy && weight(r.copy) > weight(here)) {
      track('backup_found');
      offer(r.copy, { ...summarize(r.copy), savedAt: r.savedAt }, () => {
        set(CHECKED_KEY, '1');
        startBackups();
        done();
      });
      return;
    }
    set(CHECKED_KEY, '1');
    startBackups();
    done();
  });
}

/** Copies go up a minute after a change, and when the app goes to the background. */
function startBackups(): void {
  if (!LIVE || timer !== undefined) return;
  timer = window.setInterval(() => void backupNow(), EVERY_MS);
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'hidden') void backupNow();
  });
}

// ---------------------------------------------------------------------------
// Moving to a new phone
// ---------------------------------------------------------------------------

export type MoveError = 'network' | 'no_code' | 'bad_code' | 'empty';

/** A one-time move code for this phone's game (good for 24 hours). */
export async function makeMoveCode(): Promise<{ code: string } | { error: MoveError }> {
  if (!LIVE) return { error: 'network' };
  // make sure the server's copy is the latest first
  set(CHECKED_KEY, '1');
  if (!(await backupNow(true))) return { error: 'network' };
  try {
    const r = await call('/fetchDashMoveCode', { method: 'POST', body: '{}' });
    if (r.ok === true && typeof r.code === 'string') {
      track('move_code_made');
      return { code: r.code };
    }
    return { error: r.code === 'no_save' ? 'empty' : 'network' };
  } catch {
    return { error: 'network' };
  }
}

/** The copy behind a move code from another phone. */
export async function claimMoveCode(code: string): Promise<{ copy: Copy; summary: CopySummary } | { error: MoveError }> {
  const clean = code.toUpperCase().replace(/[^A-Z0-9]/g, '');
  if (clean.length < 8) return { error: 'bad_code' };
  try {
    const r = await call('/fetchDashMoveClaim', { method: 'POST', body: JSON.stringify({ code: clean }) });
    const copy = r.ok === true ? parse(r.data) : undefined;
    if (copy) {
      track('move_code_used');
      return { copy, summary: summarize(copy) };
    }
    return { error: r.code === 'bad_code' ? 'bad_code' : 'network' };
  } catch {
    return { error: 'network' };
  }
}

export function moveCodeOn(): boolean {
  return LIVE;
}
