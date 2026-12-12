import Phaser from 'phaser';
import { FLOORS } from '../tower';
import { blob, circle, css, ellipse, fillOut, leaf, lin, line, paint, rad, roundY, rrect, seeded, shade, type Ctx } from './paint';

/**
 * Code-painted stand-ins for the Boss Tower's pictures (tower.ts TOWER_ART),
 * until Elon paints them. Sizes are game px; a painted file is twice that.
 *
 *   tower-ramp-<floor>     420 x 48   one ramp piece, tiled along a ramp; its top edge 8 px down
 *   tower-balcony-<floor>  260 x 80   the ledge a boss throws from; its top 14 px down
 *   tower-spring           80 x 40    the spring pad at a ramp's end (sits on its bottom edge)
 *   tower-flag-0 / -1      60 x 90    the checkpoint flag, down and raised (pole at x 10, on its bottom edge)
 *   tower-pedestal         180 x 120  the Golden Ball's stand at the summit
 *   tower-ball             64 x 64    the Golden Ball
 *   tower-top              1024 x 300 the summit platform (its floor 220 px down)
 *   tower-wall             256 x 256  the tower's wall behind the ramps, tiled; pale, tinted per floor in code
 */
export function paintTowerArt(scene: Phaser.Scene): void {
  FLOORS.forEach((f, i) => {
    paint(scene, `tower-ramp-${i + 1}`, 420, 48, (c) => ramp(c, i, f.ramp[0], f.ramp[1]));
    paint(scene, `tower-balcony-${i + 1}`, 260, 80, (c) => balcony(c, i, f.ramp[0], f.ramp[1], f.wall));
  });
  paint(scene, 'tower-spring', 80, 40, spring);
  paint(scene, 'tower-flag-0', 60, 90, (c) => flag(c, false));
  paint(scene, 'tower-flag-1', 60, 90, (c) => flag(c, true));
  paint(scene, 'tower-pedestal', 180, 120, pedestal);
  paint(scene, 'tower-ball', 64, 64, ball);
  paint(scene, 'tower-top', 1024, 300, top);
  paint(scene, 'tower-wall', 256, 256, wall);
}

/** Pale stacked junk: crates, boards and stones, so one tint per floor colors it. */
function wall(c: Ctx): void {
  const rnd = seeded(5);
  c.fillStyle = css(0xd8d8d8);
  c.fillRect(0, 0, 256, 256);
  for (let row = 0; row < 8; row++) {
    const y = row * 32;
    let x = row % 2 ? -24 : 0;
    while (x < 256) {
      const w = 40 + Math.floor(rnd() * 40);
      const b = 0xe6e6e6 - Math.floor(rnd() * 3) * 0x101010;
      rrect(c, x + 1.5, y + 1.5, w - 3, 29, 4);
      fillOut(c, css(b), 0x8a8a8a, 1.2, 0.8);
      if (rnd() < 0.3) line(c, [[x + 6, y + 10], [x + w - 8, y + 12]], 0xb0b0b0, 1, 0.7);
      x += w;
    }
  }
  // soft shade at the edges, so the tower reads as round
  c.fillStyle = lin(c, 0, 0, 256, 0, [[0, 0x000000, 0.0], [1, 0x000000, 0.0]]);
}

const W = 420;

/** A plank: wood with grain lines and a couple of nails. */
function planks(c: Ctx, base: number, edge: number, rnd: () => number, n: number): void {
  const pw = W / n;
  for (let i = 0; i < n; i++) {
    const x = i * pw;
    const b = shade(base, (rnd() - 0.5) * 0.16);
    rrect(c, x + 1, 8, pw - 2, 22, 3);
    fillOut(c, roundY(c, 8, 30, b, 0.25, -0.3), edge, 1.4);
    for (let g = 0; g < 2; g++) line(c, [[x + 6, 14 + g * 7 + rnd() * 2], [x + pw - 8, 15 + g * 7 + rnd() * 2]], shade(b, -0.22), 1, 0.6);
    c.fillStyle = css(0x3a3a3a, 0.8);
    circle(c, x + 6, 19, 1.4);
    c.fill();
    circle(c, x + pw - 6, 19, 1.4);
    c.fill();
  }
}

function ramp(c: Ctx, floor: number, base: number, edge: number): void {
  const rnd = seeded(31 + floor * 7);
  // the shadow under it
  c.fillStyle = css(0x000000, 0.18);
  rrect(c, 0, 26, W, 14, 6);
  c.fill();
  switch (floor) {
    case 0: {
      // Hometown: fence boards laid flat, with a picket rail under them
      planks(c, base, edge, rnd, 6);
      c.fillStyle = css(0xf4efe4);
      for (let x = 10; x < W; x += 34) {
        rrect(c, x, 30, 12, 14, 3);
        c.fill();
      }
      break;
    }
    case 1: {
      // Seaside: weathered pier planks on posts, a rope along the edge
      planks(c, base, edge, rnd, 7);
      c.fillStyle = css(0x5e4b36);
      for (let x = 30; x < W; x += 120) {
        rrect(c, x, 28, 14, 20, 2);
        c.fill();
      }
      line(c, [[0, 12], [W * 0.25, 16], [W * 0.5, 12], [W * 0.75, 16], [W, 12]], 0xe0cf9c, 2.4, 0.9);
      break;
    }
    case 2: {
      // Wild Trails: a thick branch with vines and leaves
      rrect(c, 0, 8, W, 24, 12);
      fillOut(c, roundY(c, 8, 32, base, 0.25, -0.35), edge, 1.6);
      for (let x = 20; x < W; x += 46) line(c, [[x, 12], [x + 18, 26]], shade(base, -0.3), 1.2, 0.6);
      for (let x = 12; x < W; x += 28) leaf(c, x, 9, 14 + rnd() * 6, 6, -Math.PI / 2 - 0.6 + rnd() * 1.2, 0x4f9a3a, 0x2f6a22);
      line(c, [[0, 30], [W * 0.3, 38], [W * 0.6, 32], [W, 40]], 0x3c7a2a, 3, 0.9);
      break;
    }
    case 3: {
      // Farm: a hay loft beam with straw on top
      rrect(c, 0, 12, W, 20, 3);
      fillOut(c, roundY(c, 12, 32, 0x8a5a2e, 0.2, -0.35), 0x4a2e14, 1.4);
      for (let i = 0; i < 90; i++) {
        const x = rnd() * W;
        line(c, [[x, 13], [x + (rnd() - 0.5) * 16, 4 + rnd() * 8]], i % 3 ? base : edge, 1.4, 0.9);
      }
      c.fillStyle = css(base);
      rrect(c, 0, 8, W, 7, 3);
      c.fill();
      break;
    }
    case 4: {
      // Winter Nights: a dark branch under a cap of snow, icicles below
      rrect(c, 0, 12, W, 18, 9);
      fillOut(c, roundY(c, 12, 30, base, 0.2, -0.35), 0x221812, 1.4);
      c.fillStyle = css(edge);
      blob(c, [[0, 14], [0, 6], [60, 4], [140, 8], [220, 3], [300, 7], [380, 4], [W, 6], [W, 14], [W * 0.5, 16]]);
      c.fill();
      c.fillStyle = css(0xd8ecff, 0.9);
      for (let x = 18; x < W; x += 40 + rnd() * 20) {
        c.beginPath();
        c.moveTo(x - 4, 29);
        c.lineTo(x + 4, 29);
        c.lineTo(x, 40 + rnd() * 6);
        c.closePath();
        c.fill();
      }
      break;
    }
    case 5: {
      // Big City: a scaffold plank with a yellow safety edge and pipe clamps
      rrect(c, 0, 8, W, 20, 2);
      fillOut(c, roundY(c, 8, 28, base, 0.25, -0.3), 0x4a4f57, 1.4);
      for (let x = 0; x < W; x += 28) {
        c.fillStyle = css(x % 56 ? 0x2a2a2a : edge);
        c.beginPath();
        c.moveTo(x, 24);
        c.lineTo(x + 14, 24);
        c.lineTo(x + 10, 28);
        c.lineTo(x - 4, 28);
        c.closePath();
        c.fill();
      }
      c.fillStyle = css(0x6a707a);
      for (let x = 40; x < W; x += 140) {
        rrect(c, x, 28, 10, 20, 2);
        c.fill();
      }
      break;
    }
    default: {
      // Outer Space: a lumpy moon-rock ledge with craters
      blob(c, [[0, 10], [40, 6], [90, 9], [150, 5], [210, 8], [270, 5], [330, 9], [380, 6], [W, 9], [W, 30], [W * 0.75, 36], [W * 0.5, 32], [W * 0.25, 37], [0, 31]]);
      fillOut(c, roundY(c, 6, 36, base, 0.3, -0.4), edge, 1.4);
      for (let i = 0; i < 9; i++) {
        const x = 20 + rnd() * (W - 40);
        ellipse(c, x, 20 + rnd() * 8, 6 + rnd() * 6, 3 + rnd() * 2);
        fillOut(c, css(shade(base, -0.2)), shade(base, -0.4), 1);
      }
    }
  }
}

function balcony(c: Ctx, floor: number, base: number, edge: number, wall: number): void {
  const w = 260;
  // a bracket down to the tower wall, then the deck
  c.fillStyle = css(shade(wall, -0.35));
  c.beginPath();
  c.moveTo(30, 30);
  c.lineTo(w - 30, 30);
  c.lineTo(w / 2 + 20, 78);
  c.lineTo(w / 2 - 20, 78);
  c.closePath();
  c.fill();
  rrect(c, 4, 14, w - 8, 18, 6);
  fillOut(c, roundY(c, 14, 32, floor === 4 ? 0x5a4636 : base, 0.25, -0.35), floor === 5 || floor === 4 ? 0x2a2a2a : edge, 1.6);
  if (floor === 4) {
    c.fillStyle = css(0xeef6ff);
    rrect(c, 4, 10, w - 8, 7, 4);
    c.fill();
  }
  // a little rail
  line(c, [[10, 14], [10, 2], [w - 10, 2], [w - 10, 14]], floor === 5 ? 0xf2c230 : shade(base, -0.35), 3, 0.95);
}

function spring(c: Ctx): void {
  // a red pad on a coil
  for (let i = 0; i < 4; i++) {
    ellipse(c, 40, 34 - i * 6, 22, 5);
    c.strokeStyle = css(0x9aa3ad);
    c.lineWidth = 3;
    c.stroke();
  }
  rrect(c, 8, 2, 64, 12, 6);
  fillOut(c, roundY(c, 2, 14, 0xe0453a, 0.3, -0.3), 0x7a1a12, 1.6);
  c.fillStyle = css(0xffffff, 0.8);
  rrect(c, 16, 4, 20, 3, 2);
  c.fill();
  rrect(c, 14, 34, 52, 6, 3);
  fillOut(c, css(0x4a525c), 0x22262a, 1.2);
}

function flag(c: Ctx, up: boolean): void {
  // the pole and its foot
  rrect(c, 8, 4, 5, 84, 2);
  fillOut(c, css(0xd8d8d8), 0x5a5a5a, 1);
  ellipse(c, 10.5, 87, 10, 3);
  fillOut(c, css(0x5a5a5a));
  const top = up ? 6 : 52;
  c.beginPath();
  c.moveTo(13, top);
  c.quadraticCurveTo(36, top - 4, 56, top + 4);
  c.lineTo(52, top + 18);
  c.quadraticCurveTo(34, top + 22, 13, top + 26);
  c.closePath();
  fillOut(c, lin(c, 13, 0, 56, 0, [[0, 0x2f9e4a], [1, 0x52c46a]]), 0x1b5e2b, 1.4);
  // a paw print
  c.fillStyle = css(0xffffff, 0.95);
  ellipse(c, 33, top + 15, 5, 4);
  c.fill();
  for (const [dx, dy] of [[-6, -6], [-2, -9], [3, -9], [7, -6]]) {
    circle(c, 33 + dx, top + 15 + dy, 1.8);
    c.fill();
  }
}

function pedestal(c: Ctx): void {
  rrect(c, 20, 96, 140, 22, 6);
  fillOut(c, roundY(c, 96, 118, 0xb08a3a, 0.25, -0.35), 0x5a4210, 1.6);
  rrect(c, 46, 30, 88, 70, 6);
  fillOut(c, lin(c, 46, 0, 134, 0, [[0, 0xd8b45a], [0.4, 0xf7e29a], [1, 0x9c7424]]), 0x5a4210, 1.6);
  rrect(c, 34, 18, 112, 16, 6);
  fillOut(c, roundY(c, 18, 34, 0xd8b45a, 0.3, -0.3), 0x5a4210, 1.6);
  // a paw on the front
  c.fillStyle = css(0x7a5a18, 0.7);
  ellipse(c, 90, 72, 10, 8);
  c.fill();
  for (const [dx, dy] of [[-11, -11], [-4, -16], [4, -16], [11, -11]]) {
    circle(c, 90 + dx, 72 + dy, 3.4);
    c.fill();
  }
}

function ball(c: Ctx): void {
  c.fillStyle = rad(c, 32, 32, 18, 32, 32, 32, [[0, 0xfff3b0, 0.5], [1, 0xffd34a, 0]]);
  circle(c, 32, 32, 32);
  c.fill();
  circle(c, 32, 32, 22);
  fillOut(c, rad(c, 25, 24, 2, 32, 32, 24, [[0, 0xfff6c8], [0.5, 0xf5c838], [1, 0xb88414]]), 0x6a4a08, 1.8);
  // the seam
  c.strokeStyle = css(0xfffbe8, 0.95);
  c.lineWidth = 2.4;
  c.beginPath();
  c.arc(14, 32, 16, -0.9, 0.9);
  c.stroke();
  c.beginPath();
  c.arc(50, 32, 16, Math.PI - 0.9, Math.PI + 0.9);
  c.stroke();
  c.fillStyle = css(0xffffff, 0.85);
  ellipse(c, 24, 21, 5, 3, -0.6);
  c.fill();
}

function top(c: Ctx): void {
  // the summit: a round platform of junk from every world, with bunting
  const w = 1024;
  c.fillStyle = css(0x000000, 0.2);
  ellipse(c, w / 2, 262, 470, 30);
  c.fill();
  rrect(c, 60, 220, w - 120, 46, 18);
  fillOut(c, roundY(c, 220, 266, 0xc9a77a, 0.25, -0.4), 0x5a4024, 2);
  const cols = FLOORS.map((f) => f.ramp[0]);
  for (let i = 0; i < 14; i++) {
    const x = 90 + i * 62;
    rrect(c, x, 226, 50, 14, 4);
    fillOut(c, css(shade(cols[i % cols.length], 0.1)), shade(cols[i % cols.length], -0.4), 1);
  }
  // bunting between two poles
  for (const x of [110, w - 110]) {
    rrect(c, x - 4, 60, 8, 162, 3);
    fillOut(c, css(0xe8e0d0), 0x6a5a40, 1.2);
  }
  const flags = [0xe0453a, 0xf2c230, 0x3aa0e0, 0x52c46a, 0xb06ad8];
  for (let i = 0; i < 26; i++) {
    const t = i / 25;
    const x = 110 + (w - 220) * t;
    const y = 66 + Math.sin(t * Math.PI) * 50;
    c.beginPath();
    c.moveTo(x - 12, y);
    c.lineTo(x + 12, y);
    c.lineTo(x, y + 24);
    c.closePath();
    fillOut(c, css(flags[i % flags.length]), 0x3a3020, 1);
  }
  line(c, Array.from({ length: 27 }, (_, i) => [110 + ((w - 220) * i) / 26, 66 + Math.sin((i / 26) * Math.PI) * 50] as [number, number]), 0x3a3020, 1.6);
}
