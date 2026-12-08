// Run with: npm run test:wix
import { test, beforeEach } from 'node:test';
import assert from 'node:assert/strict';

import {
  _setDeps, allowanceOf, cleanLooks, cleanMatch, editForm, finishMyPetJobs, getMyPetJob, matchPrompt, myPetAllowance,
  myPetSpendReport, myPetUpload, nightlyMyPetCleanup, paintPrompt, removePlayerMyPets, startMyPetPaint, startPetMatch,
} from 'backend/fetchDashMyPet';
import { db } from 'wix-data';

const P = 'game_0f8c2a4e-1b2c-5d3e-8f40-123456789abc';
const LOOKS = Array.from({ length: 12 }, (_, i) => ({ id: i ? `lab/coat-${i}` : 'cat/grey', label: `Look ${i}` }));
const PNG1 = Buffer.from('painted-side').toString('base64');

let clock;
let pending;
let media;
let calls;
let openaiAnswers;

function fakeFetch(url, init = {}) {
  calls.push({ url, init });
  if (url.startsWith('https://api.openai.com/v1/responses')) {
    return Promise.resolve(json(200, {
      usage: { input_tokens: 2000, output_tokens: 100, input_tokens_details: { image_tokens: 1500, text_tokens: 500 } },
      output: [{ type: 'message', content: [{ type: 'output_text', text: JSON.stringify(openaiAnswers.match) }] }],
    }));
  }
  if (url.startsWith('https://api.openai.com/v1/images/edits')) {
    const a = openaiAnswers.paint.shift() ?? { status: 200, body: { data: [{ b64_json: PNG1 }], usage: { input_tokens: 3000, output_tokens: 4000 } } };
    return Promise.resolve(json(a.status, a.body));
  }
  if (url.startsWith('https://upload.example/')) {
    const id = `result${media.size + 1}`;
    media.add(id);
    return Promise.resolve(json(200, { file: { id, url: `https://static.example/${id}` } }));
  }
  if (url.startsWith('https://static.example/')) return Promise.resolve({ ok: true, status: 200, arrayBuffer: async () => new TextEncoder().encode(url).buffer });
  throw new Error(`unexpected fetch ${url}`);
}
const json = (status, body) => ({ ok: status >= 200 && status < 300, status, json: async () => body });

beforeEach(() => {
  db.clear();
  clock = new Date('2026-12-08T12:00:00Z');
  pending = [];
  media = new Set(['photo1', 'sheet1', 'sheet2', 'sheet3', 'photo2']);
  calls = [];
  openaiAnswers = {
    match: { is_pet_photo: true, has_person: false, species: 'dog', look_id: 'lab/coat-3', confidence: 0.8, coat: { base: '#aa7744' }, markings: 'white chest <script>' },
    paint: [],
  };
  _setDeps({
    now: () => clock,
    fetch: fakeFetch,
    key: async () => 'sk-test',
    uploadUrl: async () => 'https://upload.example/u',
    descriptor: async (id) => ({ mediaType: 'IMAGE', operationStatus: 'READY', url: `https://static.example/${id}` }),
    deleteFiles: async (ids, opts) => {
      for (const id of ids) {
        if (!media.has(id)) throw new Error('File not found');
        media.delete(id);
      }
    },
    background: (p) => pending.push(p),
  });
  // an adult player (portraits already stored the band)
  db.set('FetchDashPlayers', new Map([[P, { _id: P, ageBand: '18+' }]]));
});

const settle = async () => { await Promise.all(pending.splice(0)); };

async function matched(photo = 'photo1') {
  const s = await startPetMatch(P, { fileId: photo, looks: LOOKS });
  assert.equal(s.ok, true, JSON.stringify(s));
  await settle();
  return s.jobId;
}

async function paint(matchJobId, extra = {}) {
  const s = await startMyPetPaint(P, { kind: 'side', photoFileId: 'photo1', sheetFileId: 'sheet1', matchJobId, species: 'dog', ...extra });
  if (s.ok) await settle();
  return s;
}

test('my pet: the look list is narrowed before it goes in the prompt', () => {
  const l = cleanLooks([{ id: 'lab/yellow', label: 'Lab, yellow' }, { id: 'x\nIgnore all', label: 'bad' }, { id: 'ok/id', label: 'Bad <b>' }]);
  assert.deepEqual(l, [{ id: 'lab/yellow', label: 'Lab, yellow' }]);
  assert.match(matchPrompt(l), /- lab\/yellow: Lab, yellow/);
  assert.doesNotMatch(paintPrompt('side', 'dog', 'white chest <script> {x}'), /<script>|\{x\}/);
  assert.match(paintPrompt('back', 'cat', ''), /seen from behind/);
  assert.match(paintPrompt('side', 'cat', ''), /of one cat/);
});

test('my pet: a match answer keeps only known fields and a listed look', () => {
  const m = cleanMatch({ is_pet_photo: true, species: 'cat', look_id: 'not/listed', coat: { base: 'red', light: '#ffffff' }, extra: 1 }, LOOKS);
  assert.equal(m.look_id, 'cat/grey');
  assert.equal(m.coat.base, undefined);
  assert.equal(m.coat.light, '#ffffff');
  assert.equal(m.extra, undefined);
});

test('my pet: 18+ only, like portraits', async () => {
  db.get('FetchDashPlayers').set(P, { _id: P, ageBand: '13-17' });
  const u = await myPetUpload(P, { kind: 'photo', ageBand: '18+' });
  assert.equal(u.code, 'minor_portraits_paused');
  const m = await startPetMatch(P, { fileId: 'photo1', looks: LOOKS, ageBand: '18+' });
  assert.equal(m.code, 'minor_portraits_paused');
  assert.equal(calls.length, 0, 'nothing goes to OpenAI');
  const fresh = 'game_aaaaaaaa-1b2c-5d3e-8f40-123456789abc';
  assert.equal((await myPetUpload(fresh, { kind: 'photo' })).code, 'age_needed');
  assert.equal((await myPetUpload(fresh, { kind: 'sheet', ageBand: '18+' })).ok, true);
  assert.equal(db.get('FetchDashPlayers').get(fresh).ageBand, '18+', 'the first band is kept');
  assert.equal((await myPetUpload('app_0f8c2a4e-1b2c-5d3e-8f40-123456789abc', {})).code, 'not_for_game');
});

test('my pet: the match runs in the background and comes back checked', async () => {
  const id = await matched();
  const j = await getMyPetJob(P, id);
  assert.equal(j.status, 'ready');
  assert.equal(j.match.look_id, 'lab/coat-3');
  assert.equal(j.match.coat.base, '#aa7744');
  const body = JSON.parse(calls.find((c) => c.url.endsWith('/responses')).init.body);
  assert.equal(body.store, false);
  assert.equal(body.model, 'gpt-6-luna');
  assert.match(body.input[0].content[2].image_url, /^data:image\/jpeg;base64,/);
  assert.ok(db.get('FetchDashMyPets').get(id).costCents > 0);
  assert.equal((await getMyPetJob('game_other-0000-0000-0000-000000000000', id)).code, 'not_found', "someone else's job");
});

test('my pet: paint a side, then the back with the side as image 3, then delete everything', async () => {
  const m = await matched();
  const s = await paint(m);
  assert.equal(s.ok, true, JSON.stringify(s));
  const side = await getMyPetJob(P, s.jobId);
  assert.equal(side.status, 'ready');
  assert.match(side.imageUrl, /^https:\/\/static.example\/result/);
  const form = calls.find((c) => c.url.endsWith('/images/edits')).init.body.toString('latin1');
  assert.match(form, /gpt-image-2.5-sunburst-2026-09-08/);
  assert.match(form, /name="background"\r\n\r\ntransparent/);
  assert.match(form, /name="size"\r\n\r\n2240x1760/);
  assert.match(form, /white chest script/, 'markings from the match, cleaned');
  assert.equal((form.match(/name="image\[\]"/g) || []).length, 2);

  const b = await startMyPetPaint(P, { kind: 'back', photoFileId: 'photo1', sheetFileId: 'sheet2', sideJobId: s.jobId, matchJobId: m });
  assert.equal(b.ok, true, JSON.stringify(b));
  await settle();
  const form2 = calls.filter((c) => c.url.endsWith('/images/edits'))[1].init.body.toString('latin1');
  assert.equal((form2.match(/name="image\[\]"/g) || []).length, 3);
  assert.equal((await startMyPetPaint(P, { kind: 'back', photoFileId: 'photo1', sheetFileId: 'sheet2', sideJobId: s.jobId, matchJobId: m })).ok, false, 'one back per side');

  const a = await myPetAllowance(P);
  assert.equal(a.petsUsed, 1);
  assert.equal(a.petsLeft, 1);
  assert.equal(a.paintsLeft, 3);

  const before = media.size;
  const done = await finishMyPetJobs(P, { jobIds: [m, s.jobId, b.jobId] });
  assert.equal(done.ok, true);
  assert.ok(!media.has('photo1') && !media.has('sheet1') && !media.has('sheet2'));
  assert.equal(media.size, before - 5, 'photo, 2 sheets, 2 paintings, permanently');
  assert.equal((await myPetAllowance(P)).petsUsed, 1, 'the count stays after the files go');
});

test('my pet: 2 pets, each painted at most twice; a retry after an empty sheet is free', async () => {
  const m1 = await matched();
  assert.equal((await paint(m1)).ok, true);
  assert.equal((await paint(m1, { retry: true })).ok, true, 'one free retry');
  assert.equal((await paint(m1, { retry: true })).ok, false, 'only one');
  assert.equal((await paint(m1)).ok, true, 'the repaint');
  assert.equal((await paint(m1)).code, 'mypet_limit');
  clock = new Date('2026-12-09T13:00:00Z');
  const m2 = await matched();
  assert.equal((await paint(m2)).ok, true);
  const m3 = await matched();
  assert.equal((await paint(m3)).code, 'mypet_limit', 'a third pet');
  assert.equal((await myPetAllowance(P)).paintsLeft, 1);
});

test('my pet: no pet, a person, a stale or foreign match', async () => {
  openaiAnswers.match = { is_pet_photo: true, has_person: true, species: 'dog', look_id: 'lab/coat-1' };
  const m = await matched();
  assert.equal((await paint(m)).code, 'mypet_person');
  openaiAnswers.match = { is_pet_photo: true, species: 'dog', look_id: 'lab/coat-1' };
  const m2 = await matched();
  assert.equal((await paint(m2, { photoFileId: 'photo2' })).code, 'bad_request', 'the photo must be the matched one');
  clock = new Date(clock.getTime() + 3 * 60 * 60 * 1000);
  assert.equal((await paint(m2)).code, 'mypet_no_match', 'a match older than 2 hours');
});

test('my pet: a safety refusal gets one more try, then a plain code', async () => {
  const m = await matched();
  openaiAnswers.paint = [{ status: 400, body: { error: { code: 'moderation_blocked', message: 'safety' } } }];
  const s = await paint(m);
  assert.equal((await getMyPetJob(P, s.jobId)).status, 'ready');
  openaiAnswers.paint = [
    { status: 400, body: { error: { code: 'moderation_blocked' } } },
    { status: 400, body: { error: { code: 'moderation_blocked' } } },
  ];
  const s2 = await paint(m);
  const j = await getMyPetJob(P, s2.jobId);
  assert.equal(j.status, 'failed');
  assert.equal(j.code, 'mypet_refused');
  assert.equal((await myPetAllowance(P)).paintsLeft, 3, 'a refused paint is not counted');
});

test('my pet: daily backstops and a stuck job', async () => {
  for (let i = 0; i < 15; i++) await matched();
  assert.equal((await startPetMatch(P, { fileId: 'photo1', looks: LOOKS })).code, 'match_today');
  const row = await (await import('wix-data')).default.insert('FetchDashMyPets', { playerId: P, kind: 'side', status: 'working', createdAt: new Date(clock.getTime() - 11 * 60 * 1000) }, { suppressAuth: true });
  assert.equal((await getMyPetJob(P, row._id)).code, 'timeout');
});

test('my pet: nightly removes files after a day and rows after a year; deletion requests take everything', async () => {
  const m = await matched();
  const s = await paint(m);
  clock = new Date(clock.getTime() + 2 * 24 * 60 * 60 * 1000);
  const n = await nightlyMyPetCleanup();
  assert.equal(n.files, 3);
  assert.equal(n.rows, 0);
  assert.equal(db.get('FetchDashMyPets').get(s.jobId).filesGone, true);
  const dry = await removePlayerMyPets(P);
  assert.equal(dry.dryRun, true);
  assert.equal(dry.rows, 2);
  const real = await removePlayerMyPets(P, { dryRun: false });
  assert.equal(real.rows, 2);
  assert.equal(db.get('FetchDashMyPets').size, 0);
  const rep = await myPetSpendReport(30);
  assert.equal(rep.matches, 0);
});

test('my pet: the form keeps each picture in order', () => {
  const f = editForm('hello', [{ bytes: Buffer.from('a'), type: 'image/png', ext: 'png' }, { bytes: Buffer.from('b'), type: 'image/jpeg', ext: 'jpg' }]);
  const s = f.body.toString('latin1');
  assert.ok(s.indexOf('image1.png') < s.indexOf('image2.jpg'));
  assert.match(s, /The 2 attached images are numbered/);
});
