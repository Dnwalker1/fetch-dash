// Friend races (Dec 17 2026, review: social).
//
// A player who finishes a level can challenge a friend: the game makes a
// short code that holds the level, the finish time, how the pace went along
// the way (8 points) and the pet's name. It goes out as a link
// (apps.goodwookie.com/race/#<code>) in a message from the share sheet. The
// friend opens it in Fetch Dash and races a see-through ghost that keeps that
// pace on the same trail.
//
// Nothing goes to a server: the whole race is in the code, after the # of the
// link, which browsers never send to the site. No accounts, no friend list.
// Players under 13 (or who haven't said their age) send no name.

import { track } from './analytics';
import { GHOST_STEP_MS, type Ghost } from './ghost';
import { needsGrownUp } from './hero/age';

export const RACE_LINK = 'https://apps.goodwookie.com/race/#';
const KEY = 'fetch-dash-races';
const KEEP = 12;
const SPLITS = 8;

export interface Race {
  level: number;
  /** finish time, ms */
  ms: number;
  /** share of the trail run at 1/9, 2/9 ... 8/9 of the time, 0-255 */
  splits: number[];
  /** the pet's name ('' when the sender was a child) */
  name: string;
  cat: boolean;
}

/** A race someone sent, and how it went. */
export interface RaceRec extends Race {
  code: string;
  got: number;
  /** best try so far: ms to the finish, or 0 = didn't finish */
  tried?: number;
  won?: boolean;
  seen?: boolean;
}

// ---------- the code ----------

const B64 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_';

function toB64(bytes: number[]): string {
  let out = '';
  for (let i = 0; i < bytes.length; i += 3) {
    const n = (bytes[i] << 16) | ((bytes[i + 1] ?? 0) << 8) | (bytes[i + 2] ?? 0);
    const chars = Math.ceil(((Math.min(3, bytes.length - i)) * 8) / 6);
    for (let k = 0; k < chars; k++) out += B64[(n >> (18 - 6 * k)) & 63];
  }
  return out;
}

function fromB64(s: string): number[] | undefined {
  const bytes: number[] = [];
  for (let i = 0; i < s.length; i += 4) {
    const chunk = s.slice(i, i + 4);
    let n = 0;
    for (let k = 0; k < 4; k++) {
      const v = k < chunk.length ? B64.indexOf(chunk[k]) : 0;
      if (v < 0) return undefined;
      n = (n << 6) | v;
    }
    const got = Math.floor((chunk.length * 6) / 8);
    for (let k = 0; k < got; k++) bytes.push((n >> (16 - 8 * k)) & 255);
  }
  return bytes;
}

function cleanName(s: string): string {
  return s.replace(/[^\p{L}\p{N} '.-]/gu, '').replace(/\s+/g, ' ').trim().slice(0, 14);
}

/** v1: [1, level, ms/10 (3 bytes), flags, 8 splits, name length, name UTF-8..., check] */
export function encodeRace(r: Race): string {
  const name = Array.from(new TextEncoder().encode(cleanName(r.name))).slice(0, 28);
  const cs = Math.max(1, Math.min(0xffffff, Math.round(r.ms / 10)));
  const b = [1, r.level & 255, (cs >> 16) & 255, (cs >> 8) & 255, cs & 255, r.cat ? 1 : 0, ...r.splits.slice(0, SPLITS).map((x) => Math.max(0, Math.min(255, Math.round(x)))), name.length, ...name];
  b.push(b.reduce((a, x) => (a + x) & 255, 7));
  return toB64(b);
}

export function decodeRace(code: string): Race | undefined {
  const s = code.trim().replace(/^.*#/, '').replace(/[^A-Za-z0-9_-]/g, '');
  if (s.length < 20 || s.length > 80) return undefined;
  const b = fromB64(s);
  if (!b || b.length < 16 || b[0] !== 1) return undefined;
  const check = b.pop()!;
  if (b.reduce((a, x) => (a + x) & 255, 7) !== check) return undefined;
  const ms = ((b[2] << 16) | (b[3] << 8) | b[4]) * 10;
  const splits = b.slice(6, 6 + SPLITS);
  const len = b[6 + SPLITS];
  if (6 + SPLITS + 1 + len !== b.length) return undefined;
  let name = '';
  try {
    name = cleanName(new TextDecoder('utf-8', { fatal: true }).decode(new Uint8Array(b.slice(7 + SPLITS))));
  } catch {
    return undefined;
  }
  // a pace that goes backwards, or a run under 5 s, isn't a real run
  if (ms < 5000 || splits.some((x, i) => i > 0 && x < splits[i - 1])) return undefined;
  return { level: b[1], ms, splits, name, cat: (b[5] & 1) === 1 };
}

// ---------- from a run, and back to a ghost ----------

/** The 8 pace points of a run just finished (distance every GHOST_STEP_MS). */
export function splitsOf(d: number[], ms: number, goalPx: number): number[] {
  const out: number[] = [];
  for (let k = 1; k <= SPLITS; k++) {
    const i = Math.min(d.length - 1, Math.round(((k / (SPLITS + 1)) * ms) / GHOST_STEP_MS));
    out.push(Math.round((255 * Math.max(0, Math.min(goalPx, d[i] ?? 0))) / goalPx));
  }
  for (let k = 1; k < out.length; k++) out[k] = Math.max(out[k], out[k - 1]);
  return out;
}

/** The friend's run as a ghost on this trail: straight lines between the pace points. */
export function raceGhost(r: Race, goalPx: number): Ghost {
  const pts: [number, number][] = [[0, 0], ...r.splits.map((s, k): [number, number] => [((k + 1) / (SPLITS + 1)) * r.ms, (s / 255) * goalPx]), [r.ms, goalPx]];
  const d: number[] = [];
  const h: number[] = [];
  for (let t = 0, j = 0; t <= r.ms + GHOST_STEP_MS; t += GHOST_STEP_MS) {
    while (j < pts.length - 2 && pts[j + 1][0] < t) j++;
    const [t0, d0] = pts[j];
    const [t1, d1] = pts[j + 1];
    const f = t1 > t0 ? Math.min(1, Math.max(0, (t - t0) / (t1 - t0))) : 1;
    d.push(Math.round(d0 + (d1 - d0) * f));
    h.push(0);
  }
  return { ms: r.ms, d, h };
}

// ---------- races received ----------

export function loadRaces(): RaceRec[] {
  try {
    const v = JSON.parse(localStorage.getItem(KEY) ?? '[]') as RaceRec[];
    return Array.isArray(v) ? v.filter((r) => r && typeof r.code === 'string' && decodeRace(r.code)) : [];
  } catch {
    return [];
  }
}

function saveRaces(list: RaceRec[]): void {
  try {
    localStorage.setItem(KEY, JSON.stringify(list.slice(0, KEEP)));
  } catch {
    // storage full: the list just isn't kept
  }
}

const listeners = new Set<() => void>();
export function onRacesChange(fn: () => void): () => void {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

/** A code from a link or typed in: kept at the top of the list. Returns the race, or undefined if the code is broken. */
export function addRace(code: string, how: 'link' | 'typed'): RaceRec | undefined {
  const r = decodeRace(code);
  if (!r) return undefined;
  const clean = encodeRace(r);
  const list = loadRaces();
  const old = list.find((x) => x.code === clean);
  const rec: RaceRec = old ?? { ...r, code: clean, got: Date.now() };
  if (!old) track('race_received', { how, level: r.level });
  saveRaces([rec, ...list.filter((x) => x.code !== clean)]);
  listeners.forEach((fn) => fn());
  return rec;
}

export function markRacesSeen(): void {
  const list = loadRaces();
  if (list.some((r) => !r.seen)) saveRaces(list.map((r) => ({ ...r, seen: true })));
}

export function newRaces(): number {
  return loadRaces().filter((r) => !r.seen).length;
}

/** A try at a race: the best one is kept. */
export function raceResult(code: string, finishedMs: number | undefined): RaceRec | undefined {
  const list = loadRaces();
  const rec = list.find((x) => x.code === code);
  if (!rec) return undefined;
  const t = finishedMs ?? 0;
  if (t && (!rec.tried || t < rec.tried)) rec.tried = t;
  else if (rec.tried === undefined) rec.tried = t;
  rec.won = !!rec.tried && rec.tried < rec.ms;
  rec.seen = true;
  saveRaces(list);
  return rec;
}

/** The name to show for a race's ghost. */
export function racer(r: Race): string {
  return r.name || 'Your friend';
}

/** The words that go with a challenge link. */
export function challengeText(r: Race, levelName: string): string {
  const who = r.name ? `${r.name} ran` : 'I ran';
  return `${who} ${levelName} in Fetch Dash in ${(r.ms / 1000).toFixed(1)} s. Can your pet beat that? 🐾 ${RACE_LINK}${encodeRace(r)}`;
}

/** The name the player's own challenges carry (none for children). */
export function senderName(petName: string): string {
  return needsGrownUp() ? '' : cleanName(petName);
}

// ---------- links into the game ----------

interface RaceWindow {
  __fdRaceCode?: string;
  __fetchDashRace?: { open(code: string): void };
}

let opener: ((rec: RaceRec) => void) | undefined;

/** The phone app hands over a race link (fetchdash://race#code) at launch or while the game is open. */
export function startRaces(onOpen: (rec: RaceRec) => void): void {
  opener = onOpen;
  const w = window as unknown as RaceWindow;
  w.__fetchDashRace = {
    open(code: string) {
      const rec = addRace(code, 'link');
      if (rec) opener?.(rec);
    },
  };
  const first = w.__fdRaceCode ?? (location.hash.length > 20 ? location.hash : undefined);
  if (first) w.__fetchDashRace.open(first);
}
