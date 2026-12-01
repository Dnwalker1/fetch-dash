import Phaser from 'phaser';
import { css, paint } from './paint';

/**
 * Springboards and speed strips on the side-on trail (1 December).
 *
 *   springboard   76x30: a wooden board on a big red coil, on a little base
 *   speed-strip  150x16: a glowing strip of arrows set into the trail
 *
 * A painted file with the same key in public/art/props/ (listed in
 * artFiles.ts) replaces the code stand-in, painted at 2x (152x60, 300x32).
 */
export function paintBoostArt(scene: Phaser.Scene): void {
  paint(scene, 'springboard', 76, 30, (c) => {
    // the base on the ground
    c.fillStyle = css(0x5b4636);
    c.beginPath();
    c.roundRect(8, 25, 60, 5, 2);
    c.fill();
    // the coil: red loops, lit from above
    for (let i = 0; i < 4; i++) {
      const y = 23 - i * 4;
      c.beginPath();
      c.ellipse(38, y, 15, 3, 0, 0, Math.PI * 2);
      c.lineWidth = 2.6;
      c.strokeStyle = css(0x9c1f1f);
      c.stroke();
      c.beginPath();
      c.ellipse(38, y - 0.6, 15, 3, 0, Math.PI, Math.PI * 2);
      c.lineWidth = 1.4;
      c.strokeStyle = css(0xff6b5b);
      c.stroke();
    }
    // the board: warm wood with a yellow-striped edge
    const g = c.createLinearGradient(0, 2, 0, 9);
    g.addColorStop(0, css(0xe3b07a));
    g.addColorStop(1, css(0xa8713f));
    c.fillStyle = g;
    c.beginPath();
    c.roundRect(2, 2, 72, 7, 3);
    c.fill();
    c.lineWidth = 1.2;
    c.strokeStyle = css(0x6b4426);
    c.stroke();
    c.fillStyle = css(0xffd23a);
    for (let x = 6; x < 70; x += 12) c.fillRect(x, 3.2, 6, 1.6);
  });

  paint(scene, 'speed-strip', 150, 16, (c) => {
    // a dark pad set into the trail, edged in orange
    c.fillStyle = css(0x2b2440, 0.85);
    c.beginPath();
    c.roundRect(1, 2, 148, 12, 5);
    c.fill();
    c.lineWidth = 1.5;
    c.strokeStyle = css(0xffa63c);
    c.stroke();
    // glowing arrows pointing the way the pet runs
    for (let i = 0; i < 6; i++) {
      const x = 14 + i * 23;
      c.beginPath();
      c.moveTo(x, 4.5);
      c.lineTo(x + 9, 8);
      c.lineTo(x, 11.5);
      c.lineWidth = 4;
      c.strokeStyle = css(0xff7a1a, 0.6);
      c.stroke();
      c.lineWidth = 2;
      c.strokeStyle = css(0xfff07a);
      c.stroke();
    }
  });
}
