// The grown-up check (13 Dec 2026): before a purchase or a link that leaves
// the game, a player who said they're under 13 (or hasn't said) is asked to
// hand the phone to a grown-up, who answers a sum a young child can't do in
// their head. Google Play's Families policy and Apple's guidelines ask for
// this kind of check in front of purchases and links out of a game children
// may play. Passing it holds for a few minutes, so a grown-up isn't asked for
// every tap. Players 13 and over never see it.

import { needsGrownUp } from '../hero/age';

/** How long a passed check holds. */
const HOLD_MS = 5 * 60_000;
let passedAt = 0;

export type GrownUpFor = 'purchase' | 'link';

function sum(): { text: string; answer: number } {
  const a = 12 + Math.floor(Math.random() * 13); // 12-24
  const b = 3 + Math.floor(Math.random() * 6); // 3-8
  return { text: `${a} × ${b}`, answer: a * b };
}

/** Runs `next` straight away for players 13 and over, after the check otherwise. */
export function grownUpCheck(kind: GrownUpFor, next: () => void): void {
  if (!needsGrownUp() || Date.now() - passedAt < HOLD_MS) return next();
  document.querySelector('#ui .limitpop')?.remove();
  let q = sum();
  const box = document.createElement('div');
  box.className = 'limitpop grownup';
  box.setAttribute('role', 'dialog');
  box.setAttribute('aria-modal', 'true');
  box.innerHTML = `<div class="box">
      <h2>Ask a grown-up</h2>
      <p>${kind === 'purchase' ? 'This is a purchase with real money.' : 'This opens a page outside the game.'}</p>
      <p class="ask">Grown-ups: what is <b class="sum">${q.text}</b>?</p>
      <input class="answer" type="text" inputmode="numeric" pattern="[0-9]*" maxlength="4" autocomplete="off" aria-label="Answer" />
      <p class="small wrong" hidden>Not quite. Try this one.</p>
      <div class="actions">
        <button class="btn ghost close">Cancel</button>
        <button class="btn primary ok" disabled>Continue</button>
      </div>
    </div>`;
  const input = box.querySelector<HTMLInputElement>('.answer')!;
  const ok = box.querySelector<HTMLButtonElement>('.ok')!;
  const wrong = box.querySelector<HTMLElement>('.wrong')!;
  input.addEventListener('input', () => {
    input.value = input.value.replace(/\D/g, '');
    ok.disabled = !input.value;
  });
  const close = () => box.remove();
  box.querySelector('.close')!.addEventListener('click', close);
  box.addEventListener('click', (e) => {
    if (e.target === box) close();
  });
  const submit = () => {
    if (ok.disabled) return;
    if (Number(input.value) === q.answer) {
      passedAt = Date.now();
      close();
      next();
      return;
    }
    // a new sum each miss, so guessing doesn't get there
    q = sum();
    box.querySelector('.sum')!.textContent = q.text;
    input.value = '';
    ok.disabled = true;
    wrong.hidden = false;
    input.focus({ preventScroll: true });
  };
  ok.addEventListener('click', submit);
  input.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') submit();
  });
  (document.querySelector('#ui') ?? document.body).appendChild(box);
  input.focus({ preventScroll: true });
}

interface AppWindow {
  ReactNativeWebView?: { postMessage(msg: string): void };
}

/** Opens a web or mail link the way an <a> tap would have. */
function openLink(href: string): void {
  // In the phone app, the app opens it in the browser or mail app (mobile/App.tsx)
  if ((window as unknown as AppWindow).ReactNativeWebView || href.startsWith('mailto:')) {
    window.location.href = href;
    return;
  }
  window.open(href, '_blank', 'noopener');
}

let linksGated = false;

/** Every web or mail link in the game's cards goes through the check first. */
export function gateLinks(): void {
  if (linksGated) return;
  linksGated = true;
  document.addEventListener(
    'click',
    (e) => {
      const a = (e.target as Element | null)?.closest?.('a[href]');
      if (!(a instanceof HTMLAnchorElement)) return;
      const href = a.href;
      if (!/^(https?|mailto):/i.test(href) || a.hasAttribute('download')) return;
      if (!needsGrownUp() || Date.now() - passedAt < HOLD_MS) return;
      e.preventDefault();
      e.stopPropagation();
      grownUpCheck('link', () => openLink(href));
    },
    true,
  );
}
