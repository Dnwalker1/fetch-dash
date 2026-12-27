// Android's Back button (or back swipe) in the phone app (10 Dec 2026).
//
// Without this, Back closed the app straight away, even in the middle of a
// run. Now the app (mobile/App.tsx) asks the game first, and Back works the
// way Android players expect:
// - a card or pop-up with a close or back button: Back presses it (the pet
//   maker steps back, a card over the home screen closes, the trail map goes
//   home, a run's end card opens the trail map)
// - a run or bonus game under way: Back pauses it (tap to carry on)
// - a 3D run (src/three3d/runner.ts): Back pauses it, and closes its start card or its "didn't load" card
// - the home screen, the title screen (or a card with no way back): Back leaves the app, as usual
// The Save me! card is left alone, so a stray Back never throws a run away.

import type Phaser from 'phaser';

interface AppWindow {
  ReactNativeWebView?: { postMessage(msg: string): void };
  __fdBack?: () => void;
}

/** The buttons Back presses, most specific first (the first one showing wins). */
const BACK_BUTTONS = [
  '#fd3d.running .pause', // a 3D run: pause it
  '#fd3d.start .quit', // a 3D boss chase's start card
  '#fd3d .failed + br + .go', // "3D didn't load": OK
  '.btn.ghost.close', // "Back to the game" on the free-portrait limit pop-up
  '[data-note-close]', // a note inside a card ("OK")
  '#ui .round.close', // the × on a card over the home screen
  '#ui .homebtn', // "‹ Home" on the trail map
  '#ui .round.back', // the pet maker opened from home: save and go back
  '#ui .btn.ghost[data-step]', // the pet maker: "‹ Back" a step
  '#ui .btn.ghost.back', // the pet maker's first step, opened from home
  '#ui .levels-btn', // a run's end card: the trail map
];

function showing(el: Element): el is HTMLElement {
  return el instanceof HTMLElement && el.offsetParent !== null && !(el as HTMLButtonElement).disabled;
}

/** Leaves the app (the app closes itself when told to). */
function leave(): void {
  try {
    (window as unknown as AppWindow).ReactNativeWebView?.postMessage(JSON.stringify({ fd: 'app', type: 'exit' }));
  } catch {
    // (not in the app: nothing to leave)
  }
}

export function backButton(game: Phaser.Game): void {
  (window as unknown as AppWindow).__fdBack = () => {
    for (const sel of BACK_BUTTONS) {
      const el = Array.from(document.querySelectorAll(sel)).find(showing);
      if (el) {
        el.click();
        return;
      }
    }
    // a 3D run that's loading, paused or just over: nothing to do, and never out of the app
    const run3d = document.getElementById('fd3d');
    if (run3d && run3d.style.display === 'block') return;
    const ui = document.getElementById('ui');
    if (ui && ui.childElementCount > 0) {
      // nothing to close (the home screen, the title): Back leaves, as in any app. Save me! stays put.
      if (!ui.querySelector('.saveme')) leave();
      return;
    }
    // a run, a bonus game or the sky run: pause it (each scene's own pause, which does nothing if it can't)
    let paused = false;
    for (const s of game.scene.getScenes(true)) {
      const p = (s as unknown as { pause?: () => void }).pause;
      if (typeof p === 'function') {
        p.call(s);
        paused = true;
      }
    }
    if (!paused) leave();
  };
}
