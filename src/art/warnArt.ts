import Phaser from 'phaser';
import { css, paint } from './paint';

/**
 * Warning signs (1 December): a little road sign that pops up over a hard
 * obstacle as it comes on screen, so kids see what's coming and what to do.
 *
 *   warn-jump   yellow diamond with "!" and a small up arrow: jump it
 *   warn-duck   blue diamond with "!" and a small down arrow: slide (or dive) under it
 *
 * 44x52 game px each (the arrow hangs under the diamond). A painted file with
 * the same key in public/art/props/ (listed in artFiles.ts) replaces the
 * code stand-in, painted at 2x (88x104).
 */
export function paintWarnArt(scene: Phaser.Scene): void {
  sign(scene, 'warn-jump', 0xffd23a, 0x7a5200, 0x2a1a00, -1);
  sign(scene, 'warn-duck', 0x6ad0ff, 0x0f4f7a, 0x08263c, 1);
}

function sign(scene: Phaser.Scene, key: string, fill: number, edge: number, ink: number, dir: number): void {
  paint(scene, key, 44, 52, (c) => {
    const cx = 22;
    const cy = 20;
    const r = 18;
    // the diamond, with a white rim like a road sign
    const diamond = (rr: number) => {
      c.beginPath();
      c.moveTo(cx, cy - rr);
      c.lineTo(cx + rr, cy);
      c.lineTo(cx, cy + rr);
      c.lineTo(cx - rr, cy);
      c.closePath();
    };
    diamond(r + 1.5);
    c.fillStyle = css(edge);
    c.fill();
    diamond(r - 0.5);
    c.fillStyle = css(0xffffff);
    c.fill();
    diamond(r - 3);
    c.fillStyle = css(fill);
    c.fill();
    // "!"
    c.fillStyle = css(ink);
    c.beginPath();
    c.moveTo(cx - 2.6, cy - 10);
    c.lineTo(cx + 2.6, cy - 10);
    c.lineTo(cx + 1.6, cy + 3);
    c.lineTo(cx - 1.6, cy + 3);
    c.closePath();
    c.fill();
    c.beginPath();
    c.arc(cx, cy + 7.5, 2.3, 0, Math.PI * 2);
    c.fill();
    // the arrow underneath: which way to go
    const ay = 46;
    c.beginPath();
    c.moveTo(cx - 8, ay - dir * 4);
    c.lineTo(cx, ay + dir * 5);
    c.lineTo(cx + 8, ay - dir * 4);
    c.lineWidth = 5.5;
    c.strokeStyle = css(0xffffff);
    c.stroke();
    c.lineWidth = 3;
    c.strokeStyle = css(edge);
    c.stroke();
  });
}
