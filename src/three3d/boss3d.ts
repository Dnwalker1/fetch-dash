// A boss (bosses.ts) as the 3D chase needs it (runner.ts Boss3d). Kept apart from runner.ts so the
// game can ask which bosses have a 3D chase without loading three.js.
import type { BossDef } from '../bosses';
import type { Boss3d } from './runner';

/** The bosses with a 3D chase, and the 3D level (art number) it runs on. */
export const BOSS_LEVEL3D: Record<string, number> = { bandit: 4 };

export function toBoss3d(def: BossDef): Boss3d {
  return {
    short: def.short,
    he: def.he,
    art: def.art,
    things: def.things,
    phases: def.phases.map((p) => ({ throws: p.throws, gapMs: p.gapMs })),
    lines: { dizzy: def.dizzy, ouch: def.moves.ouch, missed: def.moves.missed, bye: def.moves.bye },
  };
}
