// Settings that can change without a store update (13 Dec 2026).
//
// Don sets them in the Firebase console (Remote Config); the phone app fetches
// them (mobile/remote.ts) and hands them to the game. The last values are kept
// on the phone, so they hold from the very start of the next launch. Every
// value is checked here: one that is missing, the wrong type or out of its
// range keeps the game's own value. On the web the game's own values are used.
//
// Keys and what each does: docs/remote-config.md.

type Num = { def: number; min: number; max: number };

const NUMS = {
  save_me_treats: { def: 200, min: 0, max: 2000 },
  video_treats: { def: 10, min: 1, max: 100 },
  videos_per_day: { def: 5, min: 0, max: 20 },
} satisfies Record<string, Num>;

const BOOLS = { coupons_on: true, event_off: false, three_d_on: true };
const STRINGS = { home_message: '' };

type NumKey = keyof typeof NUMS;
type BoolKey = keyof typeof BOOLS;
type StrKey = keyof typeof STRINGS;

const KEY = 'fetch-dash-remote';
let raw: Record<string, unknown> = {};

function saved(): Record<string, unknown> {
  try {
    const v = JSON.parse(localStorage.getItem(KEY) ?? 'null');
    return v && typeof v === 'object' ? v : {};
  } catch {
    return {};
  }
}

const listeners = new Set<() => void>();

function set(v: unknown): void {
  if (!v || typeof v !== 'object') return;
  raw = { ...(v as Record<string, unknown>) };
  try {
    localStorage.setItem(KEY, JSON.stringify(raw));
  } catch {
    // kept for this launch only
  }
  listeners.forEach((fn) => fn());
}

export function remoteNum(k: NumKey): number {
  const d = NUMS[k];
  const v = raw[k];
  if (typeof v !== 'number' || !Number.isFinite(v)) return d.def;
  return Math.min(d.max, Math.max(d.min, Math.round(v)));
}

export function remoteBool(k: BoolKey): boolean {
  const v = raw[k];
  return typeof v === 'boolean' ? v : BOOLS[k];
}

export function remoteStr(k: StrKey): string {
  const v = raw[k];
  // one short line of plain text (the home screen escapes it), at most 140 characters
  return typeof v === 'string' ? v.replace(/\s+/g, ' ').trim().slice(0, 140) : STRINGS[k];
}

/** Runs when new values arrive (the home screen redraws its note). */
export function onRemote(fn: () => void): () => void {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

interface AppWindow {
  ReactNativeWebView?: { postMessage(msg: string): void };
  __fdRemote?: unknown;
  __fetchDashRemote?: { set(v: unknown): void };
}

if (typeof window !== 'undefined') {
  const w = window as unknown as AppWindow;
  raw = saved();
  w.__fetchDashRemote = { set };
  if (w.__fdRemote) set(w.__fdRemote);
  // the app may have fetched new values while the page loaded
  try {
    w.ReactNativeWebView?.postMessage('{"fd":"remote","type":"hello"}');
  } catch {
    // not in the app
  }
}
