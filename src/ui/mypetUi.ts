/**
 * My Pet in the pet maker (the Photo step):
 *  - the photo match: when an 18+ player adds a photo, goodwookie.com reads
 *    it and the maker jumps to the closest body and coat ("Matched to your
 *    photo. Tap to change.") - the free preview;
 *  - "Paint my pet into the game": the run in mypet/make.ts, then a card
 *    with the pet running, to use it or paint again;
 *  - the painted pets on this phone, to switch between them.
 *
 * Shown only once the server answers /fetchDashMyPetAllowance (the Wix paste
 * of 8 Dec 2026), or with ?mypet=stand in a browser without the live
 * settings, which uses the free stand-in painter.
 */

import type { PetChoice } from '../art/pets';
import type { BreedId } from '../art/breeds';
import { HeroError, LIVE, preparePhoto } from '../hero/api';
import { loadAgeBand, portraitsAllowed } from '../hero/age';
import { track } from '../analytics';
import { fetchMyPetAllowance, matchPhoto, myPetMessage, upload, type MatchResult, type MyPetAllowance } from '../mypet/api';
import { livePainter, lookForMatch, makeMyPet, standInPainter } from '../mypet/make';
import { deleteMyPet, listMyPets, myPetLayer, myPetMeta, myPetUrl, type MyPetMeta } from '../mypet/frames';
import { lookById, lookListing, looks, type Look } from '../mypet/rig';

export interface MyPetCtx {
  choice(): PetChoice;
  setChoice(c: PetChoice): void;
  /** the pet maker again, on the Photo step */
  back(): void;
  redraw(): void;
  show(html: string): HTMLDivElement;
  esc(s: string): string;
  /** the pet's name as typed, or its display name */
  name(): string;
}

const STAND = !LIVE && new URLSearchParams(location.search).get('mypet') === 'stand';

let server: MyPetAllowance | undefined;
let asked = false;

/** One look at the server per visit: it answers only once the Wix paste is live. */
export function checkMyPetServer(onChange: () => void): void {
  if (asked || !LIVE) return;
  asked = true;
  void fetchMyPetAllowance().then((a) => {
    if (!a) return;
    server = a;
    onChange();
  });
}

/** My Pet can be offered: the server is there (or the stand-in), and the player is 18 or over. */
export function myPetOn(): boolean {
  if (STAND) return true;
  const band = loadAgeBand();
  return !!server && band !== undefined && portraitsAllowed(band);
}

interface Matched {
  photo: Blob;
  state: 'working' | 'ready' | 'failed';
  match?: MatchResult;
  matchJobId?: string;
  photoFileId?: string;
  error?: string;
}
let current: Matched | undefined;
let paintError = '';

/** The look the player's current pick is, for the stand-in match. */
function lookOfChoice(c: PetChoice): Look | undefined {
  if (c.species === 'dog' && c.dog) {
    const d = c.dog;
    return looks().find((l) => l.choice.breed === d.breed && l.choice.coat === d.coat && (!l.choice.ears || l.choice.ears === d.ears) && (!l.choice.tail || l.choice.tail === d.tail) && !l.choice.muzzle) ?? looks().find((l) => l.choice.breed === d.breed);
  }
  if (c.species === 'cat') return looks().find((l) => l.species === 'cat' && l.choice.palette === c.palette && (l.choice.catPattern ?? 'none') === (c.catPattern ?? 'none') && (l.choice.catBody ?? 'shorthair') === (c.catBody ?? 'shorthair'));
  return undefined;
}

/** Puts a look on the player's pet (keeping the bandana and the wardrobe). */
function applyLook(ctx: MyPetCtx, look: Look, myPet?: string): void {
  const cur = ctx.choice();
  const next: PetChoice = { ...cur, species: look.species };
  delete next.look;
  delete next.myPet;
  if (look.species === 'dog') {
    const ch = look.choice;
    next.dog = { breed: ch.breed as BreedId, coat: ch.coat!, ...(ch.ears ? { ears: ch.ears } : {}), ...(ch.tail ? { tail: ch.tail } : {}), ...(ch.muzzle ? { muzzle: true } : {}), ...(cur.dog?.bandana ? { bandana: cur.dog.bandana } : {}) };
  } else {
    next.palette = look.choice.palette as PetChoice['palette'];
    if (look.choice.catPattern) next.catPattern = look.choice.catPattern;
    else delete next.catPattern;
    if (look.choice.catBody) next.catBody = look.choice.catBody;
    else delete next.catBody;
  }
  if (myPet) next.myPet = myPet;
  ctx.setChoice(next);
}

function usePet(ctx: MyPetCtx, meta: MyPetMeta): void {
  const look = lookById(meta.lookId);
  if (look) applyLook(ctx, look, meta.id);
}

/**
 * A photo was chosen. For an 18+ player with My Pet on, goodwookie.com
 * reads it and the maker jumps to the closest body and coat.
 */
export function onPhotoChosen(ctx: MyPetCtx, photo: Blob): void {
  if (!myPetOn()) return;
  const mine: Matched = { photo, state: 'working' };
  current = mine;
  void (async () => {
    try {
      let match: MatchResult;
      if (STAND) {
        await new Promise((r) => setTimeout(r, 800));
        const look = lookOfChoice(ctx.choice()) ?? lookById('lab/yellow')!;
        match = { is_pet_photo: true, has_person: false, species: look.species, look_id: look.id, confidence: 1, coat: { base: '#b07a4a' }, markings: '' };
      } else {
        const fileId = await upload('photo', await preparePhoto(photo, 1024));
        const r = await matchPhoto(fileId, lookListing());
        match = r.match;
        mine.photoFileId = fileId;
        mine.matchJobId = r.jobId;
      }
      if (current !== mine) return;
      mine.match = match;
      if (!match.is_pet_photo || match.has_person) {
        mine.state = 'failed';
        mine.error = myPetMessage(match.has_person ? 'mypet_person' : 'mypet_no_pet');
      } else {
        mine.state = 'ready';
        applyLook(ctx, lookForMatch(match));
        track('mypet_matched');
      }
    } catch (e) {
      if (current !== mine) return;
      mine.state = 'failed';
      mine.error = e instanceof HeroError ? e.message : myPetMessage('mypet_failed');
    }
    if (document.querySelector('#ui .card.setup')) ctx.redraw();
  })();
}

/** The photo was taken away. */
export function forgetPhoto(): void {
  current = undefined;
}

/** "Matched to your photo" under the body and coat, while the match is the pet's look. */
export function matchNote(c: PetChoice): string {
  if (current?.state !== 'ready' || !current.match) return '';
  const look = lookForMatch(current.match);
  const now = lookOfChoice(c);
  return now && now.id === look.id ? '<span class="note">Matched to your photo. Tap to change.</span>' : '';
}

/** The My Pet box on the Photo step. */
export function myPetBox(ctx: MyPetCtx, hasPhoto: boolean): string {
  if (!myPetOn()) return '';
  const { esc } = ctx;
  const saved = listMyPets();
  const c = ctx.choice();
  const chips = saved.length
    ? `<div class="segs mypets">${saved
        .map((m) => `<span class="mpchip${c.myPet === m.id ? ' on' : ''}"><button class="seg" data-mypet="${m.id}">🎨 ${esc(m.name || 'My pet')}</button><button class="x" data-mypet-del="${m.id}" aria-label="Delete ${esc(m.name || 'this pet')}">✕</button></span>`)
        .join('')}</div>`
    : '';
  const left = STAND ? undefined : server;
  const count = left ? `<small>${left.petsLeft} of 2 pets left to paint on this phone</small>` : STAND ? '<small>Preview art: painted on this device for free.</small>' : '';
  let line: string;
  let button = '';
  if (!hasPhoto) line = 'Add a photo and your own pet gets painted into the game, running, jumping and swimming.';
  else if (!current || current.state === 'working') line = '<span class="working">Reading your photo…</span>';
  else if (current.state === 'failed') line = esc(current.error ?? myPetMessage('mypet_failed'));
  else {
    const look = lookForMatch(current.match!);
    line = `Closest body: <b>${esc(look.label)}</b>.`;
    const can = STAND || (left ? left.paintsLeft > 0 : false);
    button = can ? `<button class="btn navy paintpet">🎨 Paint ${esc(ctx.name())} into the game</button>` : `<small>${esc(myPetMessage('mypet_limit'))}</small>`;
  }
  const err = paintError ? `<p class="error">${esc(paintError)}</p>` : '';
  return `<div class="mypet"><p><b>Your own pet in the game</b> <span class="soon-tag">Test</span></p><p class="small">${line}</p>${err}${button}${count}${chips}</div>`;
}

export function wireMyPetBox(root: HTMLElement, ctx: MyPetCtx): void {
  root.querySelector('.paintpet')?.addEventListener('click', () => void paintPet(ctx));
  root.querySelectorAll<HTMLButtonElement>('[data-mypet]').forEach((b) =>
    b.addEventListener('click', () => {
      const m = myPetMeta(b.dataset.mypet);
      if (m) usePet(ctx, m);
      ctx.redraw();
    }),
  );
  root.querySelectorAll<HTMLButtonElement>('[data-mypet-del]').forEach((b) =>
    b.addEventListener('click', async () => {
      const id = b.dataset.mypetDel!;
      // a second tap deletes (painting again uses one of the phone's paints)
      if (b.dataset.sure !== '1') {
        b.dataset.sure = '1';
        b.textContent = 'Delete?';
        return;
      }
      await deleteMyPet(id);
      const c = ctx.choice();
      if (c.myPet === id) {
        const n = { ...c };
        delete n.myPet;
        ctx.setChoice(n);
      }
      ctx.redraw();
    }),
  );
}

async function paintPet(ctx: MyPetCtx): Promise<void> {
  const job = current;
  if (!job?.match || job.state !== 'ready') return;
  const name = ctx.name();
  paintError = '';
  const r = ctx.show(
    `<div class="card making mypetmaking">
      <div class="orb"><img src="${URL.createObjectURL(job.photo)}" alt="" /><i></i></div>
      <h1>Painting ${ctx.esc(name)}…</h1>
      <p class="step">Getting ready…</p>
      <div class="bar"><i style="width:2%"></i></div>
      <p class="small">This takes about two to four minutes. Keep the game open.</p>
    </div>`,
  );
  const step = r.querySelector('.step')!;
  const bar = r.querySelector<HTMLElement>('.bar i')!;
  let base = 0;
  const onStep = (line: string, done: number) => {
    step.textContent = line;
    base = done;
    bar.style.width = `${Math.round(done * 100)}%`;
  };
  // while a sheet is being painted, creep the bar so it doesn't look stuck
  const onTick = (ms: number) => (bar.style.width = `${Math.round(Math.min(base + 0.25, base + ms / 480_000) * 100)}%`);
  try {
    const painter = STAND ? standInPainter(job.match) : livePainter(job.photoFileId!, job.matchJobId!, job.match, onTick);
    const meta = await makeMyPet({ name, match: job.match, painter, onStep });
    track('mypet_painted');
    if (!STAND) server = (await fetchMyPetAllowance()) ?? server;
    usePet(ctx, meta);
    showResult(ctx, meta);
  } catch (e) {
    const msg = e instanceof HeroError ? e.message : myPetMessage('mypet_failed');
    if (e instanceof HeroError && (e.code === 'mypet_limit' || e.code === 'mypet_today')) server = (await fetchMyPetAllowance()) ?? server;
    paintError = msg;
    ctx.back();
  }
}

/** The new pet running, with the choice to use it or paint again. */
function showResult(ctx: MyPetCtx, meta: MyPetMeta): void {
  const { esc } = ctx;
  const r = ctx.show(
    `<div class="card mypetdone">
      <h1>Meet ${esc(meta.name || 'your pet')}!</h1>
      <div class="runstrip" style="background-image:url('${stripUrl(meta.id)}')"></div>
      <p class="small">Painted into the game's frames${STAND ? ' (preview art, painted on this device)' : ''}.${meta.stockBack ? ' The view from behind uses the closest body in its own colors.' : ''}</p>
      <div class="row"><button class="btn primary usepet">Play as ${esc(meta.name || 'my pet')} ✓</button></div>
      <p class="fine">Not quite right? Pick another body or coat in the maker, or delete it with the ✕ and paint again.</p>
    </div>`,
  );
  r.querySelector('.usepet')?.addEventListener('click', () => ctx.back());
}

function stripUrl(id: string): string {
  return myPetUrl(myPetLayer(id), 'run');
}
