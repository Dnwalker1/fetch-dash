// Store ratings and reminders (13 Dec 2026, review action 4). The phone app
// does the asking (mobile/nudges.ts); this decides when.
//
// Rating: the store's own rating card, at a happy moment (a boss beaten or
// all 3 stars on a level), once the player has finished 5 levels, at most
// every 120 days and 3 times in all. Apple and Google may show it less often.
//
// Reminders: off until the player says yes (offered once, after a Daily Trail
// win; Settings can switch them on or off any time). Each time the game opens
// it replaces the waiting reminders, so they only show if the player hasn't
// come back: one for today's or tomorrow's Daily Trail at 6 PM (with the
// streak, and missions waiting to be claimed), and one 3 days later.

import { dailyDone, dailyOpen, dailyStreak } from './daily';
import { missionsToClaim } from './missions';
import { track } from './analytics';
import type { Progress } from './levels';

interface AppWindow {
  ReactNativeWebView?: { postMessage(msg: string): void };
  __fdApp?: { nudges?: boolean };
  __fetchDashNudges?: { asked(ok: boolean): void };
}
const w = window as unknown as AppWindow;

const RATING_KEY = 'fetch-dash-rating';
const REMIND_KEY = 'fetch-dash-reminders';
const RATING = { minLevels: 5, gapDays: 120, maxAsks: 3 };
const REMIND_HOUR = 18;

/** This phone app can show the rating card and reminders (builds from 13 Dec 2026). */
export function nudgesOn(): boolean {
  return !!w.ReactNativeWebView && w.__fdApp?.nudges === true;
}

function send(msg: Record<string, unknown>): void {
  try {
    w.ReactNativeWebView?.postMessage(JSON.stringify(msg));
  } catch {
    // not in the app
  }
}

function read<T>(k: string): T | undefined {
  try {
    const v = localStorage.getItem(k);
    return v === null ? undefined : (JSON.parse(v) as T);
  } catch {
    return undefined;
  }
}

function write(k: string, v: unknown): void {
  try {
    localStorage.setItem(k, JSON.stringify(v));
  } catch {
    // not remembered
  }
}

// ---------------------------------------------------------------------------
// Rating
// ---------------------------------------------------------------------------

/** After a happy moment: maybe the store's rating card, a moment after the end card shows. */
export function maybeAskRating(p: Progress, why: 'boss' | 'stars', now = Date.now()): boolean {
  if (!nudgesOn() || p.done.length < RATING.minLevels) return false;
  const r = read<{ n: number; last: number }>(RATING_KEY) ?? { n: 0, last: 0 };
  if (r.n >= RATING.maxAsks || now - r.last < RATING.gapDays * 864e5) return false;
  write(RATING_KEY, { n: r.n + 1, last: now });
  track('rating_ask', { why, n: r.n + 1 });
  setTimeout(() => send({ fd: 'review' }), 1500);
  return true;
}

// ---------------------------------------------------------------------------
// Reminders
// ---------------------------------------------------------------------------

export type RemindState = 'on' | 'off' | undefined;

export function remindState(): RemindState {
  const v = read<string>(REMIND_KEY);
  return v === 'on' || v === 'off' ? v : undefined;
}

/** Whether to offer reminders now (once, after a Daily Trail win). */
export function shouldOfferReminders(): boolean {
  return nudgesOn() && remindState() === undefined;
}

/** Turns reminders on (the phone asks for permission) or off. `done` gets the result. */
export function setReminders(on: boolean, p: Progress, pet: string, done?: (on: boolean) => void): void {
  if (!on) {
    write(REMIND_KEY, 'off');
    send({ fd: 'reminders', type: 'off' });
    track('reminders', { on: false });
    done?.(false);
    return;
  }
  w.__fetchDashNudges = {
    asked(ok: boolean) {
      write(REMIND_KEY, ok ? 'on' : 'off');
      track('reminders', { on: ok });
      if (ok) planReminders(p, pet);
      done?.(ok);
    },
  };
  send({ fd: 'reminders', type: 'ask' });
}

/** 6 PM local today if that's still an hour away and today's trail isn't done, else 6 PM tomorrow. */
export function nextEvening(now: Date, doneToday: boolean): Date {
  const d = new Date(now);
  d.setHours(REMIND_HOUR, 0, 0, 0);
  if (doneToday || d.getTime() - now.getTime() < 3600_000) d.setDate(d.getDate() + 1);
  return d;
}

/** What the reminders will say, for this player now. */
export function reminderPlan(p: Progress, pet: string, now = new Date()): { at: string; title: string; body: string }[] {
  const who = pet.trim() || 'Your pet';
  const done = dailyDone(p);
  const streak = dailyStreak(p);
  const claim = missionsToClaim(p, now);
  const first = nextEvening(now, done);
  const missions = claim ? ` ${claim === 1 ? 'A mission reward is' : `${claim} mission rewards are`} waiting too.` : '';
  const items = [];
  if (dailyOpen(p)) {
    items.push({
      at: first.toISOString(),
      title: streak > 0 ? `🔥 Keep ${who}'s ${streak}-day streak going` : "Today's Daily Trail is ready",
      body: `A new trail and a treat bonus are waiting in Fetch Dash.${missions}`,
    });
  } else if (claim) {
    items.push({ at: first.toISOString(), title: 'Mission rewards are waiting', body: `${who} has treats to collect in Fetch Dash.` });
  }
  const later = new Date(first);
  later.setDate(later.getDate() + 3);
  items.push({ at: later.toISOString(), title: `${who} wants to play fetch!`, body: 'A new Daily Trail is waiting for you.' });
  return items;
}

/** Replaces the waiting reminders (each time the game opens the home screen). */
export function planReminders(p: Progress, pet: string): void {
  if (!nudgesOn() || remindState() !== 'on') return;
  send({ fd: 'reminders', type: 'plan', items: reminderPlan(p, pet) });
}
