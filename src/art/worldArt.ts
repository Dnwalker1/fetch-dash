import Phaser from 'phaser';
import { dot, limb, soft } from './critters';
import { blob, circle, css, ellipse, fillOut, grain, lin, line, paint, rad, roundX, roundY, rrect, seeded, shade, type Ctx } from './paint';

/**
 * Stand-in art, painted in code, for the worlds' new levels (3 December):
 * Dog Show Agility (24), Frozen Pond (26), City Rooftops (28), Carnival
 * Midway (29), Rainforest Zip-line (31), Pumpkin Patch Night (32) and the
 * Print Shop (35). Each gets a far and a mid scenery strip (keys w<art>-far
 * and w<art>-mid, 1024 px wide and tiling sideways), and the new things on
 * their trails, rides and glows. They're the sizes the painted files will be
 * (docs/painting-list.md): paint() steps aside for any key with a file.
 */

export const W = 1024;

/** Draws a shape at x, and again a strip's width away if it hangs over an end, so the strip tiles. */
export function wrap(x: number, reach: number, draw: (x: number) => void): void {
  draw(x);
  if (x < reach) draw(x + W);
  if (x > W - reach) draw(x - W);
}

/** A scenery strip, `h` px tall, standing on its bottom edge. */
export function strip(scene: Phaser.Scene, key: string, h: number, draw: (c: Ctx, h: number) => void): void {
  paint(scene, key, W, h, (c) => draw(c, h));
}

/** Paints the scenery strips for a level (by its art number), if it's one of the new ones. */
export function paintWorldScenery(scene: Phaser.Scene, art: number): void {
  const fn = SCENERY[art];
  if (fn) fn(scene);
}

/** Paints the new trail things, rides and glows (small, so all of them, once). */
export function paintWorldProps(scene: Phaser.Scene): void {
  paintAgility(scene);
  paintWinterCity(scene);
  paintNightFarm(scene);
  paintShop(scene);
  paintRides(scene);
}

// ---------- Shared shapes ----------

/** Rolling hills along a strip's bottom, as a filled band. */
export function hills(c: Ctx, h: number, base: number, amp: number, waves: number[], color: number | CanvasGradient, seed: number): void {
  const r = seeded(seed);
  const ph = waves.map(() => r() * Math.PI * 2);
  c.beginPath();
  c.moveTo(0, h);
  for (let x = 0; x <= W; x += 8) {
    let y = h - base;
    waves.forEach((f, i) => (y -= Math.sin((x / W) * Math.PI * 2 * f + ph[i]) * amp * (1 / (i + 1))));
    c.lineTo(x, y);
  }
  c.lineTo(W, h);
  c.closePath();
  c.fillStyle = typeof color === 'number' ? css(color) : color;
  c.fill();
}

/** A pine tree, its base at (x, y). */
export function pine(c: Ctx, x: number, y: number, hgt: number, color: number, snow = 0): void {
  const tiers = 4;
  for (let i = 0; i < tiers; i++) {
    const t = i / tiers;
    const w = hgt * 0.42 * (1 - t * 0.6);
    const top = y - hgt * (0.28 + t * 0.24) - hgt * 0.28;
    const bot = y - hgt * 0.12 - t * hgt * 0.24;
    c.beginPath();
    c.moveTo(x, top);
    c.lineTo(x + w / 2, bot);
    c.lineTo(x - w / 2, bot);
    c.closePath();
    c.fillStyle = css(shade(color, -t * 0.1));
    c.fill();
    if (snow) {
      c.beginPath();
      c.moveTo(x, top);
      c.lineTo(x + w * 0.2, top + (bot - top) * 0.35);
      c.lineTo(x - w * 0.2, top + (bot - top) * 0.35);
      c.closePath();
      c.fillStyle = css(0xf2f8ff, snow);
      c.fill();
    }
  }
  c.fillStyle = css(shade(color, -0.4));
  c.fillRect(x - hgt * 0.03, y - hgt * 0.14, hgt * 0.06, hgt * 0.14);
}

/** A round leafy crown (a puff of circles). */
export function crown(c: Ctx, x: number, y: number, rr: number, color: number, seed: number): void {
  const r = seeded(seed);
  for (let i = 0; i < 7; i++) {
    const a = (i / 7) * Math.PI * 2;
    const px = x + Math.cos(a) * rr * 0.55;
    const py = y + Math.sin(a) * rr * 0.4;
    circle(c, px, py, rr * (0.45 + r() * 0.2));
    c.fillStyle = css(shade(color, (r() - 0.5) * 0.18));
    c.fill();
  }
  circle(c, x, y, rr * 0.6);
  c.fillStyle = css(color);
  c.fill();
  circle(c, x - rr * 0.25, y - rr * 0.25, rr * 0.3);
  c.fillStyle = css(shade(color, 0.18), 0.6);
  c.fill();
}

/** A string of little light bulbs hanging between two points. */
function bulbs(c: Ctx, x0: number, y0: number, x1: number, y1: number, sag: number, colors: number[]): void {
  const n = Math.max(3, Math.round((x1 - x0) / 16));
  const at = (t: number): [number, number] => [x0 + (x1 - x0) * t, y0 + (y1 - y0) * t + Math.sin(t * Math.PI) * sag];
  c.beginPath();
  for (let i = 0; i <= 20; i++) {
    const [x, y] = at(i / 20);
    if (i) c.lineTo(x, y);
    else c.moveTo(x, y);
  }
  c.strokeStyle = css(0x2a2a2a, 0.8);
  c.lineWidth = 0.8;
  c.stroke();
  for (let i = 1; i < n; i++) {
    const [x, y] = at(i / n);
    const col = colors[i % colors.length];
    dot(c, x, y + 2.5, 4.5, col, 0.25);
    dot(c, x, y + 2.5, 2.2, col);
  }
}

/** Windows on a building front: a grid, some lit. */
function windows(c: Ctx, x: number, y: number, w: number, h: number, cell: number, lit: number, dark: number, r: () => number, share = 0.5): void {
  for (let wy = y + cell * 0.5; wy < y + h - cell * 0.6; wy += cell) {
    for (let wx = x + cell * 0.4; wx < x + w - cell * 0.6; wx += cell * 0.9) {
      c.fillStyle = css(r() < share ? lit : dark, 0.95);
      c.fillRect(wx, wy, cell * 0.45, cell * 0.55);
    }
  }
}

// ---------- Scenery strips ----------

const SCENERY: Record<number, (scene: Phaser.Scene) => void> = {
  // Dog Show Agility: grandstands with a crowd and pennants; a hedge and the show ring's fence in front
  24: (scene) => {
    strip(scene, 'w24-far', 190, (c, h) => {
      const r = seeded(241);
      hills(c, h, 40, 10, [2, 5], 0x9cc8a0, 3);
      for (let i = 0; i < 3; i++) {
        const x0 = 40 + i * 340;
        const w = 280;
        const top = 70;
        // the stand: rows of seats going up and back
        c.fillStyle = lin(c, 0, top, 0, h - 30, [[0, 0xdfe7ef], [1, 0xa9b6c4]]);
        c.beginPath();
        c.moveTo(x0, h - 30);
        c.lineTo(x0 + 18, top);
        c.lineTo(x0 + w - 18, top);
        c.lineTo(x0 + w, h - 30);
        c.closePath();
        c.fill();
        // the crowd: rows of little heads in bright shirts
        for (let y = top + 8; y < h - 36; y += 9) {
          for (let x = x0 + 22; x < x0 + w - 22; x += 6 + r() * 3) {
            dot(c, x, y + 3, 2.6, [0xd6402b, 0x2f6fd0, 0xf2c14e, 0x3f9a4a, 0xffffff, 0x9a4ad6][Math.floor(r() * 6)], 0.9);
            dot(c, x, y - 0.5, 1.6, [0xf0c8a0, 0x8a5a3a, 0xd8a878][Math.floor(r() * 3)]);
          }
        }
        // a striped roof
        for (let k = 0; k < 10; k++) {
          c.fillStyle = css(k % 2 ? 0xffffff : 0x2f6fd0);
          c.beginPath();
          const a = x0 + 8 + (k * (w - 16)) / 10;
          const b = x0 + 8 + ((k + 1) * (w - 16)) / 10;
          c.moveTo(a, top);
          c.lineTo(b, top);
          c.lineTo(b + 4, top - 22);
          c.lineTo(a + 4, top - 22);
          c.closePath();
          c.fill();
        }
        // pennants
        for (let x = x0 + 14; x < x0 + w; x += 40) {
          line(c, [[x, top - 22], [x, top - 50]], 0x6a6a6a, 1.4);
          c.beginPath();
          c.moveTo(x, top - 50);
          c.lineTo(x + 16, top - 45);
          c.lineTo(x, top - 40);
          c.closePath();
          c.fillStyle = css([0xd6402b, 0xf2c14e, 0x2f6fd0][Math.floor(x / 40) % 3]);
          c.fill();
        }
      }
      hills(c, h, 22, 4, [6, 11], 0x6fae5a, 5);
      grain(c, W, h, 0.03, 0, 242);
    });
    strip(scene, 'w24-mid', 120, (c, h) => {
      const r = seeded(243);
      // a clipped hedge
      for (let x = -20; x < W + 20; x += 26) {
        ellipse(c, x, h - 46, 22, 26 + r() * 4);
        c.fillStyle = css(shade(0x3f7a34, (r() - 0.5) * 0.15));
        c.fill();
      }
      c.fillStyle = css(0x3a7030);
      c.fillRect(0, h - 46, W, 46);
      // the ring's white rail fence
      for (let x = 8; x < W; x += 64) {
        c.fillStyle = css(0xffffff);
        c.fillRect(x, h - 52, 6, 52);
      }
      for (const y of [h - 46, h - 28]) {
        c.fillStyle = lin(c, 0, y, 0, y + 6, [[0, 0xffffff], [1, 0xd8dde4]]);
        c.fillRect(0, y, W, 6);
      }
      // rosette banners on the fence
      for (let x = 100; x < W; x += 256) {
        wrap(x, 30, (px) => {
          for (const [dx, col] of [[-6, 0x2f6fd0], [6, 0xd6402b]] as [number, number][]) {
            c.beginPath();
            c.moveTo(px + dx - 4, h - 38);
            c.lineTo(px + dx + 4, h - 38);
            c.lineTo(px + dx + 2, h - 16);
            c.lineTo(px + dx, h - 20);
            c.lineTo(px + dx - 2, h - 16);
            c.closePath();
            c.fillStyle = css(col);
            c.fill();
          }
          for (let k = 0; k < 12; k++) {
            const a = (k / 12) * Math.PI * 2;
            dot(c, px + Math.cos(a) * 10, h - 46 + Math.sin(a) * 10, 4, k % 2 ? 0x2f6fd0 : 0xf2c14e);
          }
          dot(c, px, h - 46, 6.5, 0xffffff);
          dot(c, px, h - 46, 4, 0xd6402b);
        });
      }
      grain(c, W, h, 0.03, 0, 244);
    });
  },

  // Frozen Pond: snowy hills with pines under the moon; a snowy bank with pines and a cabin
  26: (scene) => {
    strip(scene, 'w26-far', 170, (c, h) => {
      hills(c, h, 70, 26, [2, 3], 0x6878b0, 9);
      for (let x = 10; x < W; x += 22) pine(c, x, h - 64 + Math.sin(x / 90) * 12, 34 + (x % 5) * 4, 0x2c3a68, 0.4);
      hills(c, h, 40, 12, [3, 7], 0x8e9ed0, 10);
      hills(c, h, 18, 5, [5, 9], 0xb8c8ea, 11);
    });
    strip(scene, 'w26-mid', 110, (c, h) => {
      const r = seeded(261);
      hills(c, h, 26, 8, [4, 9], 0xdbe6f6, 13);
      for (let x = 0; x < W; x += 40 + r() * 50) wrap(x, 30, (px) => pine(c, px, h - 18, 60 + r() * 34, 0x24385a, 0.8));
      // a little cabin with a warm window
      wrap(620, 60, (px) => {
        c.fillStyle = css(0x6a4a34);
        c.fillRect(px - 30, h - 58, 60, 40);
        c.beginPath();
        c.moveTo(px - 38, h - 56);
        c.lineTo(px, h - 82);
        c.lineTo(px + 38, h - 56);
        c.closePath();
        c.fillStyle = css(0xf2f8ff);
        c.fill();
        c.fillStyle = css(0xffd27a);
        c.fillRect(px - 18, h - 48, 14, 12);
        dot(c, px - 11, h - 42, 14, 0xffd27a, 0.18);
        c.fillStyle = css(0x3a2a20);
        c.fillRect(px + 6, h - 46, 12, 28);
      });
      hills(c, h, 10, 3, [7, 13], 0xeef4fc, 14);
    });
  },

  // City Rooftops: the skyline at sunset; nearer roofs with water towers, aerials and a rooftop shed
  28: (scene) => {
    strip(scene, 'w28-far', 230, (c, h) => {
      const r = seeded(281);
      for (const [col, minH, maxH, lit] of [[0x7a5a8e, 80, 200, 0.25], [0x5a3e70, 60, 150, 0.4]] as [number, number, number, number][]) {
        for (let x = -10; x < W; ) {
          const w = 34 + r() * 50;
          const bh = minH + r() * (maxH - minH);
          wrap(x, w, (px) => {
            c.fillStyle = css(col);
            c.fillRect(px, h - bh, w, bh);
            if (r() < 0.25) {
              line(c, [[px + w / 2, h - bh], [px + w / 2, h - bh - 18]], col, 2);
              dot(c, px + w / 2, h - bh - 18, 2, 0xff5a4a);
            }
            windows(c, px, h - bh, w, bh, 9, 0xffd27a, shade(col, -0.2), r, lit);
          });
          x += w + 2;
        }
      }
    });
    strip(scene, 'w28-mid', 150, (c, h) => {
      const r = seeded(282);
      for (let x = 0; x < W; ) {
        const w = 120 + r() * 80;
        const bh = 40 + r() * 40;
        const col = [0x8a4a3a, 0x6e5a6a, 0x9a6a4a][Math.floor(r() * 3)];
        const kind = r();
        wrap(x, w, (px) => {
          c.fillStyle = lin(c, 0, h - bh, 0, h, [[0, shade(col, 0.1)], [1, shade(col, -0.25)]]);
          c.fillRect(px, h - bh, w - 6, bh);
          c.fillStyle = css(0xb8b0a4);
          c.fillRect(px - 2, h - bh - 4, w - 2, 5);
          if (kind < 0.4) {
            // a water tower on legs
            const tx = px + w * 0.5;
            const ty = h - bh - 70;
            for (const dx of [-14, 14]) line(c, [[tx + dx, ty + 40], [tx + dx * 1.3, h - bh - 4]], 0x3a2e2a, 2.4);
            line(c, [[tx - 16, ty + 54], [tx + 16, ty + 54]], 0x3a2e2a, 1.6);
            c.fillStyle = roundX(c, tx - 20, tx + 20, 0x8a5a3a, 0.25, -0.35);
            c.fillRect(tx - 20, ty + 6, 40, 36);
            c.beginPath();
            c.moveTo(tx - 22, ty + 8);
            c.lineTo(tx, ty - 10);
            c.lineTo(tx + 22, ty + 8);
            c.closePath();
            c.fillStyle = css(0x5a3a2a);
            c.fill();
            for (const y of [ty + 16, ty + 30]) line(c, [[tx - 20, y], [tx + 20, y]], 0x3a2e2a, 1.2, 0.8);
          } else if (kind < 0.7) {
            // aerials and a satellite dish
            line(c, [[px + 20, h - bh - 4], [px + 20, h - bh - 46]], 0x3a3a3a, 1.6);
            for (const y of [10, 18, 26]) line(c, [[px + 12, h - bh - 46 + y], [px + 28, h - bh - 46 + y]], 0x3a3a3a, 1.2);
            ellipse(c, px + w - 40, h - bh - 14, 10, 12, -0.5);
            c.fillStyle = css(0xd8d8d8);
            c.fill();
          } else {
            // a rooftop shed with a door
            c.fillStyle = css(shade(col, -0.1));
            c.fillRect(px + 16, h - bh - 30, 44, 26);
            c.fillStyle = css(0x3a2a24);
            c.fillRect(px + 30, h - bh - 24, 14, 20);
          }
          windows(c, px, h - bh + 6, w - 6, bh - 6, 14, 0xffd890, shade(col, -0.35), r, 0.45);
        });
        x += w;
      }
      grain(c, W, h, 0.03, 0, 283);
    });
  },

  // Carnival Midway: a lit ferris wheel, a coaster's hills and big top tents; booths with string lights in front
  29: (scene) => {
    strip(scene, 'w29-far', 230, (c, h) => {
      const r = seeded(291);
      // roller coaster track along the back
      c.beginPath();
      for (let x = 0; x <= W; x += 6) {
        const y = h - 90 - Math.max(0, Math.sin((x / W) * Math.PI * 6)) * 70;
        if (x) c.lineTo(x, y);
        else c.moveTo(x, y);
      }
      c.strokeStyle = css(0x7a5a9a);
      c.lineWidth = 3;
      c.stroke();
      for (let x = 0; x < W; x += 22) {
        const y = h - 90 - Math.max(0, Math.sin((x / W) * Math.PI * 6)) * 70;
        line(c, [[x, y], [x, h]], 0x5a4278, 1.4, 0.8);
      }
      // the ferris wheel
      wrap(300, 110, (px) => {
        const cy = h - 120;
        const R = 96;
        line(c, [[px - 50, h], [px, cy], [px + 50, h]], 0x8a7ab0, 4);
        circle(c, px, cy, R);
        c.strokeStyle = css(0x9a8ac8);
        c.lineWidth = 3;
        c.stroke();
        for (let k = 0; k < 16; k++) {
          const a = (k / 16) * Math.PI * 2;
          line(c, [[px, cy], [px + Math.cos(a) * R, cy + Math.sin(a) * R]], 0x9a8ac8, 1.2, 0.8);
          dot(c, px + Math.cos(a) * R, cy + Math.sin(a) * R, 5, [0xffd84a, 0xff6a8a, 0x7ef0ff][k % 3], 0.35);
          dot(c, px + Math.cos(a) * R, cy + Math.sin(a) * R, 2.4, [0xffd84a, 0xff6a8a, 0x7ef0ff][k % 3]);
          if (k % 2 === 0) {
            rrect(c, px + Math.cos(a) * R - 7, cy + Math.sin(a) * R + 3, 14, 11, 3);
            c.fillStyle = css([0xd6402b, 0x2f6fd0, 0xf2c14e, 0x3f9a4a][(k / 2) % 4]);
            c.fill();
          }
        }
        dot(c, px, cy, 7, 0xffd84a);
      });
      // big top tents
      for (const [x, w, a, b] of [[560, 160, 0xd6402b, 0xffffff], [780, 120, 0x2f6fd0, 0xffe26a], [960, 140, 0x3f9a4a, 0xffffff]] as [number, number, number, number][]) {
        wrap(x, w, (px) => {
          const top = h - 110 - r() * 20;
          for (let k = 0; k < 8; k++) {
            c.beginPath();
            c.moveTo(px, top);
            c.lineTo(px - w / 2 + (k * w) / 8, h - 40);
            c.lineTo(px - w / 2 + ((k + 1) * w) / 8, h - 40);
            c.closePath();
            c.fillStyle = css(k % 2 ? a : b);
            c.fill();
          }
          c.fillStyle = css(shade(a, -0.3));
          c.fillRect(px - w / 2, h - 40, w, 40);
          line(c, [[px, top], [px, top - 14]], 0xdddddd, 1.5);
          c.beginPath();
          c.moveTo(px, top - 14);
          c.lineTo(px + 12, top - 10);
          c.lineTo(px, top - 6);
          c.closePath();
          c.fillStyle = css(0xffd84a);
          c.fill();
        });
      }
      c.fillStyle = css(0x2a1a44, 0.35);
      c.fillRect(0, 0, W, h);
    });
    strip(scene, 'w29-mid', 130, (c, h) => {
      const r = seeded(292);
      for (let x = 0; x < W; x += 128) {
        const col = [0xd6402b, 0x2f6fd0, 0x9a4ad6, 0x3f9a4a][(x / 128) % 4];
        wrap(x, 130, (px) => {
          // a booth with a striped awning and prizes
          c.fillStyle = lin(c, 0, h - 70, 0, h, [[0, 0xf2e2c4], [1, 0xb8a284]]);
          c.fillRect(px + 8, h - 70, 108, 70);
          for (let k = 0; k < 9; k++) {
            c.fillStyle = css(k % 2 ? col : 0xffffff);
            c.beginPath();
            c.moveTo(px + 2 + k * 13.3, h - 72);
            c.lineTo(px + 2 + (k + 1) * 13.3, h - 72);
            c.lineTo(px + 2 + (k + 1) * 13.3, h - 58);
            c.arc(px + 2 + (k + 0.5) * 13.3, h - 58, 6.65, 0, Math.PI);
            c.closePath();
            c.fill();
          }
          c.fillStyle = css(0x3a2a44);
          c.fillRect(px + 18, h - 50, 88, 34);
          for (let k = 0; k < 6; k++) {
            const bx = px + 26 + k * 14;
            soft(c, bx, h - 34 - (k % 2) * 6, 6, 7, [0xf29ac8, 0x7ec8f0, 0xf2d24a, 0xa8e07a][Math.floor(r() * 4)]);
          }
          c.fillStyle = css(col);
          c.fillRect(px + 8, h - 14, 108, 14);
          bulbs(c, px, h - 96, px + 128, h - 96, 10, [0xffd84a, 0xff6a8a, 0x7ef0ff, 0xffffff]);
          line(c, [[px, h - 96], [px, h]], 0x3a2a44, 2.4);
        });
      }
    });
  },

  // Rainforest Zip-line: misty layers of canopy; big trunks with platforms and hanging vines
  31: (scene) => {
    strip(scene, 'w31-far', 230, (c, h) => {
      const r = seeded(311);
      for (const [col, y0, rr] of [[0x8ec8b0, 120, 34], [0x6aaa8a, 80, 40], [0x4f8a6a, 40, 44]] as [number, number, number][]) {
        for (let x = 0; x < W + 40; x += rr * 1.3) wrap(x, rr * 1.5, (px) => crown(c, px, h - y0 - r() * 30, rr, col, Math.floor(px)));
        c.fillStyle = css(col);
        c.fillRect(0, h - y0, W, y0);
        c.fillStyle = css(0xe8f6ee, 0.25);
        c.fillRect(0, 0, W, h);
      }
    });
    strip(scene, 'w31-mid', 170, (c, h) => {
      const r = seeded(312);
      for (let x = 60; x < W; x += 250) {
        wrap(x, 90, (px) => {
          // a big buttressed trunk
          c.fillStyle = roundX(c, px - 20, px + 20, 0x6a5a42, 0.25, -0.4);
          c.fillRect(px - 18, 0, 36, h);
          for (const s of [-1, 1]) {
            c.beginPath();
            c.moveTo(px + s * 16, h - 50);
            c.quadraticCurveTo(px + s * 30, h - 10, px + s * 46, h);
            c.lineTo(px + s * 10, h);
            c.closePath();
            c.fillStyle = css(0x5a4a36);
            c.fill();
          }
          // a wooden platform with a rail
          const py = h - 110;
          c.fillStyle = lin(c, 0, py, 0, py + 10, [[0, 0xb08a5a], [1, 0x7a5a3a]]);
          c.fillRect(px - 50, py, 100, 10);
          for (const dx of [-46, -16, 16, 46]) line(c, [[px + dx, py], [px + dx, py - 18]], 0x7a5a3a, 2.4);
          line(c, [[px - 48, py - 16], [px + 48, py - 16]], 0x8a6a42, 2);
          line(c, [[px - 30, py + 10], [px - 46, py + 40]], 0x7a5a3a, 2.4);
          line(c, [[px + 30, py + 10], [px + 46, py + 40]], 0x7a5a3a, 2.4);
          // the zip cable off to the next tree
          line(c, [[px + 18, py - 40], [px + 232, py - 22]], 0x2a2a2a, 1.4, 0.8);
        });
      }
      // leaves and hanging vines
      for (let i = 0; i < 26; i++) {
        const x = r() * W;
        const len = 30 + r() * 70;
        wrap(x, 20, (px) => {
          line(c, [[px, 0], [px + 4, len * 0.5], [px - 2, len]], 0x3a6a2a, 2);
          for (let y = 8; y < len; y += 12) ellipse(c, px + (y % 24 ? 4 : -4), y, 4, 2.2, 0.6);
          c.fillStyle = css(0x4f8a3a);
          c.fill();
        });
      }
      for (let x = 0; x < W; x += 30) wrap(x, 30, (px) => crown(c, px, 8 + r() * 10, 26, 0x3f7a34, Math.floor(px) + 7));
      for (let x = 0; x < W; x += 40) wrap(x, 30, (px) => crown(c, px, h - 6, 20 + r() * 8, 0x4a8a3a, Math.floor(px) + 9));
    });
  },

  // Pumpkin Patch Night: hills with a barn and silo under the moon; corn rows and a fence with lanterns
  32: (scene) => {
    strip(scene, 'w32-far', 170, (c, h) => {
      hills(c, h, 60, 18, [2, 4], 0x3a2e4a, 21);
      wrap(380, 70, (px) => {
        c.fillStyle = css(0x4a2430);
        c.fillRect(px - 40, h - 110, 80, 60);
        c.beginPath();
        c.moveTo(px - 46, h - 108);
        c.lineTo(px, h - 140);
        c.lineTo(px + 46, h - 108);
        c.closePath();
        c.fill();
        c.fillStyle = css(0xffc860);
        c.fillRect(px - 8, h - 96, 16, 14);
        c.fillStyle = css(0x3a2a3a);
        c.fillRect(px + 52, h - 140, 22, 90);
        ellipse(c, px + 63, h - 140, 11, 8);
        c.fill();
      });
      hills(c, h, 34, 8, [3, 6], 0x2c2438, 22);
    });
    strip(scene, 'w32-mid', 120, (c, h) => {
      const r = seeded(321);
      // corn stalks
      for (let x = 0; x < W; x += 9) {
        const top = h - 70 - r() * 22;
        wrap(x, 12, (px) => {
          line(c, [[px, h], [px + 1, top]], 0x5a5a2a, 2);
          for (let y = top + 8; y < h - 14; y += 12) {
            c.beginPath();
            c.moveTo(px, y);
            c.quadraticCurveTo(px + (y % 24 ? 10 : -10), y - 4, px + (y % 24 ? 14 : -14), y + 4);
            c.strokeStyle = css(0x6a6a30);
            c.lineWidth = 1.4;
            c.stroke();
          }
        });
      }
      // a split-rail fence with a lantern now and then
      for (let x = 0; x < W; x += 80) {
        c.fillStyle = css(0x4a3424);
        c.fillRect(x, h - 40, 6, 40);
        if (x % 240 === 0) {
          dot(c, x + 3, h - 46, 16, 0xffa040, 0.2);
          soft(c, x + 3, h - 46, 7, 6, 0xf08a2a);
          dot(c, x, h - 47, 1.4, 0xffe27a);
          dot(c, x + 6, h - 47, 1.4, 0xffe27a);
        }
      }
      for (const y of [h - 34, h - 20]) {
        c.fillStyle = css(0x5a4030);
        c.fillRect(0, y, W, 4);
      }
      c.fillStyle = css(0x101020, 0.3);
      c.fillRect(0, 0, W, h);
    });
  },

  // Print Shop: the shop wall with tall windows, shelves of shirts and a Goodwookie banner; presses and a conveyor in front
  35: (scene) => {
    strip(scene, 'w35-far', 440, (c, h) => {
      const r = seeded(351);
      c.fillStyle = lin(c, 0, 0, 0, h, [[0, 0x7a8a98], [1, 0x5a6a78]]);
      c.fillRect(0, 0, W, h);
      // steel beams
      for (let x = 0; x < W; x += 256) {
        c.fillStyle = lin(c, x, 0, x + 14, 0, [[0, 0x4a5662], [1, 0x34404c]]);
        c.fillRect(x, 0, 14, h);
      }
      c.fillStyle = css(0x3a4652);
      c.fillRect(0, 18, W, 10);
      c.fillRect(0, 200, W, 8);
      // (the windows and shelves sit low on the wall, where they show between the machines)
      c.save();
      c.translate(0, 170);
      for (let x = 32; x < W; x += 256) {
        // a tall window
        c.fillStyle = lin(c, 0, 40, 0, 150, [[0, 0xc8e6f8], [1, 0x8ab6d6]]);
        c.fillRect(x, 40, 90, 110);
        for (const gx of [30, 60]) line(c, [[x + gx, 40], [x + gx, 150]], 0x4a5662, 3);
        line(c, [[x, 95], [x + 90, 95]], 0x4a5662, 3);
        // shelves of folded shirts
        const sx = x + 120;
        for (const sy of [70, 120, 170]) {
          c.fillStyle = css(0x8a6a4a);
          c.fillRect(sx, sy, 100, 5);
          for (let k = 0; k < 6; k++) {
            const col = [0xd6402b, 0x2f6fd0, 0xf2c14e, 0x3f9a4a, 0xffffff, 0x1d2b1f][Math.floor(r() * 6)];
            for (let s = 0; s < 3; s++) {
              rrect(c, sx + 4 + k * 16, sy - 7 - s * 6, 14, 6, 1.5);
              c.fillStyle = css(shade(col, -s * 0.06));
              c.fill();
            }
          }
        }
      }
      c.restore();
      // the banner, up high
      wrap(560, 140, (px) => {
        rrect(c, px - 120, 120, 240, 40, 6);
        fillOut(c, css(0x1d2b1f), 0x0a120c, 2);
        c.fillStyle = css(0xf2c14e);
        c.font = 'bold 22px Arial, sans-serif';
        c.textAlign = 'center';
        c.textBaseline = 'middle';
        c.fillText('GOODWOOKIE PRINT SHOP', px, 141);
      });
      grain(c, W, h, 0.03, 0.02, 352);
    });
    strip(scene, 'w35-mid', 150, (c, h) => {
      const r = seeded(353);
      for (let x = 30; x < W; x += 340) {
        wrap(x, 140, (px) => {
          // a screen-printing carousel: arms with shirts on boards
          c.fillStyle = css(0x3a4450);
          c.fillRect(px + 50, h - 90, 12, 90);
          for (let k = -2; k <= 2; k++) {
            line(c, [[px + 56, h - 90], [px + 56 + k * 34, h - 70]], 0x4a5662, 4);
            const sx = px + 56 + k * 34;
            c.beginPath();
            c.moveTo(sx - 10, h - 70);
            c.lineTo(sx + 10, h - 70);
            c.lineTo(sx + 12, h - 64);
            c.lineTo(sx + 8, h - 62);
            c.lineTo(sx + 8, h - 48);
            c.lineTo(sx - 8, h - 48);
            c.lineTo(sx - 8, h - 62);
            c.lineTo(sx - 12, h - 64);
            c.closePath();
            c.fillStyle = css([0xffffff, 0xd6402b, 0x2f6fd0, 0xf2c14e, 0x3f9a4a][k + 2]);
            c.fill();
            soft(c, sx, h - 58, 3, 3, 0x7a5232);
          }
          // a conveyor dryer
          const dx = px + 150;
          c.fillStyle = lin(c, 0, h - 60, 0, h, [[0, 0x9aa4ae], [1, 0x6a747e]]);
          c.fillRect(dx, h - 60, 150, 44);
          c.fillStyle = css(0xff7a3a, 0.75);
          c.fillRect(dx + 50, h - 54, 50, 18);
          c.fillStyle = css(0x2a2a2a);
          c.fillRect(dx - 20, h - 18, 190, 8);
          for (let k = 0; k < 10; k++) dot(c, dx - 16 + k * 20, h - 10, 4, 0x4a4a4a);
          for (let k = 0; k < 3; k++) {
            rrect(c, dx - 12 + k * 66, h - 26, 22, 8, 2);
            c.fillStyle = css([0xd6402b, 0xffffff, 0x2f6fd0][Math.floor(r() * 3)]);
            c.fill();
          }
        });
      }
      grain(c, W, h, 0.03, 0.02, 354);
    });
  },
};

// ---------- Trail things ----------

/** Dog Show Agility: the course pieces. */
function paintAgility(scene: Phaser.Scene): void {
  const red = 0xd6402b;
  const blue = 0x2f6fd0;
  // a bar jump between two wing stands
  paint(scene, 'agility-bar', 74, 46, (c) => {
    for (const x of [6, 68]) {
      rrect(c, x - 5, 4, 10, 42, 2);
      fillOut(c, roundX(c, x - 5, x + 5, 0xffffff, 0.1, -0.25), 0x6a6a6a, 1);
      for (const y of [12, 26, 40]) line(c, [[x - 5, y], [x + 5, y - 3]], blue, 2);
    }
    rrect(c, 8, 18, 58, 6, 3);
    fillOut(c, css(red), shade(red, -0.5), 1);
    for (let x = 14; x < 64; x += 12) {
      c.fillStyle = css(0xffffff);
      c.fillRect(x, 18, 5, 6);
    }
  });
  // a tyre hoop hanging in its frame (jump through it, or over it)
  paint(scene, 'tyre', 66, 76, (c) => {
    for (const x of [5, 61]) {
      c.fillStyle = roundX(c, x - 4, x + 4, 0xf2c14e, 0.2, -0.3);
      c.fillRect(x - 4, 2, 8, 74);
    }
    c.fillStyle = css(0xf2c14e);
    c.fillRect(1, 2, 64, 6);
    for (const [x0, x1] of [[18, 5], [48, 61]]) line(c, [[x0, 24], [x1, 8]], 0x6a6a6a, 1.2);
    circle(c, 33, 38, 22);
    c.lineWidth = 9;
    c.strokeStyle = css(0x2a2a2a);
    c.stroke();
    for (let k = 0; k < 8; k++) {
      c.beginPath();
      c.arc(33, 38, 22, (k / 8) * Math.PI * 2, ((k + 0.5) / 8) * Math.PI * 2);
      c.strokeStyle = css(k % 2 ? red : blue);
      c.lineWidth = 7;
      c.stroke();
    }
    for (const [x0, x1] of [[18, 5], [48, 61]]) line(c, [[x0, 52], [x1, 70]], 0x6a6a6a, 1.2);
  });
  // weave poles: a row of white poles with colored tops
  paint(scene, 'weave', 96, 42, (c) => {
    c.fillStyle = css(0x9a9a9a);
    c.fillRect(2, 38, 92, 4);
    for (let k = 0; k < 6; k++) {
      const x = 8 + k * 16;
      rrect(c, x - 2.5, 4, 5, 36, 2);
      fillOut(c, roundX(c, x - 2.5, x + 2.5, 0xffffff, 0.1, -0.3), 0x7a7a7a, 0.8);
      for (const y of [8, 18, 28]) {
        c.fillStyle = css(k % 2 ? red : blue);
        c.fillRect(x - 2.5, y, 5, 4);
      }
    }
  });
  // the tunnel's hoop legs
  paint(scene, 'tunnel-hoop', 8, 88, (c) => {
    rrect(c, 1, 0, 6, 88, 3);
    fillOut(c, roundX(c, 1, 7, blue, 0.25, -0.4), shade(blue, -0.55), 1);
    c.fillStyle = css(0x6a6a6a);
    c.fillRect(0, 82, 8, 6);
  });
  // the agility tunnel's hoop top: a fabric tunnel mouth to slide through (held up on hoops)
  paint(scene, 'agility-tunnel', 130, 44, (c) => {
    blob(c, [[2, 40], [6, 8], [30, 2], [100, 2], [124, 8], [128, 40], [100, 30], [30, 30]]);
    fillOut(c, roundY(c, 2, 40, blue, 0.25, -0.4), shade(blue, -0.55), 1.4);
    for (let x = 16; x < 124; x += 16) line(c, [[x, 4], [x + 2, 32]], shade(blue, -0.35), 1.6, 0.7);
    ellipse(c, 65, 30, 52, 6);
    c.fillStyle = css(0x10203a, 0.45);
    c.fill();
  });
}

/** Frozen Pond and City Rooftops. */
function paintWinterCity(scene: Phaser.Scene): void {
  // a hole in the ice: dark water with a jagged rim (jump it)
  paint(scene, 'ice-hole', 150, 28, (c) => {
    const r = seeded(401);
    const pts: [number, number][] = [];
    for (let k = 0; k < 18; k++) {
      const a = (k / 18) * Math.PI * 2;
      pts.push([75 + Math.cos(a) * (68 + r() * 5), 14 + Math.sin(a) * (11 + r() * 2)]);
    }
    c.beginPath();
    pts.forEach(([x, y], i) => (i ? c.lineTo(x, y) : c.moveTo(x, y)));
    c.closePath();
    c.fillStyle = rad(c, 75, 14, 4, 75, 14, 70, [[0, 0x0e2a48], [0.7, 0x1a4a74], [1, 0x6aa8d0]]);
    c.fill();
    c.strokeStyle = css(0xf4fbff, 0.95);
    c.lineWidth = 2.4;
    c.stroke();
    for (const [x, y] of [[40, 12], [100, 16]]) {
      ellipse(c, x, y, 10, 2);
      c.fillStyle = css(0xffffff, 0.3);
      c.fill();
    }
  });
  // a little fish shadow under the ice (it swims by under the trail)
  paint(scene, 'ice-fish', 40, 16, (c) => {
    c.beginPath();
    c.moveTo(28, 8);
    c.lineTo(40, 2);
    c.lineTo(38, 8);
    c.lineTo(40, 14);
    c.closePath();
    c.fillStyle = css(0x2a4a6a, 0.7);
    c.fill();
    ellipse(c, 16, 8, 14, 6);
    c.fill();
  });
  // a brick chimney with a cap
  paint(scene, 'chimney', 48, 72, (c) => {
    c.fillStyle = roundX(c, 6, 42, 0xa2563e, 0.2, -0.35);
    c.fillRect(6, 10, 36, 62);
    for (let row = 0; row < 9; row++) {
      const y = 12 + row * 7;
      c.fillStyle = css(0xe8d8c0, 0.5);
      c.fillRect(6, y, 36, 1);
      for (let x = 6 + (row % 2) * 6; x < 42; x += 12) c.fillRect(x, y, 1, 7);
    }
    c.fillStyle = lin(c, 0, 4, 0, 12, [[0, 0xd4d0c8], [1, 0x8e8a84]]);
    c.fillRect(2, 4, 44, 8);
    c.fillStyle = css(0x2a2a2a);
    c.fillRect(14, 0, 20, 5);
    c.strokeStyle = css(0x4a2a1e, 0.9);
    c.lineWidth = 1.2;
    c.strokeRect(6, 10, 36, 62);
  });
  // an air conditioner box with a fan
  paint(scene, 'ac-unit', 62, 42, (c) => {
    rrect(c, 2, 6, 58, 36, 3);
    fillOut(c, lin(c, 0, 6, 0, 42, [[0, 0xd8dce0], [1, 0x9aa0a8]]), 0x4a5058, 1.4);
    circle(c, 22, 24, 12);
    c.fillStyle = css(0x3a4048);
    c.fill();
    for (let k = 0; k < 4; k++) {
      c.save();
      c.translate(22, 24);
      c.rotate((k / 4) * Math.PI * 2 + 0.4);
      ellipse(c, 5, 0, 6, 2.4);
      c.fillStyle = css(0x9aa0a8);
      c.fill();
      c.restore();
    }
    for (let y = 12; y < 38; y += 4) line(c, [[40, y], [56, y]], 0x6a7078, 1.2);
    c.fillStyle = css(0x6a7078);
    c.fillRect(4, 2, 10, 4);
    c.fillRect(48, 2, 10, 4);
  });
  // the gap between two roofs: a drop to the alley, with the roof edges either side (jump it)
  paint(scene, 'roof-gap', 140, 34, (c) => {
    c.fillStyle = lin(c, 0, 0, 0, 34, [[0, 0x1a1420], [1, 0x0a0810]]);
    c.fillRect(14, 0, 112, 34);
    for (const x of [8, 132]) {
      c.fillStyle = lin(c, 0, 0, 0, 8, [[0, 0xd4d0c8], [1, 0x8e8a84]]);
      c.fillRect(x - 8, 0, 16, 8);
      c.fillStyle = css(0xa2563e);
      c.fillRect(x - 6, 8, 12, 26);
    }
    line(c, [[30, 22], [110, 22]], 0x4a4a54, 1, 0.6);
    dot(c, 70, 26, 2, 0xffd27a, 0.8);
  });
}

/** Pumpkin Patch Night. */
function paintNightFarm(scene: Phaser.Scene): void {
  // a carved jack-o'-lantern, glowing inside
  paint(scene, 'jack-o', 42, 40, (c) => {
    for (const [x, rx] of [[13, 11], [29, 11], [21, 12]] as [number, number][]) {
      ellipse(c, x, 23, rx, 16);
      fillOut(c, roundX(c, x - rx, x + rx, 0xe8781e, 0.25, -0.35), 0x7a3a0a, 1.2);
    }
    limb(c, [[21, 8], [23, 2]], 0x5a7a2a, 3, 0x2e4a12);
    const glow = 0xffd84a;
    for (const x of [14, 28]) {
      c.beginPath();
      c.moveTo(x - 4, 21);
      c.lineTo(x + 4, 21);
      c.lineTo(x, 15);
      c.closePath();
      c.fillStyle = css(glow);
      c.fill();
    }
    c.beginPath();
    c.moveTo(10, 28);
    for (let k = 0; k <= 6; k++) c.lineTo(10 + k * 3.7, k % 2 ? 31 : 35);
    c.lineTo(32, 28);
    c.quadraticCurveTo(21, 31, 10, 28);
    c.closePath();
    c.fillStyle = css(glow);
    c.fill();
  });
  // the glow round a jack-o'-lantern, drawn over the dark
  paint(scene, 'lantern-glow', 120, 120, (c) => {
    c.fillStyle = rad(c, 60, 60, 2, 60, 60, 60, [[0, 0xffc860, 0.55], [0.45, 0xff9a3a, 0.22], [1, 0xff9a3a, 0]]);
    c.fillRect(0, 0, 120, 120);
  });
  // a friendly scarecrow on its post
  paint(scene, 'scarecrow', 56, 82, (c) => {
    line(c, [[28, 30], [28, 82]], 0x6a4a2a, 4);
    line(c, [[4, 36], [52, 36]], 0x6a4a2a, 3);
    blob(c, [[14, 32], [42, 32], [46, 62], [10, 62]]);
    fillOut(c, roundX(c, 10, 46, 0x4a6aa8, 0.2, -0.35), 0x1e2e5a, 1.2);
    for (const x of [16, 28, 40]) line(c, [[x, 32], [x, 62]], 0xc84a3a, 1.4, 0.7);
    for (const [x, d] of [[6, -1], [50, 1]] as [number, number][]) for (let k = 0; k < 3; k++) line(c, [[x, 36], [x + d * 6, 38 + k * 3]], 0xe2c25a, 1.2);
    soft(c, 28, 20, 11, 11, 0xe8d8a8, 0x8a7a4a);
    dot(c, 24, 19, 1.6, 0x2a2a2a);
    dot(c, 32, 19, 1.6, 0x2a2a2a);
    line(c, [[23, 25], [28, 27], [33, 25]], 0x2a2a2a, 1.2);
    blob(c, [[12, 12], [44, 12], [36, 8], [32, 0], [24, 0], [20, 8]]);
    fillOut(c, css(0x8a6a3a), 0x4a3418, 1.2);
    for (let k = 0; k < 5; k++) line(c, [[20 + k * 4, 30], [18 + k * 5, 34]], 0xe2c25a, 1.2);
  });
}

/** Print Shop and Carnival Midway. */
function paintShop(scene: Phaser.Scene): void {
  // the big press's head (slide under it as it stamps), held in its frame
  paint(scene, 'press', 124, 60, (c) => {
    c.fillStyle = lin(c, 0, 0, 0, 40, [[0, 0x6a7480], [1, 0x3e4650]]);
    c.fillRect(8, 0, 108, 40);
    c.fillStyle = css(0xf2c14e);
    for (let x = 10; x < 116; x += 16) {
      c.beginPath();
      c.moveTo(x, 32);
      c.lineTo(x + 8, 32);
      c.lineTo(x + 14, 40);
      c.lineTo(x + 6, 40);
      c.closePath();
      c.fill();
    }
    rrect(c, 14, 40, 96, 18, 3);
    fillOut(c, lin(c, 0, 40, 0, 58, [[0, 0x9aa4ae], [1, 0x5a646e]]), 0x2a323a, 1.4);
    // the paw-print plate it stamps with
    dot(c, 62, 50, 4, 0x1d2b1f);
    for (const [dx, dy] of [[-6, -4], [-2, -6], [2, -6], [6, -4]]) dot(c, 62 + dx, 50 + dy, 1.6, 0x1d2b1f);
    c.fillStyle = css(0xffffff);
    c.font = 'bold 11px Arial, sans-serif';
    c.textAlign = 'center';
    c.fillText('PRESS', 62, 22);
  });
  paint(scene, 'press-leg', 12, 110, (c) => {
    c.fillStyle = roundX(c, 0, 12, 0x5a646e, 0.25, -0.4);
    c.fillRect(1, 0, 10, 110);
    for (let y = 10; y < 110; y += 24) dot(c, 6, y, 1.6, 0x2a323a);
  });
  // a big roll of paper on its side
  paint(scene, 'paper-roll', 52, 46, (c) => {
    c.fillStyle = roundY(c, 4, 46, 0xf4f0e8, 0.15, -0.3);
    c.fillRect(8, 4, 34, 42);
    ellipse(c, 42, 25, 9, 21);
    fillOut(c, css(0xfaf8f2), 0x8a8478, 1.2);
    for (const r of [15, 10, 5]) {
      ellipse(c, 42, 25, r * 0.43, r);
      c.strokeStyle = css(0xb8b0a0, 0.8);
      c.lineWidth = 0.8;
      c.stroke();
    }
    dot(c, 42, 25, 2.4, 0x6a5a4a);
    ellipse(c, 8, 25, 8, 21);
    c.fillStyle = css(0xd8d2c4);
    c.fill();
    line(c, [[8, 4], [42, 4]], 0x8a8478, 1.2);
    line(c, [[8, 46], [42, 46]], 0x8a8478, 1.2);
  });
  // a rolling cart piled with shirts
  paint(scene, 'shirt-cart', 66, 52, (c) => {
    c.fillStyle = css(0x4a5662);
    c.fillRect(4, 30, 58, 6);
    line(c, [[60, 30], [64, 6]], 0x4a5662, 2.4);
    for (const x of [12, 54]) {
      dot(c, x, 46, 6, 0x2a2a2a);
      dot(c, x, 46, 2.4, 0x9a9a9a);
    }
    line(c, [[12, 36], [12, 40]], 0x4a5662, 2);
    line(c, [[54, 36], [54, 40]], 0x4a5662, 2);
    for (let s = 0; s < 4; s++) {
      for (let k = 0; k < 3; k++) {
        rrect(c, 8 + k * 17, 24 - s * 6, 16, 6, 1.5);
        fillOut(c, css([0xd6402b, 0x2f6fd0, 0xf2c14e, 0xffffff, 0x3f9a4a][(s + k * 2) % 5]), 0x3a3a3a, 0.6);
      }
    }
  });
  // a popcorn cart (Carnival Midway)
  paint(scene, 'popcorn', 50, 66, (c) => {
    c.fillStyle = css(0xd6402b);
    c.fillRect(6, 34, 38, 22);
    for (let x = 10; x < 44; x += 8) {
      c.fillStyle = css(0xffffff);
      c.fillRect(x, 34, 4, 22);
    }
    rrect(c, 8, 10, 34, 24, 3);
    fillOut(c, css(0xfff8e0, 0.6), 0x8a6a3a, 1.2);
    for (let k = 0; k < 22; k++) dot(c, 12 + (k * 7) % 28, 30 - Math.floor(k / 4) * 3.5, 2.6, 0xfff4c0);
    c.beginPath();
    c.moveTo(4, 10);
    c.lineTo(25, 0);
    c.lineTo(46, 10);
    c.closePath();
    fillOut(c, css(0xd6402b), 0x7a1d16, 1.2);
    for (const x of [12, 38]) {
      dot(c, x, 60, 5.5, 0x2a2a2a);
      dot(c, x, 60, 2, 0xf2c14e);
    }
  });
  // the shirt a fresh print comes out on (the pet's picture goes on top of it)
  paint(scene, 'print-shirt', 56, 52, (c) => {
    c.beginPath();
    c.moveTo(16, 2);
    c.quadraticCurveTo(28, 10, 40, 2);
    c.lineTo(54, 10);
    c.lineTo(48, 22);
    c.lineTo(42, 18);
    c.lineTo(42, 50);
    c.lineTo(14, 50);
    c.lineTo(14, 18);
    c.lineTo(8, 22);
    c.lineTo(2, 10);
    c.closePath();
    fillOut(c, roundX(c, 2, 54, 0xffffff, 0.05, -0.2), 0x6a6a6a, 1.2);
  });
  // a judge's score card
  paint(scene, 'judge-card', 58, 44, (c) => {
    line(c, [[29, 30], [29, 44]], 0x8a6a42, 3);
    rrect(c, 2, 2, 54, 32, 4);
    fillOut(c, css(0xffffff), 0x2a2a2a, 1.6);
  });
}

/** The new rides: the window washer's lift, a roller coaster car and the zip-line seat. */
function paintRides(scene: Phaser.Scene): void {
  // City Rooftops: a window washer's platform on its cables, with a bucket and squeegee
  paint(scene, 'ride-lift', 200, 70, (c) => {
    for (const x of [14, 186]) line(c, [[x, 0], [x, 44]], 0x2a2a2a, 1.6);
    for (const x of [8, 100, 192]) line(c, [[x, 22], [x, 46]], 0x8a929c, 2.4);
    line(c, [[6, 22], [194, 22]], 0x9aa4ae, 2.4);
    line(c, [[6, 32], [194, 32]], 0x9aa4ae, 1.6);
    rrect(c, 2, 44, 196, 14, 3);
    fillOut(c, lin(c, 0, 44, 0, 58, [[0, 0xe8c547], [1, 0xb89a2a]]), 0x5a4a14, 1.4);
    for (let x = 10; x < 196; x += 16) line(c, [[x, 46], [x + 8, 56]], 0x3a3a3a, 1.4, 0.5);
    rrect(c, 150, 30, 18, 14, 2);
    fillOut(c, css(0x2f6fd0), 0x1a3a6a, 1);
    line(c, [[30, 44], [36, 26]], 0x6a6a6a, 2);
    line(c, [[28, 26], [44, 26]], 0x2a2a2a, 3);
    rrect(c, 60, 58, 80, 10, 2);
    fillOut(c, css(0x5a646e), 0x2a323a, 1);
  });
  // Carnival Midway: a roller coaster car with a seat to stand on
  paint(scene, 'ride-coaster', 230, 90, (c) => {
    c.fillStyle = css(0x3a3a44);
    c.fillRect(0, 80, 230, 6);
    for (const x of [30, 120, 200]) {
      dot(c, x, 76, 9, 0x2a2a2a);
      dot(c, x, 76, 4, 0xb8b8c0);
    }
    blob(c, [[8, 36], [160, 36], [196, 30], [224, 14], [226, 44], [214, 70], [12, 70]]);
    fillOut(c, roundY(c, 14, 70, 0xd6402b, 0.25, -0.4), 0x6a1a12, 1.6);
    for (let x = 16; x < 200; x += 18) dot(c, x, 54, 3, 0xffd84a);
    c.fillStyle = css(0xffd84a);
    c.fillRect(8, 36, 152, 5);
    rrect(c, 20, 22, 120, 16, 4);
    fillOut(c, css(0x2f6fd0), 0x1a3a6a, 1.2);
    // a big smiley on the front
    soft(c, 206, 40, 12, 12, 0xffd84a, 0x8a6a14);
    dot(c, 202, 37, 1.6, 0x2a2a2a);
    dot(c, 210, 37, 1.6, 0x2a2a2a);
    line(c, [[201, 43], [206, 46], [211, 43]], 0x2a2a2a, 1.2);
  });
  // Rainforest Zip-line: a trolley on the cable, straps down to a little seat platform
  paint(scene, 'ride-zip', 150, 110, (c) => {
    line(c, [[0, 6], [150, 6]], 0x2a2a2a, 2);
    rrect(c, 58, 0, 34, 14, 4);
    fillOut(c, lin(c, 0, 0, 0, 14, [[0, 0xc8ccd2], [1, 0x7a8088]]), 0x3a4048, 1.2);
    for (const x of [66, 84]) dot(c, x, 6, 3.2, 0x3a4048);
    line(c, [[75, 14], [34, 80]], 0xe8781e, 2.6);
    line(c, [[75, 14], [116, 80]], 0xe8781e, 2.6);
    line(c, [[75, 14], [75, 80]], 0xe8781e, 2);
    rrect(c, 22, 80, 106, 12, 3);
    fillOut(c, lin(c, 0, 80, 0, 92, [[0, 0xb08a5a], [1, 0x7a5a3a]]), 0x4a3220, 1.4);
    for (let x = 30; x < 124; x += 14) line(c, [[x, 82], [x, 90]], 0x5a4028, 1, 0.6);
    line(c, [[40, 92], [44, 102]], 0x4a3220, 1.6);
    line(c, [[110, 92], [106, 102]], 0x4a3220, 1.6);
  });
}
