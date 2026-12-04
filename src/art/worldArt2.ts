import Phaser from 'phaser';
import { dot, soft } from './critters';
import { circle, css, ellipse, fillOut, lin, line, paint, rrect, seeded, shade, type Ctx } from './paint';
import { hills, pine, strip, W, wrap } from './worldArt';

/**
 * Stand-in art, painted in code, for the last five of the worlds' new levels
 * (3 December): Ski Slope (25), Coral Reef (27), Mine Cart Caverns (30),
 * Asteroid Belt (33) and Comet Run (34). Scenery strips (w<art>-far and
 * w<art>-mid, 1024 px wide, tiling sideways) and the things met in the reef
 * and the asteroid belt. Same rules as worldArt.ts: the sizes the painted files
 * will be (docs/painting-list.md), and paint() steps aside for any key with a file.
 */

/** Paints the scenery strips for a level (by its art number), if it's one of these. */
export function paintWorldScenery2(scene: Phaser.Scene, art: number): void {
  SCENERY[art]?.(scene);
}

/** A big rounded rock outline (for asteroids and boulders). */
function lump(c: Ctx, x: number, y: number, rx: number, ry: number, seed: number): void {
  const r = seeded(seed);
  c.beginPath();
  const n = 11;
  for (let i = 0; i <= n; i++) {
    const a = (i / n) * Math.PI * 2;
    const k = 0.82 + r() * 0.3;
    const px = x + Math.cos(a) * rx * k;
    const py = y + Math.sin(a) * ry * k;
    if (i) c.lineTo(px, py);
    else c.moveTo(px, py);
  }
  c.closePath();
}

/** Stars scattered over an area. */
function stars(c: Ctx, w: number, h: number, n: number, seed: number): void {
  const r = seeded(seed);
  for (let i = 0; i < n; i++) dot(c, r() * w, r() * h, 0.6 + r() * 1.2, 0xffffff, 0.4 + r() * 0.6);
}

const SCENERY: Record<number, (scene: Phaser.Scene) => void> = {
  // Ski Slope: snowy peaks far off; a chalet, pines and the chairlift's towers and cable nearer
  25: (scene) => {
    strip(scene, 'w25-far', 230, (c, h) => {
      const r = seeded(250);
      for (let i = 0; i < 7; i++) {
        const x = (i / 7) * W + r() * 60;
        const peak = 60 + r() * 70;
        const w = 220 + r() * 120;
        wrap(x, w, (px) => {
          c.beginPath();
          c.moveTo(px - w / 2, h);
          c.lineTo(px, peak);
          c.lineTo(px + w / 2, h);
          c.closePath();
          c.fillStyle = lin(c, 0, peak, 0, h, [[0, 0x9aaccc], [1, 0x6a7ca0]]);
          c.fill();
          // the snow cap
          c.beginPath();
          c.moveTo(px - w * 0.16, peak + (h - peak) * 0.32);
          c.lineTo(px, peak);
          c.lineTo(px + w * 0.16, peak + (h - peak) * 0.32);
          c.lineTo(px + w * 0.06, peak + (h - peak) * 0.26);
          c.lineTo(px - w * 0.04, peak + (h - peak) * 0.36);
          c.closePath();
          c.fillStyle = css(0xf6faff);
          c.fill();
        });
      }
      hills(c, h, 40, 14, [2, 5], 0xe8f0fa, 251);
    });
    strip(scene, 'w25-mid', 150, (c, h) => {
      const r = seeded(252);
      hills(c, h, 34, 10, [3, 7], 0xf2f7fd, 253);
      // the chairlift: towers, a cable and chairs
      const towers = [90, 430, 770];
      for (const x of towers) {
        c.fillStyle = css(0x5a6270);
        c.fillRect(x - 3, 30, 6, h - 30);
        c.fillRect(x - 18, 30, 36, 5);
      }
      line(c, [[0, 34], [W, 34]], 0x3a3e48, 1.4);
      for (let x = 40; x < W; x += 110) {
        line(c, [[x, 34], [x, 50]], 0x3a3e48, 1.2);
        rrect(c, x - 9, 50, 18, 7, 2);
        c.fillStyle = css(0xd04a3a);
        c.fill();
      }
      // a chalet with a snowy roof
      for (const x of [260, 640]) {
        rrect(c, x - 34, h - 62, 68, 40, 2);
        fillOut(c, css(0x8a5a32), 0x4a2a12, 1.2);
        c.beginPath();
        c.moveTo(x - 44, h - 60);
        c.lineTo(x, h - 92);
        c.lineTo(x + 44, h - 60);
        c.closePath();
        fillOut(c, css(0xf6faff), 0x9aaccc, 1.2);
        for (const dx of [-16, 16]) {
          c.fillStyle = css(0xffd88a);
          c.fillRect(x + dx - 6, h - 52, 12, 10);
        }
      }
      for (let i = 0; i < 16; i++) {
        const x = r() * W;
        wrap(x, 30, (px) => pine(c, px, h - 18 - r() * 8, 50 + r() * 30, 0x2e5a48, 0.85));
      }
    });
  },
  // Coral Reef: blue rocks far off in the deep; coral, sea fans and kelp nearer
  27: (scene) => {
    strip(scene, 'w27-far', 200, (c, h) => {
      const r = seeded(270);
      // shafts of light from the surface
      for (let i = 0; i < 6; i++) {
        const x = r() * W;
        wrap(x, 80, (px) => {
          c.beginPath();
          c.moveTo(px - 20, 0);
          c.lineTo(px + 20, 0);
          c.lineTo(px + 70, h);
          c.lineTo(px - 10, h);
          c.closePath();
          c.fillStyle = lin(c, 0, 0, 0, h, [[0, 0xbff4ff, 0.18], [1, 0xbff4ff, 0]]);
          c.fill();
        });
      }
      hills(c, h, 70, 30, [2, 5, 9], lin(c, 0, 80, 0, h, [[0, 0x2a7aa0], [1, 0x1a5a80]]), 271);
      hills(c, h, 36, 18, [3, 7], 0x1e6a8e, 272);
    });
    strip(scene, 'w27-mid', 150, (c, h) => {
      const r = seeded(273);
      hills(c, h, 22, 8, [4, 9], 0xe0c890, 274);
      const corals = [0xff7a8a, 0xffa24a, 0xb070e0, 0xff5aa0, 0xffd04a];
      for (let i = 0; i < 22; i++) {
        const x = r() * W;
        const col = corals[i % corals.length];
        const kind = i % 3;
        wrap(x, 50, (px) => {
          const base = h - 16;
          if (kind === 0) {
            // branching coral
            const branch = (x0: number, y0: number, len: number, a: number, d: number): void => {
              const x1 = x0 + Math.cos(a) * len;
              const y1 = y0 + Math.sin(a) * len;
              line(c, [[x0, y0], [x1, y1]], col, 5 - d, 1);
              if (d < 3) {
                branch(x1, y1, len * 0.7, a - 0.45, d + 1);
                branch(x1, y1, len * 0.7, a + 0.45, d + 1);
              }
            };
            branch(px, base, 26, -Math.PI / 2, 0);
          } else if (kind === 1) {
            // brain coral
            ellipse(c, px, base - 10, 22, 16);
            fillOut(c, css(col), shade(col, -0.45), 1.2);
            for (let k = -2; k <= 2; k++) line(c, [[px - 16, base - 10 + k * 5], [px, base - 13 + k * 5], [px + 16, base - 10 + k * 5]], shade(col, -0.3), 1.2, 0.7);
          } else {
            // kelp
            for (let k = 0; k < 3; k++) {
              const kx = px + (k - 1) * 8;
              const top = base - 60 - r() * 50;
              c.beginPath();
              c.moveTo(kx, base);
              for (let y = base; y > top; y -= 10) c.lineTo(kx + Math.sin(y / 14 + k) * 6, y);
              c.strokeStyle = css(0x3a8a4a);
              c.lineWidth = 4;
              c.stroke();
            }
          }
        });
      }
      for (let i = 0; i < 30; i++) dot(c, r() * W, r() * (h - 40), 1.5 + r() * 2.5, 0xdff8ff, 0.5);
    });
  },
  // Mine Cart Caverns: a rocky mountain with the mine's mouth and a trestle; cave walls with timber and old carts nearer
  30: (scene) => {
    strip(scene, 'w30-far', 230, (c, h) => {
      hills(c, h, 150, 40, [1, 3, 6], lin(c, 0, 30, 0, h, [[0, 0x8a7a6a], [1, 0x5a4a3e]]), 300);
      hills(c, h, 70, 18, [2, 5], 0x6a5a4c, 301);
      // the mine's mouth with a timber frame
      for (const x of [300, 820]) {
        ellipse(c, x, h - 40, 46, 44);
        c.fillStyle = css(0x140e0a);
        c.fill();
        c.fillStyle = css(0x8a5a32);
        c.fillRect(x - 50, h - 88, 100, 10);
        c.fillRect(x - 50, h - 88, 10, 80);
        c.fillRect(x + 40, h - 88, 10, 80);
      }
      // a wooden trestle
      for (let x = 480; x < 700; x += 24) {
        line(c, [[x, h - 70], [x + 12, h - 10]], 0x6a4424, 2);
        line(c, [[x + 24, h - 70], [x + 12, h - 10]], 0x6a4424, 2);
      }
      line(c, [[470, h - 72], [710, h - 72]], 0x4a3018, 4);
    });
    strip(scene, 'w30-mid', 150, (c, h) => {
      const r = seeded(302);
      hills(c, h, 60, 20, [3, 7], 0x4a3e36, 303);
      for (let x = 60; x < W; x += 200) {
        c.fillStyle = css(0x7a5030);
        c.fillRect(x, h - 100, 10, 100);
        c.fillRect(x + 70, h - 100, 10, 100);
        c.fillRect(x - 4, h - 104, 88, 10);
        // a lantern
        dot(c, x + 40, h - 84, 14, 0xffc860, 0.25);
        dot(c, x + 40, h - 84, 4, 0xffe0a0);
      }
      for (let i = 0; i < 18; i++) {
        const x = r() * W;
        const cols = [0x7ad8ff, 0xc08aff, 0x8affc8];
        wrap(x, 10, (px) => {
          c.beginPath();
          c.moveTo(px, h - 30 - r() * 40);
          c.lineTo(px + 5, h - 20);
          c.lineTo(px - 5, h - 20);
          c.closePath();
          c.fillStyle = css(cols[i % 3], 0.85);
          c.fill();
        });
      }
    });
  },
  // Asteroid Belt: a ringed planet and far rocks; a band of tumbling rocks nearer
  33: (scene) => {
    strip(scene, 'w33-far', 260, (c, h) => {
      stars(c, W, h, 120, 330);
      // a big ringed planet
      const x = 700;
      const y = 120;
      circle(c, x, y, 70);
      c.fillStyle = lin(c, x - 70, y - 70, x + 70, y + 70, [[0, 0xe0a8f0], [1, 0x6a3a8a]]);
      c.fill();
      ellipse(c, x, y, 130, 22, -0.25);
      c.strokeStyle = css(0xf0d8ff, 0.8);
      c.lineWidth = 5;
      c.stroke();
      const r = seeded(331);
      for (let i = 0; i < 26; i++) {
        lump(c, r() * W, h - 20 - r() * 120, 6 + r() * 14, 5 + r() * 10, 400 + i);
        c.fillStyle = css(0x5a5068, 0.85);
        c.fill();
      }
    });
    strip(scene, 'w33-mid', 140, (c, h) => {
      const r = seeded(332);
      for (let i = 0; i < 20; i++) {
        const x = r() * W;
        const rx = 14 + r() * 30;
        wrap(x, rx + 4, (px) => {
          lump(c, px, h - 20 - r() * 90, rx, rx * 0.75, 500 + i);
          fillOut(c, lin(c, px - rx, 0, px + rx, 0, [[0, 0x9a8a7a], [1, 0x4a3e36]]), 0x2a2420, 1.4);
        });
      }
    });
  },
  // Comet Run: deep space with a glowing comet tail streaming off; icy ridges nearer
  34: (scene) => {
    strip(scene, 'w34-far', 240, (c, h) => {
      stars(c, W, h, 140, 340);
      // the comet's tail glowing over the horizon
      c.fillStyle = lin(c, 0, 0, W, 0, [[0, 0x9af0ff, 0], [0.5, 0x9af0ff, 0.25], [1, 0x9af0ff, 0]]);
      c.beginPath();
      c.moveTo(0, h - 40);
      c.quadraticCurveTo(W / 2, h - 160, W, h - 40);
      c.lineTo(W, h - 10);
      c.quadraticCurveTo(W / 2, h - 110, 0, h - 10);
      c.closePath();
      c.fill();
      // a little blue planet
      circle(c, 220, 70, 26);
      c.fillStyle = lin(c, 200, 50, 246, 96, [[0, 0x8ac8ff], [1, 0x2a5aa0]]);
      c.fill();
      hills(c, h, 30, 16, [2, 6], 0x8a9ad6, 341);
    });
    strip(scene, 'w34-mid', 140, (c, h) => {
      const r = seeded(342);
      hills(c, h, 50, 22, [3, 7, 13], lin(c, 0, 60, 0, h, [[0, 0xdaf4ff], [1, 0x8ab0e0]]), 343);
      // ice spires
      for (let i = 0; i < 14; i++) {
        const x = r() * W;
        const hh = 30 + r() * 50;
        wrap(x, 14, (px) => {
          c.beginPath();
          c.moveTo(px - 10, h - 30);
          c.lineTo(px, h - 30 - hh);
          c.lineTo(px + 10, h - 30);
          c.closePath();
          fillOut(c, lin(c, px - 10, 0, px + 10, 0, [[0, 0xffffff], [1, 0x9ac8f0]]), 0x6a8ac0, 1);
        });
      }
    });
  },
};

/** The things met swimming in the reef and flying the asteroid belt (small, so all of them, once). */
export function paintWorldProps2(scene: Phaser.Scene): void {
  // a jellyfish: a pink bell and wavy tentacles
  paint(scene, 'jelly', 50, 60, (c) => {
    for (let i = 0; i < 5; i++) {
      const x = 10 + i * 7.5;
      c.beginPath();
      c.moveTo(x, 26);
      for (let y = 26; y < 58; y += 4) c.lineTo(x + Math.sin(y / 5 + i) * 3, y);
      c.strokeStyle = css(0xf08ac8, 0.85);
      c.lineWidth = 2;
      c.stroke();
    }
    c.beginPath();
    c.moveTo(3, 28);
    c.quadraticCurveTo(4, 2, 25, 2);
    c.quadraticCurveTo(46, 2, 47, 28);
    c.quadraticCurveTo(25, 34, 3, 28);
    c.closePath();
    fillOut(c, lin(c, 0, 2, 0, 30, [[0, 0xffc8ec, 0.95], [1, 0xe070b8, 0.9]]), 0x9a3a7a, 1.4);
    ellipse(c, 17, 11, 7, 4, -0.4);
    c.fillStyle = css(0xffffff, 0.6);
    c.fill();
    dot(c, 19, 20, 2, 0x3a1a2a);
    dot(c, 31, 20, 2, 0x3a1a2a);
  });
  // a pufferfish, puffed up, facing left
  paint(scene, 'puffer', 52, 46, (c) => {
    // fins and tail
    c.beginPath();
    c.moveTo(42, 23);
    c.lineTo(52, 14);
    c.lineTo(52, 32);
    c.closePath();
    fillOut(c, css(0xf0c040), 0x8a5a10, 1.2);
    // spines
    for (let i = 0; i < 16; i++) {
      const a = (i / 16) * Math.PI * 2;
      line(c, [[24 + Math.cos(a) * 17, 23 + Math.sin(a) * 17], [24 + Math.cos(a) * 22, 23 + Math.sin(a) * 22]], 0x8a6a20, 1.6);
    }
    circle(c, 24, 23, 18);
    fillOut(c, lin(c, 0, 5, 0, 41, [[0, 0xffe070], [0.6, 0xf0c040], [1, 0xfff4c8]]), 0x8a5a10, 1.4);
    for (let i = 0; i < 6; i++) dot(c, 18 + (i % 3) * 8, 12 + Math.floor(i / 3) * 7, 1.6, 0xa87a20);
    soft(c, 14, 20, 5, 5, 0xffffff, 0x3a2a10, 1);
    dot(c, 13, 20, 2.4, 0x1a1a1a);
    ellipse(c, 9, 29, 3, 2);
    c.fillStyle = css(0xd05a3a);
    c.fill();
  });
  // a lumpy space rock
  paint(scene, 'asteroid', 70, 60, (c) => {
    lump(c, 35, 30, 32, 27, 77);
    fillOut(c, lin(c, 5, 5, 65, 55, [[0, 0xa8988a], [0.5, 0x7a6a5e], [1, 0x4a3e36]]), 0x2a2018, 1.8);
    const r = seeded(78);
    for (let i = 0; i < 5; i++) {
      const x = 16 + r() * 38;
      const y = 14 + r() * 30;
      const rr = 3 + r() * 6;
      ellipse(c, x, y, rr, rr * 0.8);
      c.fillStyle = css(0x4a3e36, 0.7);
      c.fill();
      c.beginPath();
      c.ellipse(x, y, rr, rr * 0.8, 0, Math.PI * 1.1, Math.PI * 1.9);
      c.strokeStyle = css(0xd8c8b8, 0.6);
      c.lineWidth = 1.2;
      c.stroke();
    }
  });
  // a fuel cell: a glowing green canister
  paint(scene, 'fuel-cell', 34, 44, (c) => {
    const g = c.createRadialGradient(17, 24, 2, 17, 24, 22);
    g.addColorStop(0, css(0x9aff9a, 0.6));
    g.addColorStop(1, css(0x9aff9a, 0));
    c.fillStyle = g;
    c.fillRect(0, 0, 34, 44);
    rrect(c, 9, 8, 16, 32, 5);
    fillOut(c, lin(c, 9, 0, 25, 0, [[0, 0x8affa0], [0.5, 0x3ad870], [1, 0x1a8a40]]), 0x0a4a20, 1.4);
    rrect(c, 12, 3, 10, 6, 2);
    fillOut(c, css(0xc8ccd4), 0x4a4e58, 1.2);
    // a lightning bolt
    c.beginPath();
    c.moveTo(19, 13);
    c.lineTo(13, 25);
    c.lineTo(17, 25);
    c.lineTo(15, 35);
    c.lineTo(22, 21);
    c.lineTo(18, 21);
    c.closePath();
    c.fillStyle = css(0xfff8c0);
    c.fill();
  });
}
