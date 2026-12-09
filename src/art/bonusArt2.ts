import Phaser from 'phaser';
import { BONUS, DESIGN_WIDTH, GAME_HEIGHT } from '../config';
import { LAWN_TOP, halfWidthAt } from './bonusArt';
import { dot, soft } from './critters';
import { circle, css, ellipse, fillOut, lin, line, paint, rrect, seeded, shade, type Ctx } from './paint';

/**
 * Stand-in art, painted in code, for the six new bonus games (3 December):
 * Beach Disc Toss and Space Fetch (Backyard Toss on a beach and on the Moon,
 * the same sizes as its yard: see BonusScene), and Treat Rain, Firefly Catch,
 * Snow Dig and Flirt Pole / Feather Wand (side-on, in MiniScene). Listed in
 * docs/painting-list.md; paint() steps aside for any key with a file.
 */

const CX = DESIGN_WIDTH / 2;
const LAWN_H = 540 - LAWN_TOP;
const HEDGE_W = 300;
/** The side-on bonus games' backdrop is this wide (covers the widest screen), and the ground starts here. */
export const MINI_W = 1280;
export const MINI_GROUND = 462;

/** The yard's lawn shape (the trapezoid) in a lawn picture's own coordinates. */
function lawnShape(c: Ctx): void {
  const top = BONUS.fenceY - LAWN_TOP;
  const edge = (y: number) => halfWidthAt(y + LAWN_TOP);
  c.beginPath();
  c.moveTo(CX - edge(top), top);
  c.lineTo(CX + edge(top), top);
  c.lineTo(CX + edge(LAWN_H), LAWN_H);
  c.lineTo(CX - edge(LAWN_H), LAWN_H);
  c.closePath();
}

/** The side ground beyond the lawn's left edge, in a border picture's own coordinates. */
function borderShape(c: Ctx): void {
  const top = BONUS.fenceY - LAWN_TOP;
  const edgeX = (y: number) => CX - halfWidthAt(y + LAWN_TOP);
  c.beginPath();
  c.moveTo(0, top);
  c.lineTo(edgeX(top), top);
  c.lineTo(edgeX(LAWN_H), LAWN_H);
  c.lineTo(0, LAWN_H);
  c.closePath();
}

function stars(c: Ctx, w: number, h: number, n: number, seed: number): void {
  const r = seeded(seed);
  for (let i = 0; i < n; i++) dot(c, r() * w, r() * h, 0.6 + r() * 1.3, 0xffffff, 0.4 + r() * 0.6);
}

/** Beach Disc Toss's and Space Fetch's yards: sky, ground and side borders (the same sizes as Backyard Toss's). */
export function paintTossVariants(scene: Phaser.Scene): void {
  // ---- the beach: the sea along the back, sand, dunes with grass down the sides ----
  paint(scene, 'beach-sky', DESIGN_WIDTH, 140, (c) => {
    c.fillStyle = lin(c, 0, 0, 0, 100, [[0, 0x5ab4f0], [1, 0xcdeeff]]);
    c.fillRect(0, 0, DESIGN_WIDTH, 102);
    // the sea, out to the horizon, with a white line of surf where it meets the sand
    c.fillStyle = lin(c, 0, 98, 0, 136, [[0, 0x2a7ab8], [1, 0x4aa8d0]]);
    c.fillRect(0, 98, DESIGN_WIDTH, 40);
    const r = seeded(71);
    for (let i = 0; i < 40; i++) line(c, [[r() * DESIGN_WIDTH, 104 + r() * 26], [r() * DESIGN_WIDTH, 104 + r() * 26]], 0xffffff, 1, 0.25);
    for (let x = 0; x < DESIGN_WIDTH; x += 14) circle(c, x, 134 + Math.sin(x / 30) * 2, 5);
    c.fillStyle = css(0xffffff, 0.85);
    c.fill();
    // a sailboat and a couple of clouds
    c.beginPath();
    c.moveTo(700, 96);
    c.lineTo(700, 70);
    c.lineTo(716, 94);
    c.closePath();
    c.fillStyle = css(0xffffff);
    c.fill();
    rrect(c, 690, 95, 30, 5, 2);
    c.fillStyle = css(0xd04a3a);
    c.fill();
    for (const [x, y] of [[180, 34], [520, 22]]) {
      for (const [dx, rr] of [[0, 16], [18, 20], [38, 14]]) {
        circle(c, x + dx, y, rr);
        c.fillStyle = css(0xffffff, 0.9);
        c.fill();
      }
    }
  });
  paint(scene, 'beach-lawn', DESIGN_WIDTH, LAWN_H, (c) => {
    lawnShape(c);
    c.fillStyle = lin(c, 0, 14, 0, LAWN_H, [[0, 0xe6cf98], [0.4, 0xf0dcac], [1, 0xf6e6c0]]);
    c.fill();
    c.save();
    lawnShape(c);
    c.clip();
    // ripples in the sand, wet sand near the sea, shells and footprints
    c.fillStyle = lin(c, 0, 14, 0, 70, [[0, 0xc8a870, 0.7], [1, 0xc8a870, 0]]);
    c.fillRect(0, 14, DESIGN_WIDTH, 60);
    const r = seeded(73);
    for (let i = 0; i < 70; i++) {
      const y = 20 + r() * (LAWN_H - 20);
      const x = CX + (r() - 0.5) * halfWidthAt(y + LAWN_TOP) * 2;
      const w = 20 + r() * 40 * (y / LAWN_H);
      line(c, [[x - w / 2, y], [x, y - 2], [x + w / 2, y]], 0xd2b87e, 1.4, 0.6);
    }
    const shells = [0xffffff, 0xf4b8c8, 0xf8d8a8];
    for (let i = 0; i < 26; i++) {
      const y = 30 + r() * (LAWN_H - 30);
      const x = CX + (r() - 0.5) * halfWidthAt(y + LAWN_TOP) * 1.8;
      ellipse(c, x, y, 2 + y / 120, 1.5 + y / 160);
      c.fillStyle = css(shells[i % 3]);
      c.fill();
    }
    c.restore();
  });
  paint(scene, 'beach-hedge', HEDGE_W, LAWN_H, (c) => {
    borderShape(c);
    c.fillStyle = lin(c, 0, 14, 0, LAWN_H, [[0, 0xd8bc82], [1, 0xc8a468]]);
    c.fill();
    // dune grass along the edge, small far away and big near
    const r = seeded(75);
    const edgeX = (y: number) => CX - halfWidthAt(y + LAWN_TOP);
    for (let y = 16; y < LAWN_H + 10; y += 10) {
      const d = 0.45 + (y / LAWN_H) * 0.7;
      const x = edgeX(y) - 10 * d;
      for (let k = 0; k < 7; k++) {
        const bx = x - r() * 30 * d;
        const h = (14 + r() * 18) * d;
        line(c, [[bx, y], [bx + (r() - 0.5) * 8 * d, y - h]], r() < 0.5 ? 0x8aa24a : 0xa8b860, 1.6 * d);
      }
    }
  });
  // a frisbee, seen a little from above
  paint(scene, 'frisbee', 28, 28, (c) => {
    ellipse(c, 14, 15, 13, 9);
    fillOut(c, lin(c, 0, 6, 0, 24, [[0, 0xff7a4a], [1, 0xd84a2a]]), 0x7a2a10, 1.4);
    ellipse(c, 14, 14, 8, 5);
    c.strokeStyle = css(0xffc8a8, 0.9);
    c.lineWidth = 1.4;
    c.stroke();
    ellipse(c, 10, 11, 4, 2, -0.3);
    c.fillStyle = css(0xffffff, 0.5);
    c.fill();
  });

  // ---- the Moon: stars and the Earth, grey dust with craters, crater rims down the sides ----
  paint(scene, 'moon-sky', DESIGN_WIDTH, 140, (c) => {
    c.fillStyle = lin(c, 0, 0, 0, 134, [[0, 0x05060f], [1, 0x1a1a3a]]);
    c.fillRect(0, 0, DESIGN_WIDTH, 140);
    stars(c, DESIGN_WIDTH, 120, 160, 77);
    // the Earth
    circle(c, 760, 52, 30);
    c.fillStyle = lin(c, 730, 22, 790, 82, [[0, 0x6ab8ff], [1, 0x1a4a9a]]);
    c.fill();
    for (const [x, y, rx, ry] of [[752, 44, 10, 6], [770, 62, 8, 5], [748, 64, 6, 4]]) {
      ellipse(c, x, y, rx, ry);
      c.fillStyle = css(0x5ab45a, 0.9);
      c.fill();
    }
    // far grey hills on the horizon
    c.beginPath();
    c.moveTo(0, 140);
    for (let x = 0; x <= DESIGN_WIDTH; x += 20) c.lineTo(x, 116 + Math.sin(x / 70) * 6 + Math.sin(x / 23) * 3);
    c.lineTo(DESIGN_WIDTH, 140);
    c.closePath();
    c.fillStyle = css(0x8a8a9a);
    c.fill();
  });
  paint(scene, 'moon-lawn', DESIGN_WIDTH, LAWN_H, (c) => {
    lawnShape(c);
    c.fillStyle = lin(c, 0, 14, 0, LAWN_H, [[0, 0x9a9aa8], [1, 0xc8c8d4]]);
    c.fill();
    c.save();
    lawnShape(c);
    c.clip();
    const r = seeded(79);
    for (let i = 0; i < 22; i++) {
      const y = 30 + r() * (LAWN_H - 30);
      const x = CX + (r() - 0.5) * halfWidthAt(y + LAWN_TOP) * 1.8;
      const rr = (8 + r() * 22) * (0.45 + (y / LAWN_H) * 0.7);
      ellipse(c, x, y, rr, rr * 0.4);
      c.fillStyle = css(0x7a7a88, 0.7);
      c.fill();
      c.beginPath();
      c.ellipse(x, y, rr, rr * 0.4, 0, Math.PI * 0.05, Math.PI * 0.95);
      c.strokeStyle = css(0xffffff, 0.5);
      c.lineWidth = 1.5;
      c.stroke();
    }
    // paw prints in the dust
    for (let i = 0; i < 14; i++) {
      const y = 60 + i * 24;
      const x = CX - 120 + Math.sin(i) * 40 + (i % 2) * 14;
      dot(c, x, y, 2.4 * (0.5 + y / LAWN_H), 0x6a6a78, 0.6);
    }
    c.restore();
  });
  paint(scene, 'moon-hedge', HEDGE_W, LAWN_H, (c) => {
    borderShape(c);
    c.fillStyle = lin(c, 0, 14, 0, LAWN_H, [[0, 0x6a6a7a], [1, 0x4a4a58]]);
    c.fill();
    // boulders along a crater's rim
    const r = seeded(81);
    const edgeX = (y: number) => CX - halfWidthAt(y + LAWN_TOP);
    for (let y = 20; y < LAWN_H + 20; y += 22) {
      const d = 0.45 + (y / LAWN_H) * 0.7;
      const x = edgeX(y) - 14 * d;
      ellipse(c, x - r() * 20 * d, y - 8 * d, 18 * d, 12 * d);
      fillOut(c, lin(c, 0, y - 20 * d, 0, y, [[0, 0xb0b0bc], [1, 0x6a6a78]]), 0x3a3a46, 1.2);
    }
  });
}

// ---------- The side-on bonus games ----------

/** A backdrop for a side-on bonus game: sky, a far skyline, and the ground from MINI_GROUND down. */
function backdrop(scene: Phaser.Scene, key: string, draw: (c: Ctx) => void): void {
  paint(scene, key, MINI_W, GAME_HEIGHT, draw);
}

function hillsBand(c: Ctx, base: number, amp: number, color: number, seed: number): void {
  const r = seeded(seed);
  const ph = [r() * 6, r() * 6];
  c.beginPath();
  c.moveTo(0, MINI_GROUND + 4);
  for (let x = 0; x <= MINI_W; x += 10) c.lineTo(x, base - Math.sin(x / 140 + ph[0]) * amp - Math.sin(x / 57 + ph[1]) * amp * 0.4);
  c.lineTo(MINI_W, MINI_GROUND + 4);
  c.closePath();
  c.fillStyle = css(color);
  c.fill();
}

function groundBand(c: Ctx, top: number, bottom: number, edge: number): void {
  c.fillStyle = lin(c, 0, MINI_GROUND, 0, GAME_HEIGHT, [[0, top], [1, bottom]]);
  c.fillRect(0, MINI_GROUND, MINI_W, GAME_HEIGHT - MINI_GROUND);
  c.fillStyle = css(edge);
  c.fillRect(0, MINI_GROUND, MINI_W, 5);
}

export function paintMiniArt(scene: Phaser.Scene): void {
  // Treat Rain: a sunny backyard with a rainbow
  backdrop(scene, 'mini-rain-bg', (c) => {
    c.fillStyle = lin(c, 0, 0, 0, MINI_GROUND, [[0, 0x6ab0ec], [1, 0xd8f0ff]]);
    c.fillRect(0, 0, MINI_W, MINI_GROUND);
    const cols = [0xff5a5a, 0xffa24a, 0xffe04a, 0x6ad06a, 0x5a9aff, 0xa070e0];
    cols.forEach((col, i) => {
      c.beginPath();
      c.arc(640, 520, 380 - i * 14, Math.PI, 0);
      c.strokeStyle = css(col, 0.35);
      c.lineWidth = 14;
      c.stroke();
    });
    hillsBand(c, 400, 26, 0x8cc05a, 91);
    // a fence along the back
    for (let x = 10; x < MINI_W; x += 34) {
      rrect(c, x, 392, 22, 72, 4);
      fillOut(c, css(0xf6f0e0), 0xb8a888, 1.2);
    }
    groundBand(c, 0x6aae44, 0x4a8a30, 0x8ccc5a);
  });
  // Firefly Catch: a night lawn under the stars
  backdrop(scene, 'mini-firefly-bg', (c) => {
    c.fillStyle = lin(c, 0, 0, 0, MINI_GROUND, [[0, 0x0a1030], [1, 0x2a3a6a]]);
    c.fillRect(0, 0, MINI_W, MINI_GROUND);
    stars(c, MINI_W, 300, 170, 93);
    circle(c, 1040, 90, 34);
    c.fillStyle = css(0xf6f2d8);
    c.fill();
    hillsBand(c, 390, 30, 0x1a2a40, 94);
    // tree silhouettes
    const r = seeded(95);
    for (let i = 0; i < 9; i++) {
      const x = r() * MINI_W;
      c.fillStyle = css(0x101a2a);
      c.fillRect(x - 5, 340, 10, 124);
      circle(c, x, 330, 44 + r() * 20);
      c.fill();
    }
    groundBand(c, 0x1e3a2a, 0x10241a, 0x2a4a34);
  });
  // Snow Dig: a snowy yard with a snowman and a little house
  backdrop(scene, 'mini-snow-bg', (c) => {
    c.fillStyle = lin(c, 0, 0, 0, MINI_GROUND, [[0, 0x8ab4e0], [1, 0xe8f2fc]]);
    c.fillRect(0, 0, MINI_W, MINI_GROUND);
    hillsBand(c, 380, 34, 0xe0ecf8, 97);
    rrect(c, 960, 330, 150, 120, 4);
    fillOut(c, css(0xb05a3a), 0x5a2a1a, 1.6);
    c.beginPath();
    c.moveTo(940, 334);
    c.lineTo(1035, 270);
    c.lineTo(1130, 334);
    c.closePath();
    fillOut(c, css(0xf6faff), 0x9aaccc, 1.6);
    c.fillStyle = css(0xffd88a);
    c.fillRect(990, 366, 34, 30);
    c.fillRect(1050, 366, 34, 30);
    for (const [y, rr] of [[440, 28], [398, 20], [366, 14]]) {
      circle(c, 220, y, rr);
      fillOut(c, css(0xffffff), 0x9aaccc, 1.4);
    }
    groundBand(c, 0xf2f8ff, 0xd4e4f4, 0xffffff);
  });
  // Flirt Pole / Feather Wand: a park at golden hour
  backdrop(scene, 'mini-flirt-bg', (c) => {
    c.fillStyle = lin(c, 0, 0, 0, MINI_GROUND, [[0, 0xf0a868], [1, 0xfde4b8]]);
    c.fillRect(0, 0, MINI_W, MINI_GROUND);
    circle(c, 320, 300, 60);
    c.fillStyle = css(0xfff0c0, 0.9);
    c.fill();
    hillsBand(c, 396, 22, 0x9ab85a, 99);
    const r = seeded(100);
    for (let i = 0; i < 7; i++) {
      const x = 80 + i * 190 + r() * 40;
      c.fillStyle = css(0x6a4a2a);
      c.fillRect(x - 6, 330, 12, 134);
      for (let k = 0; k < 5; k++) {
        circle(c, x + (r() - 0.5) * 60, 310 + (r() - 0.5) * 40, 30 + r() * 10);
        c.fillStyle = css(shade(0x5a8a3a, (r() - 0.5) * 0.2));
        c.fill();
      }
    }
    groundBand(c, 0x7ab84a, 0x5a9634, 0x9ad06a);
  });

  // ---- things in the games ----
  // a head of broccoli (not a treat!)
  paint(scene, 'broccoli', 32, 36, (c) => {
    rrect(c, 12, 18, 9, 17, 3);
    fillOut(c, css(0x9acc6a), 0x3a6a2a, 1.2);
    for (const [x, y, rr] of [[9, 14, 8], [17, 9, 9], [24, 15, 8], [16, 17, 7]] as [number, number, number][]) {
      circle(c, x, y, rr);
      fillOut(c, css(0x3a9a3a), 0x1a5a1a, 1.2);
    }
    for (let i = 0; i < 10; i++) dot(c, 6 + (i * 7) % 20, 7 + (i * 5) % 12, 1.2, 0x2a7a2a);
  });
  // a bath sponge (no thank you)
  paint(scene, 'sponge', 34, 26, (c) => {
    rrect(c, 2, 4, 30, 20, 5);
    fillOut(c, lin(c, 0, 4, 0, 24, [[0, 0xfff07a], [1, 0xe8c840]]), 0x8a7010, 1.4);
    rrect(c, 2, 4, 30, 6, 3);
    c.fillStyle = css(0x4ac06a);
    c.fill();
    for (let i = 0; i < 8; i++) dot(c, 6 + (i * 5) % 24, 14 + (i % 3) * 3, 1.3, 0xc8a830);
  });
  // a snowy mound where something is buried, with a sniffable glow
  paint(scene, 'snow-mound', 90, 34, (c) => {
    const g = c.createRadialGradient(45, 24, 4, 45, 24, 46);
    g.addColorStop(0, css(0xfff2a0, 0.6));
    g.addColorStop(1, css(0xfff2a0, 0));
    c.fillStyle = g;
    c.fillRect(0, 0, 90, 34);
    c.beginPath();
    c.moveTo(4, 34);
    c.quadraticCurveTo(20, 8, 45, 8);
    c.quadraticCurveTo(70, 8, 86, 34);
    c.closePath();
    fillOut(c, lin(c, 0, 8, 0, 34, [[0, 0xffffff], [1, 0xd8e6f4]]), 0x9ab0cc, 1.4);
    for (const [x, y] of [[34, 18], [52, 16], [44, 24]]) dot(c, x, y, 1.6, 0xb8c8dc);
  });
  // toys dug up from the snow
  paint(scene, 'toy-duck', 30, 28, (c) => {
    ellipse(c, 15, 19, 12, 8);
    fillOut(c, css(0xffd83a), 0x8a6a10, 1.3);
    circle(c, 21, 10, 6.5);
    fillOut(c, css(0xffd83a), 0x8a6a10, 1.3);
    c.beginPath();
    c.moveTo(26, 10);
    c.lineTo(31, 12);
    c.lineTo(26, 14);
    c.closePath();
    c.fillStyle = css(0xff8a2a);
    c.fill();
    dot(c, 22, 8, 1.4, 0x1a1a1a);
  });
  paint(scene, 'toy-ring', 30, 30, (c) => {
    circle(c, 15, 15, 12);
    c.strokeStyle = css(0x3a8ae0);
    c.lineWidth = 6;
    c.stroke();
    circle(c, 15, 15, 12);
    c.strokeStyle = css(0xffffff, 0.4);
    c.lineWidth = 2;
    c.stroke();
  });
  paint(scene, 'toy-rope', 34, 22, (c) => {
    line(c, [[6, 11], [28, 11]], 0xd04a3a, 7);
    for (let x = 8; x < 28; x += 5) line(c, [[x, 7], [x + 3, 15]], 0xffffff, 1.6, 0.8);
    for (const x of [5, 29]) {
      circle(c, x, 11, 5);
      fillOut(c, css(0x3a6ad0), 0x1a2a6a, 1.2);
    }
  });
  // the lures on the end of the string: a fluffy pompom (the flirt pole) and a feather (the wand)
  paint(scene, 'lure-pom', 28, 28, (c) => {
    const r = seeded(103);
    for (let i = 0; i < 26; i++) {
      const a = r() * Math.PI * 2;
      const d = r() * 9;
      circle(c, 14 + Math.cos(a) * d, 14 + Math.sin(a) * d, 4 + r() * 3);
      c.fillStyle = css(i % 3 ? 0xff6aa0 : 0xffa0c8);
      c.fill();
    }
  });
  paint(scene, 'lure-feather', 26, 40, (c) => {
    c.beginPath();
    c.moveTo(13, 2);
    c.quadraticCurveTo(26, 16, 15, 38);
    c.quadraticCurveTo(0, 18, 13, 2);
    c.closePath();
    fillOut(c, lin(c, 0, 2, 0, 38, [[0, 0x7ad0ff], [1, 0x3a7ae0]]), 0x1a3a7a, 1.2);
    line(c, [[13, 4], [15, 38]], 0xffffff, 1.2, 0.8);
    for (let y = 10; y < 34; y += 5) {
      line(c, [[14, y], [7, y - 3]], 0x1a3a7a, 0.8, 0.5);
      line(c, [[14, y], [20, y - 3]], 0x1a3a7a, 0.8, 0.5);
    }
  });
  // a star to lead the pet through
  paint(scene, 'mini-star', 28, 28, (c) => {
    const g = c.createRadialGradient(14, 14, 2, 14, 14, 14);
    g.addColorStop(0, css(0xfff6a0, 0.7));
    g.addColorStop(1, css(0xfff6a0, 0));
    c.fillStyle = g;
    c.fillRect(0, 0, 28, 28);
    c.beginPath();
    for (let i = 0; i < 10; i++) {
      const a = -Math.PI / 2 + (i * Math.PI) / 5;
      const rr = i % 2 ? 5 : 11;
      const x = 14 + Math.cos(a) * rr;
      const y = 14 + Math.sin(a) * rr;
      if (i) c.lineTo(x, y);
      else c.moveTo(x, y);
    }
    c.closePath();
    fillOut(c, lin(c, 0, 3, 0, 25, [[0, 0xfff07a], [1, 0xf0b020]]), 0x8a5a10, 1.2);
  });
  // a firefly glow, for the fireflies to catch
  paint(scene, 'mini-glow', 40, 40, (c) => {
    const g = c.createRadialGradient(20, 20, 1, 20, 20, 20);
    g.addColorStop(0, css(0xfaffb0, 0.95));
    g.addColorStop(0.35, css(0xd8ff6a, 0.55));
    g.addColorStop(1, css(0xd8ff6a, 0));
    c.fillStyle = g;
    c.fillRect(0, 0, 40, 40);
    soft(c, 20, 20, 3, 3, 0xffffe0);
  });
}
