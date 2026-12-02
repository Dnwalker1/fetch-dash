import Phaser from 'phaser';
import { css, paint, type Ctx } from './paint';

/**
 * Rides (1 December, from the runner ads): something big on the trail the pet
 * hops onto and rides for a stretch. Side views, facing right (the way the
 * pet runs). A painted file with the same key in public/art/props/ (listed in
 * artFiles.ts) replaces the code stand-in, painted at 2x.
 *
 *   ride-bus    240x120  Main Street: a city trolley bus, windows lit for dusk
 *   ride-wagon  250x100  Sunny Farm: a hay wagon pulled by a little red tractor
 *   ride-sled   170x48   Snowy Night: a big wooden toboggan
 *   ride-boat   200x96   Fireworks Pier: a swan paddle boat (its bottom sits in the water)
 *
 * Where the pet stands on each one is in RIDES (config.ts).
 */
export function paintRideArt(scene: Phaser.Scene): void {
  paint(scene, 'ride-bus', 240, 120, bus);
  paint(scene, 'ride-wagon', 250, 100, wagon);
  paint(scene, 'ride-sled', 170, 48, sled);
  paint(scene, 'ride-boat', 200, 96, boat);
}

function wheel(c: Ctx, x: number, y: number, r: number): void {
  c.fillStyle = css(0x1e1e22);
  c.beginPath();
  c.arc(x, y, r, 0, Math.PI * 2);
  c.fill();
  c.fillStyle = css(0x9aa0a8);
  c.beginPath();
  c.arc(x, y, r * 0.5, 0, Math.PI * 2);
  c.fill();
  c.fillStyle = css(0x5c6168);
  c.beginPath();
  c.arc(x, y, r * 0.18, 0, Math.PI * 2);
  c.fill();
}

function bus(c: Ctx): void {
  // body
  const g = c.createLinearGradient(0, 4, 0, 100);
  g.addColorStop(0, css(0x45b3c2));
  g.addColorStop(1, css(0x22707c));
  c.fillStyle = g;
  c.beginPath();
  c.roundRect(4, 4, 232, 96, [14, 22, 6, 6]);
  c.fill();
  c.lineWidth = 2;
  c.strokeStyle = css(0x174c55);
  c.stroke();
  // roof edge (where the pet stands)
  c.fillStyle = css(0xe9f4f2);
  c.beginPath();
  c.roundRect(8, 2, 222, 6, 3);
  c.fill();
  // cream stripe
  c.fillStyle = css(0xf6e7c1);
  c.fillRect(6, 62, 228, 10);
  // windows, lit warm for dusk
  for (let i = 0; i < 6; i++) {
    const x = 16 + i * 32;
    const wg = c.createLinearGradient(0, 18, 0, 52);
    wg.addColorStop(0, css(0xffe6a3));
    wg.addColorStop(1, css(0xf2b55e));
    c.fillStyle = wg;
    c.beginPath();
    c.roundRect(x, 18, 26, 34, 4);
    c.fill();
    c.lineWidth = 2;
    c.strokeStyle = css(0x174c55);
    c.stroke();
  }
  // windshield and door at the front
  c.fillStyle = css(0xbfe3ec);
  c.beginPath();
  c.roundRect(212, 16, 20, 40, [4, 12, 4, 4]);
  c.fill();
  c.fillStyle = css(0x1d5c66);
  c.fillRect(214, 60, 14, 36);
  // headlight and tail light
  c.fillStyle = css(0xfff4b0);
  c.beginPath();
  c.arc(232, 84, 4, 0, Math.PI * 2);
  c.fill();
  c.fillStyle = css(0xe0483a);
  c.fillRect(4, 78, 5, 10);
  // wheel arches and wheels
  c.fillStyle = css(0x174c55);
  for (const x of [52, 188]) {
    c.beginPath();
    c.arc(x, 100, 20, Math.PI, 0);
    c.fill();
  }
  wheel(c, 52, 102, 17);
  wheel(c, 188, 102, 17);
}

function bale(c: Ctx, x: number, y: number, w: number, h: number): void {
  const g = c.createLinearGradient(0, y, 0, y + h);
  g.addColorStop(0, css(0xf3d77a));
  g.addColorStop(1, css(0xc9a345));
  c.fillStyle = g;
  c.beginPath();
  c.roundRect(x, y, w, h, 4);
  c.fill();
  c.lineWidth = 1.2;
  c.strokeStyle = css(0x9a7a2e);
  c.stroke();
  c.strokeStyle = css(0xa3542e);
  c.lineWidth = 1.6;
  c.beginPath();
  c.moveTo(x + w * 0.3, y);
  c.lineTo(x + w * 0.3, y + h);
  c.moveTo(x + w * 0.7, y);
  c.lineTo(x + w * 0.7, y + h);
  c.stroke();
}

function wagon(c: Ctx): void {
  // hay bales on the wagon (the pet stands on top, at y 30)
  bale(c, 6, 30, 72, 24);
  bale(c, 80, 30, 76, 24);
  bale(c, 4, 54, 76, 22);
  bale(c, 82, 54, 76, 22);
  // the wagon bed
  c.fillStyle = css(0x8a4b2a);
  c.fillRect(0, 76, 162, 8);
  c.fillStyle = css(0x6b3820);
  c.fillRect(0, 84, 162, 3);
  // hitch to the tractor
  c.strokeStyle = css(0x3a3a3a);
  c.lineWidth = 3;
  c.beginPath();
  c.moveTo(160, 82);
  c.lineTo(176, 82);
  c.stroke();
  wheel(c, 30, 88, 12);
  wheel(c, 132, 88, 12);
  // the tractor: red body, cab, exhaust pipe
  const g = c.createLinearGradient(0, 50, 0, 86);
  g.addColorStop(0, css(0xe24a3b));
  g.addColorStop(1, css(0xa82a20));
  c.fillStyle = g;
  c.beginPath();
  c.roundRect(176, 56, 70, 28, 5);
  c.fill();
  c.fillStyle = css(0xb8302a);
  c.beginPath();
  c.roundRect(178, 14, 36, 44, [6, 6, 0, 0]);
  c.fill();
  c.fillStyle = css(0xcbe8f2);
  c.fillRect(184, 20, 24, 20);
  c.fillStyle = css(0x444444);
  c.fillRect(230, 36, 5, 22);
  wheel(c, 196, 76, 24);
  wheel(c, 236, 88, 12);
}

function sled(c: Ctx): void {
  // runners
  c.strokeStyle = css(0x5b6670);
  c.lineWidth = 3.5;
  c.beginPath();
  c.moveTo(8, 42);
  c.lineTo(150, 42);
  c.quadraticCurveTo(168, 42, 166, 26);
  c.stroke();
  for (const x of [26, 70, 114]) {
    c.beginPath();
    c.moveTo(x, 34);
    c.lineTo(x, 42);
    c.stroke();
  }
  // the wooden deck, curling up at the front
  const g = c.createLinearGradient(0, 24, 0, 36);
  g.addColorStop(0, css(0xd99a5b));
  g.addColorStop(1, css(0x9a5f2c));
  c.fillStyle = g;
  c.beginPath();
  c.moveTo(6, 26);
  c.lineTo(146, 26);
  c.quadraticCurveTo(168, 24, 166, 4);
  c.quadraticCurveTo(176, 22, 152, 36);
  c.lineTo(6, 36);
  c.closePath();
  c.fill();
  c.lineWidth = 1.4;
  c.strokeStyle = css(0x6e4020);
  c.stroke();
  c.strokeStyle = css(0x7b4a22, 0.6);
  c.beginPath();
  for (let x = 28; x < 146; x += 24) {
    c.moveTo(x, 27);
    c.lineTo(x, 35);
  }
  c.stroke();
  // a red rope along the side
  c.strokeStyle = css(0xc93a32);
  c.lineWidth = 2;
  c.beginPath();
  c.moveTo(10, 30);
  c.quadraticCurveTo(80, 36, 150, 30);
  c.stroke();
}

function boat(c: Ctx): void {
  // the swan's neck and head at the front
  c.strokeStyle = css(0xffffff);
  c.lineWidth = 12;
  c.beginPath();
  c.moveTo(164, 58);
  c.quadraticCurveTo(196, 40, 176, 18);
  c.quadraticCurveTo(170, 8, 182, 6);
  c.stroke();
  c.fillStyle = css(0xf29a2e);
  c.beginPath();
  c.moveTo(186, 4);
  c.lineTo(198, 9);
  c.lineTo(186, 12);
  c.closePath();
  c.fill();
  c.fillStyle = css(0x222222);
  c.beginPath();
  c.arc(181, 7, 1.8, 0, Math.PI * 2);
  c.fill();
  // the hull: white with a pink stripe and gold trim
  const g = c.createLinearGradient(0, 50, 0, 96);
  g.addColorStop(0, css(0xffffff));
  g.addColorStop(1, css(0xcfd8e4));
  c.fillStyle = g;
  c.beginPath();
  c.moveTo(8, 52);
  c.lineTo(176, 52);
  c.quadraticCurveTo(178, 86, 150, 96);
  c.lineTo(30, 96);
  c.quadraticCurveTo(4, 86, 8, 52);
  c.closePath();
  c.fill();
  c.lineWidth = 1.6;
  c.strokeStyle = css(0x8a97a8);
  c.stroke();
  c.fillStyle = css(0xf07aa6);
  c.fillRect(12, 62, 162, 7);
  c.fillStyle = css(0xe8c25a);
  c.fillRect(10, 50, 166, 4);
  // a feathered wing on the side
  c.fillStyle = css(0xf2f4f8);
  c.beginPath();
  c.moveTo(40, 72);
  c.quadraticCurveTo(80, 64, 120, 74);
  c.quadraticCurveTo(84, 90, 40, 72);
  c.fill();
  c.strokeStyle = css(0xc2cad6);
  c.stroke();
  // the paddle wheel at the back
  c.fillStyle = css(0x3c7fb8);
  c.beginPath();
  c.arc(20, 70, 14, 0, Math.PI * 2);
  c.fill();
  c.strokeStyle = css(0xffffff);
  c.lineWidth = 2;
  c.beginPath();
  for (let a = 0; a < 6; a++) {
    const r = (a * Math.PI) / 3;
    c.moveTo(20, 70);
    c.lineTo(20 + Math.cos(r) * 12, 70 + Math.sin(r) * 12);
  }
  c.stroke();
}
