import Phaser from 'phaser';
import type { Theme } from '../levels';
import { blade, circle, css, ellipse, fillOut, line, lin, paint, rrect, seeded, shade, mix } from './paint';

/**
 * Art for the runs into the screen with depth (1 December): the ground and the
 * trail are tiles laid out in perspective, so they slide toward the camera and
 * shrink toward the horizon the way the scenery does.
 *
 * Every key here is a stand-in painted in code. A painted file with the same
 * key in public/art/horizon/ (listed in artFiles.ts, HORIZON_ART) replaces it;
 * see docs/horizon-3d.md for the painting list and sizes.
 *
 *   hz-ground-<look>   512x512, tiles both ways: the land beside the trail, seen from straight above
 *   hz-road-<look>     512x512, tiles top to bottom: the trail, edge to edge, seen from straight above
 *   hz-ramp            the springboard (a plank up a hay bale) that launches a big jump
 *   hz-near-<look>     a big thing right beside the trail that whips past the camera (until it's
 *                      painted, the level's own tree, sunflower or cactus is shown bigger)
 *
 * <look> is the level's horizon scenery: meadow, sunflowers or canyon.
 */

export type HorizonLook = 'meadow' | 'sunflowers' | 'canyon';

/** Tiles are this many texels square. */
export const TILE = 512;

/** Repeats a shape across the tile's edges so the tile wraps without a seam. */
function wrapped(x: number, y: number, reach: number, draw: (x: number, y: number) => void): void {
  for (const dx of [0, -TILE, TILE]) {
    for (const dy of [0, -TILE, TILE]) {
      const px = x + dx;
      const py = y + dy;
      if (px < -reach || px > TILE + reach || py < -reach || py > TILE + reach) continue;
      draw(px, py);
    }
  }
}

function tile(scene: Phaser.Scene, key: string, draw: (c: CanvasRenderingContext2D) => void): string {
  if (scene.textures.exists(key)) return key;
  const tex = scene.textures.createCanvas(key, TILE, TILE);
  if (!tex) return key;
  draw(tex.getContext());
  tex.refresh();
  return key;
}

/** Soft blotches of a color, for a painted, uneven ground. */
function blotches(c: CanvasRenderingContext2D, r: () => number, n: number, color: number, alpha: number, size: [number, number], squash = 0.55): void {
  for (let i = 0; i < n; i++) {
    const rx = size[0] + r() * (size[1] - size[0]);
    const a = alpha * (0.5 + r() * 0.5);
    wrapped(r() * TILE, r() * TILE, rx, (x, y) => {
      const g = c.createRadialGradient(x, y, 0, x, y, rx);
      g.addColorStop(0, css(color, a));
      g.addColorStop(1, css(color, 0));
      c.fillStyle = g;
      ellipse(c, x, y, rx, rx * squash);
      c.fill();
    });
  }
}

function tufts(c: CanvasRenderingContext2D, r: () => number, n: number, colors: number[], h: [number, number], x0 = 0, x1 = TILE): void {
  for (let i = 0; i < n; i++) {
    const x = x0 + r() * (x1 - x0);
    const col = colors[Math.floor(r() * colors.length)];
    const hh = h[0] + r() * (h[1] - h[0]);
    wrapped(x, r() * TILE, 20, (px, py) => {
      for (let k = 0; k < 5; k++) blade(c, px + (k - 2) * 2.2, py, hh * (0.7 + r() * 0.4), (k - 2) * 1.6 + (r() - 0.5) * 2, col, 1.6, 0.9);
    });
  }
}

function pebbles(c: CanvasRenderingContext2D, r: () => number, n: number, base: number, x0 = 0, x1 = TILE): void {
  for (let i = 0; i < n; i++) {
    const x = x0 + r() * (x1 - x0);
    const rr = 2 + r() * 5;
    const col = shade(base, (r() - 0.5) * 0.3);
    wrapped(x, r() * TILE, 8, (px, py) => {
      ellipse(c, px + 1, py + 1.5, rr, rr * 0.7);
      c.fillStyle = css(0x000000, 0.18);
      c.fill();
      ellipse(c, px, py, rr, rr * 0.7);
      c.fillStyle = css(col);
      c.fill();
      ellipse(c, px - rr * 0.3, py - rr * 0.25, rr * 0.4, rr * 0.25);
      c.fillStyle = css(0xffffff, 0.35);
      c.fill();
    });
  }
}

/** The land beside the trail. */
export function groundTile(scene: Phaser.Scene, look: HorizonLook, t: Theme): string {
  return tile(scene, `hz-ground-${look}`, (c) => {
    const r = seeded(look === 'canyon' ? 31 : look === 'sunflowers' ? 23 : 17);
    c.fillStyle = css(t.grass);
    c.fillRect(0, 0, TILE, TILE);
    blotches(c, r, 40, t.grassDark, 0.5, [40, 110]);
    blotches(c, r, 30, shade(t.grass, 0.12), 0.5, [30, 90]);
    if (look === 'canyon') {
      // sand with ripples, pebbles and a few cracks
      for (let i = 0; i < 26; i++) {
        const y = r() * TILE;
        const x = r() * TILE;
        const w = 40 + r() * 90;
        wrapped(x, y, w, (px, py) => line(c, [[px, py], [px + w * 0.5, py - 3], [px + w, py]], shade(t.grassDark, -0.05), 2, 0.35));
      }
      pebbles(c, r, 70, 0xb0866a);
      for (let i = 0; i < 6; i++) {
        const x = r() * TILE;
        const y = r() * TILE;
        wrapped(x, y, 40, (px, py) => line(c, [[px, py], [px + 12, py + 9], [px + 18, py + 24], [px + 30, py + 28]], shade(t.grassDark, -0.3), 1.4, 0.5));
      }
      tufts(c, r, 14, [0xa8a05a, 0x8a8a48], [8, 14]);
    } else {
      tufts(c, r, 110, [t.grassDark, shade(t.grass, -0.15), shade(t.grass, 0.15)], [8, 16]);
      // little flowers (yellow ones in the sunflower fields)
      const flowers = look === 'sunflowers' ? [0xffd84a, 0xf6c42a, 0xffffff] : [0xffffff, 0xf6e27a, 0xf4a6c6, 0xb8a6f0];
      for (let i = 0; i < 46; i++) {
        const col = flowers[i % flowers.length];
        wrapped(r() * TILE, r() * TILE, 6, (px, py) => {
          circle(c, px, py, 2.6);
          c.fillStyle = css(col);
          c.fill();
          circle(c, px, py, 1);
          c.fillStyle = css(0xe0a020);
          c.fill();
        });
      }
    }
  });
}

/**
 * The trail, edge to edge across the tile: grass edges, worn wheel ruts and
 * faint lines between the three lanes. The lanes' edges sit at fixed places
 * across the tile (ROAD_EDGE, ROAD_LANES) to line up with the game's lanes.
 */
export const ROAD_HALF = 1.95; // the tile's half width, in lanes
const EDGE_U = 0.5 - 1.75 / (2 * ROAD_HALF); // where the trail's edge is, across the tile (0 to 1)
const LANE_U = 0.5 / (2 * ROAD_HALF); // between lanes, from the middle

export function roadTile(scene: Phaser.Scene, look: HorizonLook, t: Theme): string {
  return tile(scene, `hz-road-${look}`, (c) => {
    const r = seeded(look === 'canyon' ? 7 : 5);
    const e = EDGE_U * TILE;
    c.fillStyle = css(t.dirt);
    c.fillRect(0, 0, TILE, TILE);
    blotches(c, r, 34, t.dirtDark, 0.45, [30, 80], 1.4);
    blotches(c, r, 26, shade(t.dirt, 0.15), 0.5, [25, 70], 1.6);
    // worn tracks down the middle of each lane (lighter, packed) and ruts between
    for (const lane of [-1, 0, 1]) {
      const u = 0.5 + lane * LANE_U * 2;
      const x = u * TILE;
      c.fillStyle = lin(c, x - 34, 0, x + 34, 0, [[0, t.dirt, 0], [0.5, shade(t.dirt, 0.1), 0.55], [1, t.dirt, 0]]);
      c.fillRect(x - 34, 0, 68, TILE);
    }
    pebbles(c, r, 60, mix(t.dirtDark, 0x9a8a7a, 0.5), e + 6, TILE - e - 6);
    // lines between the lanes: a dash of lighter, scuffed dirt (two per tile)
    for (const s of [-1, 1]) {
      const x = (0.5 + s * LANE_U) * TILE;
      for (const y0 of [40, 296]) {
        rrect(c, x - 4, y0, 8, 150, 4);
        c.fillStyle = css(shade(t.dirt, 0.28), 0.75);
        c.fill();
      }
    }
    // the trail's edges: a dark lip, then grass (canyon: red rocks) creeping in
    for (const side of [0, 1]) {
      const x = side ? TILE - e : e;
      const out = side ? 1 : -1;
      c.fillStyle = lin(c, x - out * 10, 0, x + out * 2, 0, [[0, t.dirtDark, 0], [0.8, t.dirtDark, 0.9], [1, shade(t.dirtDark, -0.2), 1]]);
      c.fillRect(Math.min(x - out * 10, x + out * 2), 0, 12, TILE);
      // (beyond the edge the tile is clear, so the land shows through)
      c.clearRect(side ? x + 2 : 0, 0, e - 2, TILE);
      if (look === 'canyon') {
        // a row of rounded edge stones
        for (let y = 0; y < TILE; y += 32) {
          const rr = 9 + r() * 4;
          ellipse(c, x + out * 3, y + 16, rr * 0.8, rr);
          fillOut(c, css(shade(0xb4583a, (r() - 0.4) * 0.25)), 0x5a2a18, 1.6, 0.6);
        }
      } else {
        tufts(c, r, 30, [t.grassDark, shade(t.grass, -0.15)], [10, 18], side ? x - 8 : x - 10, side ? x + 10 : x + 8);
      }
    }
  });
}

/** The springboard: a plank up onto a hay bale, with arrows. Seen from behind, as the pet runs at it. */
export function paintRamp(scene: Phaser.Scene): void {
  paint(scene, 'hz-ramp', 150, 96, (c) => {
    // the hay bale behind
    rrect(c, 16, 6, 118, 46, 10);
    fillOut(c, lin(c, 0, 6, 0, 52, [[0, 0xf6d878], [1, 0xc49a3c]]), 0x6a4a1a, 2);
    for (let i = 0; i < 12; i++) line(c, [[24 + i * 9, 12], [22 + i * 9, 46]], 0xb08a34, 1.2, 0.6);
    // the plank, wide near the camera and narrow at the top
    c.beginPath();
    c.moveTo(14, 96);
    c.lineTo(136, 96);
    c.lineTo(118, 18);
    c.lineTo(32, 18);
    c.closePath();
    fillOut(c, lin(c, 0, 18, 0, 96, [[0, 0xc88e54], [1, 0x9a6232]]), 0x4a2a12, 2.2);
    for (const x of [-30, 0, 30]) line(c, [[75 + x * 1.35, 95], [75 + x * 0.9, 20]], 0x6a4020, 1.6, 0.7);
    // big friendly arrows
    for (let k = 0; k < 3; k++) {
      const y = 82 - k * 22;
      const w = 34 - k * 6;
      c.beginPath();
      c.moveTo(75 - w, y + 6);
      c.lineTo(75, y - 8);
      c.lineTo(75 + w, y + 6);
      c.lineTo(75 + w * 0.62, y + 9);
      c.lineTo(75, y - 1);
      c.lineTo(75 - w * 0.62, y + 9);
      c.closePath();
      fillOut(c, css(k === 0 ? 0xffe14a : 0xffd02a), 0x7a4a0a, 1.4);
    }
  });
}
