import Phaser from 'phaser';
import { BANDANAS } from './breeds';
import type { SlothPose } from './rider';

/**
 * Wardrobe toppers: hats and crowns that sit on the pet's head (see
 * docs/wardrobe-toppers.md). Like the sloth, each topper is painted once and
 * laid over whichever pet picture is showing, so one picture fits every breed
 * and the cat in every pose. With the sloth riding, the topper sits on the
 * sloth's head instead, a little smaller.
 *
 * Pictures (256 x 256, transparent, facing right like the pets):
 * `art/wardrobe/<id>-side.webp`, `<id>-back.webp`, `<id>-flat.webp` (slide),
 * plus `<id>-detail-<view>.webp` for the parts of a tinted topper that keep
 * their own color. In the dive the topper is hidden.
 */
export interface TopperDef {
  id: string;
  label: string;
  /** the main picture is painted light and neutral and takes the player's color */
  tint: boolean;
}

export const TOPPERS: TopperDef[] = [
  { id: 'ball-cap', label: 'Ball cap', tint: true },
  { id: 'flower-crown', label: 'Flower crown', tint: false },
  { id: 'party-hat', label: 'Party hat', tint: true },
  { id: 'gold-crown', label: 'Gold crown', tint: false },
  { id: 'santa-hat', label: 'Santa hat', tint: false },
  { id: 'witch-hat', label: 'Witch hat', tint: false },
  // Dec 13: painted by OpenAI (tools/wardrobe/paint_toppers.py) in the style of the hats above
  { id: 'propeller-cap', label: 'Propeller cap', tint: false },
  { id: 'cowboy-hat', label: 'Cowboy hat', tint: false },
  { id: 'pirate-hat', label: 'Pirate hat', tint: false },
  { id: 'unicorn-horn', label: 'Unicorn horn', tint: false },
  { id: 'top-hat', label: 'Top hat', tint: false },
  { id: 'viking-helmet', label: 'Viking helmet', tint: false },
  // one seasonal hat for every month (with the Santa and witch hats)
  { id: 'winter-beanie', label: 'Snowflake beanie', tint: false },
  { id: 'heart-headband', label: 'Heart boppers', tint: false },
  { id: 'shamrock-headband', label: 'Clover boppers', tint: false },
  { id: 'bunny-ears', label: 'Bunny ears', tint: false },
  { id: 'grad-cap', label: 'Grad cap', tint: false },
  { id: 'sun-hat', label: 'Sun hat', tint: false },
  { id: 'star-headband', label: 'Star boppers', tint: false },
  { id: 'sailor-hat', label: 'Sailor hat', tint: false },
  { id: 'leaf-crown', label: 'Leaf crown', tint: false },
  { id: 'chef-hat', label: 'Chef hat', tint: false },
];

export type TopperView = 'side' | 'back' | 'flat';
const VIEWS: TopperView[] = ['side', 'back', 'flat'];

export const TOPPER = {
  /** where in each picture the top of the head goes: the middle of the bottom edge (share of width, height) */
  seat: { side: { x: 0.5, y: 238 / 256 }, back: { x: 0.5, y: 238 / 256 }, flat: { x: 0.5, y: 222 / 256 } },
  /** the picture's height as a share of the standing pet's height (the same 256 canvas as the sloth) */
  size: { dog: 0.5, cat: 0.5 },
  /** how far down into the head it sits (share of the standing pet's height), so the band covers the top of the skull */
  sink: { side: 0.11, back: 0.08 },
  /** on the sloth's head: this much of the size */
  onSloth: 0.8,
  /** how far down into the rider sloth's head (share of the pet's height) */
  slothSink: 0.07,
  /** how far down into Chewy's painted sloth (share of Chewy's height, sloth included) */
  paintedSlothSink: 0.035,
  /**
   * The head is the highest spot where a disk this big (share of the pet's
   * height) fits inside the outline, so thin upright ears and a raised tail
   * don't count as the top of the head (the sloth's headTop takes the ear tip).
   */
  skull: 0.085,
  /**
   * Side-on, the skull is looked for between these distances behind the nose
   * (shares of the pet's height), and the hat follows the slope of the skull
   * there (over this span each way, this much of it, at most this many radians).
   */
  face: { back: 0.42, front: 0.1, span: 0.1, follow: 0.8, maxTilt: 0.45, forward: 0.03 },
  /** the soft shadow a topper casts on the head: how far down (share of the pet's height) and how dark */
  shade: { drop: 0.05, alpha: 0.4 },
  /** the top of the rider sloth's head in each of Elon's pictures (share of width, height; see SLOTH in rider.ts) */
  slothCrown: {
    side: { x: 0.58, y: 0.24 },
    back: { x: 0.5, y: 0.265 },
    flat: { x: 0.66, y: 0.22 },
    dive: { x: 0.49, y: 0.215 },
    jump: { x: 0.56, y: 0.025 },
    cheer: { x: 0.57, y: 0.12 },
    point: { x: 0.57, y: 0.19 },
    ride: { x: 0.52, y: 0.045 },
    rideCheer: { x: 0.39, y: 0.14 },
    ridePoint: { x: 0.51, y: 0.15 },
    rideJump: { x: 0.66, y: 0.105 },
    rideSlide: { x: 0.62, y: 0.385 },
  } as Record<SlothPose, { x: number; y: number }>,
  /** the default color of a tinted topper (a bandana color) */
  defaultTint: { 'ball-cap': 'red', 'party-hat': 'blue' } as Record<string, string>,
};

export function topperById(id: string | undefined): TopperDef | undefined {
  return TOPPERS.find((t) => t.id === id);
}

export function topperKey(id: string, view: TopperView, detail = false): string {
  return `topper-${id}${detail ? '-detail' : ''}-${view}`;
}

function topperUrl(id: string, view: TopperView, detail: boolean): string {
  return `art/wardrobe/${id}${detail ? '-detail' : ''}-${view}.webp`;
}

/** The menu icon (256 x 256), painted in the topper's default color. */
export function topperIconUrl(id: string): string {
  return `art/wardrobe/${id}-icon.webp`;
}

// ---------- What the pet is wearing (kept on this device) ----------

export interface WornTopper {
  id: string;
  /** a bandana color name, for tinted toppers */
  color?: string;
}

const WORN_KEY = 'fetch-dash-topper';

export function wornTopper(): WornTopper | undefined {
  try {
    const raw = JSON.parse(localStorage.getItem(WORN_KEY) ?? 'null') as unknown;
    if (!raw || typeof raw !== 'object') return undefined;
    const r = raw as Record<string, unknown>;
    const def = typeof r.id === 'string' ? topperById(r.id) : undefined;
    if (!def) return undefined;
    const color = typeof r.color === 'string' && r.color in BANDANAS ? r.color : undefined;
    return color ? { id: def.id, color } : { id: def.id };
  } catch {
    return undefined;
  }
}

/** Puts a topper on (or takes it off with undefined). */
export function setWornTopper(t: WornTopper | undefined): void {
  try {
    if (t && topperById(t.id)) localStorage.setItem(WORN_KEY, JSON.stringify(t));
    else localStorage.removeItem(WORN_KEY);
  } catch {
    // private mode: the choice just isn't kept
  }
}

/** The color a worn topper is drawn in (white, untinted, for the ones that keep their own colors). */
export function topperTint(t: WornTopper): number {
  const def = topperById(t.id);
  if (!def?.tint) return 0xffffff;
  return BANDANAS[t.color ?? TOPPER.defaultTint[t.id] ?? ''] ?? 0xffffff;
}

/** Queues the topper's pictures that aren't loaded yet. True if anything was queued. */
export function queueTopper(scene: Phaser.Scene, id: string): boolean {
  const def = topperById(id);
  if (!def) return false;
  let queued = false;
  for (const view of VIEWS) {
    for (const detail of def.tint ? [false, true] : [false]) {
      const key = topperKey(id, view, detail);
      if (scene.textures.exists(key)) continue;
      scene.load.image(key, topperUrl(id, view, detail));
      queued = true;
    }
  }
  return queued;
}

// ---------- Where the head is ----------

export interface Crown {
  /** the top of the head, in the frame's own pixels from its top-left */
  x: number;
  y: number;
  /** how the top of the skull slopes (radians, clockwise = the front lower), so a hat can sit along it */
  tilt?: number;
}

/**
 * The top of the head from a frame's alpha (1 byte per pixel, row by row).
 * Side-on pets face right, so the head is in the front 40% of the body; from
 * behind it is in the middle half. Within that, the highest point where a disk
 * of radius `r` fits inside the outline, then up by `r` to the outline.
 */
export function crownFromAlpha(alpha: Uint8Array, w: number, h: number, back: boolean, r: number, face = false): Crown | undefined {
  // distance to the outside (3-4 chamfer, in thirds of a pixel)
  const INF = 1 << 28;
  const d = new Int32Array(w * h);
  for (let i = 0; i < w * h; i++) d[i] = alpha[i] > 128 ? INF : 0;
  const at = (x: number, y: number) => (x < 0 || y < 0 || x >= w || y >= h ? 0 : d[y * w + x]);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const i = y * w + x;
      if (!d[i]) continue;
      d[i] = Math.min(d[i], at(x - 1, y) + 3, at(x, y - 1) + 3, at(x - 1, y - 1) + 4, at(x + 1, y - 1) + 4);
    }
  }
  for (let y = h - 1; y >= 0; y--) {
    for (let x = w - 1; x >= 0; x--) {
      const i = y * w + x;
      if (!d[i]) continue;
      d[i] = Math.min(d[i], at(x + 1, y) + 3, at(x, y + 1) + 3, at(x + 1, y + 1) + 4, at(x - 1, y + 1) + 4);
    }
  }
  let x0 = w;
  let x1 = -1;
  for (let x = 0; x < w; x++) {
    for (let y = 0; y < h; y++) {
      if (alpha[y * w + x] > 128) {
        x0 = Math.min(x0, x);
        x1 = x;
        break;
      }
    }
  }
  if (x1 < 0) return undefined;
  const bw = x1 - x0 + 1;
  let from = Math.ceil(back ? x0 + bw * 0.25 : x1 - bw * 0.4);
  let to = Math.floor(back ? x0 + bw * 0.75 : x1);
  // Side-on (Dec 13): look just behind the nose, so the hat sits on the skull
  // and not on a raised neck or shoulders (the Dane and the cat run head-low).
  const H = r / TOPPER.skull;
  if (face && !back) {
    let yTop = -1;
    for (let i = 0; i < w * h && yTop < 0; i++) if (alpha[i] > 128) yTop = Math.floor(i / w);
    let nose = -1;
    for (let y = Math.max(0, yTop); y < Math.min(h, yTop + 0.6 * H); y++) {
      for (let x = w - 1; x > nose; x--) {
        if (alpha[y * w + x] > 128) {
          nose = x;
          break;
        }
      }
    }
    if (nose > 0) {
      from = Math.max(x0, Math.round(nose - TOPPER.face.back * H));
      to = Math.max(from, Math.round(nose - TOPPER.face.front * H));
    }
  }
  // (a disk of radius r fits where the nearest outside pixel is more than r away)
  const need = Math.round(r * 3) + 3;
  const tops: number[] = [];
  let top = h;
  for (let x = from; x <= to; x++) {
    let t = h;
    for (let y = 0; y < h; y++) {
      if (d[y * w + x] >= need) {
        t = y;
        break;
      }
    }
    tops.push(t);
    top = Math.min(top, t);
  }
  if (top >= h) return undefined;
  let sx = 0;
  let n = 0;
  tops.forEach((t, i) => {
    if (t <= top + 2) {
      sx += from + i;
      n++;
    }
  });
  const cx = sx / n;
  if (!face || back) return { x: cx, y: Math.max(0, top - r) };
  // the slope of the skull around that point (a straight line through the disk tops)
  const span = TOPPER.face.span * H;
  let n2 = 0;
  let mx = 0;
  let my = 0;
  tops.forEach((t, i) => {
    const x = from + i;
    if (t < h && Math.abs(x - cx) <= span) {
      n2++;
      mx += x;
      my += t;
    }
  });
  let tilt = 0;
  if (n2 > 3) {
    mx /= n2;
    my /= n2;
    let sxy = 0;
    let sxx = 0;
    tops.forEach((t, i) => {
      const x = from + i;
      if (t < h && Math.abs(x - cx) <= span) {
        sxy += (x - mx) * (t - my);
        sxx += (x - mx) ** 2;
      }
    });
    if (sxx > 0) tilt = Math.atan(sxy / sxx) * TOPPER.face.follow;
  }
  tilt = Math.max(-TOPPER.face.maxTilt, Math.min(TOPPER.face.maxTilt, tilt));
  // a little forward of the very top, toward the brow, and down the slope with it
  const fwd = TOPPER.face.forward * H;
  return { x: cx + fwd, y: Math.max(0, top - r + fwd * Math.tan(tilt)), tilt };
}

const crowns = new Map<string, Crown | null>();
let canvas: HTMLCanvasElement | undefined;

/** The top of the pet's head in one frame of a picture, for a pet `baseH` pixels tall. Read once per frame and kept. */
export function crownTop(scene: Phaser.Scene, key: string, frame: string | number, back: boolean, baseH: number, face = false): Crown | undefined {
  const r = Math.max(2, Math.round(TOPPER.skull * baseH));
  const id = `${key}|${frame}|${back ? 'b' : 's'}|${r}|${face ? 'f' : ''}`;
  const known = crowns.get(id);
  if (known !== undefined) return known ?? undefined;
  let out: Crown | null = null;
  try {
    const f = scene.textures.getFrame(key, frame);
    if (f) {
      const w = f.cutWidth;
      const h = f.cutHeight;
      canvas ??= document.createElement('canvas');
      canvas.width = w;
      canvas.height = h;
      const ctx = canvas.getContext('2d', { willReadFrequently: true })!;
      ctx.clearRect(0, 0, w, h);
      ctx.drawImage(f.source.image as CanvasImageSource, f.cutX, f.cutY, w, h, 0, 0, w, h);
      const px = ctx.getImageData(0, 0, w, h).data;
      const alpha = new Uint8Array(w * h);
      for (let i = 0; i < w * h; i++) alpha[i] = px[i * 4 + 3];
      out = crownFromAlpha(alpha, w, h, back, r, face) ?? null;
    }
  } catch {
    out = null; // a picture we can't read: no topper on it
  }
  crowns.set(id, out);
  return out ?? undefined;
}

/**
 * A soft black copy of a topper picture, for the shadow it casts on the head
 * (made once per picture: filled black, then blurred by shrinking and growing).
 */
export function topperShadeKey(scene: Phaser.Scene, key: string): string | undefined {
  const out = `${key}-shade`;
  if (scene.textures.exists(out)) return out;
  if (!scene.textures.exists(key)) return undefined;
  try {
    const img = scene.textures.get(key).getSourceImage() as HTMLImageElement;
    const w = img.width;
    const h = img.height;
    const black = document.createElement('canvas');
    black.width = w;
    black.height = h;
    const b = black.getContext('2d')!;
    b.drawImage(img, 0, 0);
    b.globalCompositeOperation = 'source-in';
    b.fillStyle = '#000';
    b.fillRect(0, 0, w, h);
    const small = document.createElement('canvas');
    small.width = Math.max(1, Math.round(w / 10));
    small.height = Math.max(1, Math.round(h / 10));
    const sm = small.getContext('2d')!;
    sm.imageSmoothingEnabled = true;
    sm.drawImage(black, 0, 0, small.width, small.height);
    const soft = document.createElement('canvas');
    soft.width = w;
    soft.height = h;
    const so = soft.getContext('2d')!;
    so.imageSmoothingEnabled = true;
    so.imageSmoothingQuality = 'high';
    so.drawImage(small, 0, 0, w, h);
    scene.textures.addCanvas(out, soft);
    return out;
  } catch {
    return undefined;
  }
}
