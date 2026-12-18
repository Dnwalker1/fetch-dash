// The share picture on the end cards (Dec 13 2026).
//
// A tall picture of the hero with a panel under it that says what happened
// ("Biscuit beat Bandit!"). With a hero portrait the portrait fills the
// frame; without one, the pet as the card shows it (its painted picture, its
// wardrobe and the sloth on its head) stands in a sunny park with the Fetch
// Dash logo, so every player has something worth sharing, not only those with
// a portrait. src/share.ts then hands it to the phone's share sheet.

import { loadImage } from '../hero/api';
import { sharePicture } from '../share';

export interface SharePic {
  /** the end card: the pet is read from its left column, as the player sees it */
  card: HTMLElement;
  /** the hero portrait, when there is one */
  portrait?: string;
  /** the big line: "Biscuit beat Bandit!" */
  line1: string;
  /** the small line: "Score 1,240 · Fetch Dash by Goodwookie" */
  line2: string;
  /** the pet's name, for the file name */
  name: string;
  /** which card, for the statistics: 'end', 'boss', 'daily', 'tower' */
  where: string;
  /** a gold strip (the Boss Tower champion) */
  gold?: boolean;
  /** the sloth waves from the portrait's corner ('cheer' = arms up) */
  sloth?: 'cheer' | 'side';
  /** a picture that stands beside the pet in the park (the beaten boss) */
  beside?: string;
}

/**
 * A tall 9:16 picture (1080 x 1920) for stories, reels and chats (Dec 14, Don:
 * the square one was cropped). Everything that matters sits in the middle
 * 4:5 band (y 285-1635), so a feed post cropped to 4:5 keeps it all, and
 * story buttons at the top and bottom don't cover it.
 */
const W = 1080;
const H = 1920;
const SAFE = { top: 285, bottom: 1635 };
const GROUND = 1270;
const FLOOR = 1300;

/** Draws, shares and says whether it worked. */
export async function shareHeroPicture(o: SharePic): Promise<boolean> {
  const c = document.createElement('canvas');
  c.width = W;
  c.height = H;
  const g = c.getContext('2d')!;
  let drew = false;
  if (o.portrait) {
    try {
      await drawPortrait(g, o);
      c.toDataURL(); // throws if the portrait can't be read back (another site's picture)
      drew = true;
    } catch {
      g.clearRect(0, 0, W, H);
    }
  }
  if (!drew) await drawPark(g, o);
  drawStrip(g, o);
  const file = `${o.name.replace(/[^a-z0-9]+/gi, '-').toLowerCase() || 'hero'}-fetch-dash.jpg`;
  return sharePicture(c, file, o.line1, o.where);
}

async function drawLogo(g: CanvasRenderingContext2D, width: number, y: number): Promise<void> {
  const logo = await loadImage('art/logo.webp').catch(() => undefined);
  if (!logo) return;
  const h = (width * logo.naturalHeight) / logo.naturalWidth;
  g.save();
  g.shadowColor = 'rgba(0, 0, 0, 0.35)';
  g.shadowBlur = 14;
  g.shadowOffsetY = 6;
  g.drawImage(logo, (W - width) / 2, y, width, h);
  g.restore();
}

/** The hero portrait in a gold frame on a dark night-blue page, with the logo above. */
async function drawPortrait(g: CanvasRenderingContext2D, o: SharePic): Promise<void> {
  const bg = g.createLinearGradient(0, 0, 0, H);
  bg.addColorStop(0, '#1f3550');
  bg.addColorStop(1, '#111a24');
  g.fillStyle = bg;
  g.fillRect(0, 0, W, H);
  const pic = await loadImage(o.portrait!);
  const size = 900;
  const x = (W - size) / 2;
  const y = 430;
  g.fillStyle = o.gold ? '#FFD34A' : '#C79A3E';
  round(g, x - 14, y - 14, size + 28, size + 28, 40);
  g.fill();
  g.save();
  round(g, x, y, size, size, 30);
  g.clip();
  g.drawImage(pic, x, y, size, size);
  g.restore();
  if (o.sloth) {
    const sloth = await loadImage(`art/sloth/${o.sloth}.webp`).catch(() => undefined);
    if (sloth) g.drawImage(sloth, x + size - 190, y + size - 170, 230, 230);
  }
  await drawLogo(g, 380, SAFE.top + 10);
}

/** The result in a panel under the picture, shrunk to fit a long name. */
function drawStrip(g: CanvasRenderingContext2D, o: SharePic): void {
  const x = 50;
  const y = 1370;
  const w = W - 100;
  const h = o.gold ? 220 : 200;
  g.save();
  g.shadowColor = 'rgba(0, 0, 0, 0.35)';
  g.shadowBlur = 20;
  g.shadowOffsetY = 8;
  g.fillStyle = '#16202A';
  round(g, x, y, w, h, 34);
  g.fill();
  g.restore();
  g.strokeStyle = o.gold ? '#FFD34A' : '#C79A3E';
  g.lineWidth = o.gold ? 8 : 6;
  round(g, x, y, w, h, 34);
  g.stroke();
  g.textAlign = 'center';
  g.fillStyle = o.gold ? '#FFD34A' : '#EFE3C6';
  fit(g, o.line1, 'bold', o.gold ? 60 : 54, w - 60);
  g.fillText(o.line1, W / 2, y + (o.gold ? 92 : 86));
  g.fillStyle = '#D9C8A2';
  fit(g, o.line2, '', 34, w - 60);
  g.fillText(o.line2, W / 2, y + (o.gold ? 160 : 150));
}

function round(g: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number): void {
  g.beginPath();
  g.moveTo(x + r, y);
  g.arcTo(x + w, y, x + w, y + h, r);
  g.arcTo(x + w, y + h, x, y + h, r);
  g.arcTo(x, y + h, x, y, r);
  g.arcTo(x, y, x + w, y, r);
  g.closePath();
}

function fit(g: CanvasRenderingContext2D, text: string, weight: string, px: number, max: number): void {
  let size = px;
  do {
    g.font = `${weight} ${size}px Arial, sans-serif`.trim();
    size -= 2;
  } while (size > 18 && g.measureText(text).width > max);
}

/** A sunny park, the logo, and the pet as the card shows it. */
async function drawPark(g: CanvasRenderingContext2D, o: SharePic): Promise<void> {
  const sky = g.createLinearGradient(0, 0, 0, GROUND);
  sky.addColorStop(0, '#6fb8ea');
  sky.addColorStop(1, '#e4f4fb');
  g.fillStyle = sky;
  g.fillRect(0, 0, W, H);
  // the sun and a few soft clouds
  g.fillStyle = 'rgba(255, 244, 200, 0.9)';
  g.beginPath();
  g.arc(W - 170, 560, 80, 0, Math.PI * 2);
  g.fill();
  g.fillStyle = 'rgba(255, 255, 255, 0.8)';
  for (const [cx, cy, s] of [
    [190, 700, 1],
    [820, 820, 0.8],
    [420, 180, 0.9],
  ]) {
    g.beginPath();
    g.ellipse(cx, cy, 110 * s, 38 * s, 0, 0, Math.PI * 2);
    g.ellipse(cx - 60 * s, cy + 8 * s, 70 * s, 30 * s, 0, 0, Math.PI * 2);
    g.ellipse(cx + 50 * s, cy - 18 * s, 70 * s, 36 * s, 0, 0, Math.PI * 2);
    g.fill();
  }
  // hills, grass and the trail
  g.fillStyle = '#9cc97a';
  g.beginPath();
  g.ellipse(W * 0.2, GROUND + 40, W * 0.6, 200, 0, 0, Math.PI * 2);
  g.ellipse(W * 0.9, GROUND + 50, W * 0.5, 170, 0, 0, Math.PI * 2);
  g.fill();
  g.fillStyle = '#6fae4f';
  g.fillRect(0, GROUND, W, H - GROUND);
  g.fillStyle = '#c9a46a';
  g.fillRect(0, FLOOR - 10, W, 40);
  g.fillStyle = '#5e9a42';
  g.fillRect(0, FLOOR + 30, W, H - FLOOR - 30);
  await drawLogo(g, 640, SAFE.top + 20);
  let left = 0;
  if (o.beside) {
    const boss = await loadImage(o.beside).catch(() => undefined);
    if (boss) {
      const h = 300;
      const w = (h * boss.naturalWidth) / boss.naturalHeight;
      g.drawImage(boss, W - w - 30, FLOOR + 10 - h, w, h);
      left = w * 0.45;
    }
  }
  drawPet(g, o.card, W / 2 - left, o.beside ? 0.72 : 0.9);
}

interface Part {
  img: HTMLImageElement;
  rect: DOMRect;
  m: DOMMatrix;
  w: number;
  h: number;
  alpha: number;
}

/** The pet's pictures as they stand on the card (card picture, hat, sloth), scaled into the park. */
function drawPet(g: CanvasRenderingContext2D, card: HTMLElement, cx: number, wide: number): void {
  const box = card.querySelector<HTMLElement>('.col.left .petpic') ?? card.querySelector<HTMLElement>('.col.left .runner');
  if (!box) return;
  const outer = box.getBoundingClientRect();
  const scale = box.offsetWidth ? outer.width / box.offsetWidth : 1;
  const parts: Part[] = [];
  box.querySelectorAll<HTMLImageElement>('img').forEach((img) => {
    const cs = getComputedStyle(img);
    if (cs.visibility === 'hidden' || cs.display === 'none' || !img.complete || !img.naturalWidth) return;
    const rect = img.getBoundingClientRect();
    if (!rect.width || !rect.height) return;
    let m = new DOMMatrix();
    try {
      if (cs.transform && cs.transform !== 'none') m = new DOMMatrix(cs.transform);
    } catch {
      // an unreadable transform: drawn upright
    }
    parts.push({ img, rect, m, w: img.offsetWidth * scale, h: img.offsetHeight * scale, alpha: Number(cs.opacity) || 1 });
  });
  if (!parts.length) return;
  const x0 = Math.min(...parts.map((p) => p.rect.left));
  const x1 = Math.max(...parts.map((p) => p.rect.right));
  const y0 = Math.min(...parts.map((p) => p.rect.top));
  const y1 = Math.max(...parts.map((p) => p.rect.bottom));
  const k = Math.min((W * wide) / (x1 - x0), 800 / (y1 - y0));
  const pw = Math.ceil((x1 - x0) * k);
  const ph = Math.ceil((y1 - y0) * k);
  // drawn on its own first, to find where the feet are (card pictures have room under them)
  const pet = document.createElement('canvas');
  pet.width = pw;
  pet.height = ph;
  const pg = pet.getContext('2d')!;
  for (const p of parts) {
    pg.save();
    pg.globalAlpha = p.alpha;
    pg.translate(((p.rect.left + p.rect.right) / 2 - x0) * k, ((p.rect.top + p.rect.bottom) / 2 - y0) * k);
    pg.transform(p.m.a, p.m.b, p.m.c, p.m.d, 0, 0);
    pg.drawImage(p.img, (-p.w * k) / 2, (-p.h * k) / 2, p.w * k, p.h * k);
    pg.restore();
  }
  let feet = ph;
  try {
    const a = pg.getImageData(0, 0, pw, ph).data;
    feet = 0;
    for (let y = ph - 1; y >= 0 && !feet; y--) for (let x = 0; x < pw; x += 2) if (a[(y * pw + x) * 4 + 3] > 40) { feet = y + 1; break; }
    if (!feet) feet = ph;
  } catch {
    // can't be read back: stand it on its picture's edge
  }
  const floor = FLOOR + 10;
  // a soft shadow under the feet
  g.fillStyle = 'rgba(30, 50, 20, 0.25)';
  g.beginPath();
  g.ellipse(cx, floor - 4, pw / 2.4, 16, 0, 0, Math.PI * 2);
  g.fill();
  g.drawImage(pet, cx - pw / 2, floor - feet);
}
