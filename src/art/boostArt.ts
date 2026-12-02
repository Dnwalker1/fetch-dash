import Phaser from 'phaser';
import { css, paint } from './paint';

/**
 * Springboards and speed strips on the side-on trail (1 December).
 *
 *   springboard   76x30: a wooden board on a big red coil, on a little base
 *   speed-strip  150x16: a glowing strip of arrows set into the trail
 *   boost-ring-back / boost-ring-front  60x160: a glowing hoop in the sky on
 *     the rocket pack levels, seen almost edge-on, in two halves (the back
 *     half is drawn behind the pet, the front half over it, so the pet flies
 *     through it)
 *
 * A painted file with the same key in public/art/props/ (listed in
 * artFiles.ts) replaces the code stand-in, painted at 2x (152x60, 300x32, 120x320).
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

  // a boost ring: the back half (left) a little dimmer, the front half (right) bright
  const ring = (key: string, from: number, to: number, bright: boolean) =>
    paint(scene, key, 60, 160, (c) => {
      const arc = (w: number, color: number, a: number) => {
        c.beginPath();
        c.ellipse(30, 80, 20, 70, 0, from, to);
        c.lineWidth = w;
        c.strokeStyle = css(color, a);
        c.lineCap = 'round';
        c.stroke();
      };
      arc(18, 0x5ff2ff, bright ? 0.28 : 0.18);
      arc(10, 0x26b9e0, bright ? 1 : 0.8);
      arc(4, bright ? 0xfff6c0 : 0xb8f4ff, bright ? 1 : 0.85);
      // little lights around the hoop
      c.fillStyle = css(0xffe36a, bright ? 1 : 0.7);
      for (let i = 0; i < 4; i++) {
        const a = from + ((to - from) * (i + 0.5)) / 4;
        c.beginPath();
        c.arc(30 + Math.cos(a) * 20, 80 + Math.sin(a) * 70, 3.4, 0, Math.PI * 2);
        c.fill();
      }
    });
  ring('boost-ring-back', Math.PI / 2, (Math.PI * 3) / 2, false);
  ring('boost-ring-front', -Math.PI / 2, Math.PI / 2, true);
}
