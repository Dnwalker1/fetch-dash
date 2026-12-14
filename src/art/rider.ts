import Phaser from 'phaser';
import type { PetChoice } from './pets';
import { slothUnset, slothWanted } from '../hero/store';
import { catBodyOf } from './cats';

/**
 * The Goodwookie sloth riding on the pet's head (the "Bring the sloth along"
 * box on the setup card). It is its own picture, laid over whichever pet
 * picture is showing: the spot it sits on is found from that picture's
 * outline (the top of the head), so one sloth fits every breed and the cat
 * in every pose. Elon painted the pictures (Dec 2026); see docs/sloth-rider.md.
 */
export type SlothPose = 'side' | 'back' | 'flat' | 'dive' | 'jump' | 'cheer' | 'point' | 'ride' | 'rideCheer' | 'ridePoint' | 'rideJump' | 'rideSlide';

export const SLOTH = {
  /** the sloth hugging a head, seen from the side (facing right, like the pets) */
  side: 'sloth-side',
  /** the sloth seen from behind, for the runs into the screen */
  back: 'sloth-back',
  /** lying flat and holding on tight, for the slide */
  flat: 'sloth-flat',
  /** cheeks puffed, holding his breath, for the dive */
  dive: 'sloth-dive',
  /** arms up, for the jump */
  jump: 'sloth-jump',
  /** both arms up, cheering: bonus-game wins, streaks, the end of a round and the end cards */
  cheer: 'sloth-cheer',
  /** pointing ahead, "throw it!": waiting for the throw or the first move in the bonus games */
  point: 'sloth-point',
  /** sitting astride on the pet's back like a rider on a horse, one leg down its side (OpenAI, Dec 14, Don) */
  ride: 'sloth-ride',
  /** riding, one arm up cheering */
  rideCheer: 'sloth-ride-cheer',
  /** riding, pointing ahead */
  ridePoint: 'sloth-ride-point',
  /** riding a jump: leaning in, hanging on, the one leg flying out behind (OpenAI, Dec 14, Don) */
  rideJump: 'sloth-ride-jump',
  /** riding a slide: ducked flat along the back, the leg tucked in (OpenAI, Dec 14, Don) */
  rideSlide: 'sloth-ride-slide',
  /** where in the sloth picture the top of the pet's head goes (share of width, height) */
  seat: {
    side: { x: 154 / 256, y: 154 / 256 },
    back: { x: 128 / 256, y: 184 / 256 },
    flat: { x: 154 / 256, y: 154 / 256 },
    dive: { x: 154 / 256, y: 154 / 256 },
    jump: { x: 154 / 256, y: 154 / 256 },
    cheer: { x: 154 / 256, y: 154 / 256 },
    point: { x: 154 / 256, y: 154 / 256 },
    /** (the riding sloth: where his seat rests on the back, behind the hanging leg) */
    ride: { x: 83 / 256, y: 182 / 256 },
    rideCheer: { x: 83 / 256, y: 182 / 256 },
    ridePoint: { x: 83 / 256, y: 182 / 256 },
    rideJump: { x: 118 / 256, y: 174 / 256 },
    rideSlide: { x: 64 / 256, y: 182 / 256 },
  } as Record<SlothPose, { x: number; y: number }>,
  /**
   * the sloth picture's height as a share of the pet's height (the standing
   * pet). The sloth fills about 63% of his 256 px picture.
   */
  size: { dog: 0.7, cat: 0.8 },
  /** jump.webp is drawn at 80% inside its picture, so it's shown that much bigger */
  poseScale: { jump: 1.25 } as Partial<Record<SlothPose, number>>,
  /** the middle of his face in each picture (share of width, height): the space helmet's bubble goes there */
  face: {
    side: { x: 0.63, y: 0.4 },
    back: { x: 0.5, y: 0.36 },
    flat: { x: 0.71, y: 0.4 },
    dive: { x: 0.5, y: 0.36 },
    jump: { x: 0.56, y: 0.12 },
    cheer: { x: 0.61, y: 0.3 },
    point: { x: 0.62, y: 0.39 },
    ride: { x: 0.52, y: 0.2 },
    rideCheer: { x: 0.39, y: 0.24 },
    ridePoint: { x: 0.51, y: 0.29 },
    rideJump: { x: 0.71, y: 0.27 },
    rideSlide: { x: 0.7, y: 0.55 },
  } as Record<SlothPose, { x: number; y: number }>,
  /** how far down into the head's outline it sits (share of the pet's height): ears are thin */
  sink: 0.07,
};

/**
 * Per body (a breed id or a cat body folder): his size against SLOTH.size, and
 * how far down he sits instead of SLOTH.sink. He hugs the head, so he follows
 * the head's size, not the whole pet's: long-legged and big dogs (Dane,
 * Greyhound, Walker) get a smaller share of their height, cats a smaller one
 * than before, and pets with tall prick ears (Shepherd, Papillon, Corgi, the
 * cats) seat him lower, on the skull between the ears instead of on the ear
 * tips. Checked on every body with tools/mypet/sloth_fit.py (Dec 4 2026).
 */
export const SLOTH_FIT: Record<string, { size?: number; sink?: number }> = {
  gsd: { size: 0.85, sink: 0.11 },
  collie: { size: 0.95, sink: 0.1 },
  beagle: { size: 0.9 },
  doxie: { size: 0.95 },
  frenchie: { size: 0.95, sink: 0.14 },
  bulldog: { size: 0.95 },
  dane: { size: 0.85 },
  mastiff: { size: 0.85 },
  tibetan: { size: 0.85, sink: 0.1 },
  papillon: { size: 0.85, sink: 0.24 },
  bullterrier: { size: 0.9, sink: 0.16 },
  sighthound: { size: 0.85 },
  walker: { size: 0.85 },
  setter: { size: 0.95 },
  afghan: { size: 0.95 },
  bully: { size: 0.95 },
  fluffy: { size: 1.05 },
  spitz: { size: 0.9, sink: 0.15 },
  corgi: { size: 0.85, sink: 0.18 },
  athletic: { size: 0.9 },
  cat: { size: 0.8, sink: 0.12 },
  'cat-longhair': { size: 0.85, sink: 0.11 },
  'cat-persian': { size: 0.85, sink: 0.09 },
  'cat-chunky': { size: 0.85, sink: 0.11 },
  'cat-exotic': { size: 0.85, sink: 0.09 },
  'cat-fold': { size: 0.85 },
  'cat-slim': { size: 0.8, sink: 0.13 },
};

/** The body the pet is drawn with: a breed id, a cat body folder, or undefined (a painted sheet such as Chewy). */
export function slothBody(c: PetChoice): string | undefined {
  if (c.species === 'cat') return catBodyOf(c).dir;
  return c.dog?.breed;
}

/** His size (share of the pet's standing height) and how far down he sits, for this pet. */
export function slothFit(c: PetChoice): { size: number; sink: number } {
  const f = SLOTH_FIT[slothBody(c) ?? ''] ?? {};
  return { size: SLOTH.size[c.species === 'cat' ? 'cat' : 'dog'] * (f.size ?? 1), sink: f.sink ?? SLOTH.sink };
}

/** The original hero, Chewy (the painted sheet, not a breed body). */
export function isChewy(c: PetChoice): boolean {
  return c.species === 'dog' && !c.dog && (c.look ?? 'chewy') === 'chewy';
}

/**
 * Chewy used to be painted with the sloth on his head. Since 8 Dec 2026
 * (Elon's repaint) no pet is, and the sloth rides on top like on every other
 * pet, so this is always false; the Chewy-only paths behind it are kept for now.
 */
export function paintedWithSloth(_c: PetChoice): boolean {
  return false;
}

/**
 * Does the sloth ride on this pet? When the player ticked the box. Chewy
 * brings him by default (he always had him) until the player unticks it.
 */
export function slothRides(c: PetChoice): boolean {
  return slothWanted() || (isChewy(c) && slothUnset());
}

/** The sloth pictures to load (only listed files are loaded). */
const PAINTED = [SLOTH.side, SLOTH.back, SLOTH.flat, SLOTH.dive, SLOTH.jump, SLOTH.cheer, SLOTH.point, SLOTH.ride, SLOTH.rideCheer, SLOTH.ridePoint, SLOTH.rideJump, SLOTH.rideSlide];

export function queueSloth(scene: Phaser.Scene): boolean {
  let queued = false;
  for (const key of PAINTED) {
    if (scene.textures.exists(key)) continue;
    scene.load.image(key, `art/sloth/${key.slice('sloth-'.length)}.webp`);
    queued = true;
  }
  return queued;
}

interface Outline {
  /** the top of the head, in the frame's own pixels from its top-left */
  x: number;
  y: number;
  /** the pet's height in this frame (opaque rows) */
  h: number;
}

const outlines = new Map<string, Outline | null>();
let canvas: HTMLCanvasElement | undefined;

/**
 * The top of the pet's head in one frame of a picture. Side-on pets face
 * right, so the head is the highest point of the front 40% of the body (the
 * tail can be held high at the back); from behind it is the highest point of
 * the middle half. Read once per frame and kept.
 */
export function headTop(scene: Phaser.Scene, key: string, frame: string | number, back: boolean): Outline | undefined {
  const id = `${key}|${frame}|${back ? 'b' : 's'}`;
  const known = outlines.get(id);
  if (known !== undefined) return known ?? undefined;
  let out: Outline | null = null;
  try {
    const f = scene.textures.getFrame(key, frame);
    if (f) {
      const src = f.source.image as CanvasImageSource;
      const w = f.cutWidth;
      const h = f.cutHeight;
      canvas ??= document.createElement('canvas');
      canvas.width = w;
      canvas.height = h;
      const ctx = canvas.getContext('2d', { willReadFrequently: true })!;
      ctx.clearRect(0, 0, w, h);
      ctx.drawImage(src, f.cutX, f.cutY, w, h, 0, 0, w, h);
      const px = ctx.getImageData(0, 0, w, h).data;
      const tops: number[] = new Array(w).fill(-1);
      let x0 = w;
      let x1 = -1;
      let y1 = -1;
      for (let x = 0; x < w; x++) {
        for (let y = 0; y < h; y++) {
          if (px[(y * w + x) * 4 + 3] > 128) {
            if (tops[x] < 0) tops[x] = y;
            y1 = Math.max(y1, y);
          }
        }
        if (tops[x] >= 0) {
          x0 = Math.min(x0, x);
          x1 = x;
        }
      }
      if (x1 >= 0) {
        const bw = x1 - x0 + 1;
        const from = back ? x0 + bw * 0.25 : x1 - bw * 0.4;
        const to = back ? x0 + bw * 0.75 : x1;
        let top = h;
        for (let x = Math.ceil(from); x <= to; x++) if (tops[x] >= 0) top = Math.min(top, tops[x]);
        const xs: number[] = [];
        for (let x = Math.ceil(from); x <= to; x++) if (tops[x] >= 0 && tops[x] <= top + 4) xs.push(x);
        const minTop = Math.min(...tops.filter((t) => t >= 0));
        out = { x: xs.reduce((a, b) => a + b, 0) / xs.length, y: top, h: y1 - minTop + 1 };
      }
    }
  } catch {
    out = null; // a picture we can't read: no sloth on it
  }
  outlines.set(id, out);
  return out ?? undefined;
}

/**
 * Where the sloth rides (Don, 14 Dec: on the back, not the head). His tummy's
 * seat (SLOTH.seat) goes on the pet's back this far behind the head (share of
 * the pet's length), sunk a little into the fur, and he tips with the slope of
 * the back. The end cards do the same (cards.ts CARD_SLOTH).
 */
export const SLOTH_RIDE = {
  /** behind the head, as a share of the pet's length */
  back: 0.3,
  /** his size next to the old head seat (he lies along the back, so a little smaller) */
  size: 0.86,
  /** how far down into the fur, as a share of the pet's height */
  sink: 0.08,
  /** the band under him (share of his width) that has to be pet... */
  band: 0.4,
  /** ...and how much of it */
  fill: 0.92,
  /** the steepest he tips (degrees) */
  maxTilt: 24,
};

export interface Seat {
  /** his seat on the back, in the frame's own pixels (the pet facing right) */
  x: number;
  y: number;
  /** how far he tips, in radians (positive: the front of the back is higher) */
  tilt: number;
}

const seats = new Map<string, Seat | null>();

/**
 * The spot on the pet's back where the sloth lies, in one frame of a side-on
 * picture, for a sloth `slothW` frame pixels wide. Read once per frame and kept.
 */
export function backSeat(scene: Phaser.Scene, key: string, frame: string | number, slothW: number): Seat | undefined {
  const id = `${key}|${frame}|${Math.round(slothW)}`;
  const known = seats.get(id);
  if (known !== undefined) return known ?? undefined;
  let out: Seat | null = null;
  const head = headTop(scene, key, frame, false);
  try {
    const f = scene.textures.getFrame(key, frame);
    if (f && head) {
      const src = f.source.image as CanvasImageSource;
      const w = f.cutWidth;
      const h = f.cutHeight;
      canvas ??= document.createElement('canvas');
      canvas.width = w;
      canvas.height = h;
      const ctx = canvas.getContext('2d', { willReadFrequently: true })!;
      ctx.clearRect(0, 0, w, h);
      ctx.drawImage(src, f.cutX, f.cutY, w, h, 0, 0, w, h);
      const px = ctx.getImageData(0, 0, w, h).data;
      const solid = (x: number, y: number) => px[(y * w + x) * 4 + 3] > 128;
      let top = h;
      for (let y = 0; y < h && top === h; y++) for (let x = 0; x < w; x++) if (solid(x, y)) { top = y; break; }
      const petH = head.h;
      // the pet's length, across the middle of its body
      const midY = Math.min(h - 1, Math.round(top + petH * 0.45));
      let left = w;
      let right = -1;
      for (let x = 0; x < w; x++) if (solid(x, midY)) { left = Math.min(left, x); right = Math.max(right, x); }
      const len = right > left ? right - left : w * 0.6;
      /** the first row down that's pet across most of a band centred on cx */
      const outlineAt = (cx: number, half: number) => {
        for (let y = top; y < top + petH * 0.6 && y < h; y++) {
          let n = 0;
          let all = 0;
          for (let x = cx - half; x <= cx + half; x++) {
            if (x < 0 || x >= w) continue;
            all++;
            if (solid(x, y)) n++;
          }
          if (all && n / all >= SLOTH_RIDE.fill) return y;
        }
        return undefined;
      };
      const half = Math.max(2, Math.round(slothW * SLOTH_RIDE.band * 0.5));
      const sx = Math.max(half, Math.round(head.x - SLOTH_RIDE.back * len));
      const edge = outlineAt(sx, half) ?? head.y;
      const reach = slothW * 0.35;
      const small = Math.max(2, Math.round(half * 0.5));
      const fy = outlineAt(Math.min(w - 1, Math.round(sx + reach)), small) ?? edge;
      const ry = outlineAt(Math.max(0, Math.round(sx - reach)), small) ?? edge;
      const lim = (SLOTH_RIDE.maxTilt * Math.PI) / 180;
      const tilt = Math.max(-lim, Math.min(lim, Math.atan2(ry - fy, 2 * reach)));
      out = { x: sx, y: edge + petH * SLOTH_RIDE.sink, tilt };
    }
  } catch {
    out = null;
  }
  seats.set(id, out);
  return out ?? undefined;
}

/**
 * The sloth for the bonus games (Backyard Toss and the others): the same
 * seating as the runner's syncSloth in GameScene, without the helmet. Call
 * setup when the pet changes and sync after the pet is drawn each frame.
 */
export class SlothRider {
  private img?: Phaser.GameObjects.Image;
  private baseH = 0;
  private fit = { size: SLOTH.size.dog, sink: SLOTH.sink };
  /** he cheers (arms up) until this scene time */
  private cheerUntil = 0;

  constructor(private scene: Phaser.Scene) {}

  /** Arms up for a moment (a catch brought back, a streak), or for good (the end of the round). */
  cheer(ms = 900): void {
    this.cheerUntil = Math.max(this.cheerUntil, ms === Infinity ? Infinity : this.scene.time.now + ms);
  }

  setup(c: PetChoice, idle: string, stand?: string | number): void {
    this.img?.destroy();
    this.img = undefined;
    if (!slothRides(c) || !this.scene.textures.exists(SLOTH.side)) return;
    const o = headTop(this.scene, idle, stand ?? '__BASE', false);
    if (!o) return;
    this.baseH = o.h;
    this.fit = slothFit(c);
    this.img = this.scene.add.image(0, 0, SLOTH.side);
  }

  sync(sp: Phaser.GameObjects.Sprite, pose: SlothPose = 'side'): void {
    const s = this.img;
    if (!s) return;
    const o = sp.visible ? headTop(this.scene, sp.texture.key, sp.frame.name, false) : undefined;
    if (!o) {
      s.setVisible(false);
      return;
    }
    // a cheer wins over standing, running and pointing (a leap keeps its own arms-up picture)
    if (pose !== 'jump' && this.scene.time.now < this.cheerUntil) pose = 'cheer';
    // sitting astride like a rider on a horse, one leg down (Don, 14 Dec)
    const astride: Partial<Record<SlothPose, SlothPose>> = { side: 'ride', jump: 'rideJump', flat: 'rideSlide', cheer: 'rideCheer', point: 'ridePoint' };
    const sitting = astride[pose];
    if (sitting && this.scene.textures.exists(SLOTH[sitting])) pose = sitting;
    if (!this.scene.textures.exists(SLOTH[pose])) pose = 'side';
    if (s.texture.key !== SLOTH[pose]) s.setTexture(SLOTH[pose]);
    const seat = SLOTH.seat[pose];
    // Phaser flips a picture in place (the origin still counts from its left edge), so a
    // flipped head sits at the mirrored column, measured from that same origin
    // on the pet's back behind the neck, tipped with its slope (Don, 14 Dec), as in the runner
    const w = sp.frame.realWidth;
    const size = this.fit.size * SLOTH_RIDE.size;
    const ride = backSeat(this.scene, sp.texture.key, sp.frame.name, size * (SLOTH.poseScale[pose] ?? 1) * this.baseH);
    const sx = ride?.x ?? o.x;
    const sy = ride?.y ?? o.y + this.fit.sink * this.baseH;
    const tilt = ride ? (sp.flipX ? ride.tilt : -ride.tilt) : 0;
    const dx = ((sp.flipX ? w - sx : sx) - sp.originX * w) * sp.scaleX;
    const dy = (sy - sp.originY * sp.frame.realHeight) * sp.scaleY;
    const c = Math.cos(sp.rotation);
    const n = Math.sin(sp.rotation);
    s.setOrigin(sp.flipX ? 1 - seat.x : seat.x, seat.y)
      .setPosition(sp.x + dx * c - dy * n, sp.y + dx * n + dy * c)
      .setRotation(sp.rotation + tilt)
      .setFlipX(sp.flipX)
      .setScale((size * (SLOTH.poseScale[pose] ?? 1) * this.baseH * Math.abs(sp.scaleX)) / s.height)
      .setDepth(sp.depth + 0.05)
      .setAlpha(sp.alpha)
      .setVisible(true);
  }

  destroy(): void {
    this.img?.destroy();
    this.img = undefined;
  }
}
