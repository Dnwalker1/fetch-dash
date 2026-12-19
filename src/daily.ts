import { LEVELS, type Progress } from './levels';
import type { PowerKind } from './art/powers';

/**
 * Daily Trail (Round 3b): one short run a day, the same for everyone on the
 * same date. The day picks a trail (one the player has opened) and a free
 * bonus to start with. Finishing it pays treats into the jar, more for each
 * day in a row (the streak), once a day. It never changes the trail's own
 * best score, stars or letters.
 */

export interface DailyRun {
  /** the date, YYYY-MM-DD in the player's own time */
  date: string;
  level: number;
  /** the free bonus it starts with */
  power: PowerKind;
  goalMeters: number;
}

/** What the jar gets for finishing: a base plus a step for each day of the streak, up to a cap. */
export const DAILY_REWARD = { base: 40, perDay: 20, maxDays: 5 };
/** The Daily Trail opens once this many levels are done. */
export const DAILY_AFTER = 3;

const POWERS_BY_DAY: PowerKind[] = ['zoomies', 'magnet', 'shield', 'double'];

export function dayKey(d = new Date()): string {
  const m = `${d.getMonth() + 1}`.padStart(2, '0');
  const day = `${d.getDate()}`.padStart(2, '0');
  return `${d.getFullYear()}-${m}-${day}`;
}

function yesterday(): string {
  const d = new Date();
  d.setDate(d.getDate() - 1);
  return dayKey(d);
}

/** A steady number from the date (the same date always gives the same run). */
function hash(s: string): number {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619);
  return h >>> 0;
}

export function dailyOpen(p: Progress): boolean {
  return p.done.length >= DAILY_AFTER;
}

/**
 * Today's run. The trail comes from the levels the player has opened, so
 * someone further along can get any of theirs; the bonus and length come from
 * the date alone.
 */
export function todaysRun(p: Progress): DailyRun {
  const date = dayKey();
  const h = hash(date);
  // a level already won, so the Daily Trail is never the level Play starts
  // next (Don, 14 Dec: that looked like Play starting the Daily Trail again)
  const open = LEVELS.filter((l) => l.id <= p.unlocked);
  const won = open.filter((l) => p.done?.includes(l.id));
  const pool = won.length ? won : open;
  const level = pool[h % pool.length]?.id ?? 1;
  return { date, level, power: POWERS_BY_DAY[(h >>> 8) % POWERS_BY_DAY.length], goalMeters: 450 + ((h >>> 16) % 4) * 50 };
}

export function dailyDone(p: Progress): boolean {
  return p.daily?.last === dayKey();
}

/** The streak as it stands today: still going if the last one was today or yesterday. */
export function dailyStreak(p: Progress): number {
  const d = p.daily;
  if (!d) return 0;
  return d.last === dayKey() || d.last === yesterday() ? d.streak : 0;
}

/** Records today's finish (once a day) and returns the treats it pays, 0 if it was already done. */
export function finishDaily(p: Progress): number {
  const today = dayKey();
  if (p.daily?.last === today) return 0;
  const streak = p.daily?.last === yesterday() ? p.daily.streak + 1 : 1;
  p.daily = { last: today, streak, best: Math.max(streak, p.daily?.best ?? 0) };
  const reward = DAILY_REWARD.base + DAILY_REWARD.perDay * Math.min(streak, DAILY_REWARD.maxDays);
  p.bonusTreats += reward;
  return reward;
}
