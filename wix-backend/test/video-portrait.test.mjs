// Run with: npm run test:wix
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { allowanceFields, earnVideoWeek, portraitRefusal, readVideoWeeks, tallyPets, videoLeft, weekOf } from 'backend/fetchDashPets';

const pets = (counts) => {
  const ids = [];
  const names = {};
  let i = 0;
  for (const [name, n] of Object.entries(counts)) for (let j = 0; j < n; j++) { ids.push(`d${i}`); names[`d${i++}`] = name; }
  return tallyPets(ids, names);
};

test('weeks start on Monday, UTC', () => {
  assert.equal(weekOf(new Date('2026-12-08T02:00:00Z')), '2026-12-07');
  assert.equal(weekOf(new Date('2026-12-13T23:59:00Z')), '2026-12-07');
  assert.equal(weekOf(new Date('2026-12-14T00:00:00Z')), '2026-12-14');
});

test('one a week', () => {
  const now = new Date('2026-12-08T02:00:00Z');
  const w = earnVideoWeek([], now);
  assert.deepEqual(w, ['2026-12-07']);
  assert.equal(earnVideoWeek(w, now), null);
  assert.deepEqual(earnVideoWeek(w, new Date('2026-12-15T00:00:00Z')), ['2026-12-07', '2026-12-14']);
  assert.deepEqual(readVideoWeeks({ videoPortraits: JSON.stringify(w) }), w);
  assert.deepEqual(readVideoWeeks({ videoPortraits: 'nonsense' }), []);
  assert.deepEqual(readVideoWeeks(null), []);
});

test('an extra portrait goes past a pet\'s 3 once', () => {
  let p = pets({ Chewy: 3, Max: 2 });
  assert.equal(portraitRefusal(p, 'Chewy'), 'limit_pet');
  assert.equal(portraitRefusal(p, 'Chewy', 1), null);
  p = pets({ Chewy: 4, Max: 2 });
  assert.equal(videoLeft(p, 1), 0);
  assert.equal(portraitRefusal(p, 'Chewy', 1), 'limit_pet');
  assert.equal(portraitRefusal(p, 'Max', 1), null);
  assert.equal(portraitRefusal(p, 'Chewy', 2), null);
});

test('an extra portrait goes past the 9, but never opens a 4th pet', () => {
  const p = pets({ Chewy: 3, Max: 3, Bella: 3 });
  assert.equal(portraitRefusal(p, 'Chewy'), 'limit_game');
  assert.equal(portraitRefusal(p, 'Max', 1), null);
  assert.equal(portraitRefusal(p, 'Rex', 1), 'limit_pets');
  assert.equal(portraitRefusal(p, '', 1), null);
  const after = pets({ Chewy: 3, Max: 4, Bella: 3 });
  assert.equal(portraitRefusal(after, 'Bella', 1), 'limit_game');
});

test('the allowance says what is left and when the next one can be earned', () => {
  const now = new Date('2026-12-08T02:00:00Z');
  const a = allowanceFields(pets({ Chewy: 3 }), ['2026-12-07'], now);
  assert.equal(a.videoPortraitsLeft, 1);
  assert.equal(a.videoPortraitReady, false);
  assert.equal(a.videoPortraitNext, '2026-12-14T00:00:00.000Z');
  const b = allowanceFields(pets({ Chewy: 3 }), [], now);
  assert.equal(b.videoPortraitReady, true);
  assert.equal(b.videoPortraitNext, null);
  assert.equal('videoPortraitsLeft' in allowanceFields(pets({ Chewy: 1 })), false);
});
