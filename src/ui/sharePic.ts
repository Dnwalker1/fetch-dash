// The share picture on the end cards (Dec 13 2026).
//
// A square picture of the hero with a strip under it that says what happened
// ("Biscuit beat Bandit!"). With a hero portrait the portrait fills the
// square; without one, the pet as the card shows it (its painted picture, its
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

const S = 960;
const GROUND = Math.round(S * 0.84);

/** Draws, shares and says whether it worked. */
export async function shareHeroPicture(o: SharePic): Promise<boolean> {
  const strip = o.gold ? 170 : 150;
  const c = document.createElement('canvas');
  c.width = S;
  c.height = S + strip;
  const g = c.getContext('2d')!;
  let drew = false;
  if (o.portrait) {
    try {
      g.drawImage(await loadImage(o.portrait), 0, 0, S, S);
      if (o.sloth) {
        const sloth = await loadImage(`art/sloth/${o.sloth}.webp`).catch(() => undefined);
        if (sloth) g.drawImage(sloth, S - 200, S - 150, 190, 190);
      }
      c.toDataURL(); // throws if the portrait can't be read back (another site's picture)
      drew = true;
    } catch {
      g.clearRect(0, 0, S, S);
    }
  }
  if (!drew) await drawPark(g, o);
  drawStrip(g, o, strip);
  const file = `${o.name.replace(/[^a-z0-9]+/gi, '-').toLowerCase() || 'hero'}-fetch-dash.jpg`;
  return sharePicture(c, file, o.line1, o.where);
}

/** The result under the picture, shrunk to fit a long name. */
function drawStrip(g: CanvasRenderingContext2D, o: SharePic, h: number): void {
  g.fillStyle = '#16202A';
  g.fillRect(0, S, S, h);
  g.fillStyle = o.gold ? '#FFD34A' : '#C79A3E';
  g.fillRect(0, S, S, o.gold ? 8 : 6);
  g.textAlign = 'center';
  g.fillStyle = o.gold ? '#FFD34A' : '#EFE3C6';
  fit(g, o.line1, 'bold', o.gold ? 50 : 44);
  g.fillText(o.line1, S / 2, S + (o.gold ? 78 : 66));
  g.fillStyle = '#D9C8A2';
  fit(g, o.line2, '', 28);
  g.fillText(o.line2, S / 2, S + (o.gold ? 130 : 116));
}

function fit(g: CanvasRenderingContext2D, text: string, weight: string, px: number): void {
  let size = px;
  do {
    g.font = `${weight} ${size}px Arial, sans-serif`.trim();
    size -= 2;
  } while (size > 18 && g.measureText(text).width > S - 60);
}

/** A sunny park, the logo, and the pet as the card shows it. */
async function drawPark(g: CanvasRenderingContext2D, o: SharePic): Promise<void> {
  const sky = g.createLinearGradient(0, 0, 0, GROUND);
  sky.addColorStop(0, '#8fcaf0');
  sky.addColorStop(1, '#e4f4fb');
  g.fillStyle = sky;
  g.fillRect(0, 0, S, S);
  g.fillStyle = 'rgba(255, 244, 200, 0.85)';
  g.beginPath();
  g.arc(S - 150, 140, 70, 0, Math.PI * 2);
  g.fill();
  g.fillStyle = '#9cc97a';
  g.beginPath();
  g.ellipse(S * 0.25, GROUND + 30, S * 0.55, 190, 0, 0, Math.PI * 2);
  g.ellipse(S * 0.85, GROUND + 40, S * 0.45, 160, 0, 0, Math.PI * 2);
  g.fill();
  g.fillStyle = '#6fae4f';
  g.fillRect(0, GROUND, S, S - GROUND);
  g.fillStyle = '#c9a46a';
  g.fillRect(0, GROUND + 44, S, 34);
  const logo = await loadImage('art/logo.webp').catch(() => undefined);
  if (logo) {
    const w = 300;
    g.drawImage(logo, 30, 26, w, (w * logo.naturalHeight) / logo.naturalWidth);
  }
  let left = 0;
  if (o.beside) {
    const boss = await loadImage(o.beside).catch(() => undefined);
    if (boss) {
      const h = 250;
      const w = (h * boss.naturalWidth) / boss.naturalHeight;
      g.drawImage(boss, S - w - 30, GROUND + 20 - h, w, h);
      left = w * 0.5;
    }
  }
  drawPet(g, o.card, S / 2 - left);
}

interface Part {
  img: HTMLImageElement;
  rect: DOMRect;
  m: DOMMatrix;
  w: number;
  h: number;
}

/** The pet's pictures as they stand on the card (card picture, hat, sloth), scaled into the park. */
function drawPet(g: CanvasRenderingContext2D, card: HTMLElement, cx: number): void {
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
    parts.push({ img, rect, m, w: img.offsetWidth * scale, h: img.offsetHeight * scale });
  });
  if (!parts.length) return;
  const x0 = Math.min(...parts.map((p) => p.rect.left));
  const x1 = Math.max(...parts.map((p) => p.rect.right));
  const y0 = Math.min(...parts.map((p) => p.rect.top));
  const y1 = Math.max(...parts.map((p) => p.rect.bottom));
  const k = Math.min((S * 0.8) / (x1 - x0), (S * 0.68) / (y1 - y0));
  const pw = Math.ceil((x1 - x0) * k);
  const ph = Math.ceil((y1 - y0) * k);
  // drawn on its own first, to find where the feet are (card pictures have room under them)
  const pet = document.createElement('canvas');
  pet.width = pw;
  pet.height = ph;
  const pg = pet.getContext('2d')!;
  for (const p of parts) {
    pg.save();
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
  const floor = GROUND + 60;
  // a soft shadow under the feet
  g.fillStyle = 'rgba(30, 50, 20, 0.25)';
  g.beginPath();
  g.ellipse(cx, floor - 4, pw / 2.4, 16, 0, 0, Math.PI * 2);
  g.fill();
  g.drawImage(pet, cx - pw / 2, floor - feet);
}
