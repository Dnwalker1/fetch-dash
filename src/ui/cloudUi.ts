// The cloud save's pop-ups (13 Dec 2026, see cloudSave.ts): "Welcome back"
// after a reinstall, and the move code for a new phone (from Settings).

import { applyCopy, claimMoveCode, makeMoveCode, type Copy, type CopySummary } from '../cloudSave';

const esc = (s: string) => s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

function popup(html: string): HTMLDivElement {
  document.querySelector('#ui .limitpop')?.remove();
  const box = document.createElement('div');
  box.className = 'limitpop cloudpop';
  box.setAttribute('role', 'dialog');
  box.setAttribute('aria-modal', 'true');
  box.innerHTML = `<div class="box">${html}</div>`;
  (document.querySelector('#ui') ?? document.body).appendChild(box);
  return box;
}

function summaryLine(s: CopySummary): string {
  const who = s.pet ? `<b>${esc(s.pet)}</b>` : 'Your pet';
  const levels = s.levelsDone === 1 ? '1 level' : `${s.levelsDone} levels`;
  return `${who} · ${levels} done · ${s.treats.toLocaleString()} treats`;
}

/** Puts the copy on this phone and starts the game again with it. */
function restore(c: Copy): void {
  applyCopy(c);
  window.location.reload();
}

/** After a reinstall: the game found this phone's saved game on goodwookie.com. */
export function openWelcomeBack(c: Copy, s: CopySummary, done: () => void): void {
  const box = popup(`
    <h2>Welcome back!</h2>
    <p>We found your saved game from this phone.</p>
    <p class="keep">${summaryLine(s)}</p>
    <div class="actions">
      <button class="btn ghost fresh">Start fresh</button>
      <button class="btn primary ok">Restore my game</button>
    </div>
    <p class="small">Start fresh replaces the saved game the next time you play.</p>`);
  box.querySelector('.ok')!.addEventListener('click', () => restore(c));
  box.querySelector('.fresh')!.addEventListener('click', () => {
    box.remove();
    done();
  });
}

/** Settings: a one-time code to carry this game to a new phone. */
export function openMoveOut(): void {
  const box = popup(`
    <h2>Move to a new phone</h2>
    <p class="status">Saving your game…</p>
    <div class="actions"><button class="btn ghost close">Close</button></div>`);
  box.querySelector('.close')!.addEventListener('click', () => box.remove());
  void makeMoveCode().then((r) => {
    if (!box.isConnected) return;
    const status = box.querySelector('.status')!;
    if ('code' in r) {
      const code = r.code.replace(/^(.{4})(.{4})$/, '$1-$2');
      status.innerHTML = `Your move code:<br><b class="movecode">${esc(code)}</b><br>
        <span class="small">On the new phone, install Fetch Dash, open <b>Settings</b>, tap <b>I have a move code</b> and type it in. It works once, for 24 hours.</span>`;
    } else {
      status.textContent = r.error === 'empty' ? 'There is no saved game to move yet. Play a level first.' : "Couldn't reach goodwookie.com. Check the internet and try again.";
    }
  });
}

/** Settings: bring a game over from another phone with its move code. */
export function openMoveIn(): void {
  const box = popup(`
    <h2>I have a move code</h2>
    <p>Type the code from your old phone.</p>
    <input class="answer movein" type="text" autocomplete="off" autocapitalize="characters" spellcheck="false" maxlength="12" placeholder="XXXX-XXXX" aria-label="Move code" />
    <p class="small note"></p>
    <div class="actions">
      <button class="btn ghost close">Cancel</button>
      <button class="btn primary ok" disabled>Find my game</button>
    </div>`);
  const input = box.querySelector<HTMLInputElement>('.movein')!;
  const ok = box.querySelector<HTMLButtonElement>('.ok')!;
  const note = box.querySelector<HTMLElement>('.note')!;
  input.addEventListener('input', () => {
    ok.disabled = input.value.replace(/[^A-Za-z0-9]/g, '').length < 8;
  });
  box.querySelector('.close')!.addEventListener('click', () => box.remove());
  ok.addEventListener('click', () => {
    ok.disabled = true;
    note.textContent = 'Looking…';
    void claimMoveCode(input.value).then((r) => {
      if (!box.isConnected) return;
      if ('error' in r) {
        note.textContent = r.error === 'bad_code' ? "That code didn't work. Check it, or make a new one on the old phone." : "Couldn't reach goodwookie.com. Check the internet and try again.";
        ok.disabled = false;
        return;
      }
      box.querySelector('.box')!.innerHTML = `
        <h2>Found it!</h2>
        <p class="keep">${summaryLine(r.summary)}</p>
        <p>This replaces the game on this phone.</p>
        <div class="actions">
          <button class="btn ghost close">Cancel</button>
          <button class="btn primary ok">Move it here</button>
        </div>`;
      box.querySelector('.close')!.addEventListener('click', () => box.remove());
      box.querySelector('.ok')!.addEventListener('click', () => restore(r.copy));
    });
  });
  input.focus({ preventScroll: true });
}
