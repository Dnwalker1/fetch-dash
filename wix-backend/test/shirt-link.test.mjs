// Run with: npm run test:wix
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { addPersonalUse, readPersonalUse, shirtLinkMessage, shirtLinkProblem } from 'backend/fetchDashPets';

const now = new Date('2026-12-08T04:00:00Z');
const d = (over = {}) => ({ _id: 'abc', status: 'ready', previewArtUrl: 'https://x/p.png', _createdDate: '2026-12-06T10:00:00Z', ...over });

test('a fresh game portrait opens', () => {
  assert.equal(shirtLinkProblem(d(), { isGame: true, now }), null);
  assert.equal(shirtLinkProblem(d({ status: 'flagged' }), { isGame: true, now }), null);
  assert.equal(shirtLinkProblem(d({ status: 'ordered' }), { isGame: true, now }), null);
});

test('missing, website or unfinished designs do not', () => {
  assert.equal(shirtLinkProblem(null, { isGame: true, now }), 'not_found');
  assert.equal(shirtLinkProblem(d(), { isGame: false, now }), 'not_found');
  assert.equal(shirtLinkProblem(d({ status: 'pending' }), { isGame: true, now }), 'not_ready');
  assert.equal(shirtLinkProblem(d({ status: 'blocked' }), { isGame: true, now }), 'not_ready');
  assert.equal(shirtLinkProblem(d({ previewArtUrl: '' }), { isGame: true, now }), 'not_ready');
});

test('7 days, then expired', () => {
  assert.equal(shirtLinkProblem(d({ _createdDate: '2026-12-01T04:30:00Z' }), { isGame: true, now }), null);
  assert.equal(shirtLinkProblem(d({ _createdDate: '2026-12-01T03:59:00Z' }), { isGame: true, now }), 'expired');
  assert.equal(shirtLinkProblem(d({ _createdDate: 'garbage' }), { isGame: true, now }), 'expired');
});

test('personal use only names never open', () => {
  const list = addPersonalUse(readPersonalUse({ personalUseDesigns: '["zz"]' }), 'abc');
  assert.deepEqual(list, ['zz', 'abc']);
  assert.deepEqual(addPersonalUse(list, 'abc'), ['zz', 'abc']);
  assert.deepEqual(readPersonalUse({ personalUseDesigns: 'nope' }), []);
  assert.deepEqual(readPersonalUse(null), []);
  assert.equal(shirtLinkProblem(d(), { isGame: true, personalUse: list, now }), 'personal_use');
  assert.match(shirtLinkMessage('personal_use'), /personal use/);
});
