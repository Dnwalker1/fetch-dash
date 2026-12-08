// Ghost run (7 Dec 2026, launch checklist g8): race your own best.
//
// While a level is played, the game notes every 100 ms how far the pet has
// run and how high it is off the ground. When a level is finished faster
// than ever before, that run is kept as the level's ghost. Next time, a
// see-through copy of the pet runs that best run alongside, ahead or behind.
//
// Kept on the phone only (localStorage), about 2 numbers a sample: a
// 90-second run is about 900 samples, roughly 8 KB, so all 35 levels stay
// well under a megabyte.

/** How often a sample is taken (ms of run time). */
export const GHOST_STEP_MS = 100;
const KEY = 'fetch-dash-ghost-';

export interface Ghost {
  /** the run's time to the finish (ms) */
  ms: number;
  /** [distance px, height above the ground px] every GHOST_STEP_MS */
  d: number[];
  h: number[];
}

export function loadGhost(level: number): Ghost | undefined {
  try {
    const g = JSON.parse(localStorage.getItem(KEY + level) ?? 'null') as Ghost | null;
    if (g && typeof g.ms === 'number' && Array.isArray(g.d) && Array.isArray(g.h) && g.d.length > 1 && g.d.length === g.h.length) return g;
  } catch {
    // no ghost
  }
  return undefined;
}

/** Keeps the run as the level's ghost if it is the fastest finish yet. Returns true if it was kept. */
export function offerGhost(level: number, run: Ghost): boolean {
  const old = loadGhost(level);
  if (old && old.ms <= run.ms) return false;
  try {
    localStorage.setItem(KEY + level, JSON.stringify(run));
    return true;
  } catch {
    return false; // storage full or private mode: no ghost this time
  }
}

/** Where the ghost was `ms` into its run (straight-line between samples); undefined once it has finished. */
export function ghostAt(g: Ghost, ms: number): { d: number; h: number } | undefined {
  const f = ms / GHOST_STEP_MS;
  const i = Math.floor(f);
  if (i >= g.d.length - 1) return undefined;
  const t = f - i;
  return { d: g.d[i] + (g.d[i + 1] - g.d[i]) * t, h: g.h[i] + (g.h[i + 1] - g.h[i]) * t };
}

/** "1:07.4" */
export function runTime(ms: number): string {
  const s = ms / 1000;
  return `${Math.floor(s / 60)}:${(s % 60).toFixed(1).padStart(4, '0')}`;
}
