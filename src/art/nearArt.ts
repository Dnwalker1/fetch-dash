import Phaser from 'phaser';
import type { Theme } from '../levels';
import { css, paint, seeded, shade, type Ctx } from './paint';

/**
 * Near things (1 December, from the runner ads): now and then something right
 * in front of the camera (a tall clump of grass, a lamp post, a snowy fence
 * post, a pier post) whips past faster than the trail, dark and soft because
 * it's so close. It gives the side-on trail depth. Thin, so it never hides
 * the pet or what's coming for more than a blink.
 *
 *   near-<level art>   about 110x200, standing on the bottom edge
 *
 * A painted file with the same key in public/art/props/ (listed in
 * artFiles.ts) replaces the code stand-in, painted at 2x.
 */
export const NEAR_W = 110;
export const NEAR_H = 200;

export function paintNearArt(scene: Phaser.Scene, art: number, t: Theme): string | null {
  if (t.tufts === 'moon') return null;
  const key = `near-${art}`;
  paint(scene, key, NEAR_W, NEAR_H, (c) => {
    const r = seeded(900 + art);
    if (t.tufts === 'street') post(c, 0x23222c, 0x3a3846, true);
    else if (t.tufts === 'boards') post(c, 0x3a2a1e, 0x5a4230, false);
    else if (t.tufts === 'roof') post(c, 0x4a3a34, 0x6a544a, false); // (a roof's railing post)
    else if (t.tufts === 'floor') post(c, 0x3c4450, 0x58626e, false); // (a steel pillar in the shop)
    else if (t.tufts === 'snow' || t.tufts === 'ice') {
      post(c, 0x2c3242, 0x434b60, false);
      // a cap of snow
      c.fillStyle = css(0xdfe8f4, 0.9);
      c.beginPath();
      c.ellipse(NEAR_W / 2, 64, 18, 8, 0, 0, Math.PI * 2);
      c.fill();
    } else {
      // a tall clump of grass or dune grass
      const greens = [shade(t.grassDark, -0.6), shade(t.grassDark, -0.48), shade(t.grassDark, -0.38)];
      for (let i = 0; i < 44; i++) {
        const bx = NEAR_W / 2 + (r() - 0.5) * 56;
        const bh = NEAR_H * (0.45 + r() * 0.55);
        const lean = (r() - 0.5) * 70;
        c.beginPath();
        c.moveTo(bx - 3, NEAR_H);
        c.quadraticCurveTo(bx + lean * 0.25, NEAR_H - bh * 0.6, bx + lean, NEAR_H - bh);
        c.quadraticCurveTo(bx + lean * 0.25 + 2, NEAR_H - bh * 0.55, bx + 3, NEAR_H);
        c.closePath();
        c.fillStyle = css(greens[Math.floor(r() * greens.length)]);
        c.fill();
      }
    }
  });
  return key;
}

/** A post close up: a lamp post (with its lamp) or a plain wooden post with a rope. */
function post(c: Ctx, col: number, edge: number, lamp: boolean): void {
  const x = NEAR_W / 2;
  c.fillStyle = css(col);
  c.fillRect(x - 9, lamp ? 40 : 70, 18, NEAR_H);
  c.fillStyle = css(edge);
  c.fillRect(x - 9, lamp ? 40 : 70, 4, NEAR_H);
  if (lamp) {
    c.fillStyle = css(col);
    c.beginPath();
    c.roundRect(x - 16, 14, 32, 30, 6);
    c.fill();
    c.fillStyle = css(0xffd98a, 0.75);
    c.beginPath();
    c.roundRect(x - 11, 19, 22, 20, 4);
    c.fill();
    c.fillStyle = css(col);
    c.fillRect(x - 13, NEAR_H - 30, 26, 30);
  } else {
    // a rope looped around it
    c.strokeStyle = css(0x6e5a3c);
    c.lineWidth = 4;
    c.beginPath();
    c.moveTo(x - 10, 96);
    c.lineTo(x + 10, 102);
    c.moveTo(x - 10, 104);
    c.lineTo(x + 10, 110);
    c.stroke();
  }
}
