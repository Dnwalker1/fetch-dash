// Achievements and leaderboards (1 Dec 2026).
//
// The game keeps its own list of achievements and scores, on the phone (or in
// the browser), so every player has them, signed in or not. In the phone app
// they are also sent to Google Play Games (Android) or Game Center (iPhone),
// where players see them next to their other games and on the leaderboards.
// That happens natively (mobile/games.ts); this file only tells the app what
// the numbers are now.
//
// Privacy: only numbers leave the game (an achievement's progress, a score).
// Never a pet's name, photo or portrait. On the leaderboards Google and Apple
// show the player's own Play Games / Game Center name, which the player
// chose there. Players who told the age screen they are under 13 are never
// connected to either service from here; their achievements stay on the phone.
//
// IDs: each achievement and leaderboard has a key (first_fetch). The app looks
// it up as `achievement_<key>` / `leaderboard_<key>` in the IDs file Play
// Console hands out ("Get resources"), and as `fetchdash.<key>` in App Store
// Connect. So an achievement's name in Play Console must make that key: "First
// Fetch" -> achievement_first_fetch. docs/play-games.md has the full list.

import { track } from './analytics';
import { missionsBonus, missionsRun } from './missions';
import { allLetters, LEVELS, type Progress } from './levels';
import { champion, starsEver } from './tower';

export interface RunResult {
  /** a trail, a boss chase, the Daily Trail, the Boss Tower (tower.ts), or a Zoomies Run, the endless run (endless.ts) */
  mode: 'level' | 'boss' | 'daily' | 'tower' | 'endless';
  level: number;
  boss?: string;
  won: boolean;
  /** finished without losing a paw */
  clean: boolean;
  /** the pet ran off after a distraction */
  ranOff: boolean;
  meters: number;
  /** treats caught on the run (with the bonus ones) */
  treats: number;
  score: number;
  /** distractions the pet was called back from */
  calls: number;
  /** bonuses (Zoomies, Magnet Bone...) switched on */
  powers: number;
  /** played in 3D (src/three3d/) */
  three?: boolean;
}

/** What the achievements count beyond saved progress. Kept on the phone only. */
interface Stats {
  v: 1;
  unlocked: string[];
  treats: number;
  meters: number;
  calls: number;
  powers: number;
  cleanWins: number;
  ranOff: number;
  bonusRounds: number;
  /** bosses lost to at least once (for Comeback Kid) */
  bossLost: string[];
  comeback: number;
  /** the best Daily Trail score today */
  daily?: { date: string; score: number };
  /** the longest Zoomies Run today (endless.ts), in meters */
  endless?: { date: string; meters: number };
}

interface Ctx {
  p: Progress;
  s: Stats;
}

export interface AwardDef {
  key: string;
  /** Exactly as typed in Play Console and App Store Connect (makes the key). */
  name: string;
  desc: string;
  /** Play Games points: 5 to 200, in steps of 5 */
  points: number;
  /** more than 1 = an incremental achievement (a progress bar) */
  steps: number;
  hidden?: boolean;
  icon: string;
  value(c: Ctx): number;
}

const artLevel = (art: number) => LEVELS.find((l) => l.art === art)?.id ?? -1;
// (stars from earlier laps count too: Start over gives the map a fresh set)
const totalStars = (p: Progress) => Object.values(starsEver(p)).reduce((a, b) => a + (Number(b) || 0), 0);
const lettersDone = (p: Progress) => LEVELS.filter((l) => allLetters(p, l.id)).length;
const beat = (id: string) => (c: Ctx) => Number(c.p.bosses.includes(id));

/**
 * The achievements, in the order they are listed. Once published in Play
 * Console an achievement can't be deleted and its type can't change, so add
 * new ones at the end and never change a key or a number of steps.
 */
export const AWARDS: AwardDef[] = [
  { key: 'first_fetch', name: 'First Fetch', desc: 'Catch the ball at the end of the Park Trail', points: 5, steps: 1, icon: '🎾', value: (c) => Number(c.p.done.includes(1)) },
  { key: 'good_listener', name: 'Good Listener', desc: 'Call your pet back from 10 distractions', points: 10, steps: 10, icon: '📣', value: (c) => c.s.calls },
  { key: 'power_pup', name: 'Power Pup', desc: 'Switch on a bonus like Zoomies or the Magnet Bone', points: 5, steps: 1, icon: '⚡', value: (c) => c.s.powers },
  { key: 'not_a_scratch', name: 'Not a Scratch', desc: 'Finish a trail without losing a paw', points: 10, steps: 1, icon: '🐾', value: (c) => c.s.cleanWins },
  { key: 'perfect_trail', name: 'Perfect Trail', desc: 'Earn all three stars on a trail', points: 10, steps: 1, icon: '⭐', value: (c) => Number(Object.values(starsEver(c.p)).some((n) => n >= 3)) },
  { key: 'treat_collector', name: 'Treat Collector', desc: 'Catch 500 treats', points: 10, steps: 500, icon: '🦴', value: (c) => c.s.treats },
  { key: 'spell_it_out', name: 'Spell It Out', desc: 'Find all five F E T C H letters on one trail', points: 10, steps: 1, icon: '🔍', value: (c) => lettersDone(c.p) },
  { key: 'backyard_bonus', name: 'Backyard Bonus', desc: 'Play a Backyard Toss bonus round', points: 5, steps: 1, icon: '🥏', value: (c) => c.s.bonusRounds },
  { key: 'daily_dasher', name: 'Daily Dasher', desc: 'Finish a Daily Trail', points: 5, steps: 1, icon: '🌅', value: (c) => Number(Boolean(c.p.daily)) },
  { key: 'bandit_busted', name: 'Bandit Busted', desc: 'Get the ball back from Bandit the Raccoon', points: 20, steps: 1, icon: '🦝', value: beat('bandit') },
  { key: 'trail_blazer', name: 'Trail Blazer', desc: 'Finish 10 trails', points: 15, steps: 10, icon: '🗺️', value: (c) => c.p.done.length },
  { key: 'goose_chase', name: 'Goose Chase', desc: 'Get the ball back from Big Honk the Goose', points: 20, steps: 1, icon: '🪿', value: beat('honk') },
  { key: 'star_gazer', name: 'Star Gazer', desc: 'Earn 30 stars', points: 20, steps: 30, icon: '🌟', value: (c) => totalStars(c.p) },
  { key: 'word_wizard', name: 'Word Wizard', desc: 'Find all five letters on 10 trails', points: 25, steps: 10, icon: '🧙', value: (c) => lettersDone(c.p) },
  { key: 'five_day_streak', name: 'Five Day Streak', desc: 'Finish the Daily Trail five days in a row', points: 20, steps: 5, icon: '🔥', value: (c) => c.p.daily?.best ?? 0 },
  { key: 'mountain_king', name: 'Mountain King', desc: 'Get the ball back from Billy the Mountain Goat', points: 20, steps: 1, icon: '🐐', value: beat('billy') },
  { key: 'over_the_moon', name: 'Over the Moon', desc: 'Finish Moon Run', points: 15, steps: 1, icon: '🌙', value: (c) => Number(c.p.done.includes(artLevel(19))) },
  { key: 'marathon_runner', name: 'Marathon Runner', desc: 'Run 42 km in all', points: 20, steps: 420, icon: '🏃', value: (c) => Math.floor(c.s.meters / 100) },
  { key: 'twenty_trails', name: 'Twenty Trails', desc: 'Finish 20 trails', points: 30, steps: 20, icon: '🏞️', value: (c) => c.p.done.length },
  { key: 'vroom_vanquished', name: 'Vroom Vanquished', desc: 'Get the ball back from the Vroom-9000', points: 30, steps: 1, icon: '🤖', value: beat('vroom') },
  { key: 'space_explorer', name: 'Space Explorer', desc: 'Finish Mars Dash and Ring Planet', points: 20, steps: 2, icon: '🪐', value: (c) => [22, 23].filter((a) => c.p.done.includes(artLevel(a))).length },
  { key: 'superstar', name: 'Superstar', desc: 'Earn 60 stars', points: 40, steps: 60, icon: '🏆', value: (c) => totalStars(c.p) },
  { key: 'treat_hoarder', name: 'Treat Hoarder', desc: 'Catch 5000 treats', points: 25, steps: 5000, icon: '🍖', value: (c) => c.s.treats },
  { key: 'squirrel_brain', name: 'Squirrel Brain', desc: 'Let your pet run off after a distraction', points: 5, steps: 1, hidden: true, icon: '🐿️', value: (c) => c.s.ranOff },
  { key: 'comeback_kid', name: 'Comeback Kid', desc: 'Beat a boss after it got away once', points: 15, steps: 1, hidden: true, icon: '💪', value: (c) => c.s.comeback },
  // The Boss Tower (11 Dec): the end of the game
  { key: 'top_of_the_tower', name: 'Top of the Tower', desc: 'Climb the Boss Tower past all seven bosses and catch the Golden Ball', points: 50, steps: 1, icon: '🏆', value: (c) => Number(champion(c.p)) },
];

export interface BoardDef {
  key: string;
  name: string;
  desc: string;
  value(c: Ctx): number;
}

/** The leaderboards. Higher is better on all of them except Tower Time (fewer seconds is better). */
export const BOARDS: BoardDef[] = [
  { key: 'trail_score', name: 'Trail Score', desc: 'Your best scores on every trail, added up', value: (c) => Object.values(c.p.best).reduce((a, b) => a + (Number(b) || 0), 0) },
  { key: 'most_stars', name: 'Most Stars', desc: 'Stars earned on all trails', value: (c) => totalStars(c.p) },
  { key: 'daily_trail', name: 'Daily Trail', desc: "Today's best Daily Trail score", value: (c) => (c.s.daily?.date === today() ? c.s.daily.score : 0) },
  { key: 'treats_caught', name: 'Treats Caught', desc: 'Every treat caught since the start', value: (c) => c.s.treats },
  // (fewer seconds is better: set this one to "Smaller is better" in Play Console and App Store Connect)
  // (today's longest; Play Games and Game Center keep the all-time best by themselves)
  { key: 'zoomies_run', name: 'Zoomies Run', desc: "Today's longest Zoomies Run, in meters", value: (c) => (c.s.endless?.date === today() ? c.s.endless.meters : 0) },
  { key: 'tower_time', name: 'Tower Time', desc: 'Your fastest Boss Tower climb from the bottom in one go, in seconds', value: (c) => Math.ceil((c.p.tower?.bestMs ?? 0) / 1000) },
];

// ---------- Saved stats ----------

const KEY = 'fetch-dash-awards';

function today(): string {
  const d = new Date();
  return `${d.getFullYear()}-${`${d.getMonth() + 1}`.padStart(2, '0')}-${`${d.getDate()}`.padStart(2, '0')}`;
}

const num = (v: unknown) => Math.max(0, Math.floor(Number(v) || 0));
const strs = (v: unknown) => (Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string') : []);

function load(p: Progress): Stats {
  try {
    const raw = JSON.parse(localStorage.getItem(KEY) ?? 'null');
    if (raw && raw.v === 1) {
      return {
        v: 1,
        unlocked: strs(raw.unlocked),
        treats: num(raw.treats),
        meters: num(raw.meters),
        calls: num(raw.calls),
        powers: num(raw.powers),
        cleanWins: num(raw.cleanWins),
        ranOff: num(raw.ranOff),
        bonusRounds: num(raw.bonusRounds),
        bossLost: strs(raw.bossLost),
        comeback: num(raw.comeback),
        daily: raw.daily && typeof raw.daily.date === 'string' ? { date: raw.daily.date, score: num(raw.daily.score) } : undefined,
        endless: raw.endless && typeof raw.endless.date === 'string' ? { date: raw.endless.date, meters: num(raw.endless.meters) } : undefined,
      };
    }
  } catch {
    // start fresh
  }
  // First time: players who were already playing start with the treats in their jar
  return { v: 1, unlocked: [], treats: num(p.bonusTreats), meters: 0, calls: 0, powers: 0, cleanWins: 0, ranOff: 0, bonusRounds: 0, bossLost: [], comeback: 0 };
}

function save(s: Stats): void {
  try {
    localStorage.setItem(KEY, JSON.stringify(s));
  } catch {
    // not remembered; the numbers in saved progress still count next time
  }
}

let stats: Stats | undefined;
function current(p: Progress): Stats {
  stats ??= load(p);
  return stats;
}

// ---------- What the game calls ----------

/** After every run (trail, boss chase or Daily Trail), once progress is saved. */
export function recordRun(p: Progress, r: RunResult): void {
  track(r.won ? 'level_end' : 'level_fail', { mode: r.mode, level: r.level, boss: r.boss, meters: num(r.meters), treats: num(r.treats), clean: !!r.clean, ...(r.three ? { view: '3d' } : {}) });
  const s = current(p);
  s.treats += num(r.treats);
  s.meters += num(r.meters);
  s.calls += num(r.calls);
  s.powers += num(r.powers);
  if (r.won && r.clean) s.cleanWins++;
  if (r.ranOff) s.ranOff++;
  if (r.mode === 'boss' && r.boss) {
    if (!r.won && !s.bossLost.includes(r.boss)) s.bossLost.push(r.boss);
    if (r.won && s.bossLost.includes(r.boss)) s.comeback++;
  }
  if (r.mode === 'daily' && r.won) {
    const date = today();
    if (s.daily?.date !== date || r.score > s.daily.score) s.daily = { date, score: num(r.score) };
  }
  if (r.mode === 'endless') {
    const date = today();
    if (s.endless?.date !== date || r.meters > s.endless.meters) s.endless = { date, meters: num(r.meters) };
  }
  missionsRun(p, r);
  update(p);
}

/** After a Backyard Toss bonus round. */
export function recordBonus(p: Progress, treats: number): void {
  track('bonus_end', { treats: num(treats) });
  const s = current(p);
  s.bonusRounds++;
  s.treats += num(treats);
  missionsBonus(p, treats);
  update(p);
}

export interface AwardView {
  def: AwardDef;
  value: number;
  done: boolean;
}

/** Every achievement with how far along it is (for the Awards card). */
export function awardList(p: Progress): AwardView[] {
  const c = { p, s: current(p) };
  return AWARDS.map((def) => {
    const value = Math.min(def.steps, def.value(c));
    return { def, value, done: c.s.unlocked.includes(def.key) || value >= def.steps };
  });
}

export function boardList(p: Progress): { def: BoardDef; value: number }[] {
  const c = { p, s: current(p) };
  return BOARDS.map((def) => ({ def, value: def.value(c) }));
}

/** Works out what's new, saves it, shows a note for each new achievement and tells the app. */
export function update(p: Progress): void {
  const s = current(p);
  const fresh = awardList(p).filter((a) => a.done && !s.unlocked.includes(a.def.key));
  fresh.forEach((a) => s.unlocked.push(a.def.key));
  save(s);
  // Play Games and Game Center show their own banner when signed in
  if (!games.signedIn) fresh.forEach((a, i) => window.setTimeout(() => unlockNote(a.def), 400 + i * 2600));
  sync(p);
}

// ---------- The note that slides in ----------

function unlockNote(def: AwardDef): void {
  const n = document.createElement('div');
  n.className = 'awardnote';
  n.setAttribute('role', 'status');
  n.innerHTML = `<i>${def.icon}</i><span><small>Achievement</small><b></b></span>`;
  n.querySelector('b')!.textContent = def.name;
  document.body.appendChild(n);
  requestAnimationFrame(() => n.classList.add('in'));
  window.setTimeout(() => n.classList.remove('in'), 2300);
  window.setTimeout(() => n.remove(), 2800);
}

// ---------- The phone app (mobile/games.ts) ----------

export type GamesService = 'play' | 'gamecenter';

/** What the app says about Play Games / Game Center. */
export interface GamesStatus {
  /** which service this phone has; none on the web */
  service?: GamesService;
  /** set up in this build (IDs in place) and allowed for this player */
  available: boolean;
  signedIn: boolean;
  /** why it's off, when it is: 'age' (under 13), 'setup' (no IDs in this build) */
  off?: 'age' | 'setup';
}

interface GamesWindow {
  ReactNativeWebView?: { postMessage(msg: string): void };
  __fetchDashGames?: { status(s: GamesStatus): void };
}

const w = window as unknown as GamesWindow;
export const games: GamesStatus = { available: false, signedIn: false };
const listeners = new Set<() => void>();

/** For the Awards card: called when the app's status changes. Returns a stop function. */
export function onGamesStatus(f: () => void): () => void {
  listeners.add(f);
  return () => listeners.delete(f);
}

/** Whether the game is running inside the phone app. */
export function inApp(): boolean {
  return Boolean(w.ReactNativeWebView);
}

function send(msg: Record<string, unknown>): boolean {
  const bridge = w.ReactNativeWebView;
  if (!bridge) return false;
  try {
    bridge.postMessage(JSON.stringify({ fd: 'games', ...msg }));
    return true;
  } catch {
    return false;
  }
}

let lastProgress: Progress | undefined;

/** Sends every achievement and score. The app only passes on what changed. */
function sync(p: Progress): void {
  lastProgress = p;
  if (!games.signedIn) return;
  send({
    type: 'sync',
    awards: awardList(p).map((a) => ({ key: a.def.key, value: a.value, steps: a.def.steps })),
    scores: boardList(p).filter((b) => b.value > 0).map((b) => ({ key: b.def.key, score: b.value })),
  });
}

/** Opens Play Games / Game Center's own achievements or leaderboards screen. */
export function showNative(what: 'achievements' | 'leaderboards'): void {
  send({ type: 'show', what });
}

/** Asks Play Games / Game Center to sign in (the player tapped Sign in). */
export function signInNative(): void {
  send({ type: 'signin' });
}

/** The age screen's answer (hero/age.ts): under 13 stays off Play Games and Game Center. */
function ageBand(): string | undefined {
  try {
    return localStorage.getItem('fetch-dash-age') ?? undefined;
  } catch {
    return undefined;
  }
}

/** Starts the link to the app's Play Games / Game Center (once, when the game loads). */
export function startGames(p: Progress): void {
  lastProgress = p;
  // keep the saved list up to date with progress made before achievements existed (no notes for those)
  const s = current(p);
  awardList(p).forEach((a) => a.done && !s.unlocked.includes(a.def.key) && s.unlocked.push(a.def.key));
  save(s);
  send({ type: 'hello', age: ageBand() });
}

w.__fetchDashGames = {
  status(st) {
    const wasIn = games.signedIn;
    Object.assign(games, st);
    // just signed in: send everything so far
    if (games.signedIn && !wasIn && lastProgress) sync(lastProgress);
    listeners.forEach((f) => f());
  },
};
