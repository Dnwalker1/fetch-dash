/* global globalThis */
// backend/fetchDashMyPet.js
// FETCH DASH: MY PET, THE PLAYER'S OWN PET PAINTED ONTO THE GAME'S FRAMES (8 Dec 2026).
//
// That first line is for Wix's publish-time code checker (same as
// aiDesign.web.js): it says globalThis is a real name. Leave it at the top.
//
// Phase 2 of the My Pet plan, for internal testers, 18 and over only. The
// game does the picture work on the phone (Don, 4 Dec 2026): it builds the
// sheets of frames from the matched body, and it cleans what comes back.
// This file only makes the two OpenAI calls, keeps count, and deletes:
//
//   1. THE MATCH (about 1-3 cents). /v1/responses reads the photo: is it a
//      real dog or cat, is a person in it, and which of the game's looks is
//      closest (body, coat, ears, tail), with the pet's main colors and
//      markings. The game uses it to pick the body and coat in the pet
//      maker (the free preview), and to paint.
//   2. THE PAINT (about 5-10 cents a sheet). /v1/images/edits repaints the
//      game's sheet (image 1) to look like the photo (image 2): first the
//      25 side views, then the 25 views from behind with the painted side
//      as image 3. Transparent background, 2240 x 1760.
//
// Both run in the background (Wix stops waiting on one call after about 14
// seconds; a sheet takes a minute or two). The game asks
// GET /fetchDashMyPetJob/<id> every couple of seconds, the same way it waits
// for a portrait.
//
// WHAT IS KEPT. Every match and paint is a row in FetchDashMyPets (the
// player, what kind, how it went, the cost). The photo, the sheets and the
// painted pictures are Wix Media files only until the game has them: the
// game then calls POST /fetchDashMyPetDone and they are deleted PERMANENTLY
// (never the trash, which can still show on the site). The nightly job
// deletes any left after a day, and removes rows after a year. A deletion
// request (deleteGamePlayerData) removes the player's rows and files.
// Nothing that identifies the player is sent to OpenAI.
//
// LIMITS while testing (Don, 8 Dec 2026, reversible): 2 painted pets per
// player, each painted at most twice (once, plus one repaint). A "pet" is
// one photo match. An empty sheet gets one free retry; views from behind are
// part of the pet and don't count. Backstops: matches and paints a day per
// player, and paints an hour across the whole site.
//
// Needs the OPENAI_API_KEY secret (already there for game portraits).

import wixData from 'wix-data';
import { getSecret } from 'wix-secrets-backend';
import { files as mediaFiles } from '@wix/media';
import { auth } from '@wix/essentials';
import { ageDecision, AGE_MESSAGES } from 'backend/fetchDashAge';

export const MYPET_RULES = {
  petsPerPlayer: 2,
  paintsPerPet: 2,
  paintsPerDay: 4,        // side sheets started a day per player, counted or not
  matchesPerDay: 15,
  sitePaintsPerHour: 30,  // every player together: the cost backstop
  matchFreshMs: 2 * 60 * 60 * 1000,
  sideFreshMs: 30 * 60 * 1000,
  stuckMs: 10 * 60 * 1000,
  filesKeepMs: 24 * 60 * 60 * 1000,
  rowsKeepDays: 365,
};

export const OPENAI_IMAGE_MODEL = 'gpt-image-2.5-sunburst-2026-09-08';
export const OPENAI_CHECK_MODEL = 'gpt-6-luna';
export const SHEET_SIZE = '2240x1760';
// Dollars per 1M tokens, for the cost note on each row (Don's tally). Set on
// the high side: image in $10, text in $5, out $40.
const RATES = { text_in: 5, image_in: 10, out: 40 };

const JOBS = 'FetchDashMyPets';
const PLAYERS = 'FetchDashPlayers';
const API = 'https://api.openai.com/v1';
const DAY = 24 * 60 * 60 * 1000;
const GAME_PREFIX = 'game_';

function fail(code, message, extra = {}) {
  return { ok: false, code, message, ...extra };
}

const MESSAGES = {
  mypet_limit: "You've painted all the pets this test allows.",
  mypet_today: "That's today's painting done. Try again tomorrow.",
  match_today: "That's a lot of photos today. Pick your pet's body yourself for now.",
  mypet_busy: 'The painter is busy right now. Try again in a minute.',
  mypet_no_match: 'Add the photo again, then paint.',
  bad_request: 'Something was missing. Please try again.',
};

// ---------------------------------------------------------------------------
// The prompts (the same as tools/mypet/mypet.py, transparent background)
// ---------------------------------------------------------------------------

const MATCH_PROMPT = `You help a pet game pick the closest ready-made sprite for a player's pet photo.

First decide:
- is_pet_photo: true only if the photo clearly shows a real dog or cat.
- has_person: true only if you can clearly see a real person or a human body part (face, hand, arm, leg, foot). Furniture, trees, stumps, toys, hair bows, collars, a leash running out of frame, shadows and reflections do not count.

Then pick look_id: the one look from this list whose body shape, ears, tail and coat pattern are closest to the pet (colors are repainted later, so shape and pattern matter most):
{looks}

Shape rules:
- A flat, pushed-in face (Pug, Bulldog, Persian, Exotic, Himalayan) needs a flat-faced body: Pug, Bulldog, Cat (persian) or Cat (exotic).
- A Husky look (white face with a dark cap, white cheeks, often blue eyes) is the Husky body, not the Shepherd.
- Siamese, Oriental, pointed and Bengal-type cats use Cat (slim). A short coat uses a short-hair cat body even when the cat looks fluffy.
- A small dog uses a small body (Small smooth, Jack Russell, Papillon, Small fluffy, Terrier, Corgi, Dachshund, Beagle, Frenchie, Pug), never the Collie or a big body.
- Papillon is only for a fine-boned toy dog with a long silky coat, big butterfly ears with long fringes AND a plumed tail over the back. Terriers and terrier mixes (Jack Russell, Rat Terrier, Fox Terrier, Chihuahua or Min Pin mixes) with a short or wiry coat and a sturdy body use the Jack Russell body, even when their ears stand up or have a little fringe.
- Tall, lean giants (Great Dane, Irish Wolfhound) use the Great Dane body; Greyhounds and Whippets the Greyhound body.
- Heavy, short-coated mastiffs with a big square head, short blunt muzzle and jowls (English Mastiff, Cane Corso, Bullmastiff, Dogue de Bordeaux, Boerboel) use the Mastiff body when the list has it, else the Great Dane body.
- Giant dogs in a thick long coat with a mane round the neck (Tibetan Mastiff, Leonberger, Caucasian Shepherd) use the Tibetan Mastiff body when the list has it.
- A long, silky coat that hangs toward the ground: a big sighthound (Afghan, long-haired Saluki) uses the Afghan body; a small dog in a long coat (Lhasa, Shih Tzu or Maltese not clipped short) uses the Lhasa body.
- Setters (Irish, Gordon, English) use the Setter body, not the Spaniel or Golden.
- A cat whose ears fold flat forward on a round head (Scottish Fold) uses Cat (fold).

Answer with JSON:
{"is_pet_photo": bool, "has_person": bool, "species": "dog" | "cat" | "other",
  "look_id": "<one id from the list>", "confidence": 0.0-1.0,
  "coat_length": "short" | "medium" | "long",
  "coat": {"base": "#rrggbb", "light": "#rrggbb", "dark": "#rrggbb"},
  "markings": "<short: where the white, dark or patterned areas are>",
  "why": "<one short sentence>"}`;

const SIDE_PROMPT = `Image 1 is a sheet of {n} small game sprites of one {species}, each in its own box on a fully transparent background. Image 2 is a photo of the player's real {species}.

Repaint every sprite in image 1 so it is clearly this exact {species} from image 2: its coat colors, its markings and patches in the same places, its face mask, ear colors, eye color and tail color.{markings}

Rules, for every sprite:
- Keep each sprite's exact outline, pose, size and position in its box. Each sprite must fill the same area as in image 1: do not shrink, move, resize, redraw or add legs, ears or tails. Only the colors and fur inside each outline change.
- Strict side view: every head is seen exactly from the side, as in image 1, with ONE eye showing and the nose at the front tip of the muzzle. Never turn the face toward the viewer, never paint a second eye, and do not paint eyes anywhere else on the head.
- The eye and nose already drawn in image 1 stay in exactly the same spot and size: give that eye the pet's own eye color.
- The markings must sit on the same body parts in every sprite (they are all the same animal running, jumping, sliding, standing, catching, swimming and diving).
- Same soft painted style as image 1: light from the upper left, a soft belly highlight, outlines a darker shade of the fur (never black outlines).
- Keep the background fully transparent everywhere outside the sprites. No glow, no halo, no vignette, no shadows, no ground, no text, no frames, no collars or logos.
- Do not put a person, any text or anything else in the picture.`;

const BACK_PROMPT = `Image 1 is a sheet of {n} small game sprites of one {species} seen from behind (running away, leaning left, leaning right, jumping), each in its own box on a fully transparent background. Image 2 is a photo of the player's real {species}. Image 3 shows the same {species} already painted from the side for this game.

Repaint every sprite in image 1 so it is clearly this exact {species}, seen from behind: the same coat colors, markings, tail and ear colors as in images 2 and 3, on the body parts you would see from behind (back, hindquarters, tail, back of the head and ears, back legs).{markings}

Rules, for every sprite:
- Keep each sprite's exact outline, pose, size and position in its box. Each sprite must fill the same area as in image 1: do not shrink, move, resize, redraw or add legs, ears or tails. Only the colors and fur inside each outline change.
- The markings must sit on the same body parts in every sprite.
- Legs and paws are the same colors as the pet's own legs and paws in images 2 and 3. Do not darken them into dark socks or boots unless the pet really has them.
- Same soft painted style as images 1 and 3: light from the upper left, outlines a darker shade of the fur (never black outlines).
- Keep the background fully transparent everywhere outside the sprites. No glow, no halo, no vignette, no shadows, no ground, no text, no frames, no collars or logos.
- Do not put a person, any text or anything else in the picture.`;

/** The game's look list, narrowed to plain ids and labels (it goes into the prompt). */
export function cleanLooks(raw) {
  if (!Array.isArray(raw)) return [];
  const out = [];
  for (const l of raw.slice(0, 600)) {
    const id = String(l?.id || '');
    const label = String(l?.label || '');
    if (/^[a-z0-9][a-z0-9/-]{0,60}$/.test(id) && /^[A-Za-z0-9 ,()'-]{1,80}$/.test(label)) out.push({ id, label });
  }
  return out;
}

export function matchPrompt(looks) {
  return MATCH_PROMPT.replace('{looks}', looks.map((l) => `- ${l.id}: ${l.label}`).join('\n'));
}

/** Markings from the match, narrowed to a short plain phrase. */
export function cleanMarkings(m) {
  const s = String(m || '').replace(/[^A-Za-z0-9 ,.'-]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 160);
  return s ? ` Its markings: ${s}.` : '';
}

export function paintPrompt(kind, species, markings) {
  const sp = species === 'cat' ? 'cat' : 'dog';
  return (kind === 'back' ? BACK_PROMPT : SIDE_PROMPT).replace('{n}', '25').replace(/\{species\}/g, sp).replace('{markings}', cleanMarkings(markings));
}

/** The match answer, checked: only known fields, a look id from the list. */
export function cleanMatch(ans, looks) {
  const ids = new Set(looks.map((l) => l.id));
  const species = ['dog', 'cat'].includes(ans?.species) ? ans.species : 'other';
  const hex = (v) => (/^#[0-9a-fA-F]{6}$/.test(String(v || '')) ? String(v) : undefined);
  let lookId = ids.has(ans?.look_id) ? ans.look_id : '';
  if (!lookId) lookId = species === 'cat' ? 'cat/grey' : 'lab/yellow';
  return {
    is_pet_photo: ans?.is_pet_photo === true,
    has_person: ans?.has_person === true,
    species,
    look_id: lookId,
    confidence: Math.max(0, Math.min(1, Number(ans?.confidence) || 0)),
    coat_length: ['short', 'medium', 'long'].includes(ans?.coat_length) ? ans.coat_length : undefined,
    coat: { base: hex(ans?.coat?.base), light: hex(ans?.coat?.light), dark: hex(ans?.coat?.dark) },
    markings: String(ans?.markings || '').slice(0, 200),
  };
}

export function costOf(usage) {
  const det = usage?.input_tokens_details || {};
  const imgIn = Number(det.image_tokens) || 0;
  const txtIn = Number(det.text_tokens ?? (Number(usage?.input_tokens) || 0) - imgIn) || 0;
  const out = Number(usage?.output_tokens) || 0;
  return (txtIn * RATES.text_in + imgIn * RATES.image_in + out * RATES.out) / 1e6;
}

// ---------------------------------------------------------------------------
// The rules (plain functions over the player's rows, tested off the site)
// ---------------------------------------------------------------------------

const ts = (r) => new Date(r._createdDate || r.createdAt || 0).getTime();

/** { petsUsed, petsLeft, paintsLeft, paintsToday } from the player's rows. */
export function allowanceOf(rows, now = new Date()) {
  const counted = rows.filter((r) => r.kind === 'side' && r.counted);
  const pets = new Map();
  for (const r of counted) pets.set(r.matchJobId, (pets.get(r.matchJobId) || 0) + 1);
  const petsUsed = pets.size;
  const repaintsLeft = [...pets.values()].reduce((n, used) => n + Math.max(0, MYPET_RULES.paintsPerPet - used), 0);
  const petsLeft = Math.max(0, MYPET_RULES.petsPerPlayer - petsUsed);
  const paintsToday = rows.filter((r) => r.kind === 'side' && !r.retry && now - ts(r) < DAY).length;
  return { petsUsed, petsLeft, paintsLeft: petsLeft * MYPET_RULES.paintsPerPet + repaintsLeft, paintsToday };
}

/**
 * May this paint start? Returns null, or a fail(...). `rows` are this
 * player's rows; `siteHour` the side paints started in the last hour site-wide.
 */
export function paintRefusal(ask, rows, siteHour, now = new Date()) {
  const byId = new Map(rows.map((r) => [r._id, r]));
  const match = byId.get(ask.matchJobId);
  if (!match || match.kind !== 'match' || match.status !== 'ready' || now - ts(match) > MYPET_RULES.matchFreshMs) {
    return fail('mypet_no_match', MESSAGES.mypet_no_match);
  }
  const m = safeJson(match.match, {});
  if (!m.is_pet_photo || m.has_person) return fail(m.has_person ? 'mypet_person' : 'mypet_no_pet', 'That photo can\'t be painted.');
  if (match.photoFileId !== ask.photoFileId) return fail('bad_request', MESSAGES.bad_request);

  if (ask.kind === 'back') {
    const side = byId.get(ask.sideJobId);
    if (!side || side.kind !== 'side' || side.status !== 'ready' || side.matchJobId !== ask.matchJobId || now - ts(side) > MYPET_RULES.sideFreshMs) {
      return fail('bad_request', MESSAGES.bad_request);
    }
    if (rows.some((r) => r.kind === 'back' && r.sideJobId === side._id && r.status !== 'failed')) return fail('bad_request', MESSAGES.bad_request);
    return null;
  }

  if (siteHour >= MYPET_RULES.sitePaintsPerHour) return fail('mypet_busy', MESSAGES.mypet_busy);
  const sides = rows.filter((r) => r.kind === 'side' && r.matchJobId === ask.matchJobId);
  if (ask.retry) {
    // one free retry, right after an empty sheet from this photo
    const last = sides.sort((a, b) => ts(b) - ts(a))[0];
    if (!last || last.status !== 'ready' || now - ts(last) > 15 * 60 * 1000 || sides.some((r) => r.retry)) return fail('bad_request', MESSAGES.bad_request);
    return null;
  }
  const a = allowanceOf(rows, now);
  if (a.paintsToday >= MYPET_RULES.paintsPerDay) return fail('mypet_today', MESSAGES.mypet_today);
  const thisPet = sides.filter((r) => r.counted).length;
  if (thisPet === 0 && a.petsLeft <= 0) return fail('mypet_limit', MESSAGES.mypet_limit, { allowance: a });
  if (thisPet >= MYPET_RULES.paintsPerPet) return fail('mypet_limit', MESSAGES.mypet_limit, { allowance: a });
  if (sides.some((r) => r.status === 'working')) return fail('mypet_busy', MESSAGES.mypet_busy);
  return null;
}

function safeJson(s, fallback) {
  try { return s ? JSON.parse(s) : fallback; } catch (e) { return fallback; }
}

// ---------------------------------------------------------------------------
// Wix plumbing (the parts the tests swap out)
// ---------------------------------------------------------------------------

const defaultDeps = {
  now: () => new Date(),
  fetch: (...a) => globalThis.fetch(...a),
  key: async () => String(await getSecret('OPENAI_API_KEY') || '').trim(),
  uploadUrl: async (mimeType, fileName) => {
    const generate = auth.elevate(mediaFiles.generateFileUploadUrl);
    try {
      return (await generate(mimeType, { fileName, filePath: '/fetch-dash-mypet' })).uploadUrl;
    } catch (e) {
      return (await generate(mimeType, { fileName })).uploadUrl;
    }
  },
  descriptor: (fileId) => auth.elevate(mediaFiles.getFileDescriptor)(fileId),
  deleteFiles: (ids) => auth.elevate(mediaFiles.bulkDeleteFiles)(ids, { permanent: true }),
  // background work: not awaited, so it keeps running after the answer goes back
  background: (p) => { p.catch((e) => console.error(`My Pet background work failed: ${e.message}`)); },
};
let deps = defaultDeps;
/** For the tests only. */
export function _setDeps(d) { deps = d ? { ...defaultDeps, ...d } : defaultDeps; }

async function rowsOf(playerId) {
  const res = await wixData.query(JOBS).eq('playerId', playerId).limit(200).find({ suppressAuth: true });
  return res.items;
}

async function siteSidesLastHour() {
  const res = await wixData.query(JOBS).eq('kind', 'side').ge('createdAt', new Date(deps.now().getTime() - 60 * 60 * 1000)).limit(1000).find({ suppressAuth: true });
  return res.items.length;
}

async function update(row, fields) {
  const next = { ...row, ...fields };
  await wixData.update(JOBS, next, { suppressAuth: true });
  return next;
}

/** 18+ only, the same rule and the same stored band as portraits (fetchDashAge.js). */
async function ageRefusal(playerId, sentBand) {
  let row = null;
  try {
    row = await wixData.get(PLAYERS, playerId, { suppressAuth: true });
  } catch (e) {
    return fail('age_check_unavailable', AGE_MESSAGES.age_check_unavailable);
  }
  const { band, save, code } = ageDecision(row?.ageBand, sentBand);
  if (save) {
    try {
      await wixData.save(PLAYERS, { ...(row || {}), _id: playerId, deviceId: playerId.slice(GAME_PREFIX.length), ageBand: band }, { suppressAuth: true });
    } catch (e) { /* the band is asked again next time */ }
  }
  return code ? fail(code, AGE_MESSAGES[code], { ageBand: band }) : null;
}

async function fileUrl(fileId) {
  const started = deps.now().getTime();
  let delay = 400;
  while (deps.now().getTime() - started < 8000) {
    try {
      const d = await deps.descriptor(fileId);
      if (d?.mediaType && d.mediaType !== 'IMAGE') return null;
      if (d?.operationStatus === 'READY') return d.url;
      if (d?.operationStatus === 'FAILED') return null;
    } catch (e) { /* not there yet */ }
    await new Promise((r) => setTimeout(r, delay));
    delay = Math.min(delay * 1.5, 1500);
  }
  return null;
}

async function bytesOf(url) {
  const r = await deps.fetch(url);
  if (!r.ok) throw new Error(`could not read ${url}: HTTP ${r.status}`);
  return Buffer.from(await r.arrayBuffer());
}

async function openai(path, body, contentType) {
  const key = await deps.key();
  if (!key) throw new Error('The OPENAI_API_KEY secret is missing.');
  const r = await deps.fetch(`${API}${path}`, { method: 'POST', headers: { Authorization: `Bearer ${key}`, 'Content-Type': contentType }, body });
  const json = await r.json().catch(() => ({}));
  return { status: r.status, json };
}

/** multipart/form-data for /v1/images/edits, built by hand. */
export function editForm(prompt, images, now = Date.now()) {
  const boundary = `----fetchdashmypet${now.toString(16)}${Math.random().toString(16).slice(2)}`;
  const chunks = [];
  const field = (name, value) => chunks.push(Buffer.from(`--${boundary}\r\nContent-Disposition: form-data; name="${name}"\r\n\r\n${value}\r\n`));
  field('model', OPENAI_IMAGE_MODEL);
  field('prompt', `The ${images.length} attached images are numbered in the order they are attached.\n\n${prompt}`);
  field('size', SHEET_SIZE);
  field('quality', 'medium');
  field('background', 'transparent');
  field('output_format', 'png');
  field('n', '1');
  images.forEach((img, i) => {
    chunks.push(Buffer.from(`--${boundary}\r\nContent-Disposition: form-data; name="image[]"; filename="image${i + 1}.${img.ext}"\r\nContent-Type: ${img.type}\r\n\r\n`));
    chunks.push(img.bytes);
    chunks.push(Buffer.from('\r\n'));
  });
  chunks.push(Buffer.from(`--${boundary}--\r\n`));
  return { body: Buffer.concat(chunks), contentType: `multipart/form-data; boundary=${boundary}` };
}

const refused = (r) => r.status === 400 && /moderation|safety/i.test(`${r.json?.error?.code || ''} ${r.json?.error?.message || ''}`);

async function uploadResult(png, name) {
  const url = await deps.uploadUrl('image/png', name);
  const r = await deps.fetch(`${url}?filename=${encodeURIComponent(name)}`, { method: 'PUT', body: png, headers: { 'Content-Type': 'image/png' } });
  const j = await r.json().catch(() => ({}));
  if (!j?.file?.id) throw new Error('could not keep the painted picture');
  return { id: j.file.id, url: j.file.url || `https://static.wixstatic.com/media/${j.file.id}` };
}

// ---------------------------------------------------------------------------
// The background work
// ---------------------------------------------------------------------------

async function runMatch(row, looks) {
  try {
    const photoUrl = await fileUrl(row.photoFileId);
    if (!photoUrl) return update(row, { status: 'failed', code: 'bad_photo' });
    const photo = await bytesOf(photoUrl);
    const body = {
      model: OPENAI_CHECK_MODEL,
      input: [{ role: 'user', content: [
        { type: 'input_text', text: 'Answer with one JSON object only.' },
        { type: 'input_text', text: matchPrompt(looks) },
        { type: 'input_image', image_url: `data:image/jpeg;base64,${photo.toString('base64')}` },
      ] }],
      text: { format: { type: 'json_object' } },
      store: false,
    };
    const { status, json } = await openai('/responses', JSON.stringify(body), 'application/json');
    const cost = costOf(json?.usage);
    if (status < 200 || status >= 300) return update(row, { status: 'failed', code: 'mypet_busy', error: String(json?.error?.message || status).slice(0, 300), costCents: cost * 100 });
    let text = null;
    for (const item of json?.output || []) for (const c of item?.content || []) if (c?.type === 'output_text') text = c.text;
    const m = cleanMatch(safeJson(text, {}), looks);
    return update(row, { status: 'ready', match: JSON.stringify(m), lookId: m.look_id, costCents: cost * 100, finishedAt: deps.now() });
  } catch (e) {
    return update(row, { status: 'failed', code: 'mypet_failed', error: String(e.message).slice(0, 300) });
  }
}

async function runPaint(row, ask, sideImageUrl) {
  try {
    const [photoUrl, sheetUrl] = await Promise.all([fileUrl(ask.photoFileId), fileUrl(ask.sheetFileId)]);
    if (!photoUrl || !sheetUrl) return update(row, { status: 'failed', code: 'upload_unavailable' });
    const images = [
      { bytes: await bytesOf(sheetUrl), type: 'image/png', ext: 'png' },
      { bytes: await bytesOf(photoUrl), type: 'image/jpeg', ext: 'jpg' },
    ];
    if (ask.kind === 'back' && sideImageUrl) images.push({ bytes: await bytesOf(sideImageUrl), type: 'image/png', ext: 'png' });
    const form = editForm(paintPrompt(ask.kind, ask.species, ask.markings), images);
    // OpenAI's safety check sometimes refuses a harmless pet that paints fine
    // on a second try (2 of 33 in the Dec 4 likeness test): one more go
    let r = await openai('/images/edits', form.body, form.contentType);
    let cost = costOf(r.json?.usage);
    if (refused(r)) {
      r = await openai('/images/edits', form.body, form.contentType);
      cost += costOf(r.json?.usage);
    }
    if (refused(r)) return update(row, { status: 'failed', code: 'mypet_refused', costCents: cost * 100 });
    const b64 = r.json?.data?.[0]?.b64_json;
    if (r.status < 200 || r.status >= 300 || !b64) {
      return update(row, { status: 'failed', code: 'mypet_failed', error: String(r.json?.error?.message || r.status).slice(0, 300), costCents: cost * 100 });
    }
    const kept = await uploadResult(Buffer.from(b64, 'base64'), `mypet-${ask.kind}-${Date.now()}.png`);
    // only a side sheet that came out counts toward the pets; a retry and the views from behind don't
    return update(row, { status: 'ready', resultFileId: kept.id, resultUrl: kept.url, counted: ask.kind === 'side' && !ask.retry, costCents: cost * 100, finishedAt: deps.now() });
  } catch (e) {
    return update(row, { status: 'failed', code: 'mypet_failed', error: String(e.message).slice(0, 300) });
  }
}

// ---------------------------------------------------------------------------
// The game's calls (http-functions.js hands each one the player's visitor ID)
// ---------------------------------------------------------------------------

function gameOnly(playerId) {
  return String(playerId || '').startsWith(GAME_PREFIX) ? null : fail('not_for_game', 'Only the game can do this.');
}

/** POST /fetchDashMyPetUpload { kind: 'photo' | 'sheet', mimeType, ageBand } */
export async function myPetUpload(playerId, body) {
  const no = gameOnly(playerId) || (await ageRefusal(playerId, body?.ageBand));
  if (no) return no;
  const kind = body?.kind === 'sheet' ? 'sheet' : 'photo';
  const mimeType = kind === 'sheet' ? 'image/png' : 'image/jpeg';
  try {
    return { ok: true, uploadUrl: await deps.uploadUrl(mimeType, `mypet-${kind}-${Date.now()}.${kind === 'sheet' ? 'png' : 'jpg'}`) };
  } catch (e) {
    console.error(`My Pet upload address failed: ${e.message}`);
    return fail('upload_unavailable', 'Photo upload is unavailable right now. Please try again in a minute.');
  }
}

/** POST /fetchDashPetMatch { fileId, ageBand, looks } -> { ok, jobId } */
export async function startPetMatch(playerId, body) {
  const no = gameOnly(playerId) || (await ageRefusal(playerId, body?.ageBand));
  if (no) return no;
  const fileId = String(body?.fileId || '');
  const looks = cleanLooks(body?.looks);
  if (!/^[A-Za-z0-9_.~-]{2,120}$/.test(fileId) || looks.length < 10) return fail('bad_request', MESSAGES.bad_request);
  const rows = await rowsOf(playerId);
  const today = rows.filter((r) => r.kind === 'match' && deps.now() - ts(r) < DAY).length;
  if (today >= MYPET_RULES.matchesPerDay) return fail('match_today', MESSAGES.match_today);
  const row = await wixData.insert(JOBS, { playerId, kind: 'match', status: 'working', photoFileId: fileId, createdAt: deps.now() }, { suppressAuth: true });
  deps.background(runMatch(row, looks));
  return { ok: true, jobId: row._id };
}

/** POST /fetchDashMyPetPaint { kind, photoFileId, sheetFileId, sideJobId, species, markings, matchJobId, retry, ageBand } */
export async function startMyPetPaint(playerId, body) {
  const no = gameOnly(playerId) || (await ageRefusal(playerId, body?.ageBand));
  if (no) return no;
  const id = (v) => (/^[A-Za-z0-9_.~-]{2,120}$/.test(String(v || '')) ? String(v) : '');
  const ask = {
    kind: body?.kind === 'back' ? 'back' : 'side',
    photoFileId: id(body?.photoFileId),
    sheetFileId: id(body?.sheetFileId),
    sideJobId: id(body?.sideJobId),
    matchJobId: id(body?.matchJobId),
    species: body?.species === 'cat' ? 'cat' : 'dog',
    markings: String(body?.markings || ''),
    retry: body?.retry === true,
  };
  if (!ask.photoFileId || !ask.sheetFileId || !ask.matchJobId) return fail('bad_request', MESSAGES.bad_request);
  const rows = await rowsOf(playerId);
  const no2 = paintRefusal(ask, rows, ask.kind === 'side' ? await siteSidesLastHour() : 0, deps.now());
  if (no2) return no2;
  // the markings that go in the prompt are the match's own, not what the phone sent
  const match = safeJson(rows.find((r) => r._id === ask.matchJobId)?.match, {});
  ask.markings = match.markings || '';
  ask.species = match.species === 'cat' ? 'cat' : 'dog';
  const side = ask.kind === 'back' ? rows.find((r) => r._id === ask.sideJobId) : null;
  const row = await wixData.insert(JOBS, {
    playerId, kind: ask.kind, status: 'working', matchJobId: ask.matchJobId, sideJobId: ask.sideJobId || '',
    photoFileId: ask.photoFileId, sheetFileId: ask.sheetFileId, retry: ask.retry, counted: false, createdAt: deps.now(),
  }, { suppressAuth: true });
  deps.background(runPaint(row, ask, side?.resultUrl));
  return { ok: true, jobId: row._id };
}

/** GET /fetchDashMyPetJob/<id> -> { ok, status: working | ready | failed, match?, imageUrl?, code? } */
export async function getMyPetJob(playerId, jobId) {
  const no = gameOnly(playerId);
  if (no) return no;
  let row = null;
  try { row = await wixData.get(JOBS, String(jobId || ''), { suppressAuth: true }); } catch (e) { row = null; }
  if (!row || row.playerId !== playerId) return fail('not_found', 'That job is gone.');
  if (row.status === 'working' && deps.now() - ts(row) > MYPET_RULES.stuckMs) row = await update(row, { status: 'failed', code: 'timeout' });
  const out = { ok: true, status: row.status, kind: row.kind };
  if (row.status === 'failed') out.code = row.code || 'mypet_failed';
  if (row.status === 'ready' && row.kind === 'match') out.match = safeJson(row.match, null);
  if (row.status === 'ready' && row.kind !== 'match') out.imageUrl = row.resultUrl;
  return out;
}

/** The files a row still holds in Wix Media. */
function filesOf(r) {
  return [r.photoFileId, r.sheetFileId, r.resultFileId].filter(Boolean);
}

async function deleteRowFiles(rows) {
  const ids = [...new Set(rows.flatMap(filesOf))];
  let deleted = 0;
  for (const id of ids) {
    try { await deps.deleteFiles([id]); deleted++; } catch (e) {
      if (!/not.?found/i.test(e.message)) console.warn(`My Pet: couldn't delete file ${id}: ${e.message}`);
    }
  }
  for (const r of rows) await update(r, { photoFileId: '', sheetFileId: '', resultFileId: '', resultUrl: '', filesGone: true });
  return deleted;
}

/** POST /fetchDashMyPetDone { jobIds } : the phone has the pet, so the photo, sheets and paintings go for good. */
export async function finishMyPetJobs(playerId, body) {
  const no = gameOnly(playerId);
  if (no) return no;
  const want = new Set((Array.isArray(body?.jobIds) ? body.jobIds : []).map(String).slice(0, 20));
  const rows = (await rowsOf(playerId)).filter((r) => want.has(r._id) && !r.filesGone && r.status !== 'working');
  const files = await deleteRowFiles(rows);
  return { ok: true, files };
}

/** GET /fetchDashMyPetAllowance */
export async function myPetAllowance(playerId) {
  const no = gameOnly(playerId);
  if (no) return no;
  return { ok: true, ...allowanceOf(await rowsOf(playerId), deps.now()), rules: { petsPerPlayer: MYPET_RULES.petsPerPlayer, paintsPerPet: MYPET_RULES.paintsPerPet } };
}

// ---------------------------------------------------------------------------
// Clean-up (nightly, from jobs.config) and deletion requests
// ---------------------------------------------------------------------------

/** Files older than a day go for good; rows go after a year. */
export async function nightlyMyPetCleanup() {
  const now = deps.now().getTime();
  const old = await wixData.query(JOBS).lt('createdAt', new Date(now - MYPET_RULES.filesKeepMs)).limit(1000).find({ suppressAuth: true });
  const withFiles = old.items.filter((r) => !r.filesGone && filesOf(r).length);
  const files = await deleteRowFiles(withFiles);
  let rows = 0;
  for (const r of old.items) {
    if (now - ts(r) > MYPET_RULES.rowsKeepDays * DAY) {
      await wixData.remove(JOBS, r._id, { suppressAuth: true });
      rows++;
    }
  }
  return { files, rows };
}

/** A deletion request: every row and file of this player (dry run unless dryRun is false). */
export async function removePlayerMyPets(playerId, { dryRun = true } = {}) {
  const rows = await rowsOf(playerId);
  if (dryRun) return { rows: rows.length, files: rows.flatMap(filesOf).length, dryRun: true };
  const files = await deleteRowFiles(rows.filter((r) => !r.filesGone));
  for (const r of rows) await wixData.remove(JOBS, r._id, { suppressAuth: true });
  return { rows: rows.length, files };
}

/** Code panel: what My Pet has cost, from the rows (the rates are set on the high side). */
export async function myPetSpendReport(days = 30) {
  const since = new Date(deps.now().getTime() - days * DAY);
  const res = await wixData.query(JOBS).ge('createdAt', since).limit(1000).find({ suppressAuth: true });
  const sum = (k) => res.items.filter((r) => r.kind === k).reduce((n, r) => n + (Number(r.costCents) || 0), 0) / 100;
  const count = (k, s) => res.items.filter((r) => r.kind === k && (!s || r.status === s)).length;
  return {
    days,
    matches: count('match'), sides: count('side'), sidesReady: count('side', 'ready'), backs: count('back'), backsReady: count('back', 'ready'),
    dollars: { match: +sum('match').toFixed(2), side: +sum('side').toFixed(2), back: +sum('back').toFixed(2), total: +(sum('match') + sum('side') + sum('back')).toFixed(2) },
  };
}
