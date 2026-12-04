import Phaser from 'phaser';
import { dot, eye, limb, soft } from './critters';
import { blob, circle, css, ellipse, fillOut, grain, lin, line, paint, rad, roundX, roundY, shade, type Ctx } from './paint';

/**
 * Stand-in pictures, painted in code, for the bosses added with the worlds
 * (3 December): Ollie the River Otter, Hoot the Night Owl and Zorp's Space
 * Saucer, and what each one throws. They're the same sizes and poses the
 * painted files will have (see docs/painting-list.md), so a painted file drops in
 * with no code change: paint() skips any picture listed in artFiles.ts.
 *
 * The ride, throw and dizzy poses face left (toward the pet behind them); the
 * run pose faces right (the thief runs off with the ball that way).
 */

/** Paints the pictures for one boss (by BossDef.id); nothing for the others. */
export function paintBossArt2(scene: Phaser.Scene, id: string): void {
  if (id === 'otter') paintOtter(scene);
  else if (id === 'owl') paintOwl(scene);
  else if (id === 'saucer') paintSaucer(scene);
}

// ---------- Shared bits ----------

/** The stolen tennis ball. */
function ball(c: Ctx, x: number, y: number, r: number): void {
  soft(c, x, y, r, r, 0xd4e34a, 0x7d8a1c, 1);
  c.save();
  circle(c, x, y, r);
  c.clip();
  c.beginPath();
  c.arc(x - r * 1.25, y, r, -0.9, 0.9);
  c.moveTo(x + r * 1.25 + r * Math.cos(Math.PI - 0.9), y + r * Math.sin(Math.PI - 0.9));
  c.arc(x + r * 1.25, y, r, Math.PI - 0.9, Math.PI + 0.9);
  c.strokeStyle = css(0xffffff, 0.9);
  c.lineWidth = Math.max(1, r * 0.16);
  c.stroke();
  c.restore();
}

/** A little five-pointed star (dizzy stars, sparkles). */
function star(c: Ctx, x: number, y: number, r: number, color = 0xffd84a): void {
  c.beginPath();
  for (let i = 0; i < 10; i++) {
    const a = -Math.PI / 2 + (i * Math.PI) / 5;
    const rr = i % 2 ? r * 0.45 : r;
    const px = x + Math.cos(a) * rr;
    const py = y + Math.sin(a) * rr;
    if (i) c.lineTo(px, py);
    else c.moveTo(px, py);
  }
  c.closePath();
  fillOut(c, css(color), shade(color, -0.5), 1);
}

/** Dizzy stars in a ring over a head. */
function dizzyStars(c: Ctx, x: number, y: number, w: number): void {
  ellipse(c, x, y, w / 2, w / 7);
  c.strokeStyle = css(0xffffff, 0.45);
  c.lineWidth = 1.2;
  c.stroke();
  star(c, x - w * 0.42, y + 1, 6);
  star(c, x + w * 0.05, y - w * 0.14, 7);
  star(c, x + w * 0.4, y + 3, 5.5);
}

/** A swirly dizzy eye. */
function swirl(c: Ctx, x: number, y: number, r: number): void {
  dot(c, x, y, r, 0xffffff);
  c.beginPath();
  for (let i = 0; i <= 24; i++) {
    const a = i * 0.55;
    const rr = (r * 0.85 * i) / 24;
    const px = x + Math.cos(a) * rr;
    const py = y + Math.sin(a) * rr;
    if (i) c.lineTo(px, py);
    else c.moveTo(px, py);
  }
  c.strokeStyle = css(0x222222);
  c.lineWidth = 1.2;
  c.stroke();
}

// ---------- Ollie the River Otter (swims in the river) ----------

const OTTER = { fur: 0x7a5232, belly: 0xc9a27a, dark: 0x3e2716, nose: 0x2a1a10 };

/**
 * The otter in the water, facing left: head and chest up, the rest under the
 * surface (the picture's bottom 34 px go under the water strip).
 * arm: 'hold' (the ball on its chest), 'throw' (a paw up), 'dizzy' (on its back).
 */
function otterSwim(c: Ctx, arm: 'hold' | 'throw' | 'dizzy'): void {
  const o = OTTER;
  if (arm === 'dizzy') {
    // floating on its back, belly up, tail and feet in the air
    limb(c, [[150, 112], [164, 98], [168, 86]], o.fur, 10, o.dark);
    soft(c, 98, 112, 56, 20, o.fur, o.dark);
    soft(c, 98, 104, 40, 10, o.belly);
    for (const fx of [126, 140]) soft(c, fx, 92, 5, 8, o.dark);
    // head back, swirly eyes, stars
    soft(c, 40, 102, 22, 19, o.fur, o.dark);
    soft(c, 28, 108, 12, 9, o.belly);
    dot(c, 20, 104, 3.2, o.nose);
    swirl(c, 36, 96, 5);
    swirl(c, 48, 98, 4.5);
    for (const ex of [46, 58]) soft(c, ex, 84, 5, 4, o.fur, o.dark);
    dizzyStars(c, 46, 72, 56);
    // the ball rolling on its belly
    ball(c, 104, 86, 12);
    grain(c, 170, 150, 0.04, 0, 211, 64);
    return;
  }
  // the tail out behind, just under the water
  limb(c, [[118, 130], [146, 124], [166, 128]], o.fur, 11, o.dark);
  // the body, up out of the water
  blob(c, [[60, 150], [54, 96], [70, 64], [102, 62], [122, 96], [126, 150]]);
  fillOut(c, roundX(c, 52, 126, o.fur, 0.25, -0.35), shade(o.dark, 0), 1.4);
  ellipse(c, 80, 106, 20, 34);
  c.fillStyle = rad(c, 76, 100, 2, 80, 106, 34, [[0, o.belly, 0.95], [0.7, o.belly, 0.7], [1, o.belly, 0]]);
  c.fill();
  // the head, looking back at the pet
  soft(c, 70, 50, 30, 26, o.fur, o.dark);
  for (const ex of [52, 92]) soft(c, ex, 30, 6, 5, o.fur, o.dark);
  // a pale muzzle with whiskers and a big nose
  soft(c, 50, 60, 18, 13, o.belly);
  dot(c, 38, 54, 5, o.nose);
  dot(c, 37, 52.5, 1.6, 0xffffff, 0.5);
  for (const dy of [-3, 1, 5]) line(c, [[44, 60 + dy], [22, 58 + dy * 1.6]], 0xf4eee4, 0.8, 0.8);
  line(c, [[42, 66], [48, 68], [54, 66]], o.dark, 1.4);
  eye(c, 58, 42, 4.2);
  eye(c, 78, 42, 4.2);
  // a cheeky brow
  line(c, [[52, 34], [62, 35]], o.dark, 1.6);
  if (arm === 'hold') {
    // both paws hugging the ball to its chest
    ball(c, 66, 92, 14);
    limb(c, [[96, 82], [82, 96], [72, 100]], o.fur, 8, o.dark);
    limb(c, [[62, 80], [56, 92], [62, 100]], o.fur, 8, o.dark);
  } else {
    // one paw up, flinging; the ball tucked under the other arm
    ball(c, 92, 100, 13);
    limb(c, [[104, 84], [104, 104], [94, 110]], o.fur, 8, o.dark);
    limb(c, [[62, 82], [42, 70], [30, 50]], o.fur, 8, o.dark);
    soft(c, 28, 46, 6, 6, o.fur, o.dark);
  }
  // wet shine
  line(c, [[92, 30], [100, 38]], 0xffffff, 1.6, 0.35);
  grain(c, 170, 150, 0.04, 0, 212, 64);
}

/** The otter galloping on land, facing right, the ball in its mouth. */
function otterRun(c: Ctx): void {
  const o = OTTER;
  limb(c, [[22, 52], [8, 40], [2, 30]], o.fur, 10, o.dark);
  // back legs, front legs
  limb(c, [[40, 64], [30, 80], [22, 84]], o.fur, 9, o.dark);
  limb(c, [[96, 64], [108, 80], [116, 84]], o.fur, 9, o.dark);
  blob(c, [[20, 54], [36, 36], [80, 32], [112, 42], [118, 62], [82, 72], [36, 70]]);
  fillOut(c, roundY(c, 30, 74, o.fur, 0.25, -0.35), o.dark, 1.4);
  ellipse(c, 74, 64, 34, 7);
  c.fillStyle = css(o.belly, 0.7);
  c.fill();
  limb(c, [[46, 62], [56, 80], [64, 84]], shade(o.fur, -0.12), 9, o.dark);
  limb(c, [[90, 62], [84, 80], [92, 86]], shade(o.fur, -0.12), 9, o.dark);
  // head
  soft(c, 120, 38, 20, 16, o.fur, o.dark);
  soft(c, 112, 24, 5, 4, o.fur, o.dark);
  soft(c, 134, 44, 11, 8, o.belly);
  dot(c, 142, 38, 3.4, o.nose);
  eye(c, 124, 32, 3.4);
  ball(c, 129, 46, 11);
  grain(c, 150, 90, 0.04, 0, 213, 64);
}

function paintOtter(scene: Phaser.Scene): void {
  paint(scene, 'otter-ride', 170, 150, (c) => otterSwim(c, 'hold'));
  paint(scene, 'otter-throw', 170, 150, (c) => otterSwim(c, 'throw'));
  paint(scene, 'otter-dizzy', 170, 150, (c) => otterSwim(c, 'dizzy'));
  paint(scene, 'otter-run', 150, 90, otterRun);
  // a chunk of driftwood, floating (comes at the pet faster than the river)
  paint(scene, 'boss-driftwood', 72, 34, (c) => {
    blob(c, [[4, 20], [10, 10], [40, 8], [66, 12], [70, 22], [60, 30], [20, 30]]);
    fillOut(c, roundY(c, 8, 30, 0x9a8466, 0.3, -0.4), 0x4d3f2c, 1.4);
    for (const y of [15, 21, 25]) line(c, [[14, y], [58, y + 1]], 0x6b5a42, 1, 0.7);
    soft(c, 64, 18, 5, 8, 0xc4b08e, 0x4d3f2c);
    limb(c, [[30, 10], [26, 2]], 0x8a7556, 3, 0x4d3f2c);
    grain(c, 72, 34, 0.05, 0, 214, 64);
  });
  // a sand pail bobbing in place
  paint(scene, 'boss-pail', 46, 42, (c) => {
    c.beginPath();
    c.moveTo(6, 10);
    c.lineTo(40, 10);
    c.lineTo(35, 40);
    c.lineTo(11, 40);
    c.closePath();
    fillOut(c, roundX(c, 6, 40, 0xe2463a, 0.3, -0.35), 0x7a1d16, 1.4);
    ellipse(c, 23, 10, 17, 4);
    fillOut(c, css(0x9a2a22), 0x7a1d16, 1.2);
    c.beginPath();
    c.arc(23, 12, 16, Math.PI, 0);
    c.strokeStyle = css(0x3a3a3a);
    c.lineWidth = 1.6;
    c.stroke();
    star(c, 23, 26, 6, 0xffe26a);
  });
  // a fish leaping at the pet's head (dive under it), facing left
  paint(scene, 'boss-fish', 54, 30, (c) => {
    c.beginPath();
    c.moveTo(40, 15);
    c.lineTo(54, 4);
    c.lineTo(50, 15);
    c.lineTo(54, 26);
    c.closePath();
    fillOut(c, css(0x5aa0c8), 0x1f4f6a, 1.2);
    ellipse(c, 24, 15, 20, 10);
    fillOut(c, lin(c, 0, 5, 0, 25, [[0, 0x7cc0e0], [0.5, 0x9fd6ea], [1, 0xe8f4f6]]), 0x1f4f6a, 1.3);
    line(c, [[16, 9], [24, 4], [30, 8]], 0x3f86ae, 2);
    eye(c, 11, 13, 2.6);
    line(c, [[4, 17], [8, 18]], 0x1f4f6a, 1.2);
    for (const x of [22, 30]) line(c, [[x, 11], [x + 3, 15], [x, 19]], 0x3f86ae, 1, 0.6);
  });
}

// ---------- Hoot the Night Owl (flies in the dark) ----------

const OWL = { body: 0x6e5a48, light: 0xd8c4a2, dark: 0x3b2e24, beak: 0xe0a33a, eye: 0xffc83a };

/** The owl's face: big round eyes (glowing in the dark), ear tufts and a beak. */
function owlFace(c: Ctx, x: number, y: number, dizzy: boolean): void {
  const o = OWL;
  for (const s of [-1, 1]) {
    c.beginPath();
    c.moveTo(x + s * 14, y - 14);
    c.lineTo(x + s * 22, y - 32);
    c.lineTo(x + s * 6, y - 18);
    c.closePath();
    fillOut(c, css(o.body), o.dark, 1.2);
  }
  soft(c, x, y, 28, 24, o.body, o.dark);
  // the pale face disc
  for (const s of [-1, 1]) soft(c, x + s * 11, y + 1, 12, 12, o.light);
  if (dizzy) {
    swirl(c, x - 11, y, 7.5);
    swirl(c, x + 11, y, 7.5);
  } else {
    for (const s of [-1, 1]) {
      dot(c, x + s * 11, y, 8, o.eye);
      dot(c, x + s * 11 - 2, y, 4.4, 0x1a1208);
      dot(c, x + s * 11 - 3.2, y - 1.6, 1.5, 0xffffff, 0.95);
    }
    // a scowl
    line(c, [[x - 20, y - 11], [x - 3, y - 6]], o.dark, 2.2);
    line(c, [[x + 20, y - 11], [x + 3, y - 6]], o.dark, 2.2);
  }
  c.beginPath();
  c.moveTo(x - 4, y + 8);
  c.lineTo(x + 4, y + 8);
  c.lineTo(x - 1, y + 17);
  c.closePath();
  fillOut(c, css(o.beak), shade(o.beak, -0.5), 1);
}

/** A spread wing, from the shoulder out and down (s: -1 left, 1 right; up: raised). */
function owlWing(c: Ctx, x: number, y: number, s: number, up: boolean): void {
  const o = OWL;
  const tip: [number, number] = up ? [x + s * 64, y - 40] : [x + s * 66, y + 14];
  blob(c, [[x, y - 8], [x + s * 30, y - 24 + (up ? -10 : 6)], tip, [x + s * 50, y + 22], [x + s * 18, y + 26], [x, y + 18]]);
  fillOut(c, roundY(c, y - 30, y + 26, o.body, 0.2, -0.4), o.dark, 1.3);
  for (let i = 0; i < 4; i++) {
    const t = 0.3 + i * 0.17;
    line(c, [[x + s * 10, y + 4], [x + (tip[0] - x) * t + s * 8, tip[1] * t + y * (1 - t) + 18]], shade(o.body, -0.35), 1.1, 0.7);
  }
}

/** The owl flying, facing left; the ball in its talons. throwing: one wing swept forward. */
function owlFly(c: Ctx, throwing: boolean): void {
  const o = OWL;
  owlWing(c, 92, 64, 1, !throwing);
  owlWing(c, 58, 64, -1, throwing);
  // the body
  blob(c, [[56, 50], [94, 50], [102, 86], [86, 110], [64, 110], [48, 86]]);
  fillOut(c, roundX(c, 48, 102, o.body, 0.2, -0.35), o.dark, 1.4);
  ellipse(c, 75, 90, 15, 18);
  c.fillStyle = css(o.light, 0.75);
  c.fill();
  for (const [dx, dy] of [[-6, 82], [4, 88], [-3, 96], [7, 98]]) line(c, [[75 + dx - 2, dy], [75 + dx, dy + 3], [75 + dx + 2, dy]], o.dark, 0.9, 0.6);
  owlFace(c, 72, 40, false);
  // talons round the ball
  ball(c, 76, 118, 12);
  for (const tx of [68, 84]) limb(c, [[tx, 106], [tx, 114], [tx + (tx < 76 ? -2 : 2), 120]], 0xc99a3a, 2.4, 0x6a4a14);
  grain(c, 150, 132, 0.04, 0, 221, 64);
}

function paintOwl(scene: Phaser.Scene): void {
  paint(scene, 'owl-ride', 150, 132, (c) => owlFly(c, false));
  paint(scene, 'owl-throw', 150, 132, (c) => owlFly(c, true));
  // landed in a heap on the trail, wings drooping, seeing stars
  paint(scene, 'owl-dizzy', 150, 132, (c) => {
    const o = OWL;
    for (const s of [-1, 1]) {
      blob(c, [[75 + s * 18, 80], [75 + s * 52, 98], [75 + s * 60, 126], [75 + s * 24, 128]]);
      fillOut(c, roundY(c, 80, 128, o.body, 0.15, -0.4), o.dark, 1.3);
    }
    blob(c, [[52, 72], [98, 72], [106, 112], [92, 130], [58, 130], [44, 112]]);
    fillOut(c, roundX(c, 44, 106, o.body, 0.2, -0.35), o.dark, 1.4);
    ellipse(c, 75, 108, 17, 18);
    c.fillStyle = css(o.light, 0.75);
    c.fill();
    owlFace(c, 75, 60, true);
    dizzyStars(c, 75, 26, 70);
    // the ball let go, at its feet
    ball(c, 112, 120, 11);
    grain(c, 150, 132, 0.04, 0, 222, 64);
  });
  // stealing the ball: flying low, facing right (the ball in its talons, near the ground)
  paint(scene, 'owl-run', 140, 150, (c) => {
    c.save();
    c.translate(140, 18);
    c.scale(-1, 1);
    owlFly(c, false);
    c.restore();
  });
  // the glowing eyes that show over the dark
  paint(scene, 'owl-eyes', 64, 30, (c) => {
    c.fillStyle = rad(c, 32, 15, 2, 32, 15, 32, [[0, 0xffe27a, 0.45], [1, 0xffe27a, 0]]);
    c.fillRect(0, 0, 64, 30);
    for (const s of [-1, 1]) {
      dot(c, 32 + s * 11, 15, 8, OWL.eye);
      dot(c, 32 + s * 11 - 2, 15, 4.4, 0x1a1208);
      dot(c, 32 + s * 11 - 3.2, 13.4, 1.5, 0xffffff, 0.95);
    }
  });
  // a pinecone, rolling
  paint(scene, 'boss-pinecone', 40, 46, (c) => {
    ellipse(c, 20, 24, 15, 21);
    fillOut(c, roundX(c, 5, 35, 0x8a5a2e, 0.25, -0.4), 0x3e2410, 1.3);
    for (let r = 0; r < 5; r++) {
      for (let k = 0; k < 3; k++) {
        const x = 11 + k * 9 + (r % 2) * 4;
        const y = 10 + r * 7.5;
        if (x > 33) continue;
        c.beginPath();
        c.moveTo(x - 4, y);
        c.quadraticCurveTo(x, y + 6, x + 4, y);
        c.strokeStyle = css(0x4a2c12, 0.9);
        c.lineWidth = 1.4;
        c.stroke();
      }
    }
    line(c, [[20, 4], [21, 0]], 0x5a3a1a, 2.4);
  });
  // a little heap of acorns that stays put
  paint(scene, 'boss-acorns', 58, 32, (c) => {
    const acorn = (x: number, y: number, a: number) => {
      c.save();
      c.translate(x, y);
      c.rotate(a);
      ellipse(c, 0, 3, 7, 9);
      fillOut(c, roundX(c, -7, 7, 0xb87a34, 0.3, -0.4), 0x5a3410, 1.1);
      ellipse(c, 0, -5, 8, 4.5);
      fillOut(c, css(0x7a5a34), 0x3e2a12, 1);
      line(c, [[0, -9], [1, -12]], 0x3e2a12, 1.6);
      c.restore();
    };
    acorn(12, 20, -0.4);
    acorn(46, 21, 0.5);
    acorn(29, 21, 0.1);
    acorn(21, 11, -0.2);
    acorn(37, 11, 0.3);
  });
  // a twig flying at head height, facing left
  paint(scene, 'boss-twig', 62, 26, (c) => {
    limb(c, [[4, 14], [30, 12], [58, 15]], 0x7a5432, 4, 0x3a2614);
    limb(c, [[22, 12], [32, 4]], 0x7a5432, 2.6, 0x3a2614);
    limb(c, [[40, 13], [48, 22]], 0x7a5432, 2.6, 0x3a2614);
    for (const [x, y, a] of [[32, 4, -0.6], [48, 22, 0.6], [6, 13, 3.1]] as [number, number, number][]) {
      c.save();
      c.translate(x, y);
      c.rotate(a);
      ellipse(c, 5, 0, 6, 3);
      fillOut(c, css(0x5c8a3a), 0x2e4a1c, 1);
      c.restore();
    }
    // speed lines
    for (const y of [8, 18]) line(c, [[54, y], [61, y]], 0xffffff, 1.1, 0.5);
  });
}

// ---------- Zorp's Space Saucer (the rocket chase) ----------

const UFO = { hull: 0xa9b4c6, rim: 0x6e7a90, dome: 0x9fe6ff, alien: 0x7fd65a, light: 0xffd84a };

/** The saucer: a silver disc with a glass dome and Zorp inside. tilt in radians; mood picks the face and lights. */
function saucer(c: Ctx, x: number, y: number, tilt: number, mood: 'cheeky' | 'zap' | 'dizzy'): void {
  const u = UFO;
  c.save();
  c.translate(x, y);
  c.rotate(tilt);
  // the dome and Zorp
  ellipse(c, 0, -14, 34, 30);
  c.save();
  c.clip();
  c.fillStyle = rad(c, -10, -26, 2, 0, -14, 36, [[0, 0xe8fbff, 0.9], [1, u.dome, 0.55]]);
  c.fillRect(-40, -50, 80, 50);
  // Zorp: a green head with three eyes on stalks
  soft(c, -2, -8, 15, 14, u.alien, 0x2f6a1e);
  for (const [sx, h] of [[-12, 18], [-2, 22], [8, 18]] as [number, number][]) {
    line(c, [[sx * 0.6 - 2, -18], [sx - 2, -18 - h * 0.6]], 0x2f6a1e, 3);
    line(c, [[sx * 0.6 - 2, -18], [sx - 2, -18 - h * 0.6]], u.alien, 1.6);
    if (mood === 'dizzy') swirl(c, sx - 2, -20 - h * 0.6, 4);
    else eye(c, sx - 2, -20 - h * 0.6, 4, 0x1a1a1a);
  }
  if (mood === 'zap') line(c, [[-12, -1], [-2, 3], [8, -1]], 0x2f6a1e, 1.8);
  else if (mood === 'dizzy') {
    ellipse(c, -2, 0, 4, 3);
    c.fillStyle = css(0x2f6a1e);
    c.fill();
  } else line(c, [[-12, -3], [-4, 1], [6, -4]], 0x2f6a1e, 1.8);
  c.restore();
  ellipse(c, 0, -14, 34, 30);
  c.strokeStyle = css(0xffffff, 0.6);
  c.lineWidth = 1.4;
  c.stroke();
  line(c, [[-20, -30], [-12, -36]], 0xffffff, 2.4, 0.7);
  // the disc
  ellipse(c, 0, 6, 82, 18);
  fillOut(c, lin(c, 0, -12, 0, 24, [[0, 0xe6ecf4], [0.45, u.hull], [1, u.rim]]), 0x3c4658, 1.6);
  ellipse(c, 0, 12, 46, 8);
  c.fillStyle = css(0x4a5468, 0.8);
  c.fill();
  // the lights round the rim
  for (let i = -3; i <= 3; i++) {
    const lx = i * 21;
    const ly = 8 + Math.abs(i) * -1.2;
    const col = mood === 'zap' ? (i % 2 ? 0xff5a4a : u.light) : mood === 'dizzy' ? (i % 2 ? 0x555555 : 0xff8a3a) : i % 2 ? 0x7ef0ff : u.light;
    dot(c, lx, ly, 6, col, 0.35);
    dot(c, lx, ly, 3.4, col);
  }
  c.restore();
}

function paintSaucer(scene: Phaser.Scene): void {
  // riding along with the ball held in a little claw underneath, facing left
  const ride = (mood: 'cheeky' | 'zap') => (c: Ctx) => {
    if (mood === 'zap') {
      // the zapper out the front
      limb(c, [[60, 98], [34, 104]], 0x6e7a90, 6, 0x3c4658);
      dot(c, 30, 104, 7, 0x7dff8a, 0.5);
      dot(c, 30, 104, 4, 0xeaffea);
    }
    line(c, [[96, 102], [96, 118]], 0x6e7a90, 3);
    line(c, [[88, 128], [90, 118], [102, 118], [104, 128]], 0x6e7a90, 2.4);
    ball(c, 96, 126, 11);
    saucer(c, 96, 84, mood === 'zap' ? -0.08 : 0, mood);
    grain(c, 190, 140, 0.03, 0, 231, 64);
  };
  paint(scene, 'saucer-ride', 190, 140, ride('cheeky'));
  paint(scene, 'saucer-throw', 190, 140, ride('zap'));
  paint(scene, 'saucer-dizzy', 190, 140, (c) => {
    // tilted, sputtering smoke; the claw hangs open
    for (const [sx, sy, r] of [[150, 52, 10], [164, 40, 8], [174, 28, 6]] as [number, number, number][]) soft(c, sx, sy, r, r, 0x8a8a90);
    line(c, [[96, 104], [100, 122]], 0x6e7a90, 3);
    line(c, [[90, 130], [96, 122], [108, 124], [112, 132]], 0x6e7a90, 2.4);
    saucer(c, 96, 86, 0.22, 'dizzy');
    dizzyStars(c, 92, 30, 70);
    grain(c, 190, 140, 0.03, 0, 232, 64);
  });
  // stealing the ball: hovering, its tractor beam down to the trail with the ball floating up it (facing right)
  paint(scene, 'saucer-run', 170, 200, (c) => {
    c.beginPath();
    c.moveTo(62, 70);
    c.lineTo(108, 70);
    c.lineTo(150, 200);
    c.lineTo(20, 200);
    c.closePath();
    c.fillStyle = lin(c, 0, 70, 0, 200, [[0, 0xb8fff0, 0.55], [1, 0xb8fff0, 0.12]]);
    c.fill();
    for (const y of [110, 150, 186]) {
      ellipse(c, 85, y, 26 + (y - 70) * 0.45, 4);
      c.strokeStyle = css(0xeafffa, 0.45);
      c.lineWidth = 1.2;
      c.stroke();
    }
    ball(c, 85, 184, 11);
    c.save();
    c.translate(170, 0);
    c.scale(-1, 1);
    saucer(c, 85, 52, 0, 'cheeky');
    c.restore();
  });
  // a flaming meteor zooming at the pet
  paint(scene, 'boss-meteor', 64, 44, (c) => {
    c.beginPath();
    c.moveTo(30, 8);
    c.quadraticCurveTo(54, 10, 64, 4);
    c.quadraticCurveTo(56, 22, 64, 40);
    c.quadraticCurveTo(54, 34, 30, 36);
    c.closePath();
    c.fillStyle = lin(c, 24, 0, 64, 0, [[0, 0xffd84a, 0.95], [0.5, 0xff7a2a, 0.7], [1, 0xff4a2a, 0]]);
    c.fill();
    blob(c, [[6, 20], [12, 8], [28, 4], [40, 14], [38, 32], [22, 40], [8, 34]]);
    fillOut(c, roundX(c, 4, 40, 0x8a6a5a, 0.25, -0.45), 0x3a2a22, 1.4);
    for (const [x, y, r] of [[16, 16, 4], [28, 28, 5], [30, 14, 3]] as [number, number, number][]) {
      circle(c, x, y, r);
      c.fillStyle = css(0x5a4438, 0.8);
      c.fill();
    }
  });
  // a broken satellite floating in place
  paint(scene, 'boss-junk', 62, 44, (c) => {
    for (const s of [-1, 1]) {
      c.fillStyle = lin(c, 0, 10, 0, 34, [[0, 0x4a7ad8], [1, 0x23407e]]);
      c.fillRect(31 + s * 18 - (s < 0 ? 14 : 0), 12, 14, 22);
      c.strokeStyle = css(0xd8e2f0, 0.8);
      c.lineWidth = 1;
      c.strokeRect(31 + s * 18 - (s < 0 ? 14 : 0), 12, 14, 22);
      line(c, [[31 + s * 18 - (s < 0 ? 14 : 0), 23], [31 + s * 18 + (s < 0 ? 0 : 14), 23]], 0xd8e2f0, 0.8, 0.8);
    }
    soft(c, 31, 23, 12, 13, 0xd8b04a, 0x6a5214);
    line(c, [[31, 10], [36, 0]], 0x9aa4b4, 2);
    dot(c, 37, 0, 2.6, 0xff5a4a);
  });
  // a green zap ring, at its own height
  paint(scene, 'boss-zap', 58, 28, (c) => {
    c.fillStyle = rad(c, 24, 14, 1, 24, 14, 26, [[0, 0xeaffea, 0.9], [0.5, 0x7dff8a, 0.45], [1, 0x7dff8a, 0]]);
    c.fillRect(0, 0, 58, 28);
    ellipse(c, 22, 14, 10, 12);
    c.strokeStyle = css(0x3ad85a);
    c.lineWidth = 3.4;
    c.stroke();
    ellipse(c, 22, 14, 10, 12);
    c.strokeStyle = css(0xeaffea);
    c.lineWidth = 1.4;
    c.stroke();
    for (const y of [6, 14, 22]) line(c, [[38, y], [56, y]], 0x7dff8a, 1.6, 0.6);
  });
}
