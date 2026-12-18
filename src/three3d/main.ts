// The 3D test page (3d.html): Park Trail on its own, with a choice of camera.
// ?pet=<name> plays another model from public/art/3d/.
import { card, play3d, preview3d, type View3d } from './runner';

const pet = (new URLSearchParams(location.search).get('pet') || 'chihuahua').replace(/[^a-z0-9_-]/gi, '');

function choose(): void {
  card(
    `<h1>Park Trail in 3D</h1>
    <p>Tap to jump · swipe down to slide · swipe up to call your pet back from a squirrel.</p>
    <p><b>Behind</b>: run into the screen, swipe left/right for lanes. <b>Side</b>: 2.5D, one line like the 2D levels.</p>
    <p>Keyboard: Space, ↓, ↑ (← → for lanes)</p>
    <button data-v="behind">Play behind</button> <button data-v="side">Play from the side</button>`,
    '',
    () => undefined,
  );
  document.querySelectorAll<HTMLElement>('button[data-v]').forEach((b) =>
    b.addEventListener('click', (e) => {
      e.stopPropagation();
      run(b.dataset.v === 'side' ? 'side' : 'behind');
    }),
  );
}

async function run(view: View3d): Promise<void> {
  const r = await play3d({ view, pet, standIn: true });
  const stars = r.won ? 1 + (r.treatsTotal && r.treats / r.treatsTotal >= 0.7 ? 1 : 0) + (r.bumps === 0 ? 1 : 0) : 0;
  card(
    r.won
      ? `<h1>Caught it! ${'⭐'.repeat(stars)}${'☆'.repeat(3 - stars)}</h1><p>Treats ${r.treats}/${r.treatsTotal} · bumps ${r.bumps}</p>`
      : `<h1>${r.quit ? 'Stopped' : 'Ouch!'}</h1><p>You made it ${r.meters} m of 600 m.</p>`,
    'Run again',
    choose,
  );
}

card('<h1>Loading…</h1>', '', () => undefined);
preview3d({ view: 'side', pet }).then(choose);
