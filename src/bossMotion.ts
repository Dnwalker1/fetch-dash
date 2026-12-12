import Phaser from 'phaser';
import { RENDER_SCALE } from './config';

/**
 * Boss animation done in code (Dec 5): the painted poses (ride, throw, dizzy,
 * run) stay as they are, and this file moves them so a boss feels alive:
 *
 * - each ride has its own idle motion: the shopping cart rattles over bumps,
 *   the skateboard sways, the go-kart bounces, the robot vacuum hums, the otter
 *   rolls in the water, the owl flaps, the saucer wobbles;
 * - a wind-up (lean back and squash) just before each throw, and a lunge as it lets go;
 * - a squash, wobble and white flash when tagged, with a burst of stars;
 * - a wobble while dizzy, with stars circling its head;
 * - a taunt (two hops and a speech bubble) when the chase starts and after a tag;
 * - a spin-out when it drops the ball;
 * - a run cycle for the ball thief (gallop, waddle, slink, flap...), a skid
 *   and a squash-and-turn when it grabs the ball.
 *
 * bossPose() is pure (time in, offsets out) so the side-on chase (GameScene)
 * and the chase into the screen (horizon.ts) share it.
 */

/** How a boss rides in its chase. */
export type BossRide = 'cart' | 'board' | 'kart' | 'robot' | 'swim' | 'fly' | 'ufo';
/** How it runs off with the ball (the thief, at the end of the level before). */
export type BossRun = 'gallop' | 'waddle' | 'roll' | 'slink' | 'flap' | 'hover';
/** What it kicks up as it goes. */
export type BossTrail = 'dust' | 'splash' | 'feather' | 'spark';

export interface BossMoves {
  ride: BossRide;
  run: BossRun;
  trail: BossTrail;
  /** speech bubbles: as the chase starts and after each tag (in turn) */
  taunts: string[];
  /** when tagged */
  ouch: string;
  /** when it shakes off a dizzy spell nobody tagged */
  missed: string;
  /** when it grabs the ball at the end of the level before */
  grab: string;
  /** when it drops the ball (beaten) */
  bye: string;
}

/** Where a boss is in its chase, for the motion. */
export interface PoseIn {
  /** the chase clock (ms) */
  t: number;
  mode: 'wait' | 'throwing' | 'dizzy' | 'away' | 'run';
  /** ms until the next throw (Infinity when none is coming) */
  toThrow: number;
  /** ms since the last throw, the last tag, the last taunt, and since it went away (Infinity: never) */
  sinceThrow: number;
  sinceHit: number;
  sinceTaunt: number;
  sinceAway: number;
}

export interface Pose {
  /** px (game units): x is toward the pet when negative (the boss faces left), y is up when negative */
  dx: number;
  dy: number;
  /** degrees, clockwise (for a boss facing left, positive leans back, away from the pet) */
  angle: number;
  /** multipliers on its size */
  sx: number;
  sy: number;
  /** where it turns: 0 at its feet or wheels, 0.5 its middle (a spin) */
  pivot: number;
}

/** Timings (ms) and sizes (px, degrees) of the shared moves. */
export const MOTION = {
  windupMs: 280,
  windupLean: 7,
  lungeMs: 300,
  lungeLean: 9,
  hitMs: 700,
  hitSquash: 0.24,
  tauntMs: 700,
  tauntHop: 16,
  spinMs: 1100,
  spinTurns: 2,
  dizzyWobble: 8,
  /** the thief's turn round with the ball, and its skid */
  turnMs: 320,
};

const TAU = Math.PI * 2;
const ease = (x: number) => 1 - (1 - x) * (1 - x);

/** The idle motion of each ride (the ride pose, while it isn't doing anything else). */
function ridePose(ride: BossRide, t: number, p: Pose): void {
  switch (ride) {
    case 'cart': {
      // wheels rattling on the path, and a bigger bump now and then
      const rattle = Math.abs(Math.sin(t / 55)) * 1.2;
      const bumpT = t % 1150;
      const bump = bumpT < 220 ? Math.sin((bumpT / 220) * Math.PI) * 6 : 0;
      p.dy -= rattle + bump;
      p.angle += Math.sin(t / 190) * 1.8 + (bumpT < 220 ? Math.sin((bumpT / 220) * TAU) * 2.5 : 0);
      p.sy *= 1 + Math.sin(t / 260) * 0.015;
      break;
    }
    case 'board': {
      // a slow sway on the skateboard, leaning into it
      const s = Math.sin(t / 430);
      p.angle += s * 4.5;
      p.dy -= Math.abs(s) * 2.5;
      p.sy *= 1 + Math.sin(t / 215) * 0.02;
      break;
    }
    case 'kart': {
      // the wooden kart bounces along the trail, squashing as it lands
      const cyc = (t % 760) / 760;
      const air = cyc < 0.45 ? Math.sin((cyc / 0.45) * Math.PI) : 0;
      const land = cyc >= 0.45 && cyc < 0.62 ? Math.sin(((cyc - 0.45) / 0.17) * Math.PI) : 0;
      p.dy -= air * 8;
      p.sy *= 1 - land * 0.06 + air * 0.025;
      p.sx *= 1 + land * 0.04;
      p.angle += Math.sin(t / 160) * 2.2 - air * 2;
      break;
    }
    case 'robot': {
      // a fast hum, and a little wiggle as it scans for crumbs
      p.dy -= Math.sin(t / 23) * 0.8 + 0.8;
      p.angle += Math.sin(t / 37) * 0.6 + Math.sin(t / 900) * 2;
      p.sx *= 1 + Math.sin(t / 140) * 0.012;
      break;
    }
    case 'swim': {
      // rolling with the river
      p.angle += Math.sin(t / 520) * 5;
      p.dy -= Math.sin(t / 300) * 3;
      p.sy *= 1 + Math.sin(t / 260) * 0.02;
      break;
    }
    case 'fly': {
      // wing beats: up on the down-stroke, a squash as the wings come down
      const f = Math.sin((t / 420) * TAU);
      p.dy -= f * 6;
      p.sy *= 1 + f * 0.05;
      p.sx *= 1 - f * 0.03;
      p.angle += Math.sin(t / 800) * 3;
      break;
    }
    case 'ufo': {
      // a saucer's wobble
      p.angle += Math.sin(t / 650) * 6;
      p.dy -= Math.sin(t / 350) * 3;
      p.sx *= 1 + Math.sin(t / 180) * 0.015;
      break;
    }
  }
}

/** The thief's run cycle (the run pose, facing right). */
function runPose(run: BossRun, t: number, p: Pose): void {
  switch (run) {
    case 'gallop': {
      const cyc = (t % 360) / 360;
      const air = Math.sin(cyc * Math.PI);
      p.dy -= air * 14;
      p.sy *= 0.94 + air * 0.1;
      p.sx *= 1.05 - air * 0.07;
      p.angle += Math.cos(cyc * TAU) * -5;
      break;
    }
    case 'waddle': {
      const s = Math.sin((t / 320) * TAU);
      p.angle += s * 8;
      p.dy -= Math.abs(s) * 7;
      p.sy *= 1 + Math.abs(s) * 0.04;
      break;
    }
    case 'roll':
      p.dy -= Math.sin(t / 23) * 1 + 1;
      p.angle += -4 + Math.sin(t / 37) * 1;
      break;
    case 'slink': {
      const s = Math.sin((t / 420) * TAU);
      p.dy -= Math.abs(s) * 6;
      p.sx *= 1 + s * 0.06;
      p.sy *= 1 - s * 0.05;
      p.angle += s * 4;
      break;
    }
    case 'flap': {
      const f = Math.sin((t / 300) * TAU);
      p.dy -= 26 + f * 8;
      p.sy *= 1 + f * 0.06;
      p.angle += -6 + f * 3;
      break;
    }
    case 'hover':
      p.dy -= Math.sin(t / 260) * 5;
      p.angle += Math.sin(t / 400) * 5;
      break;
  }
}

/** Where the boss is drawn this frame, on top of where the chase puts it. */
export function bossPose(m: BossMoves, s: PoseIn): Pose {
  const p: Pose = { dx: 0, dy: 0, angle: 0, sx: 1, sy: 1, pivot: 0 };
  const M = MOTION;
  if (s.mode === 'run') runPose(m.run, s.t, p);
  else if (s.mode === 'dizzy') {
    // woozy: a slow wobble round and round
    p.angle += Math.sin(s.t / 170) * M.dizzyWobble;
    p.dy -= Math.abs(Math.sin(s.t / 340)) * 3;
    p.sx *= 1 + Math.sin(s.t / 240) * 0.03;
    p.sy *= 1 - Math.sin(s.t / 240) * 0.03;
    p.pivot = 0.3;
  } else if (s.mode === 'away') {
    // spun out by the last tag: round and round, then off, still wobbling
    const k = Math.min(1, s.sinceAway / M.spinMs);
    p.angle -= ease(k) * 360 * M.spinTurns + (k >= 1 ? Math.sin(s.t / 150) * M.dizzyWobble : 0);
    p.dy -= Math.sin(k * Math.PI) * 30;
    p.pivot = 0.5;
  } else ridePose(m.ride, s.t, p);

  if (s.mode === 'throwing' || s.mode === 'wait') {
    // the wind-up: leans back and squashes down, just before the throw
    if (s.toThrow < M.windupMs) {
      const w = ease(1 - s.toThrow / M.windupMs);
      p.angle += M.windupLean * w;
      p.sy *= 1 - 0.07 * w;
      p.sx *= 1 + 0.05 * w;
      p.dx += 6 * w;
    }
    // and the lunge as it lets go, springing back
    if (s.sinceThrow < M.lungeMs) {
      const r = 1 - s.sinceThrow / M.lungeMs;
      const l = r * r;
      p.angle -= M.lungeLean * l;
      p.sx *= 1 + 0.07 * l;
      p.sy *= 1 - 0.03 * l;
      p.dx -= 10 * l;
    }
  }
  // tagged: squashed flat, then a jelly wobble back into shape
  if (s.sinceHit < M.hitMs) {
    const h = s.sinceHit;
    const e = Math.exp(-h / 170) * Math.cos(h / 42);
    p.sx *= 1 + M.hitSquash * e;
    p.sy *= 1 - M.hitSquash * e;
    p.angle += 14 * Math.exp(-h / 230) * Math.sin(h / 60);
  }
  // a taunt: two quick hops, stretching up at the top
  if (s.sinceTaunt < M.tauntMs && s.mode !== 'away') {
    const k = s.sinceTaunt / M.tauntMs;
    const hop = Math.abs(Math.sin(k * TAU));
    p.dy -= hop * M.tauntHop;
    p.sy *= 1 + hop * 0.06;
    p.sx *= 1 - hop * 0.03;
  }
  return p;
}

/**
 * Puts a picture (origin at its bottom middle) where the chase wants it with a
 * pose on top: `x`, `y` and the scales are where it would be with no motion.
 * `flip` is true when it faces right (the pose's x and angle turn round).
 */
export function applyPose(img: Phaser.GameObjects.Image, x: number, y: number, scaleX: number, scaleY: number, p: Pose, flip = false): void {
  const dir = flip ? -1 : 1;
  const a = p.angle * dir;
  img.setScale(scaleX * p.sx, scaleY * p.sy).setAngle(a);
  // turning about a point above its feet: move it so that point stays put
  const r = img.displayHeight * p.pivot;
  const rad = Phaser.Math.DegToRad(a);
  img.setPosition(x + p.dx * dir - r * Math.sin(rad), y + p.dy - r + r * Math.cos(rad));
}

// ---------- The extras: speech bubbles, stars and puffs ----------

/** Little textures painted once in code, at the render scale (a star, a soft puff, a feather, a ring). */
export function ensureBossBits(scene: Phaser.Scene): void {
  const R = RENDER_SCALE;
  const make = (key: string, w: number, h: number, draw: (g: Phaser.GameObjects.Graphics) => void) => {
    if (scene.textures.exists(key)) return;
    const g = scene.make.graphics({ x: 0, y: 0 }, false);
    draw(g);
    g.generateTexture(key, w * R, h * R);
    g.destroy();
  };
  const star = (cx: number, cy: number, r: number) => {
    const pts: Phaser.Math.Vector2[] = [];
    for (let i = 0; i < 10; i++) {
      const rr = (i % 2 ? r * 0.45 : r) * R;
      const an = -Math.PI / 2 + (i * Math.PI) / 5;
      pts.push(new Phaser.Math.Vector2(cx * R + Math.cos(an) * rr, cy * R + Math.sin(an) * rr));
    }
    return pts;
  };
  make('boss-fx-star', 22, 22, (g) => {
    g.fillStyle(0xb8860b, 1).fillPoints(star(11, 11.6, 10.5), true);
    g.fillStyle(0xffd93b, 1).fillPoints(star(11, 11, 9), true);
    g.fillStyle(0xfff6b8, 1).fillCircle(9.5 * R, 9 * R, 2.2 * R);
  });
  make('boss-fx-puff', 32, 32, (g) => {
    for (let i = 8; i >= 1; i--) g.fillStyle(0xffffff, 0.09).fillCircle(16 * R, 16 * R, i * 2 * R);
  });
  make('boss-fx-ring', 40, 14, (g) => {
    g.lineStyle(2 * R, 0xffffff, 0.85).strokeEllipse(20 * R, 7 * R, 36 * R, 10 * R);
  });
  make('boss-fx-feather', 18, 8, (g) => {
    g.fillStyle(0x8a5a32, 1).fillEllipse(9 * R, 4 * R, 16 * R, 6 * R);
    g.fillStyle(0xd9b88a, 1).fillEllipse(9 * R, 3.4 * R, 11 * R, 2.4 * R);
  });
  make('boss-fx-spark', 12, 12, (g) => {
    g.fillStyle(0x8cff6a, 0.35).fillCircle(6 * R, 6 * R, 6 * R);
    g.fillStyle(0xe6ffd6, 1).fillCircle(6 * R, 6 * R, 2.5 * R);
  });
}

/** Sizes one of those bits (painted at the render scale) to `s` times its game size. */
function bit(scene: Phaser.Scene, x: number, y: number, key: string, s = 1): Phaser.GameObjects.Image {
  return scene.add.image(x, y, key).setScale(s / RENDER_SCALE);
}

/**
 * A speech bubble over a boss's head: pops in, follows `at()` (the point its
 * tail points to), and fades. Returns it so a new one can replace it.
 */
export function speechBubble(scene: Phaser.Scene, text: string, at: () => { x: number; y: number } | undefined, depth: number, ms = 1300): Phaser.GameObjects.Container {
  const label = scene.add
    .text(0, 0, text, { fontFamily: 'Arial Black, Arial, sans-serif', fontSize: '17px', fontStyle: 'bold', color: '#2a2320', resolution: RENDER_SCALE })
    .setOrigin(0.5, 0.5);
  const w = Math.max(56, label.width + 22);
  const h = label.height + 12;
  const g = scene.add.graphics();
  g.fillStyle(0x2a2320, 0.25).fillRoundedRect(-w / 2 + 2, -h + 3 - 10, w, h, 12);
  g.fillStyle(0xffffff, 1).fillRoundedRect(-w / 2, -h - 10, w, h, 12);
  g.fillTriangle(-8, -11, 8, -11, 0, 0);
  g.lineStyle(2, 0x2a2320, 1).strokeRoundedRect(-w / 2, -h - 10, w, h, 12);
  g.lineBetween(-8, -10, 0, 0).lineBetween(0, 0, 8, -10);
  g.fillStyle(0xffffff, 1).fillRect(-7, -12, 14, 3);
  label.setPosition(0, -h / 2 - 10);
  const c = scene.add.container(0, 0, [g, label]).setDepth(depth).setScale(0.2);
  const follow = () => {
    const p = at();
    if (!p || !c.active) return;
    // (kept on screen, below the top bar)
    // (by the camera's view, so it holds in the Boss Tower too, where the camera climbs)
    const v = scene.cameras.main.worldView;
    c.setPosition(Phaser.Math.Clamp(p.x, v.x + w / 2 + 8, v.x + v.width - w / 2 - 8), Math.max(v.y + h + 78, p.y));
  };
  follow();
  scene.events.on(Phaser.Scenes.Events.UPDATE, follow);
  c.once(Phaser.GameObjects.Events.DESTROY, () => scene.events.off(Phaser.Scenes.Events.UPDATE, follow));
  scene.tweens.add({ targets: c, scale: 1, duration: 200, ease: 'Back.easeOut' });
  scene.tweens.add({ targets: c, alpha: 0, y: '-=8', delay: ms, duration: 260, onComplete: () => c.destroy() });
  return c;
}

/** A burst of stars from a point (a tag, or the ball popping loose). */
export function starBurst(scene: Phaser.Scene, x: number, y: number, depth: number, n = 7): void {
  ensureBossBits(scene);
  for (let i = 0; i < n; i++) {
    const a = (i / n) * TAU + Math.random() * 0.5;
    const d = 50 + Math.random() * 40;
    const s = bit(scene, x, y, 'boss-fx-star', 0.7 + Math.random() * 0.5).setDepth(depth);
    scene.tweens.add({ targets: s, x: x + Math.cos(a) * d, y: y + Math.sin(a) * d * 0.7, angle: 200, alpha: 0, duration: 520, ease: 'Quad.easeOut', onComplete: () => s.destroy() });
  }
}

/**
 * What a boss kicks up behind it as it goes: dust from wheels and feet,
 * ripples in the river, a feather now and then, sparkles from the saucer.
 * (x, y) is where it comes from; `vx` how fast the ground goes by (px/s, to the left).
 */
export function trailPuff(scene: Phaser.Scene, kind: BossTrail, x: number, y: number, vx: number, depth: number): void {
  ensureBossBits(scene);
  const life = kind === 'feather' ? 1400 : kind === 'splash' ? 700 : 520;
  const drift = (vx * life) / 1000;
  if (kind === 'dust') {
    const p = bit(scene, x, y, 'boss-fx-puff', 0.5 + Math.random() * 0.3).setDepth(depth).setTint(0xd8c7a6).setAlpha(0.9);
    scene.tweens.add({ targets: p, x: x - drift * 0.8, y: y - 10 - Math.random() * 10, scale: p.scale * 2.2, alpha: 0, duration: life, ease: 'Quad.easeOut', onComplete: () => p.destroy() });
  } else if (kind === 'splash') {
    const p = bit(scene, x, y, 'boss-fx-ring', 0.5).setDepth(depth).setAlpha(0.8);
    scene.tweens.add({ targets: p, x: x - drift, scaleX: p.scaleX * 2.4, scaleY: p.scaleY * 1.8, alpha: 0, duration: life, onComplete: () => p.destroy() });
  } else if (kind === 'feather') {
    const p = bit(scene, x, y, 'boss-fx-feather', 1).setDepth(depth).setAngle(Math.random() * 360);
    scene.tweens.add({ targets: p, x: x - drift, y: y + 60, angle: p.angle + 180, alpha: 0, duration: life, ease: 'Sine.easeIn', onComplete: () => p.destroy() });
  } else {
    const p = bit(scene, x, y + (Math.random() - 0.5) * 10, 'boss-fx-spark', 0.8 + Math.random() * 0.6).setDepth(depth).setBlendMode(Phaser.BlendModes.ADD);
    scene.tweens.add({ targets: p, x: x - drift * 0.6 + 20, alpha: 0, scale: 0.1, duration: life, onComplete: () => p.destroy() });
  }
}

/** How often each kind of trail puffs (ms). */
export const TRAIL_EVERY: Record<BossTrail, number> = { dust: 130, splash: 260, feather: 700, spark: 90 };

/**
 * Stars circling a dizzy boss's head: three of them, going round an oval,
 * passing behind its head and in front of it. `head` is the middle of the
 * circle; `depth` the boss's own depth.
 */
export class DizzyStars {
  private stars: Phaser.GameObjects.Image[];
  constructor(scene: Phaser.Scene) {
    ensureBossBits(scene);
    this.stars = [0, 1, 2].map(() => bit(scene, 0, 0, 'boss-fx-star', 0.8).setVisible(false));
  }
  update(t: number, on: boolean, head: { x: number; y: number }, width: number, depth: number): void {
    this.stars.forEach((s, i) => {
      if (!on) {
        s.setVisible(false);
        return;
      }
      const a = t / 260 + (i * TAU) / 3;
      const front = Math.sin(a) > 0;
      s.setVisible(true)
        .setPosition(head.x + Math.cos(a) * width * 0.32, head.y + Math.sin(a) * 9)
        .setDepth(depth + (front ? 0.02 : -0.02))
        .setAlpha(front ? 1 : 0.6)
        .setAngle(t / 4 + i * 40);
    });
  }
  destroy(): void {
    this.stars.forEach((s) => s.destroy());
  }
}
