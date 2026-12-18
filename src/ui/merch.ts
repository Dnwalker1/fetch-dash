// The merch funnel (review action 2, Dec 14 2026).
//
// Three parts:
// - Every link to the Design Your Pet shop carries where in the game it was
//   tapped (utm_campaign), and each tap is counted (shop_tap). goodwookie.com
//   counts the visits, carts and orders that come from the game (the Wix
//   paste pack in project files, merch-funnel), so the whole path from tap to
//   order can be read.
// - The shirt shows up at moments of pride (a boss beaten, the Boss Tower
//   won, a Daily Trail streak of 7), not only on the Merch card.
// - Players under 18 don't get a shop button. They get "Show a grown-up":
//   a card with the shirt, a QR code a grown-up can scan with their own
//   phone, and a picture to send them with the link on it.

import qrcode from 'qrcode-generator';
import { track } from '../analytics';
import { loadPet } from '../art/pets';
import { loadAgeBand } from '../hero/age';
import { loadImage } from '../hero/api';
import { displayName, loadHero, shirtDesignId, shirtLinksOn, type Hero } from '../hero/store';
import { sharePicture, shareLabel } from '../share';

export const SHOP = 'https://www.goodwookie.com/design-your-pet';
/** What a grown-up reads on the picture and the card (the QR code holds the full address). */
const SHOP_SHORT = 'goodwookie.com/design-your-pet';

const esc = (s: string) => s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

/** The shop with where it was tapped (utm_campaign), for the statistics on both sides. */
export function shopUrl(where: string): string {
  return `${SHOP}?utm_source=fetch-dash&utm_medium=game&utm_campaign=${encodeURIComponent(where)}`;
}

/**
 * The shop link for this hero: the player's own portrait opened on a shirt
 * when the server still has it (8 Dec 2026), the Design Your Pet page otherwise.
 */
export function heroShopUrl(hero: Hero | null, where: string): { href: string; portrait: boolean } {
  const id = shirtLinksOn() ? shirtDesignId(hero) : undefined;
  if (!id) return { href: shopUrl(where), portrait: false };
  return { href: `${SHOP}?design=${encodeURIComponent(id)}&utm_source=fetch-dash&utm_medium=game&utm_campaign=${encodeURIComponent(`${where}-portrait`)}`, portrait: true };
}

/** Players who said they're under 18 are sent to a grown-up instead of the shop. */
export function kidMerch(): boolean {
  const band = loadAgeBand();
  return band === 'under13' || band === '13-17';
}

/**
 * The end cards' shop button. Under 18: "Show a grown-up" (opens the
 * grown-up card). Otherwise the shop link.
 */
export function shopButton(hero: Hero | null, name: string, where: string): string {
  if (kidMerch()) return `<button class="btn gold growncall" data-where="${esc(where)}">👪 Show a grown-up</button>`;
  const { href, portrait } = heroShopUrl(hero, where);
  return `<a class="btn gold" href="${esc(href)}" target="_blank" rel="noopener">${portrait ? `Put ${esc(name)} on a shirt →` : 'Shop Design Your Pet →'}</a>`;
}

/** The words over the shop button: shorter for a grown-up, who reads them on the grown-up card. */
export function shopLine(hero: Hero | null, name: string, proud?: string): string {
  if (kidMerch()) return `${proud ? `${proud} ` : ''}A grown-up can put ${esc(name)} on a shirt, sticker or poster.`;
  if (proud) return `${proud} Put ${esc(name)} on a shirt.`;
  return hero?.portrait ? `Love this portrait? Put ${esc(name)} on a shirt, sticker or poster.` : `Turn ${esc(name)} into art for a shirt, sticker or poster.`;
}

/** A little shirt with the hero portrait on it (or the example portrait when there's none yet). */
export function shirtPreview(hero: Hero | null, cls = 'mini'): string {
  const pic = hero?.portrait ?? './hero-example.webp';
  return `<div class="shirt ${cls}"><svg viewBox="0 0 200 200" aria-hidden="true"><path d="M68 18 22 42l14 42 20-10v110h88V74l20 10 14-42-46-24q-10 18-32 18T68 18z" fill="#26323d" stroke="#16202a" stroke-width="4" stroke-linejoin="round"/></svg><img class="onshirt" src="${esc(pic)}" alt="" />${hero?.portrait ? '' : '<span class="tag">Example</span>'}</div>`;
}

/** Counted once each time a card shows the shirt or the shop button. */
export function merchOffer(where: string, proud = false): void {
  track('merch_offer', { where, proud, kid: kidMerch() });
}

// ---------- the grown-up card ----------

function qrSvg(text: string): string {
  const q = qrcode(0, 'M');
  q.addData(text);
  q.make();
  return q.createSvgTag({ cellSize: 4, margin: 2, scalable: true });
}

/** Opens the "Show a grown-up" card over the end card. */
export function openGrownUp(where: string): void {
  const hero = loadHero();
  const species = loadPet().species;
  const name = displayName(hero, species);
  const { href } = heroShopUrl(hero, `${where}-grownup`);
  track('grownup_open', { where });
  document.querySelector('#ui .limitpop')?.remove();
  const box = document.createElement('div');
  box.className = 'limitpop grownshirt';
  box.setAttribute('role', 'dialog');
  box.setAttribute('aria-modal', 'true');
  box.innerHTML = `<div class="box">
      <h2>👪 For a grown-up</h2>
      <div class="gsrow">
        ${shirtPreview(hero, 'gs')}
        <div class="qr" aria-label="QR code for the Design Your Pet shop">${qrSvg(href)}</div>
      </div>
      <p>Grown-ups: ${hero?.portrait ? `put ${esc(name)}'s hero portrait` : `turn a photo of ${esc(name)} into art and put it`} on a shirt, sticker or poster. Scan the code with your phone, or go to <b>${SHOP_SHORT}</b>.</p>
      <div class="actions">
        <button class="btn ghost close">Close</button>
        <button class="btn primary send">📤 Send to a grown-up</button>
      </div>
      <p class="small"><a class="shoplink" href="${esc(href)}" target="_blank" rel="noopener">Grown-ups: open the shop here</a></p>
    </div>`;
  const close = () => box.remove();
  box.querySelector('.close')!.addEventListener('click', close);
  box.addEventListener('click', (e) => {
    if (e.target === box) close();
  });
  const send = box.querySelector<HTMLButtonElement>('.send')!;
  send.textContent = `📤 ${shareLabel() === 'Save picture' ? 'Save the picture' : 'Send to a grown-up'}`;
  send.addEventListener('click', () => {
    send.disabled = true;
    track('grownup_send', { where });
    void grownUpPicture(hero, name, href)
      .then((c) => sharePicture(c, `${name.replace(/[^\w-]+/g, '-') || 'pet'}-shirt.jpg`, `Can we put ${name} on a shirt?`, `grownup-${where}`))
      .catch(() => false)
      .finally(() => {
        send.disabled = false;
      });
  });
  (document.querySelector('#ui') ?? document.body).appendChild(box);
}

/** The picture a player sends a grown-up: the shirt, the question, and the link as a QR code. */
async function grownUpPicture(hero: Hero | null, name: string, href: string): Promise<HTMLCanvasElement> {
  const W = 1080;
  const H = 1350;
  const c = document.createElement('canvas');
  c.width = W;
  c.height = H;
  const g = c.getContext('2d')!;
  g.fillStyle = '#fbf6ea';
  g.fillRect(0, 0, W, H);
  g.strokeStyle = '#c79a3e';
  g.lineWidth = 18;
  g.strokeRect(9, 9, W - 18, H - 18);
  const text = (s: string, y: number, size: number, color = '#16202a', weight = 'bold') => {
    g.font = `${weight} ${size}px Arial, sans-serif`;
    g.fillStyle = color;
    g.textAlign = 'center';
    let t = s;
    while (g.measureText(t).width > W - 120 && t.length > 4) t = `${t.slice(0, -2)}…`;
    g.fillText(t, W / 2, y);
  };
  const logo = await loadImage('art/logo.webp').catch(() => undefined);
  if (logo) {
    const lw = 360;
    g.drawImage(logo, (W - lw) / 2, 40, lw, (lw * logo.naturalHeight) / logo.naturalWidth);
  }
  text(`Can we put ${name} on a shirt?`, 300, 58);
  // the shirt, with the portrait on its chest
  const sx = 80;
  const sy = 360;
  const s = 520 / 200;
  g.save();
  g.translate(sx, sy);
  g.scale(s, s);
  g.fillStyle = '#26323d';
  g.strokeStyle = '#16202a';
  g.lineWidth = 4;
  g.lineJoin = 'round';
  const shirt = new Path2D('M68 18 22 42l14 42 20-10v110h88V74l20 10 14-42-46-24q-10 18-32 18T68 18z');
  g.fill(shirt);
  g.stroke(shirt);
  g.restore();
  const pic = await loadImage(hero?.portrait ?? './hero-example.webp').catch(() => undefined);
  if (pic) {
    const pw = 0.38 * 520;
    const ph = (pw * pic.naturalHeight) / pic.naturalWidth;
    g.drawImage(pic, sx + 0.31 * 520, sy + 0.27 * 520, pw, ph);
  }
  // (no portrait yet: the one on the shirt is an example, so it says so)
  if (!hero?.portrait) {
    g.font = 'bold 30px Arial, sans-serif';
    g.textAlign = 'center';
    g.fillStyle = '#5b6670';
    g.fillText('Example', sx + 260, sy + 560);
  }
  // the QR code, on white with a quiet margin
  const q = qrcode(0, 'M');
  q.addData(href);
  q.make();
  const n = q.getModuleCount();
  const box = 380;
  const qx = W - 80 - box;
  const qy = 430;
  g.fillStyle = '#fff';
  g.fillRect(qx - 20, qy - 20, box + 40, box + 40);
  const cell = box / n;
  g.fillStyle = '#16202a';
  for (let r = 0; r < n; r++) for (let col = 0; col < n; col++) if (q.isDark(r, col)) g.fillRect(qx + col * cell, qy + r * cell, Math.ceil(cell), Math.ceil(cell));
  g.textAlign = 'center';
  g.fillStyle = '#5b6670';
  g.font = 'bold 34px Arial, sans-serif';
  g.fillText('Scan me', qx + box / 2, qy + box + 70);
  text(hero?.portrait ? `${name}'s hero portrait goes on a shirt, sticker or poster.` : `A photo of ${name} becomes art for a shirt, sticker or poster.`, 1010, 36, '#16202a', 'normal');
  text(SHOP_SHORT, 1090, 46, '#8a5a12');
  text('Design Your Pet by Goodwookie · from Fetch Dash', 1250, 30, '#5b6670', 'normal');
  return c;
}

let wired = false;

/**
 * Once, when the game loads: counts every tap on a shop link (shop_tap, with
 * where it was), and opens the grown-up card from any "Show a grown-up" button.
 */
export function wireMerch(): void {
  if (wired) return;
  wired = true;
  document.addEventListener(
    'click',
    (e) => {
      const el = e.target as Element | null;
      const a = el?.closest?.('a[href]');
      if (a instanceof HTMLAnchorElement && /goodwookie\.com\/design-your-pet|designyourpet|design-your-pet-by-goodwookie/i.test(a.href)) {
        let where = '';
        try {
          const u = new URL(a.href);
          where = u.searchParams.get('utm_campaign') ?? (u.hostname.includes('apple') ? 'app-store' : u.hostname.includes('play.google') ? 'play-store' : '');
        } catch {
          // not a full address: counted without a place
        }
        track('shop_tap', { where, portrait: /[?&]design=/.test(a.href), kid: kidMerch() });
        return;
      }
      const b = el?.closest?.('.growncall');
      if (b instanceof HTMLElement) {
        e.preventDefault();
        openGrownUp(b.dataset.where || 'card');
      }
    },
    true,
  );
}
