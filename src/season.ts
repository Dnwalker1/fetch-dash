// Seasonal events (review action 10, 16 Dec 2026; plan: "Seasonal events plan:
// spring first"). An event is a small download: one settings file
// (event.json) and its pictures, never code. The phone app fetches the pack
// a few days before it starts (mobile/events.ts) and hands it to the game
// (window.__fdEvent). On the web the game fetches it itself.
//
// While an event runs, some treats on every trail are the event's item
// (Spring Fling: blossoms). Collecting them climbs the event's reward track.
// A 3-star finish adds a bonus, and the Daily Trail and Zoomies Run count
// double. One event mission a day. When the event ends, reached rewards that
// weren't claimed are given, and the items past the last reward step turn
// into treats. Rewards are earned only, never sold.
//
// Saved on the phone (and in cloud save) under fetch-dash-events, one record
// per event, which keeps its own copy of the reward track so the pay-out
// works after the pack is gone.

import { dayKey } from './daily';
import { saveProgress, type Progress } from './levels';
import { remoteBool } from './remote';
import { track } from './analytics';
import { grantItem } from './wardrobe';

export interface RewardStep {
  /** items collected to reach it */
  at: number;
  kind: 'treats' | 'item' | 'trophy';
  /** treats it pays (treats, and a chest's treats) */
  treats?: number;
  /** the Wardrobe item it gives (wardrobe.ts UNLOCKS id) */
  item?: string;
  /** what the card says */
  label: string;
}

export interface EventPack {
  id: string;
  version: number;
  name: string;
  tagline: string;
  /** first and last day, the phone's own date (YYYY-MM-DD) */
  start: string;
  end: string;
  /** the thing to collect: its names and picture (a file in the pack) */
  item: { one: string; many: string; art: string; emoji: string };
  /** the pack's button picture (optional) */
  icon?: string;
  /** about how many turn up on one level */
  perRun: number;
  /** extra items for a 3-star finish */
  starBonus: number;
  /** modes where each one counts twice */
  double: ('daily' | 'endless')[];
  track: RewardStep[];
  /** worlds dressed for the event (WORLDS ids), and the weather they get */
  dress?: { worlds: string[]; weather?: 'petals' | 'snow' | 'leaves' };
  /** one a day: collect `goal` of the item (# in the text), for `reward` more of them */
  mission?: { text: string; goal: number; reward: number };
  /** treats for each item past the last step reached, when the event ends */
  payout: number;
}

/** An event the game can show: its settings and where its pictures are. */
export interface LiveEvent {
  pack: EventPack;
  /** folder of the pack's pictures, ending in "/" */
  base: string;
}

// ---------------------------------------------------------------------------
// Reading a pack (every value is checked; anything odd means no event)

const DATE = /^\d{4}-\d{2}-\d{2}$/;

function str(v: unknown, max = 80): string | undefined {
  return typeof v === 'string' && v.length > 0 && v.length <= max ? v : undefined;
}
function int(v: unknown, min: number, max: number): number | undefined {
  return typeof v === 'number' && Number.isInteger(v) && v >= min && v <= max ? v : undefined;
}
/** A picture's file name inside the pack: no folders, no addresses. */
function file(v: unknown): string | undefined {
  const s = str(v, 60);
  return s && /^[a-z0-9][a-z0-9._-]*\.(webp|png)$/i.test(s) ? s : undefined;
}

export function parsePack(raw: unknown): EventPack | undefined {
  if (!raw || typeof raw !== 'object') return undefined;
  const r = raw as Record<string, unknown>;
  const id = str(r.id, 40);
  const name = str(r.name, 40);
  const start = str(r.start);
  const end = str(r.end);
  const item = r.item as Record<string, unknown> | undefined;
  const itemArt = file(item?.art);
  const one = str(item?.one, 20);
  const many = str(item?.many, 20);
  const emoji = str(item?.emoji, 8) ?? '⭐';
  const perRun = int(r.perRun, 1, 60);
  const payout = int(r.payout ?? 1, 0, 20);
  if (!id || !/^[a-z0-9-]+$/.test(id) || !name || !start || !end || !DATE.test(start) || !DATE.test(end) || start > end) return undefined;
  if (!itemArt || !one || !many || perRun === undefined || payout === undefined) return undefined;
  if (!Array.isArray(r.track) || r.track.length < 1 || r.track.length > 10) return undefined;
  const steps: RewardStep[] = [];
  let last = 0;
  for (const s of r.track as Record<string, unknown>[]) {
    const at = int(s?.at, 1, 100000);
    const kind = s?.kind;
    const label = str(s?.label, 60);
    if (at === undefined || at <= last || !label || (kind !== 'treats' && kind !== 'item' && kind !== 'trophy')) return undefined;
    const treats = int(s.treats ?? 0, 0, 10000);
    const it = s.item === undefined ? undefined : str(s.item, 40);
    if (treats === undefined || (kind === 'item' && !it)) return undefined;
    steps.push({ at, kind, treats: treats || undefined, item: it, label });
    last = at;
  }
  const double = (Array.isArray(r.double) ? r.double : []).filter((m): m is 'daily' | 'endless' => m === 'daily' || m === 'endless');
  const d = r.dress as Record<string, unknown> | undefined;
  const dress: EventPack['dress'] = d && Array.isArray(d.worlds)
    ? {
        worlds: d.worlds.filter((w): w is string => typeof w === 'string').map((w) => w.toLowerCase()),
        weather: d.weather === 'petals' || d.weather === 'snow' || d.weather === 'leaves' ? d.weather : undefined,
      }
    : undefined;
  const m = r.mission as Record<string, unknown> | undefined;
  const mText = str(m?.text, 60);
  const mGoal = int(m?.goal, 1, 1000);
  const mReward = int(m?.reward, 1, 1000);
  return {
    id,
    version: int(r.version, 0, 1e6) ?? 1,
    name,
    tagline: str(r.tagline, 120) ?? '',
    start,
    end,
    item: { one, many, art: itemArt, emoji },
    icon: file(r.icon),
    perRun,
    starBonus: int(r.starBonus ?? 0, 0, 500) ?? 0,
    double,
    track: steps,
    dress,
    mission: mText && mGoal && mReward ? { text: mText, goal: mGoal, reward: mReward } : undefined,
    payout,
  };
}

// ---------------------------------------------------------------------------
// Where the pack comes from

type W = Window & {
  __fdEvent?: { pack?: unknown; base?: unknown } | null;
  __fetchDashEvent?: { set(v: unknown): void };
  ReactNativeWebView?: unknown;
};
const w = window as W;

let live: LiveEvent | undefined;
const listeners = new Set<() => void>();

/** Called when an event arrives or goes (the home screen redraws its button). */
export function onEventChange(fn: () => void): () => void {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

function setLive(v: unknown): void {
  const o = v as { pack?: unknown; base?: unknown } | null | undefined;
  const pack = parsePack(o?.pack);
  const base = typeof o?.base === 'string' && o.base.length < 300 ? (o.base.endsWith('/') ? o.base : `${o.base}/`) : undefined;
  live = pack && base ? { pack, base } : undefined;
  if (live) remember(live.pack);
  listeners.forEach((fn) => fn());
}

/**
 * Where the web game looks for packs (the phone app downloads them itself).
 * The dev server only looks when VITE_EVENTS_BASE is set, so the smoke test
 * and everyday work don't call the live site.
 */
const WEB_BASE = (import.meta.env.VITE_EVENTS_BASE as string | undefined) ?? (import.meta.env.PROD ? 'https://apps.goodwookie.com' : undefined);

async function fetchWebEvent(): Promise<void> {
  try {
    const list = (await (await fetch(`${WEB_BASE}/events/current.json`, { cache: 'no-cache' })).json()) as { events?: { id?: unknown }[] };
    const today = eventToday();
    for (const e of list.events ?? []) {
      const id = typeof e.id === 'string' && /^[a-z0-9-]+$/.test(e.id) ? e.id : undefined;
      if (!id) continue;
      const base = `${WEB_BASE}/events/${id}/`;
      const pack = parsePack(await (await fetch(`${base}event.json`, { cache: 'no-cache' })).json());
      if (pack && pack.start <= today && today <= pack.end) {
        setLive({ pack, base });
        return;
      }
    }
  } catch {
    // no event (offline, or none published)
  }
}

/** Starts listening for the app's pack, or fetches one on the web. */
export function startEvents(): void {
  w.__fetchDashEvent = { set: setLive };
  if (w.__fdEvent) setLive(w.__fdEvent);
  else if (!w.ReactNativeWebView && WEB_BASE) void fetchWebEvent();
}

/** Today for events. A dev build can pretend (?eventDate=2027-03-20) to test one. */
export function eventToday(): string {
  if (import.meta.env.DEV) {
    const q = new URLSearchParams(location.search).get('eventDate');
    if (q && DATE.test(q)) return q;
  }
  return dayKey();
}

/** The event on now, if any: its pack is here, it isn't switched off, and today is one of its days. */
export function activeEvent(): LiveEvent | undefined {
  if (!live || remoteBool('event_off')) return undefined;
  const t = eventToday();
  return live.pack.start <= t && t <= live.pack.end ? live : undefined;
}

/** Whole days left, counting today. */
export function daysLeft(pack: EventPack): number {
  const [y, m, d] = pack.end.split('-').map(Number);
  const [ty, tm, td] = eventToday().split('-').map(Number);
  return Math.max(1, Math.round((Date.UTC(y, m - 1, d) - Date.UTC(ty, tm - 1, td)) / 86400000) + 1);
}

// ---------------------------------------------------------------------------
// The player's record of each event

export interface EventRec {
  name: string;
  end: string;
  emoji: string;
  many: string;
  have: number;
  claimed: number[];
  track: RewardStep[];
  payout: number;
  /** treats paid when it ended (set once it's settled) */
  paid?: number;
  trophy?: boolean;
  /** today's event mission */
  mDay?: string;
  mHave?: number;
  mClaimed?: boolean;
}

const KEY = 'fetch-dash-events';

function readAll(): Record<string, EventRec> {
  try {
    const v = JSON.parse(localStorage.getItem(KEY) ?? 'null') as unknown;
    return v && typeof v === 'object' ? (v as Record<string, EventRec>) : {};
  } catch {
    return {};
  }
}

function writeAll(all: Record<string, EventRec>): void {
  try {
    localStorage.setItem(KEY, JSON.stringify(all));
  } catch {
    // kept for this launch only
  }
}

function remember(pack: EventPack): void {
  const all = readAll();
  const r = all[pack.id];
  all[pack.id] = {
    ...r,
    have: r?.have ?? 0,
    claimed: r?.claimed ?? [],
    name: pack.name,
    end: pack.end,
    emoji: pack.item.emoji,
    many: pack.item.many,
    track: pack.track,
    payout: pack.payout,
  };
  writeAll(all);
}

export function eventRec(id: string): EventRec | undefined {
  return readAll()[id];
}

function update(id: string, fn: (r: EventRec) => void): EventRec | undefined {
  const all = readAll();
  const r = all[id];
  if (!r) return undefined;
  fn(r);
  writeAll(all);
  return r;
}

/** Event items collected on the current run (for the end card). */
let runGot = 0;
export function startEventRun(): void {
  runGot = 0;
}
export function eventRunGot(): number {
  return runGot;
}

/** Adds collected items to the running event (and to today's event mission). */
export function addEventItems(n: number): number {
  const ev = activeEvent();
  if (!ev || n <= 0) return 0;
  const today = eventToday();
  const before = eventRec(ev.pack.id)?.have ?? 0;
  const r = update(ev.pack.id, (r) => {
    r.have += n;
    if (r.mDay !== today) {
      r.mDay = today;
      r.mHave = 0;
      r.mClaimed = false;
    }
    r.mHave = (r.mHave ?? 0) + n;
  });
  runGot += n;
  // (counted once a step is reached, not per item)
  const crossed = ev.pack.track.find((s) => before < s.at && (r?.have ?? 0) >= s.at);
  if (crossed) track('event_step', { event: ev.pack.id, at: crossed.at });
  return r?.have ?? 0;
}

/** Rewards (and today's mission) ready to claim in an event. */
export function stepsToClaim(id: string): number {
  const r = eventRec(id);
  if (!r) return 0;
  return r.track.filter((s, i) => r.have >= s.at && !r.claimed.includes(i)).length + (missionReady(id) ? 1 : 0);
}

function give(p: Progress, s: RewardStep, r: EventRec): number {
  const treats = s.treats ?? 0;
  if (s.kind === 'item' && s.item) grantItem(s.item);
  if (s.kind === 'trophy') r.trophy = true;
  p.bonusTreats += treats;
  return treats;
}

/** Claims step i of the running event. */
export function claimStep(p: Progress, id: string, i: number): boolean {
  let ok = false;
  update(id, (r) => {
    const s = r.track[i];
    if (!s || r.have < s.at || r.claimed.includes(i)) return;
    give(p, s, r);
    r.claimed.push(i);
    ok = true;
  });
  if (ok) {
    saveProgress(p);
    track('event_reward', { event: id, step: i });
  }
  return ok;
}

// ---------------------------------------------------------------------------
// The daily event mission

export function missionView(ev: LiveEvent): { text: string; have: number; goal: number; reward: number; done: boolean; claimed: boolean } | undefined {
  const m = ev.pack.mission;
  if (!m) return undefined;
  const r = eventRec(ev.pack.id);
  const today = eventToday();
  const have = r?.mDay === today ? (r.mHave ?? 0) : 0;
  return { text: m.text.replace('#', String(m.goal)), have: Math.min(have, m.goal), goal: m.goal, reward: m.reward, done: have >= m.goal, claimed: r?.mDay === today && !!r.mClaimed };
}

function missionReady(id: string): boolean {
  const ev = activeEvent();
  if (!ev || ev.pack.id !== id) return false;
  const v = missionView(ev);
  return !!v && v.done && !v.claimed;
}

export function claimMission(id: string): boolean {
  const ev = activeEvent();
  const v = ev && ev.pack.id === id ? missionView(ev) : undefined;
  if (!ev || !v || !v.done || v.claimed) return false;
  update(id, (r) => {
    r.mClaimed = true;
    r.have += v.reward;
  });
  track('event_mission', { event: id });
  return true;
}

// ---------------------------------------------------------------------------
// After an event

/**
 * Settles every event that has ended: rewards reached but not claimed are
 * given, and items past the last step reached are paid as treats. Returns
 * what each paid, for a note on the home screen.
 */
export function settleEnded(p: Progress): { name: string; treats: number; emoji: string }[] {
  const today = eventToday();
  const all = readAll();
  const out: { name: string; treats: number; emoji: string }[] = [];
  for (const [id, r] of Object.entries(all)) {
    if (r.paid !== undefined || !(r.end < today)) continue;
    let treats = 0;
    r.track.forEach((s, i) => {
      if (r.have >= s.at && !r.claimed.includes(i)) {
        treats += give(p, s, r);
        r.claimed.push(i);
      }
    });
    const lastAt = r.track.filter((s) => r.have >= s.at).reduce((a, s) => Math.max(a, s.at), 0);
    const extra = Math.max(0, r.have - lastAt) * r.payout;
    p.bonusTreats += extra;
    treats += extra;
    r.paid = treats;
    if (r.have > 0) out.push({ name: r.name, treats, emoji: r.emoji });
    track('event_settled', { event: id, have: r.have, treats });
  }
  if (out.length || Object.values(all).some((r) => r.paid !== undefined)) {
    writeAll(all);
    saveProgress(p);
  }
  return out;
}

/** Trophies from past and present events, for the Awards card. */
export function eventTrophies(): string[] {
  return Object.values(readAll())
    .filter((r) => r.trophy)
    .map((r) => r.name);
}

/** The event's weather for a world, if the event dresses it. */
export function eventWeather(world: string): 'petals' | 'snow' | 'leaves' | undefined {
  const d = activeEvent()?.pack.dress;
  return d && d.worlds.includes(world.toLowerCase()) ? d.weather : undefined;
}

/** What one item is worth in this mode. */
export function eventWorth(mode: 'level' | 'daily' | 'endless' | 'boss'): number {
  const ev = activeEvent();
  if (!ev) return 0;
  return mode !== 'level' && mode !== 'boss' && ev.pack.double.includes(mode) ? 2 : 1;
}
