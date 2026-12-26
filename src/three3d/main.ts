// The 3D test page (3d.html): the World 1 levels on their own, with a choice of level and camera.
// ?pet=<name> plays another model from public/art/3d/; ?level=<art> starts on that level's card.
import { card, petMotion, play3d, preview3d, setPetMotion, type View3d } from './runner';
import { LEVELS3D } from './levels3d';
import type { Boss3d } from './runner';

const q = new URLSearchParams(location.search);
let pet = (q.get('pet') || 'chihuahua').replace(/[^a-z0-9_-]/gi, '');
/** The stock 3D pets (models site <name>.glb), as the pet maker's bodies map to them. */
const PETS: [string, string][] = [['chihuahua', 'Chihuahua'], ['chewy', 'Chewy'], ['lab', 'Lab'], ['golden', 'Golden'], ['gsd', 'Shepherd'],
  ['frenchie', 'Frenchie'], ['doodle', 'Doodle'], ['doxie', 'Dachshund'], ['beagle', 'Beagle'], ['bulldog', 'Bulldog'], ['corgi', 'Corgi'], ['cat_ginger', 'Cat']];
const NAMES: Record<number, string> = { 1: 'Park Trail', 24: 'Dog Show Agility', 13: 'Open Meadow', 2: 'Hilltop Trail', 4: 'Main Street' };
const GOALS: Record<number, number> = { 1: 600, 24: 750, 13: 900, 2: 950, 4: 975 };

document.head.insertAdjacentHTML('beforeend', '<style>.pets button.on, button[data-motion].on { outline: 3px solid #ffd54a; }</style>');

function choose(): void {
  card(
    `<h1>World 1 in 3D</h1>
    <p>Tap or swipe up to jump · swipe down to slide · swipe left/right for lanes (behind view) · hold to stop at a sniff spot or a neighbor · the paw button calls your pet back.</p>
    <p>Keyboard: Space or ↑, ↓, ← →, hold ← to stop, C to call</p>
    <p><b>Natural motion:</b> <button data-motion="on"${petMotion() ? ' class="on"' : ''}>On</button>
      <button data-motion="off"${petMotion() ? '' : ' class="on"'}>Off (Meshy clips as they come)</button></p>
    <p class="pets"><b>Pet:</b> ${PETS.map(([id, label]) => `<button data-pet="${id}"${id === pet ? ' class="on"' : ''}>${label}</button>`).join(' ')}</p>
    ${LEVELS3D.map((l, i) => `<p><b>${i + 1}. ${NAMES[l.art]}</b> <button data-a="${l.art}" data-v="${l.view}">Play (${l.view})</button>
      <button data-a="${l.art}" data-v="${l.view === 'side' ? 'behind' : 'side'}">${l.view === 'side' ? 'behind' : 'side'}</button></p>`).join('')}
    <p><b>Boss: Bandit</b> <button data-boss="bandit" data-v="side">Chase (side)</button> <button data-boss="bandit" data-v="behind">behind</button></p>`,
    '',
    () => undefined,
  );
  document.querySelectorAll<HTMLElement>('button[data-pet]').forEach((b) =>
    b.addEventListener('click', (e) => {
      e.stopPropagation();
      pet = b.dataset.pet!;
      document.querySelectorAll('button[data-pet]').forEach((x) => x.classList.toggle('on', x === b));
      preview3d({ level: 1, pet });
    }),
  );
  document.querySelectorAll<HTMLElement>('button[data-motion]').forEach((b) =>
    b.addEventListener('click', (e) => {
      e.stopPropagation();
      setPetMotion(b.dataset.motion === 'on');
      document.querySelectorAll('button[data-motion]').forEach((x) => x.classList.toggle('on', x === b));
      preview3d({ level: 1, pet });
    }),
  );
  document.querySelectorAll<HTMLElement>('button[data-v]').forEach((b) =>
    b.addEventListener('click', (e) => {
      e.stopPropagation();
      const v = b.dataset.v === 'side' ? 'side' : 'behind';
      if (b.dataset.boss) chase(b.dataset.boss, v);
      else run(Number(b.dataset.a), v);
    }),
  );
}

async function run(level: number, view: View3d): Promise<void> {
  const goal = GOALS[level] ?? 600;
  const r = await play3d({ level, view, pet, goal, standIn: true });
  const stars = r.won ? 1 + (r.treatsTotal && r.treats / r.treatsTotal >= 0.7 ? 1 : 0) + (r.bumps === 0 ? 1 : 0) : 0;
  card(
    r.won
      ? `<h1>Caught it! ${'⭐'.repeat(stars)}${'☆'.repeat(3 - stars)}</h1><p>Treats ${r.treats}/${r.treatsTotal} · bumps ${r.bumps}</p>`
      : `<h1>${r.quit ? 'Stopped' : 'Ouch!'}</h1><p>You made it ${r.meters} m of ${goal} m.</p>`,
    'Back to the levels',
    choose,
  );
}

// Bandit as the game passes him in (toBoss3d(bosses.ts), copied here so this page doesn't load the whole game)
const BANDIT: Boss3d & { name: string; blurb: string } = {
  name: 'Bandit the Raccoon',
  blurb: 'Bandit stole the ball! Dodge his junk, then jump to tag him 3 times',
  short: 'Bandit',
  he: 'he',
  art: { ride: 'bandit-ride', throw: 'bandit-throw', dizzy: 'bandit-dizzy', ride2: 'bandit-ride2', ouch: 'bandit-ouch', beaten: 'bandit-beaten' },
  things: { roll: 'boss-lid', drop: 'boss-peel', fly: 'boss-lid-fly' },
  phases: [
    { throws: ['roll', 'drop', 'roll', 'fly'], gapMs: [1700, 2100] },
    { throws: ['fly', 'roll', 'drop', 'fly', 'roll'], gapMs: [1450, 1800] },
    { throws: ['roll', 'fly', 'drop', 'roll', 'fly', 'drop'], gapMs: [1250, 1550] },
  ],
  lines: { dizzy: 'Bandit hit a pothole! Jump to tag him!', ouch: 'Hey!', missed: 'Ha! Missed me!', bye: 'Aww, my shiny ball!' },
};

async function chase(_id: string, view: View3d): Promise<void> {
  const def = BANDIT;
  const r = await play3d({ level: 4, view, pet, boss: def, standIn: true, intro: `<h1>${def.name}</h1><p>${def.blurb}</p>` });
  card(
    r.won ? `<h1>You got the ball back!</h1><p>Tags ${r.tags} · treats ${r.treats} · bumps ${r.bumps}</p>` : `<h1>${r.quit ? 'Stopped' : `${def.short} got away!`}</h1><p>Tags ${r.tags} of 3</p>`,
    'Back to the levels',
    choose,
  );
}

card('<h1>Loading…</h1>', '', () => undefined);
preview3d({ level: Number(q.get('level')) || 1, pet }).then(choose);
