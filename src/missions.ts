// Missions (7 Dec 2026, launch checklist s7): small goals that pay treats.
//
// Every day 3 daily missions, and every week (Monday to Sunday) 3 bigger
// weekly ones, picked from the lists below by the date, so they are the same
// for everyone on the same day. Runs, boss chases, the Daily Trail and bonus
// rounds move them along (recordRun / recordBonus in awards.ts call in here).
// A finished mission waits on the Missions card until the player taps Claim,
// which puts its treats in the jar. Unclaimed ones go when the day or week
// ends, like the missions themselves.
//
// What they pay: a run catches 40-120 treats, so a day's three missions
// (75 treats) are about one more good run, and the week's three (450) are a
// fair step toward the 3,000-treat coupon without replacing play.
//
// Kept on the phone only (localStorage), like the achievements' counts.

import { DAILY_AFTER, dayKey } from './daily';
import type { RunResult } from './awards';
import { saveProgress, type Progress } from './levels';
import { track } from './analytics';

/** What moves a mission along. */
type Count = 'runs' | 'wins' | 'clean' | 'treats' | 'meters' | 'powers' | 'calls' | 'daily' | 'boss' | 'bonus';

interface MissionDef {
  key: string;
  count: Count;
  goal: number;
  /** what the card says; # is the goal */
  text: string;
}

const DAILY: MissionDef[] = [
  { key: 'd_treats', count: 'treats', goal: 150, text: 'Catch # treats' },
  { key: 'd_runs', count: 'runs', goal: 5, text: 'Go for # runs' },
  { key: 'd_wins', count: 'wins', goal: 2, text: 'Finish # levels' },
  { key: 'd_clean', count: 'clean', goal: 1, text: 'Finish a level without a bump' },
  { key: 'd_meters', count: 'meters', goal: 2500, text: 'Run # meters' },
  { key: 'd_powers', count: 'powers', goal: 2, text: 'Use # power bonuses' },
  { key: 'd_calls', count: 'calls', goal: 3, text: 'Call your pet back # times' },
  { key: 'd_daily', count: 'daily', goal: 1, text: 'Finish the Daily Trail' },
  { key: 'd_bonus', count: 'bonus', goal: 1, text: 'Play a bonus game' },
];

const WEEKLY: MissionDef[] = [
  { key: 'w_treats', count: 'treats', goal: 1200, text: 'Catch # treats' },
  { key: 'w_wins', count: 'wins', goal: 12, text: 'Finish # levels' },
  { key: 'w_clean', count: 'clean', goal: 5, text: 'Finish # levels without a bump' },
  { key: 'w_meters', count: 'meters', goal: 20000, text: 'Run # meters' },
  { key: 'w_powers', count: 'powers', goal: 10, text: 'Use # power bonuses' },
  { key: 'w_daily', count: 'daily', goal: 4, text: 'Finish the Daily Trail on # days' },
  { key: 'w_boss', count: 'boss', goal: 1, text: 'Beat a boss' },
  { key: 'w_bonus', count: 'bonus', goal: 4, text: 'Play # bonus games' },
];

/** Treats for the 1st, 2nd and 3rd mission of each kind (the lists are picked easiest first). */
export const MISSION_REWARDS = { daily: [20, 25, 30], weekly: [100, 150, 200] };

export interface MissionView {
  key: string;
  text: string;
  have: number;
  goal: number;
  reward: number;
  done: boolean;
  claimed: boolean;
}

interface Slot {
  key: string;
  have: number;
  claimed?: boolean;
}

interface Saved {
  day: string;
  daily: Slot[];
  week: string;
  weekly: Slot[];
}

const KEY = 'fetch-dash-missions';

/** The Monday that starts this week, as a day key. */
function weekKey(d = new Date()): string {
  const m = new Date(d.getFullYear(), d.getMonth(), d.getDate());
  m.setDate(m.getDate() - ((m.getDay() + 6) % 7));
  return dayKey(m);
}

/** Picks n of the list for a date: the same for everyone on that date, easiest (list order) first. */
function pick(list: MissionDef[], seedText: string, n: number): MissionDef[] {
  let h = 2166136261;
  for (const ch of seedText) h = Math.imul(h ^ ch.charCodeAt(0), 16777619) >>> 0;
  const idx = list.map((_, i) => i);
  for (let i = idx.length - 1; i > 0; i--) {
    h = Math.imul(h ^ (h >>> 13), 0x5bd1e995) >>> 0;
    const j = h % (i + 1);
    [idx[i], idx[j]] = [idx[j], idx[i]];
  }
  return idx
    .slice(0, n)
    .sort((a, b) => a - b)
    .map((i) => list[i]);
}

/**
 * Only missions the player can do yet: the Daily Trail opens after a few
 * levels, the first boss after World 1, bonus games once a boss is beaten.
 * (Missions are picked once a day/week, so a player who opens one later
 * sees it from the next day or week.)
 */
function canDo(p: Progress, d: MissionDef): boolean {
  if (d.count === 'daily') return p.done.length >= DAILY_AFTER;
  if (d.count === 'boss') return p.done.length >= 5;
  if (d.count === 'bonus') return p.bosses.length > 0;
  return true;
}

function fresh(p: Progress, list: MissionDef[], seed: string): Slot[] {
  return pick(list.filter((d) => canDo(p, d)), seed, 3).map((d) => ({ key: d.key, have: 0 }));
}

function load(p: Progress, now = new Date()): Saved {
  const day = dayKey(now);
  const week = weekKey(now);
  let s: Partial<Saved> = {};
  try {
    s = (JSON.parse(localStorage.getItem(KEY) ?? 'null') as Partial<Saved>) ?? {};
  } catch {
    s = {};
  }
  const ok = (slots: unknown, list: MissionDef[]): slots is Slot[] =>
    Array.isArray(slots) && slots.length === 3 && slots.every((x) => x && list.some((d) => d.key === (x as Slot).key));
  return {
    day,
    daily: s.day === day && ok(s.daily, DAILY) ? s.daily : fresh(p, DAILY, `d${day}`),
    week,
    weekly: s.week === week && ok(s.weekly, WEEKLY) ? s.weekly : fresh(p, WEEKLY, `w${week}`),
  };
}

function save(s: Saved): void {
  try {
    localStorage.setItem(KEY, JSON.stringify(s));
  } catch {
    // private mode: missions last as long as the page
  }
}

const defOf = (key: string) => [...DAILY, ...WEEKLY].find((d) => d.key === key)!;

function views(slots: Slot[], rewards: number[]): MissionView[] {
  return slots.map((s, i) => {
    const d = defOf(s.key);
    const have = Math.min(d.goal, Math.max(0, Math.floor(s.have)));
    return { key: s.key, text: d.text.replace('#', d.goal.toLocaleString()), have, goal: d.goal, reward: rewards[i], done: have >= d.goal, claimed: !!s.claimed };
  });
}

/** Today's and this week's missions, for the Missions card. */
export function missionList(p: Progress, now = new Date()): { daily: MissionView[]; weekly: MissionView[] } {
  const s = load(p, now);
  save(s);
  return { daily: views(s.daily, MISSION_REWARDS.daily), weekly: views(s.weekly, MISSION_REWARDS.weekly) };
}

/** How many finished missions are waiting to be claimed (the badge on the home button). */
export function missionsToClaim(p: Progress, now = new Date()): number {
  const { daily, weekly } = missionList(p, now);
  return [...daily, ...weekly].filter((m) => m.done && !m.claimed).length;
}

/** Adds to every open mission that counts this. Returns the missions it just finished. */
function add(p: Progress, amounts: Partial<Record<Count, number>>): MissionView[] {
  const s = load(p);
  const before = new Set([...views(s.daily, MISSION_REWARDS.daily), ...views(s.weekly, MISSION_REWARDS.weekly)].filter((m) => m.done).map((m) => m.key));
  for (const slot of [...s.daily, ...s.weekly]) {
    const n = amounts[defOf(slot.key).count];
    if (n && n > 0 && !slot.claimed) slot.have += n;
  }
  save(s);
  return [...views(s.daily, MISSION_REWARDS.daily), ...views(s.weekly, MISSION_REWARDS.weekly)].filter((m) => m.done && !before.has(m.key));
}

/** A "Mission done" note sliding in (the achievements' note, after any of those). */
function doneNotes(done: MissionView[]): void {
  done.forEach((m, i) =>
    window.setTimeout(() => {
      const n = document.createElement('div');
      n.className = 'awardnote';
      n.setAttribute('role', 'status');
      n.innerHTML = '<i>🎯</i><span><small>Mission done · claim it on home</small><b></b></span>';
      n.querySelector('b')!.textContent = `${m.text}: +${m.reward}`;
      document.body.appendChild(n);
      requestAnimationFrame(() => n.classList.add('in'));
      window.setTimeout(() => n.classList.remove('in'), 2300);
      window.setTimeout(() => n.remove(), 2800);
    }, 3000 + i * 2600),
  );
}

const num = (n: unknown) => (typeof n === 'number' && Number.isFinite(n) ? n : 0);

/** After every run (from recordRun). */
export function missionsRun(p: Progress, r: RunResult): void {
  const done = add(p, {
    runs: 1,
    wins: r.won && r.mode !== 'boss' && r.mode !== 'tower' ? 1 : 0,
    clean: r.won && r.clean && r.mode !== 'boss' && r.mode !== 'tower' ? 1 : 0,
    treats: num(r.treats),
    meters: num(r.meters),
    powers: num(r.powers),
    calls: num(r.calls),
    daily: r.mode === 'daily' && r.won ? 1 : 0,
    boss: (r.mode === 'boss' || r.mode === 'tower') && r.won ? 1 : 0,
  });
  doneNotes(done);
}

/** After a bonus game (from recordBonus). */
export function missionsBonus(p: Progress, treats: number): void {
  const done = add(p, { bonus: 1, treats: num(treats) });
  doneNotes(done);
}

/** Claim a finished mission: its treats go in the jar. Returns the treats added (0 if it can't be claimed). */
export function claimMission(p: Progress, key: string): number {
  const s = load(p);
  const i = s.daily.findIndex((x) => x.key === key);
  const j = s.weekly.findIndex((x) => x.key === key);
  const slot = i >= 0 ? s.daily[i] : j >= 0 ? s.weekly[j] : undefined;
  if (!slot || slot.claimed || slot.have < defOf(key).goal) return 0;
  const reward = i >= 0 ? MISSION_REWARDS.daily[i] : MISSION_REWARDS.weekly[j];
  slot.claimed = true;
  save(s);
  p.bonusTreats += reward;
  saveProgress(p);
  track('mission_claim', { mission: key, treats: reward });
  return reward;
}

/** Time left on the day's and the week's missions, for the card ("5 h", "3 days"). */
export function missionsLeft(now = new Date()): { day: string; week: string } {
  const midnight = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1);
  const hours = Math.max(1, Math.ceil((midnight.getTime() - now.getTime()) / 3600000));
  const days = 7 - ((now.getDay() + 6) % 7);
  return { day: `${hours} h`, week: days === 1 ? 'ends tonight' : `${days} days` };
}
