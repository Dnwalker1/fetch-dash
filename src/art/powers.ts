import Phaser from 'phaser';
import { circle, css, ellipse, fillOut, lin, line, paint, rad, rrect, seeded, shade, type Ctx } from './paint';

/**
 * Code-drawn art for round 3a: the power bones and their badges, the bubble
 * shield, the F-E-T-C-H letters, sniff spots, and the things in Burrow Run
 * (glow-worms, crystals, a mole hole) and Canyon Highway (the rock arch).
 * Each key can be replaced by a painted file later (see artFiles.ts), the
 * same as the rest of the game's art.
 */

const TAU = Math.PI * 2;

/** The four power bonuses. */
export type PowerKind = 'zoomies' | 'magnet' | 'shield' | 'double';

/** What each one is called, its color, how long it lasts (ms, 0 = until used), and its shop price in treats. */
export const POWERS: Record<PowerKind, { name: string; color: number; ms: number; price: number; tip: string }> = {
  zoomies: { name: 'Zoomies', color: 0xf28a1e, ms: 6000, price: 250, tip: 'Zoomies! Run right through everything!' },
  magnet: { name: 'Magnet Bone', color: 0xd6402b, ms: 10000, price: 150, tip: 'Magnet Bone! Treats fly to you' },
  shield: { name: 'Bubble Shield', color: 0x4aa8e8, ms: 0, price: 200, tip: 'Bubble Shield! The next bump is free' },
  double: { name: 'Double Treats', color: 0x3f9a3a, ms: 12000, price: 200, tip: 'Double Treats! Every treat counts twice' },
};
export const POWER_KINDS = Object.keys(POWERS) as PowerKind[];

export function paintPowerArt(scene: Phaser.Scene): void {
  // The power bone: a big gold bone in a glowing ring (what you run through to get a bonus)
  paint(scene, 'power-bone', 46, 46, (c) => {
    c.fillStyle = rad(c, 23, 23, 4, 23, 23, 23, [[0, 0xfff6c8, 0.95], [0.55, 0xffd24a, 0.55], [1, 0xffb02e, 0]]);
    circle(c, 23, 23, 23);
    c.fill();
    c.strokeStyle = css(0xffffff, 0.9);
    c.lineWidth = 2;
    circle(c, 23, 23, 17);
    c.stroke();
    c.save();
    c.translate(23, 23);
    c.rotate(-0.5);
    bone(c, -13, -6, 26, 12, 0xffe48a, 0xb8860b);
    c.restore();
  });

  // The badges: one picture for each bonus, shown on the pickup's ring and in the corner while it's on
  for (const kind of Object.keys(POWERS) as PowerKind[]) {
    paint(scene, `pw-${kind}`, 36, 36, (c) => {
      const col = POWERS[kind].color;
      circle(c, 18, 18, 16.5);
      fillOut(c, rad(c, 13, 12, 2, 18, 18, 17, [[0, shade(col, 0.45)], [0.6, col], [1, shade(col, -0.3)]]), 0x2a1a10, 1.6);
      c.strokeStyle = css(0xfff4d6, 0.9);
      c.lineWidth = 1.6;
      circle(c, 18, 18, 13.5);
      c.stroke();
      if (kind === 'zoomies') {
        // a lightning bolt
        c.beginPath();
        for (const [x, y] of [[20, 5], [10, 20], [17, 20], [14, 31], [26, 14], [19, 14], [22, 5]] as [number, number][]) c.lineTo(x, y);
        c.closePath();
        fillOut(c, lin(c, 0, 5, 0, 31, [[0, 0xfffbe0], [1, 0xffd24a]]), 0x6a3a08, 1.3);
      } else if (kind === 'magnet') {
        // a horseshoe magnet with silver tips
        c.lineCap = 'butt';
        c.strokeStyle = css(0x2a1a10);
        c.lineWidth = 9;
        c.beginPath();
        c.arc(18, 17, 7.5, Math.PI, 0, true);
        c.lineTo(25.5, 27);
        c.moveTo(10.5, 17);
        c.lineTo(10.5, 27);
        c.stroke();
        c.strokeStyle = css(0xfff4f0);
        c.lineWidth = 6;
        c.stroke();
        c.strokeStyle = css(0x9aa4b0);
        c.beginPath();
        c.moveTo(10.5, 23.5);
        c.lineTo(10.5, 27.5);
        c.moveTo(25.5, 23.5);
        c.lineTo(25.5, 27.5);
        c.stroke();
        c.lineCap = 'round';
      } else if (kind === 'shield') {
        // a soap bubble with a shine
        circle(c, 18, 18, 9.5);
        c.fillStyle = rad(c, 15, 14, 1, 18, 18, 10, [[0, 0xffffff, 0.9], [0.7, 0xd8f2ff, 0.5], [1, 0xffffff, 0.95]]);
        c.fill();
        c.strokeStyle = css(0xffffff);
        c.lineWidth = 1.6;
        c.stroke();
        line(c, [[13, 15], [15, 12]], 0xffffff, 2.2);
      } else {
        // two little bones: double treats
        c.save();
        c.translate(18, 18);
        c.rotate(-0.4);
        bone(c, -10, -8, 20, 8, 0xfffaf0, 0x9c8460);
        bone(c, -10, 1, 20, 8, 0xfffaf0, 0x9c8460);
        c.restore();
      }
    });
  }

  // The bubble around the pet while the shield is on
  paint(scene, 'shield-bubble', 96, 96, (c) => {
    circle(c, 48, 48, 45);
    c.fillStyle = rad(c, 48, 48, 20, 48, 48, 46, [[0, 0xbfe6ff, 0.05], [0.75, 0xbfe6ff, 0.18], [1, 0xffffff, 0.55]]);
    c.fill();
    c.strokeStyle = css(0xffffff, 0.85);
    c.lineWidth = 2.2;
    c.stroke();
    c.strokeStyle = css(0xffffff, 0.75);
    c.lineWidth = 4;
    c.beginPath();
    c.arc(48, 48, 36, Math.PI * 1.1, Math.PI * 1.4);
    c.stroke();
  });

  // The F-E-T-C-H letters: gold tags with a letter on each
  for (const ch of 'FETCH') {
    paint(scene, `letter-${ch}`, 36, 40, (c) => {
      // a collar tag shape: round with a little ring on top
      c.strokeStyle = css(0x8a5a10);
      c.lineWidth = 2;
      circle(c, 18, 5, 3.4);
      c.stroke();
      circle(c, 18, 23, 15.5);
      fillOut(c, rad(c, 13, 17, 2, 18, 23, 16, [[0, 0xfff3b0], [0.55, 0xf2c14e], [1, 0xb8860b]]), 0x5a3a08, 1.6);
      c.font = 'bold 21px Arial, sans-serif';
      c.textAlign = 'center';
      c.textBaseline = 'middle';
      c.lineWidth = 3;
      c.strokeStyle = css(0x5a3a08);
      c.strokeText(ch, 18, 24.5);
      c.fillStyle = css(0xfffbe8);
      c.fillText(ch, 18, 24.5);
    });
  }

  // A sniff spot: a little patch of turned earth with sparkles over it
  paint(scene, 'sniff-spot', 76, 30, (c) => {
    const r = seeded(31);
    ellipse(c, 38, 24, 30, 5);
    c.fillStyle = css(0x5a3a1a, 0.35);
    c.fill();
    for (let i = 0; i < 9; i++) {
      ellipse(c, 14 + r() * 48, 22 + r() * 5, 2 + r() * 2.5, 1.4 + r());
      c.fillStyle = css(shade(0x8a6038, r() * 0.3 - 0.15), 0.9);
      c.fill();
    }
    for (const [x, y, s] of [[22, 10, 4], [40, 5, 5], [56, 12, 3.5], [32, 16, 2.6]] as [number, number, number][]) sparkle(c, x, y, s);
  });

  // Burrow Run: a glow-worm on the ceiling, crystals for the cave at the end, and a mole's hole in the floor
  paint(scene, 'glowworm', 16, 16, (c) => {
    c.fillStyle = rad(c, 8, 8, 0, 8, 8, 8, [[0, 0xeaffc8, 1], [0.35, 0xb8f070, 0.8], [1, 0x8ae040, 0]]);
    circle(c, 8, 8, 8);
    c.fill();
  });
  const crystal = [0x8ad8f0, 0xc89af0, 0xf0a8c8];
  crystal.forEach((col, i) => {
    paint(scene, `crystal-${i}`, 40, 56, (c) => {
      c.fillStyle = rad(c, 20, 40, 2, 20, 40, 26, [[0, col, 0.5], [1, col, 0]]);
      circle(c, 20, 40, 22);
      c.fill();
      for (const [x, h, w, a] of [[20, 44, 9, 0], [11, 30, 7, -0.35], [29, 32, 7, 0.32]] as [number, number, number, number][]) {
        c.save();
        c.translate(x, 54);
        c.rotate(a);
        c.beginPath();
        c.moveTo(-w / 2, 0);
        c.lineTo(-w / 2, -h * 0.75);
        c.lineTo(0, -h);
        c.lineTo(w / 2, -h * 0.75);
        c.lineTo(w / 2, 0);
        c.closePath();
        fillOut(c, lin(c, -w / 2, 0, w / 2, 0, [[0, shade(col, 0.5)], [0.5, col], [1, shade(col, -0.35)]]), shade(col, -0.6), 1.2);
        line(c, [[-w * 0.15, -2], [-w * 0.15, -h * 0.7]], 0xffffff, 1.2, 0.7);
        c.restore();
      }
    });
  });
  paint(scene, 'mole-hole', 56, 16, (c) => {
    ellipse(c, 28, 9, 25, 6);
    fillOut(c, rad(c, 28, 9, 2, 28, 9, 25, [[0, 0x120a04], [0.7, 0x2a180c], [1, 0x5a3a1e]]), 0x6a4a28, 1.4);
    ellipse(c, 28, 12, 26, 3.6);
    c.fillStyle = css(0x8a6038, 0.6);
    c.fill();
  });
  // A deeper hole on the tunnel floor: dig down into a glow-worm cave
  paint(scene, 'deep-hole', 84, 20, (c) => {
    ellipse(c, 42, 11, 38, 7.5);
    fillOut(c, rad(c, 42, 11, 2, 42, 11, 38, [[0, 0x000000], [0.65, 0x140c06], [1, 0x4a2e16]]), 0x8a6038, 1.6);
    for (let i = 0; i < 4; i++) {
      const g = rad(c, 24 + i * 12, 10, 0, 24 + i * 12, 10, 3, [[0, 0xeaffc8, 0.9], [1, 0x8ae040, 0]]);
      c.fillStyle = g;
      circle(c, 24 + i * 12, 10 + (i % 2) * 2, 3);
      c.fill();
    }
  });

  // Canyon Highway: a sandstone arch over one lane (duck under it)
  paint(scene, 'hz-arch', 180, 150, (c) => {
    const base = 0xc9773e;
    // a low rock bridge: the gap under it is about half a pet tall
    c.beginPath();
    c.moveTo(2, 150);
    c.lineTo(8, 46);
    c.quadraticCurveTo(14, 4, 90, 2);
    c.quadraticCurveTo(166, 4, 172, 46);
    c.lineTo(178, 150);
    c.lineTo(146, 150);
    c.lineTo(144, 124);
    c.quadraticCurveTo(138, 100, 90, 98);
    c.quadraticCurveTo(42, 100, 36, 124);
    c.lineTo(34, 150);
    c.closePath();
    fillOut(c, lin(c, 0, 0, 0, 150, [[0, shade(base, 0.3)], [0.5, base], [1, shade(base, -0.3)]]), 0x5a2a10, 2);
    // layers in the rock
    for (const y of [22, 40, 58, 76]) line(c, [[14, y + 4], [60, y], [120, y + 2], [166, y + 5]], shade(base, -0.25), 1.6, 0.6);
    line(c, [[16, 50], [20, 140]], shade(base, 0.35), 2, 0.5);
    line(c, [[162, 50], [158, 140]], shade(base, -0.35), 2, 0.5);
    // a shadow under the bridge
    ellipse(c, 90, 146, 52, 4);
    c.fillStyle = css(0x3a1a08, 0.35);
    c.fill();
  });
}

/** A bone shape filling the box (x, y, w, h). */
function bone(c: Ctx, x: number, y: number, w: number, h: number, fill: number, outline: number): void {
  const r = h * 0.3;
  c.beginPath();
  rrect(c, x + r, y + h * 0.3, w - r * 2, h * 0.4, h * 0.2);
  for (const [bx, by] of [[x + r, y + r], [x + r, y + h - r], [x + w - r, y + r], [x + w - r, y + h - r]]) {
    c.moveTo(bx + r, by);
    c.arc(bx, by, r, 0, TAU);
  }
  c.fillStyle = lin(c, 0, y, 0, y + h, [[0, shade(fill, 0.25)], [0.5, fill], [1, shade(fill, -0.25)]]);
  c.strokeStyle = css(outline);
  c.lineWidth = 1.6;
  c.stroke();
  c.fill();
}

/** A four-pointed twinkle. */
function sparkle(c: Ctx, x: number, y: number, s: number): void {
  c.beginPath();
  c.moveTo(x, y - s * 1.6);
  c.quadraticCurveTo(x, y, x + s * 1.6, y);
  c.quadraticCurveTo(x, y, x, y + s * 1.6);
  c.quadraticCurveTo(x, y, x - s * 1.6, y);
  c.quadraticCurveTo(x, y, x, y - s * 1.6);
  c.fillStyle = css(0xfff6c8);
  c.fill();
  c.strokeStyle = css(0xd9a637, 0.9);
  c.lineWidth = 0.8;
  c.stroke();
}
