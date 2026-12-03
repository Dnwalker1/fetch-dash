import Phaser from 'phaser';
import type { Theme } from '../levels';
import { blade, circle, css, ellipse, fillOut, leaf, line, lin, paint, rrect, seeded, shade, mix } from './paint';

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

export type HorizonLook = 'meadow' | 'sunflowers' | 'canyon' | 'street' | 'woods' | 'burrow' | 'snow' | 'mine' | 'comet';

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
  if (look === 'street') return streetGround(scene, t);
  if (look === 'woods') return zoneTiles(scene, 'forest', 'meadow', t).ground;
  if (look === 'burrow') return burrowGround(scene, t);
  if (look === 'snow' || look === 'mine' || look === 'comet') return worldGround(scene, look, t);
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
  if (look === 'street') return streetRoad(scene, t);
  if (look === 'burrow') return burrowRoad(scene, t);
  if (look === 'snow' || look === 'mine' || look === 'comet') return worldRoad(scene, look, t);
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

// ---------- Zones partway along a run (1 December) ----------

/**
 * A stretch of a run into the screen with its own look: into the woods (Open
 * Meadow), or up onto a raised boardwalk over a marsh with gaps to jump
 * (Sunflower Road). See LevelDef.horizon.zones.
 *
 *   hz-ground-forest  512x512, tiles both ways: mossy forest floor with fallen leaves
 *   hz-ground-marsh   512x512, tiles both ways: marsh water with lily pads and reeds, under the boardwalk
 *   hz-road-boards    512x512, tiles top to bottom: the boardwalk's planks, edge to edge
 *   hz-gap            150x34: a gap in the planks (jump it), seen from behind
 *   hz-pond           300x70: a duck pond beside the trail, seen from behind
 *   hz-duck           40x34 and hz-duckling 22x18: a mother duck and her ducklings, side view facing right
 */
export type HorizonZone = 'forest' | 'boardwalk';

/** The land and trail tiles for a zone (the trail stays the level's own in the woods). */
export function zoneTiles(scene: Phaser.Scene, zone: HorizonZone, look: HorizonLook, t: Theme): { ground: string; road: string } {
  if (zone === 'forest') {
    const ground = tile(scene, 'hz-ground-forest', (c) => {
      const r = seeded(41);
      c.fillStyle = css(shade(t.grassDark, -0.25));
      c.fillRect(0, 0, TILE, TILE);
      blotches(c, r, 40, shade(t.grassDark, -0.45), 0.55, [40, 110]);
      blotches(c, r, 26, 0x6a4a2a, 0.35, [30, 80]);
      tufts(c, r, 70, [shade(t.grassDark, -0.1), shade(t.grassDark, -0.35)], [8, 14]);
      // fallen leaves and twigs
      const leaves = [0xc8742a, 0xa8521e, 0xd8a03a, 0x7a5a2a];
      for (let i = 0; i < 90; i++) {
        const col = leaves[i % leaves.length];
        const a = r() * Math.PI * 2;
        wrapped(r() * TILE, r() * TILE, 8, (px, py) => leaf(c, px, py, 7, 3, a, col));
      }
      for (let i = 0; i < 12; i++) {
        const x = r() * TILE;
        const y = r() * TILE;
        wrapped(x, y, 30, (px, py) => line(c, [[px, py], [px + 14, py + 4], [px + 26, py + 2]], 0x4a3420, 2, 0.7));
      }
    });
    return { ground, road: roadTile(scene, look, t) };
  }
  const ground = tile(scene, 'hz-ground-marsh', (c) => {
    const r = seeded(53);
    c.fillStyle = css(0x4a8a8e);
    c.fillRect(0, 0, TILE, TILE);
    blotches(c, r, 30, 0x2f6a72, 0.5, [50, 120]);
    blotches(c, r, 24, 0x7ab8b4, 0.35, [30, 80], 0.3);
    // lily pads
    for (let i = 0; i < 22; i++) {
      const rr = 8 + r() * 8;
      const a = r() * Math.PI * 2;
      wrapped(r() * TILE, r() * TILE, rr, (px, py) => {
        c.beginPath();
        c.ellipse(px, py, rr, rr * 0.6, 0, a, a + Math.PI * 1.8);
        c.lineTo(px, py);
        c.closePath();
        c.fillStyle = css(0x5a9a3a);
        c.fill();
      });
    }
    tufts(c, r, 40, [0x6a8a3a, 0x8aa04a, 0x4a6a2a], [12, 22]);
  });
  const road = tile(scene, 'hz-road-boards', (c) => {
    const r = seeded(61);
    const e = EDGE_U * TILE;
    // planks across the trail, each a little different
    for (let y = 0; y < TILE; y += 32) {
      c.fillStyle = css(shade(0xb07a48, (r() - 0.5) * 0.18));
      c.fillRect(e, y, TILE - e * 2, 30);
      c.fillStyle = css(0x5a3a22, 0.8);
      c.fillRect(e, y + 30, TILE - e * 2, 2);
      // grain and nails
      line(c, [[e + 20 + r() * 60, y + 10 + r() * 10], [e + 140 + r() * 80, y + 12 + r() * 8]], 0x8a5a32, 1, 0.5);
      for (const u of [0.25, 0.5, 0.75]) {
        circle(c, (u + (u - 0.5) * 0.15) * TILE, y + 15, 1.6);
        c.fillStyle = css(0x3a2a1a, 0.7);
        c.fill();
      }
    }
    // the edge beams
    for (const side of [0, 1]) {
      const x = side ? TILE - e - 12 : e;
      c.fillStyle = css(0x6a4428);
      c.fillRect(x, 0, 12, TILE);
      c.fillStyle = css(0x3a2414, 0.7);
      c.fillRect(side ? x : x + 10, 0, 2, TILE);
    }
  });
  return { ground, road };
}

/** The pictures the zones and the duck crossings use. */
export function paintZoneArt(scene: Phaser.Scene): void {
  paint(scene, 'hz-gap', 150, 34, (c) => {
    // a dark gap with broken plank ends, and the marsh water far below
    rrect(c, 6, 6, 138, 24, 4);
    c.fillStyle = lin(c, 0, 6, 0, 30, [[0, 0x1a2a2c], [1, 0x2f5a5e]]);
    c.fill();
    line(c, [[20, 20], [60, 22], [100, 19], [130, 21]], 0x7ab8b4, 1.4, 0.5);
    for (const [x, w] of [[2, 18], [40, 14], [88, 16], [128, 20]] as [number, number][]) {
      rrect(c, x, 0, w, 8, 2);
      fillOut(c, css(0xa06a3a), 0x4a2a14, 1);
      rrect(c, x + 2, 28, w - 2, 6, 2);
      fillOut(c, css(0xa06a3a), 0x4a2a14, 1);
    }
  });
  paint(scene, 'hz-pond', 300, 70, (c) => {
    ellipse(c, 150, 40, 146, 28);
    fillOut(c, css(0x5a7a3a), 0x3a5a2a, 2);
    ellipse(c, 150, 40, 136, 23);
    c.fillStyle = lin(c, 0, 18, 0, 64, [[0, 0x8ac8d8], [1, 0x3a8aa0]]);
    c.fill();
    ellipse(c, 120, 34, 50, 6);
    c.fillStyle = css(0xffffff, 0.3);
    c.fill();
    // reeds at the back
    for (let i = 0; i < 18; i++) blade(c, 24 + i * 15, 26, 22 + (i % 3) * 8, (i % 2 ? 1 : -1) * 2, i % 2 ? 0x6a8a3a : 0x4a6a2a, 2.2);
  });
  paint(scene, 'hz-duck', 40, 34, (c) => {
    // body, tail up, head with an orange bill
    ellipse(c, 18, 22, 15, 9);
    fillOut(c, css(0xf4f0e6), 0x8a8478, 1.2);
    c.beginPath();
    c.moveTo(4, 20);
    c.lineTo(0, 13);
    c.lineTo(9, 17);
    c.closePath();
    c.fillStyle = css(0xf4f0e6);
    c.fill();
    circle(c, 30, 11, 7);
    fillOut(c, css(0x3a7a4a), 0x1a3a22, 1);
    c.beginPath();
    c.moveTo(35, 11);
    c.lineTo(40, 13);
    c.lineTo(35, 15);
    c.closePath();
    c.fillStyle = css(0xf2a12e);
    c.fill();
    circle(c, 31, 9, 1.3);
    c.fillStyle = css(0x111111);
    c.fill();
    line(c, [[14, 30], [14, 34]], 0xf2a12e, 2);
    line(c, [[22, 30], [22, 34]], 0xf2a12e, 2);
  });
  paint(scene, 'hz-duckling', 22, 18, (c) => {
    ellipse(c, 10, 11, 8, 5);
    fillOut(c, css(0xffe066), 0xc8a030, 1);
    circle(c, 16, 6, 4.2);
    fillOut(c, css(0xffe066), 0xc8a030, 1);
    c.beginPath();
    c.moveTo(19.5, 6);
    c.lineTo(22, 7);
    c.lineTo(19.5, 8);
    c.closePath();
    c.fillStyle = css(0xf2a12e);
    c.fill();
    circle(c, 17, 5, 0.9);
    c.fillStyle = css(0x111111);
    c.fill();
    line(c, [[8, 15], [8, 18]], 0xf2a12e, 1.4);
    line(c, [[12, 15], [12, 18]], 0xf2a12e, 1.4);
  });
}

// ---------- Main Street's run down the sidewalk (1 December) ----------

/**
 * Main Street's run into the screen: the pet runs down the middle of a wide
 * sidewalk, with the street on either side, past lamp posts and shop fronts.
 *
 *   hz-ground-street  512x512, tiles both ways: the street's asphalt from above, lane paint, a manhole now and then
 *   hz-road-street    512x512, tiles top to bottom: sidewalk slabs, curbs at the trail's edges
 *   hz-lamp           40x150: a street lamp, lit for dusk
 *   hz-shop           170x150: a shop front with a lit window and a striped awning
 *   cone, mailbox     traffic cone 34x44, blue mailbox 38x52 (things on the sidewalk to jump)
 */
function streetGround(scene: Phaser.Scene, t: Theme): string {
  return tile(scene, 'hz-ground-street', (c) => {
    const r = seeded(71);
    c.fillStyle = css(t.dirt);
    c.fillRect(0, 0, TILE, TILE);
    blotches(c, r, 40, shade(t.dirt, -0.2), 0.5, [30, 90]);
    blotches(c, r, 30, shade(t.dirt, 0.12), 0.4, [20, 70]);
    // lane paint (two dashes per tile) and a crack or two
    for (const x of [128, 384]) {
      for (const y0 of [30, 286]) {
        rrect(c, x - 5, y0, 10, 140, 3);
        c.fillStyle = css(t.dirtDark, 0.85);
        c.fill();
      }
    }
    for (let i = 0; i < 8; i++) {
      const x = r() * TILE;
      const y = r() * TILE;
      wrapped(x, y, 40, (px, py) => line(c, [[px, py], [px + 10, py + 8], [px + 14, py + 22]], shade(t.dirt, -0.35), 1.2, 0.6));
    }
    wrapped(250, 200, 30, (px, py) => {
      circle(c, px, py, 22);
      fillOut(c, css(shade(t.dirt, -0.25)), shade(t.dirt, -0.5), 2);
      for (let k = -2; k <= 2; k++) line(c, [[px - 16, py + k * 6], [px + 16, py + k * 6]], shade(t.dirt, -0.45), 1.2, 0.7);
    });
  });
}

function streetRoad(scene: Phaser.Scene, t: Theme): string {
  return tile(scene, 'hz-road-street', (c) => {
    const r = seeded(73);
    const e = EDGE_U * TILE;
    c.fillStyle = css(t.grass);
    c.fillRect(e, 0, TILE - e * 2, TILE);
    blotches(c, r, 24, shade(t.grass, -0.12), 0.4, [20, 60], 1.2);
    // slab joints: across every 64 texels, and down between the lanes
    for (let y = 0; y < TILE; y += 64) line(c, [[e, y], [TILE - e, y]], shade(t.grass, -0.3), 2, 0.8);
    for (const s of [-1, 1]) {
      const x = (0.5 + s * LANE_U) * TILE;
      line(c, [[x, 0], [x, TILE]], shade(t.grass, -0.3), 2, 0.8);
    }
    // gum spots and a leaf or two
    for (let i = 0; i < 30; i++) {
      wrapped(e + 10 + r() * (TILE - e * 2 - 20), r() * TILE, 4, (px, py) => {
        circle(c, px, py, 1.6 + r() * 1.4);
        c.fillStyle = css(shade(t.grass, -0.35), 0.6);
        c.fill();
      });
    }
    // the curbs
    for (const side of [0, 1]) {
      const x = side ? TILE - e - 16 : e;
      c.fillStyle = css(t.grassDark);
      c.fillRect(x, 0, 16, TILE);
      c.fillStyle = css(0xffffff, 0.18);
      c.fillRect(side ? x : x + 12, 0, 4, TILE);
    }
  });
}

export function paintStreetArt(scene: Phaser.Scene): void {
  paint(scene, 'hz-lamp', 40, 150, (c) => {
    const pole = 0x2b2b3a;
    rrect(c, 17, 30, 6, 116, 2);
    c.fillStyle = css(pole);
    c.fill();
    rrect(c, 12, 140, 16, 10, 3);
    c.fillStyle = css(pole);
    c.fill();
    // the lamp, glowing
    const g = c.createRadialGradient(20, 18, 2, 20, 18, 20);
    g.addColorStop(0, css(0xffe6a0, 0.7));
    g.addColorStop(1, css(0xffe6a0, 0));
    c.fillStyle = g;
    c.fillRect(0, 0, 40, 40);
    rrect(c, 11, 8, 18, 22, 4);
    fillOut(c, css(0xffd98a), pole, 2.5);
    rrect(c, 9, 4, 22, 5, 2);
    c.fillStyle = css(pole);
    c.fill();
  });
  paint(scene, 'hz-shop', 170, 150, (c) => {
    // brick front, a lit window, a door, a striped awning
    rrect(c, 2, 10, 166, 140, 3);
    fillOut(c, css(0x9a4a3a), 0x5a2a20, 2);
    for (let y = 16; y < 150; y += 8) line(c, [[4, y], [166, y]], 0x7a3a2c, 1, 0.5);
    rrect(c, 2, 2, 166, 12, 2);
    c.fillStyle = css(0x4a3a4a);
    c.fill();
    rrect(c, 14, 70, 96, 62, 3);
    fillOut(c, lin(c, 0, 70, 0, 132, [[0, 0xffe6a3], [1, 0xf2b55e]]), 0x3a2a2a, 2.5);
    rrect(c, 122, 76, 34, 72, 2);
    fillOut(c, css(0x4a3a5a), 0x2a1a2a, 2);
    for (let i = 0; i < 8; i++) {
      c.fillStyle = css(i % 2 ? 0xf4f0e8 : 0x3a8a5a);
      c.beginPath();
      c.moveTo(8 + i * 20, 44);
      c.lineTo(28 + i * 20, 44);
      c.lineTo(31 + i * 20, 62);
      c.lineTo(5 + i * 20, 62);
      c.closePath();
      c.fill();
    }
    rrect(c, 30, 20, 110, 18, 4);
    fillOut(c, css(0xf6e7c1), 0x5a4a3a, 1.5);
  });
  paint(scene, 'cone', 34, 44, (c) => {
    rrect(c, 1, 38, 32, 6, 2);
    fillOut(c, css(0xe25a1e), 0x7a2a0e, 1.2);
    c.beginPath();
    c.moveTo(13, 2);
    c.lineTo(21, 2);
    c.lineTo(29, 39);
    c.lineTo(5, 39);
    c.closePath();
    fillOut(c, lin(c, 5, 0, 29, 0, [[0, 0xff8a3a], [0.5, 0xffa25a], [1, 0xd2501a]]), 0x7a2a0e, 1.2);
    for (const [y, w] of [[14, 8], [26, 12]] as [number, number][]) {
      c.fillStyle = css(0xffffff, 0.9);
      c.fillRect(17 - w, y, w * 2, 5);
    }
  });
  paint(scene, 'mailbox', 38, 52, (c) => {
    rrect(c, 6, 40, 26, 12, 2);
    c.fillStyle = css(0x23324a);
    c.fill();
    c.beginPath();
    c.moveTo(3, 42);
    c.lineTo(3, 16);
    c.quadraticCurveTo(19, 0, 35, 16);
    c.lineTo(35, 42);
    c.closePath();
    fillOut(c, lin(c, 3, 0, 35, 0, [[0, 0x3a6ab0], [0.5, 0x4a7ac0], [1, 0x2a4a8a]]), 0x1a2a4a, 1.4);
    rrect(c, 10, 16, 18, 4, 1.5);
    c.fillStyle = css(0x1a2a4a);
    c.fill();
    rrect(c, 9, 26, 20, 10, 2);
    c.fillStyle = css(0xf4f0e8);
    c.fill();
  });
}

// ---------- Dark runs into the screen: Night Woods and Burrow Run (1 December) ----------

/**
 * A short run into the screen in the dark: everything is dark but a cone of
 * light from the pet's little light, reaching up the trail ahead.
 *
 *   hz-dark            the dark with the light cone cut out of it (painted here, not a file)
 *   hz-ground-burrow   512x512, tiles both ways: a tunnel's soil from above, roots and stones
 *   hz-road-burrow     512x512, tiles top to bottom: the packed dirt down the middle of the tunnel
 */
export function paintDark(scene: Phaser.Scene, w: number, h: number, apexY: number, topY: number): string {
  const key = 'hz-dark';
  if (scene.textures.exists(key)) return key;
  const tex = scene.textures.createCanvas(key, w * 2, h);
  if (!tex) return key;
  const c = tex.getContext();
  c.fillStyle = 'rgba(6, 8, 22, 0.9)';
  c.fillRect(0, 0, w * 2, h);
  c.globalCompositeOperation = 'destination-out';
  const cx = w;
  // the cone, in soft layers (each a little narrower, so its edges fade)
  // (down past the bottom of the screen too, so the trail under the pet is lit)
  for (let k = 0; k < 10; k++) {
    const near = 170 - k * 9;
    const far = 300 - k * 20;
    c.fillStyle = 'rgba(0, 0, 0, 0.13)';
    c.beginPath();
    c.moveTo(cx - near, h + 10);
    c.lineTo(cx - far, topY + k * 6);
    c.lineTo(cx + far, topY + k * 6);
    c.lineTo(cx + near, h + 10);
    c.closePath();
    c.fill();
  }
  // a glow around the pet
  const g = c.createRadialGradient(cx, apexY - 20, 10, cx, apexY - 20, 170);
  g.addColorStop(0, 'rgba(0, 0, 0, 0.95)');
  g.addColorStop(1, 'rgba(0, 0, 0, 0)');
  c.fillStyle = g;
  c.fillRect(cx - 200, apexY - 220, 400, 400);
  c.globalCompositeOperation = 'source-over';
  // a faint warm tint inside the light
  const warm = c.createLinearGradient(0, apexY, 0, topY);
  warm.addColorStop(0, 'rgba(255, 220, 150, 0.10)');
  warm.addColorStop(1, 'rgba(255, 220, 150, 0)');
  c.fillStyle = warm;
  c.beginPath();
  c.moveTo(cx - 170, h);
  c.lineTo(cx - 300, topY);
  c.lineTo(cx + 300, topY);
  c.lineTo(cx + 170, h);
  c.closePath();
  c.fill();
  tex.refresh();
  return key;
}

function burrowGround(scene: Phaser.Scene, t: Theme): string {
  return tile(scene, 'hz-ground-burrow', (c) => {
    const r = seeded(83);
    c.fillStyle = css(0x4a3424);
    c.fillRect(0, 0, TILE, TILE);
    blotches(c, r, 40, 0x2e2016, 0.6, [40, 110]);
    blotches(c, r, 26, 0x6a4a30, 0.4, [30, 80]);
    pebbles(c, r, 60, 0x7a6a5a);
    // roots winding through the soil
    for (let i = 0; i < 10; i++) {
      const x = r() * TILE;
      const y = r() * TILE;
      wrapped(x, y, 60, (px, py) => line(c, [[px, py], [px + 18, py + 10], [px + 30, py + 30], [px + 50, py + 36]], 0x6e4a2a, 3, 0.8));
    }
    void t;
  });
}

function burrowRoad(scene: Phaser.Scene, t: Theme): string {
  return tile(scene, 'hz-road-burrow', (c) => {
    const r = seeded(89);
    const e = EDGE_U * TILE;
    c.fillStyle = css(0x7a5a3a);
    c.fillRect(e, 0, TILE - e * 2, TILE);
    blotches(c, r, 30, 0x5a4028, 0.5, [30, 80], 1.4);
    blotches(c, r, 20, 0x9a7a52, 0.35, [20, 60], 1.6);
    pebbles(c, r, 40, 0x8a7a6a, e + 6, TILE - e - 6);
    for (const side of [0, 1]) {
      const x = side ? TILE - e - 10 : e;
      c.fillStyle = css(0x3a281a, 0.9);
      c.fillRect(x, 0, 10, TILE);
    }
    void t;
  });
}

// ---------- The worlds' runs into the screen (3 December) ----------

/**
 * Ski Slope (snow), Mine Cart Caverns (mine) and Comet Run (comet). Painted
 * in code until OpenAI paints them (docs/painting-list.md):
 *
 *   hz-ground-snow / hz-road-snow    deep snow beside a groomed piste with ski tracks
 *   hz-ground-mine / hz-road-mine    rocky cave floor; three mine-cart tracks on sleepers
 *   hz-ground-comet / hz-road-comet  a comet's icy crust with craters; a smooth ice lane
 *   hz-flag 30x70                    a slalom flag on a pole (red or blue by tint)
 *   mine-beam 180x150                a timber frame over one track (duck under it)
 *   mine-post 40x150                 a timber prop with a lantern, beside the tracks
 *   crystal 60x70                    a cluster of glowing crystals
 *   hz-cart 110x70                   the mine cart from behind (the pet rides in it)
 */
function worldGround(scene: Phaser.Scene, look: 'snow' | 'mine' | 'comet', t: Theme): string {
  return tile(scene, `hz-ground-${look}`, (c) => {
    const r = seeded(look === 'snow' ? 61 : look === 'mine' ? 67 : 71);
    if (look === 'snow') {
      c.fillStyle = css(0xeef5fc);
      c.fillRect(0, 0, TILE, TILE);
      blotches(c, r, 40, 0xc6d8ec, 0.55, [40, 120]);
      blotches(c, r, 30, 0xffffff, 0.7, [30, 90]);
      // drifts: soft curved ridges
      for (let i = 0; i < 18; i++) {
        const x = r() * TILE;
        const y = r() * TILE;
        const w = 50 + r() * 80;
        wrapped(x, y, w, (px, py) => line(c, [[px, py], [px + w * 0.5, py - 6], [px + w, py]], 0xa8c0dc, 2.4, 0.4));
      }
      // sparkles
      for (let i = 0; i < 70; i++) wrapped(r() * TILE, r() * TILE, 4, (px, py) => {
        circle(c, px, py, 1.4);
        c.fillStyle = css(0xffffff, 0.9);
        c.fill();
      });
    } else if (look === 'mine') {
      c.fillStyle = css(0x3a3230);
      c.fillRect(0, 0, TILE, TILE);
      blotches(c, r, 40, 0x241e1c, 0.6, [40, 110]);
      blotches(c, r, 26, 0x5a4c44, 0.4, [30, 80]);
      pebbles(c, r, 90, 0x6a625c);
      // a few chips of crystal in the rock
      const glints = [0x7ad8ff, 0xc08aff, 0x8affc8];
      for (let i = 0; i < 26; i++) {
        const col = glints[i % glints.length];
        wrapped(r() * TILE, r() * TILE, 6, (px, py) => {
          c.beginPath();
          c.moveTo(px, py - 4);
          c.lineTo(px + 2.5, py);
          c.lineTo(px, py + 4);
          c.lineTo(px - 2.5, py);
          c.closePath();
          c.fillStyle = css(col, 0.85);
          c.fill();
        });
      }
    } else {
      c.fillStyle = css(t.grass);
      c.fillRect(0, 0, TILE, TILE);
      blotches(c, r, 40, t.grassDark, 0.55, [40, 110]);
      blotches(c, r, 30, shade(t.grass, 0.2), 0.5, [30, 90]);
      // craters: a dark bowl with a lit rim
      for (let i = 0; i < 9; i++) {
        const rr = 14 + r() * 26;
        wrapped(r() * TILE, r() * TILE, rr + 4, (px, py) => {
          ellipse(c, px, py, rr, rr * 0.6);
          c.fillStyle = css(t.grassDark, 0.7);
          c.fill();
          ellipse(c, px + rr * 0.12, py + rr * 0.06, rr * 0.8, rr * 0.45);
          c.fillStyle = css(shade(t.grassDark, -0.2), 0.6);
          c.fill();
          c.beginPath();
          c.ellipse(px, py, rr, rr * 0.6, 0, Math.PI * 0.1, Math.PI * 0.9);
          c.strokeStyle = css(0xffffff, 0.5);
          c.lineWidth = 2;
          c.stroke();
        });
      }
      for (let i = 0; i < 50; i++) wrapped(r() * TILE, r() * TILE, 4, (px, py) => {
        circle(c, px, py, 1.2);
        c.fillStyle = css(0xffffff, 0.8);
        c.fill();
      });
    }
  });
}

function worldRoad(scene: Phaser.Scene, look: 'snow' | 'mine' | 'comet', t: Theme): string {
  return tile(scene, `hz-road-${look}`, (c) => {
    const r = seeded(look === 'snow' ? 73 : look === 'mine' ? 79 : 97);
    const e = EDGE_U * TILE;
    const lanes = [-1, 0, 1].map((lane) => (0.5 + lane * LANE_U * 2) * TILE);
    if (look === 'snow') {
      // groomed snow: fine corduroy lines, and ski tracks down each lane
      c.fillStyle = css(0xf6faff);
      c.fillRect(e, 0, TILE - e * 2, TILE);
      blotches(c, r, 20, 0xdbe8f6, 0.5, [30, 80], 1.5);
      for (let x = e + 6; x < TILE - e; x += 9) line(c, [[x, 0], [x, TILE]], 0xd8e4f2, 1, 0.6);
      for (const x of lanes) {
        for (const dx of [-9, 9]) line(c, [[x + dx, 0], [x + dx, TILE]], 0xb4c8e0, 2.2, 0.7);
      }
      // the piste's edge: a line of blue paint dots
      for (const side of [0, 1]) {
        const x = side ? TILE - e - 4 : e + 4;
        for (let y = 16; y < TILE; y += 64) {
          circle(c, x, y, 4);
          c.fillStyle = css(0x3a72d8, 0.75);
          c.fill();
        }
      }
    } else if (look === 'mine') {
      // gravel between the rails, sleepers across, two steel rails per track
      c.fillStyle = css(0x4a403a);
      c.fillRect(e, 0, TILE - e * 2, TILE);
      blotches(c, r, 26, 0x2e2622, 0.5, [30, 80], 1.4);
      pebbles(c, r, 70, 0x6a5e56, e + 6, TILE - e - 6);
      const half = LANE_U * TILE * 0.62;
      for (const x of lanes) {
        for (let y = 0; y < TILE; y += 32) {
          rrect(c, x - half - 10, y + 8, (half + 10) * 2, 12, 3);
          fillOut(c, css(shade(0x7a5434, (r() - 0.5) * 0.2)), 0x3a2414, 1.2);
        }
        for (const dx of [-half, half]) {
          c.fillStyle = css(0x2a2626);
          c.fillRect(x + dx - 4, 0, 8, TILE);
          c.fillStyle = css(0xb8c0c8, 0.9);
          c.fillRect(x + dx - 3, 0, 3, TILE);
        }
      }
      for (const side of [0, 1]) {
        const x = side ? TILE - e - 10 : e;
        c.fillStyle = css(0x1e1816, 0.9);
        c.fillRect(x, 0, 10, TILE);
      }
    } else {
      // a smooth sheet of ice with cracks, glowing lane lines
      c.fillStyle = css(t.dirt);
      c.fillRect(e, 0, TILE - e * 2, TILE);
      blotches(c, r, 24, shade(t.dirt, 0.18), 0.6, [30, 90], 1.6);
      blotches(c, r, 18, t.dirtDark, 0.35, [20, 60], 1.4);
      for (let i = 0; i < 10; i++) {
        const x = e + 10 + r() * (TILE - e * 2 - 20);
        const y = r() * TILE;
        wrapped(x, y, 40, (px, py) => line(c, [[px, py], [px + 8, py + 14], [px + 4, py + 30], [px + 14, py + 44]], 0xffffff, 1.2, 0.55));
      }
      for (const sgn of [-1, 1]) {
        const x = (0.5 + sgn * LANE_U) * TILE;
        for (const y0 of [40, 296]) {
          rrect(c, x - 3, y0, 6, 150, 3);
          c.fillStyle = css(0x9af0ff, 0.6);
          c.fill();
        }
      }
      for (const side of [0, 1]) {
        const x = side ? TILE - e - 8 : e;
        c.fillStyle = css(t.dirtDark, 0.85);
        c.fillRect(x, 0, 8, TILE);
      }
    }
    // (beyond the edges the tile is clear, so the land shows through)
    c.clearRect(0, 0, e - 2, TILE);
    c.clearRect(TILE - e + 2, 0, e, TILE);
  });
}

/** The props for the worlds' runs into the screen (see worldGround above). */
export function paintHorizonWorldArt(scene: Phaser.Scene): void {
  // a slalom flag on a pole (tinted red or blue where it's placed)
  paint(scene, 'hz-flag', 30, 70, (c) => {
    line(c, [[8, 70], [8, 4]], 0x4a4a52, 3);
    c.beginPath();
    c.moveTo(9, 6);
    c.lineTo(29, 14);
    c.lineTo(9, 26);
    c.closePath();
    fillOut(c, lin(c, 9, 6, 29, 26, [[0, 0xffffff], [1, 0xdadada]]), 0x6a6a72, 1.2);
    circle(c, 8, 4, 3);
    c.fillStyle = css(0xffffff);
    c.fill();
  });
  // a timber frame over one track: two props and a crossbeam (duck under it)
  paint(scene, 'mine-beam', 180, 150, (c) => {
    const wood = 0x8a5a32;
    for (const x of [10, 150]) {
      rrect(c, x, 20, 20, 130, 3);
      fillOut(c, lin(c, x, 0, x + 20, 0, [[0, shade(wood, 0.2)], [1, shade(wood, -0.25)]]), 0x3a2010, 1.6);
      for (let y = 40; y < 150; y += 26) line(c, [[x + 4, y], [x + 16, y + 3]], shade(wood, -0.35), 1.2, 0.6);
    }
    rrect(c, 2, 4, 176, 26, 4);
    fillOut(c, lin(c, 0, 4, 0, 30, [[0, shade(wood, 0.25)], [1, shade(wood, -0.2)]]), 0x3a2010, 1.8);
    for (const x of [24, 90, 156]) {
      circle(c, x, 17, 3);
      c.fillStyle = css(0x3a3a3a);
      c.fill();
    }
    // the gap under it is about half a pet tall: a shadow and some hanging dust
    ellipse(c, 90, 146, 56, 4);
    c.fillStyle = css(0x000000, 0.3);
    c.fill();
  });
  // a timber prop with a hanging lantern
  paint(scene, 'mine-post', 40, 150, (c) => {
    rrect(c, 12, 8, 16, 142, 3);
    fillOut(c, lin(c, 12, 0, 28, 0, [[0, 0x9a6a3e], [1, 0x6a4424]]), 0x3a2010, 1.4);
    rrect(c, 2, 4, 36, 10, 3);
    fillOut(c, css(0x7a5030), 0x3a2010, 1.2);
    // the lantern
    line(c, [[30, 14], [30, 30]], 0x2a2a2a, 1.4);
    const g = c.createRadialGradient(30, 40, 1, 30, 40, 16);
    g.addColorStop(0, css(0xffe6a0, 0.9));
    g.addColorStop(1, css(0xffb040, 0));
    c.fillStyle = g;
    circle(c, 30, 40, 16);
    c.fill();
    rrect(c, 25, 31, 10, 16, 3);
    fillOut(c, css(0xffd070), 0x3a2a10, 1.2);
  });
  // a cluster of glowing crystals
  paint(scene, 'crystal', 60, 70, (c) => {
    const glow = c.createRadialGradient(30, 50, 2, 30, 50, 34);
    glow.addColorStop(0, css(0x9ae8ff, 0.55));
    glow.addColorStop(1, css(0x9ae8ff, 0));
    c.fillStyle = glow;
    c.fillRect(0, 10, 60, 60);
    const shard = (x: number, w: number, h: number, lean: number, col: number) => {
      c.beginPath();
      c.moveTo(x - w, 70);
      c.lineTo(x - w * 0.8 + lean, 70 - h * 0.8);
      c.lineTo(x + lean, 70 - h);
      c.lineTo(x + w * 0.8 + lean, 70 - h * 0.8);
      c.lineTo(x + w, 70);
      c.closePath();
      fillOut(c, lin(c, x - w, 0, x + w, 0, [[0, shade(col, 0.4)], [0.5, col], [1, shade(col, -0.3)]]), shade(col, -0.55), 1.2);
      line(c, [[x - w * 0.3, 66], [x + lean * 0.9 - w * 0.1, 72 - h * 0.85]], 0xffffff, 1.2, 0.6);
    };
    shard(16, 7, 34, -6, 0x7ad0ff);
    shard(44, 8, 40, 6, 0xb88aff);
    shard(30, 10, 60, 0, 0x8ae6ff);
  });
  // the mine cart from behind, for the pet to ride in
  paint(scene, 'hz-cart', 110, 70, (c) => {
    const steel = 0x6a6e78;
    // wheels peeking out under it
    for (const x of [18, 92]) {
      rrect(c, x - 9, 52, 18, 18, 5);
      fillOut(c, css(0x2a2a30), 0x101014, 1.2);
    }
    // the tub, a little wider at the top
    c.beginPath();
    c.moveTo(4, 8);
    c.lineTo(106, 8);
    c.lineTo(98, 60);
    c.lineTo(12, 60);
    c.closePath();
    fillOut(c, lin(c, 0, 8, 0, 60, [[0, shade(steel, 0.25)], [1, shade(steel, -0.3)]]), 0x22242a, 2);
    // the rim and bands, with rivets
    rrect(c, 2, 4, 106, 9, 3);
    fillOut(c, css(0x8a5a32), 0x3a2010, 1.4);
    for (const y of [26, 46]) line(c, [[8, y], [102, y]], shade(steel, -0.4), 2.4, 0.8);
    for (let x = 14; x < 100; x += 14) for (const y of [26, 46]) {
      circle(c, x, y, 1.8);
      c.fillStyle = css(0xc8ccd4);
      c.fill();
    }
    // a big number on the back
    c.fillStyle = css(0xffd04a);
    c.font = 'bold 16px Arial, sans-serif';
    c.textAlign = 'center';
    c.fillText('7', 55, 42);
  });
}
