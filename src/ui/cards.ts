import { CHALLENGE_TREATS, challengeLine, challengesFor } from '../challenges';
import './cards.css';
import { ding, isMuted, setMuted } from '../audio/sfx';
import { isMusicOn, setMusicOn } from '../audio/music';
import { PALETTES, type PetChoice, type Size, type Species } from '../art/pets';
import { sheetFor, sheetsFor } from '../art/sheets';
import { cardArtUrl, petCardUrl } from '../art/petLook';
import { BANDANAS, FEATURES, breedById, coatSwatch, shapeOption, type BreedId, type DogChoice, type Feature } from '../art/breeds';
import { CAT_BODIES, CAT_PATTERNS, catBodyById, catBodyOf, catPatternById } from '../art/cats';
import { BONUS } from '../config';
import { setTutorialDone, tutorialDone } from '../tutorial';
import { allLetters, LETTER_REPLAY_CHEST, replayChestOpen, BONUS_AFTER, BONUS_NAMES, bonusGame, bonusOpen, LETTERS, LEVELS, levelById, playStyle, WORLD_LIST, worldEndingAt, worldOf, type BonusKind, type PlayStyle, type Progress } from '../levels';
import { feedbackUrl, versionLine } from './feedback';
import { HERO_STEPS, HeroError, LIVE, checkName, knownNameVerdict, type NameVerdict, SERVER_PORTRAIT_DAYS, earnVideoPortrait, fetchAllowance, type ServerAllowance, gameCode, generateLive, isOnDevice, keepOnDevice, loadImage, messageFor, preparePhoto, reportDesign } from '../hero/api';
import { makeDemoPortrait, matchPalette } from '../hero/demo';
import { ageLine, loadAgeBand, portraitsAllowed, saveAgeBand } from '../hero/age';
import { openAgeGate } from './ageGate';
import { grownUpCheck } from './grownUp';
import { remoteStr } from '../remote';
import { colorUnlockId } from '../art/specialColors';
import { moveCodeOn } from '../cloudSave';
import { maybeAskRating, nudgesOn, planReminders, remindState, setReminders, shouldOfferReminders } from '../nudges';
import { openMoveIn, openMoveOut } from './cloudUi';
import { checkMyPetServer, matchNote, myPetBox, myPetOn, onPhotoChosen, wireMyPetBox, type MyPetCtx } from './mypetUi';
import { awardList, boardList, games, inApp, onGamesStatus, showNative, signInNative } from '../awards';
import { bodiesFor, comingSoon, findBody, type BodySize } from './bodies';
import { SLOTH, isChewy as isChewyPet, slothFit, slothRides } from '../art/rider';
import { TOPPER, TOPPERS, crownFromAlpha, setWornTopper, topperById, topperIconUrl, wornTopper, type WornTopper } from '../art/topper';
import { gamePet, gamePetNow, hatPicture, wantsGamePet } from './gamePet';
import { cardWear, cardWearNow, wearsOnCard } from './cardWear';
import { NECK_COLORS, NECK_ITEMS, isNeckHidden, neckIconUrl, neckItemById, validNeck } from '../art/neck';
import { FACE_ITEMS, faceIconUrl, validFace } from '../art/face';
import { BACK_ITEMS, CAPE_COLORS, backIconUrl, backItemById, validBack } from '../art/cape';
import { UNLOCKS, claimItem, grantItem, inSeason, isUnlocked, ownedItems, unlockHint, unlockHow, type Unlock } from '../wardrobe';
import {
  MAX_PETS,
  PORTRAITS_PER_PET,
  TOTAL_PORTRAITS,
  allowanceFor,
  cap,
  countPortrait,
  displayName,
  loadHero,
  markPetUsedUp,
  nameAck,
  setShirtLinks,
  setVideoPortraits,
  shirtDesignId,
  shirtLinksOn,
  SHIRT_LINK_DAYS,
  videoPortraits,
  petCounts,
  petKey,
  rememberPet,
  saveHero,
  savedPet,
  setNameAck,
  BANNER_TITLES,
  bannerTitle,
  setBannerTitle,
  setServerPets,
  setSlothWanted,
  slothWanted,
  type Hero,
  type LimitReason,
} from '../hero/store';
import { adBreak, addPrivacyButton, rewardedReady } from '../ads';
import { track } from '../analytics';
import { POWERS, POWER_KINDS, type PowerKind } from '../powerBonuses';
import { shareLabel, shareText } from '../share';
import { RACE_LINK, addRace, challengeText, decodeRace, encodeRace, loadRaces, markRacesSeen, newRaces, onRacesChange, raceResult, racer, senderName, splitsOf, startRaces, type Race, type RaceRec } from '../race';
import { loadGhost, runTime } from '../ghost';
import { bigText, lessMotion, setBigText, setLessMotion } from '../access';
import { shareHeroPicture } from './sharePic';
import { SHOP, kidMerch, merchOffer, shirtPreview, shopButton, shopLine, shopUrl } from './merch';
import {
  COUPON,
  couponsOn,
  PRODUCTS,
  packsBought,
  VIDEO_REWARDS,
  buy,
  couponThisMonth,
  runBonusTreats,
  freeBonusLeft,
  freeVideosLeft,
  getCoupon,
  inAppStore,
  nextCouponDate,
  onGrant,
  onStoreStatus,
  restorePurchases,
  storeStatus,
  videoReady,
  watchForBonus,
  watchForTreats,
  watchForPortrait,
} from '../store';
import { DAILY_AFTER, dailyDone, dailyOpen, dailyStreak } from '../daily';
import { ENDLESS_AFTER, endlessOpen } from '../endless';
import { activeEvent, claimMission as claimEventMission, claimStep, daysLeft, eventRec, eventRunGot, eventTrophies, missionView, onEventChange, settleEnded, stepsToClaim, type LiveEvent } from '../season';
import { claimMission, missionList, missionsLeft, missionsToClaim, type MissionView } from '../missions';
import { BOSSES, BOSS_TAGS, bossAfter, bossBeaten, bossById, bossDue, bossOpen, type BossDef } from '../bosses';
import { FLOORS, champion, floorWorld, lapOf, startOver, towerGates, towerOpen, towerSave } from '../tower';

/**
 * The cards shown over the game: make your hero (start), meet your hero
 * and pick a level (home), and the end-of-level card with the portrait
 * and the Design Your Pet shop button. They're plain web page elements on
 * top of the game canvas, so typing a name and choosing a photo work like
 * any web form on a phone.
 */

export interface CardHost {
  choice(): PetChoice;
  setChoice(c: PetChoice): void;
  /** Data URLs of the in-game run frames for a pet. */
  petFrames(c: PetChoice): string[];
  progress(): Progress;
  play(level: number): void;
  /** Starts the Backyard Toss bonus round that follows this level. */
  playBonus?(after: number): void;
  /** Starts a boss chase (bosses.ts). */
  playBoss?(id: string): void;
  /** The address of a boss picture: its painted file, or the code-painted stand-in while there's no file yet. */
  bossPic?(key: string): string;
  /** Starts today's Daily Trail (daily.ts). */
  playDaily?(): void;
  /** starts a Zoomies Run, the endless run (endless.ts) */
  playEndless?(): void;
  /** Starts the Boss Tower climb (tower.ts), from its last checkpoint. */
  playTower?(): void;
  /** Races a friend's ghost (race.ts). */
  playRace?(code: string): void;
  /** Whether a level (or a boss chase, by the boss's id) has a 3D version for this pet (World 1 and Bandit). */
  has3d?(level: number | string): boolean;
  /** Starts the 3D version of a level. */
  play3d?(level: number): void;
  /** Starts a boss chase in 3D. */
  play3dBoss?(id: string): void;
}

export interface BonusResult {
  /** the level the bonus round follows, if it was opened from one */
  after?: number;
  name: string;
  species: Species;
  returned: number;
  airCatches: number;
  golden: number;
  streaks: number;
  total: number;
  /** the treat jar after this round */
  jar: number;
  /**
   * The other bonus games (3 December) tell their own story: the game's name,
   * the title, the tally's rows and a tip when nothing was scored. Left out,
   * it's Backyard Toss's (balls brought back, air catches, golden treats, streaks).
   */
  game?: string;
  title?: string;
  rows?: [string, number][];
  tip?: string;
}

export interface RunResult {
  level: number;
  won: boolean;
  reason: string;
  score: number;
  best: number;
  newBest: boolean;
  meters: number;
  treats: number;
  treatsTotal: number;
  goals: { finish: boolean; treats: boolean; clean: boolean };
  stars: number;
  bestStars: number;
  /** the run was in 3D: the card's buttons stay in 3D where there is a 3D version */
  three?: boolean;
  /** a boss chase: which boss, the tags made, and the treat chest for a first win */
  boss?: { id: string; tags: number; chest: number };
  /** a Daily Trail: its length, the treats it paid (0 if already done today), and the streak now */
  daily?: { goalMeters: number; reward: number; streak: number };
  /** a Zoomies Run (endless.ts): how far it got, the best now, the trails run, and the last trail's name */
  endless?: { meters: number; best: number; newBest: boolean; trails: number; last: string };
  /** the boss who ran off with the ball at the end of the level (it's chased next) */
  thief?: string;
  /** the level's mini-challenges (challenges.ts): how far this run got, done (now or before), and done for the first time now */
  challenges?: { text: string; n: number; count: number; done: boolean; newly: boolean }[];
  /** a level won: the run's time and distances, for Challenge a friend (race.ts) */
  run?: { ms: number; goalPx: number; d: number[] };
  /** a friend race: its code, and whether it was a practice race (a level not open yet) */
  race?: { code: string; practice: boolean };
}

/**
 * What comes after a level: its boss, while the boss isn't beaten, or else the
 * next level. `gated` when the boss stands in the way (the next level isn't open yet).
 */
function stepAfter(host: CardHost, level: number): { boss?: BossDef; gated: boolean } {
  const p = host.progress();
  const b = bossAfter(level);
  if (!b || bossBeaten(p, b) || !host.playBoss) return { gated: false };
  // (after a lost chase the level before has to be won again: no boss until then)
  return { boss: bossOpen(p, b) ? b : undefined, gated: p.unlocked <= level };
}

/** The card's way on to a level or a boss: in 3D after a 3D run, if there is a 3D version, else in 2D. */
function onward(host: CardHost, res: RunResult): { play: (level: number) => void; playBoss: (id: string) => void } {
  const in3d = (what: number | string) => !!res.three && !!host.has3d?.(what);
  return {
    play: (level) => (in3d(level) && host.play3d ? host.play3d(level) : host.play(level)),
    playBoss: (id) => (in3d(id) && host.play3dBoss ? host.play3dBoss(id) : host.playBoss!(id)),
  };
}

/** The level's mini-challenges on the end card. */
function challengeBlock(res: RunResult): string {
  const list = res.challenges ?? [];
  if (!list.length) return '';
  const items = list
    .map((c) => `<li class="${c.done ? 'ok' : ''}">${esc(c.text)} <span>${c.n}/${c.count}</span>${c.newly ? ` <em>+${CHALLENGE_TREATS} treats!</em>` : ''}</li>`)
    .join('');
  return `<div class="chal"><b>Challenges</b><ul>${items}</ul></div>`;
}

function starRow(n: number): string {
  return [0, 1, 2].map((i) => `<i class="star${i < n ? ' on' : ''}">★</i>`).join('');
}

/** The F-E-T-C-H letters found on a level, for the trail map. */
function letterLine(p: Progress, id: number): string {
  const got = p.letters[id] ?? '';
  if (allLetters(p, id)) return replayChestOpen(id) ? `F-E-T-C-H found · all 5 again today: +${LETTER_REPLAY_CHEST} treats` : 'F-E-T-C-H found · replay chest won today';
  return `Letters ${[...LETTERS].map((c) => (got.includes(c) ? c : '_')).join(' ')}`;
}

/** The Design Your Pet app in the stores. */
const DYP_PLAY = 'https://play.google.com/store/apps/details?id=com.goodwookie.designyourpet&referrer=utm_source%3Dfetch-dash%26utm_medium%3Dgame';
const DYP_APP_STORE = 'https://apps.apple.com/us/app/design-your-pet-by-goodwookie/id6828224743';

let root: HTMLDivElement | undefined;
let runnerTimer: number | undefined;
let keyHandler: ((e: KeyboardEvent) => void) | undefined;
let photoFile: Blob | undefined;
let photoUrl: string | undefined;
let lastError = '';
/** the pet maker step last counted (maker_step), -1 once it's closed */
let lastMakerStep = -1;
let serverCountChecked = false;

function ui(): HTMLDivElement {
  if (!root) {
    root = document.createElement('div');
    root.id = 'ui';
    document.body.appendChild(root);
  }
  return root;
}

export function cardsOpen(): boolean {
  return Boolean(root && root.childElementCount > 0);
}

/** True when a page event happened on a card, so the game should ignore it. */
export function isUiEvent(e: Event): boolean {
  // (the 3D runs' layer reads its own touches: cancelled here, its Run and Quit buttons did nothing on a phone)
  if (e.target instanceof Element && e.target.closest('#fd3d')) return true;
  return Boolean(root && e.target instanceof Node && root.contains(e.target));
}

/** Told when the home screen (or a card over it) opens and closes, so the game can hide its score and buttons behind it. */
let homeListener: ((open: boolean) => void) | undefined;
let homeShowing = false;
export function onHomeScreen(cb: ((open: boolean) => void) | undefined): void {
  homeListener = cb;
}
function setHomeShowing(on: boolean): void {
  if (on === homeShowing) return;
  homeShowing = on;
  homeListener?.(on);
}

export function closeCards(): void {
  setHomeShowing(false);
  if (runnerTimer) window.clearInterval(runnerTimer);
  runnerTimer = undefined;
  if (keyHandler) document.removeEventListener('keydown', keyHandler);
  keyHandler = undefined;
  if (root) {
    root.innerHTML = '';
    root.classList.remove('open', 'title', 'home');
  }
}

/**
 * Keeps the field being typed in on screen. On a phone held sideways the
 * keyboard leaves only a strip of the screen (the app shrinks the game to
 * that strip), so the card scrolls the field into the middle of what's left.
 */
let focusKeeper = false;
function keepFocusInView(): void {
  if (focusKeeper) return;
  focusKeeper = true;
  const typing = () => {
    const el = document.activeElement;
    return el instanceof HTMLInputElement && el.type !== 'checkbox' && el.type !== 'file' && el.closest('#ui') ? el : null;
  };
  const reveal = () => requestAnimationFrame(() => typing()?.scrollIntoView({ block: 'center', inline: 'nearest' }));
  window.addEventListener('resize', reveal);
  window.visualViewport?.addEventListener('resize', reveal);
  // Again once the keyboard has had time to open
  document.addEventListener('focusin', () => {
    if (typing()) window.setTimeout(reveal, 350);
  });
}

function show(html: string, onEnter?: () => void): HTMLDivElement {
  closeCards();
  keepFocusInView();
  const r = ui();
  r.innerHTML = html;
  r.classList.add('open');
  if (onEnter) {
    keyHandler = (e) => {
      const typing = e.target instanceof HTMLInputElement;
      if (e.key === 'Enter' || (e.key === ' ' && !typing)) {
        e.preventDefault();
        onEnter();
      }
    };
    document.addEventListener('keydown', keyHandler);
  }
  return r;
}

function esc(s: string): string {
  return s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);
}

/** Restarts the open card's flipbook, e.g. once the pet's painted sprites have loaded. */
export function refreshPetFrames(host: CardHost): void {
  const root = document.getElementById('ui');
  if (root && cardsOpen()) startRunner(root, host);
}

/** Cycles the pet's run frames in an <img>, like a tiny flipbook. */
function startRunner(r: HTMLElement, host: CardHost): void {
  // a painted card picture that doesn't load gives way to the running pet
  r.querySelectorAll<HTMLImageElement>('img.card-art').forEach((img) => {
    img.onerror = () => {
      img.onerror = null;
      const t = document.createElement('template');
      t.innerHTML = img.dataset.fallback ?? '';
      (img.closest('.card-pic') ?? img).replaceWith(t.content);
      startRunner(r, host);
    };
  });
  const imgs = Array.from(r.querySelectorAll<HTMLImageElement>('.runner img, img.flip'));
  if (!imgs.length) return;
  const frames = host.petFrames(host.choice());
  let i = 0;
  imgs.forEach((img) => (img.src = frames[0]));
  if (runnerTimer) window.clearInterval(runnerTimer);
  runnerTimer = window.setInterval(() => {
    i = (i + 1) % frames.length;
    imgs.forEach((img) => (img.src = frames[i]));
  }, 60);
}

// ---------------------------------------------------------------------------
// Make your hero
// ---------------------------------------------------------------------------

/** The pet maker's steps, in order. */
// Don, 11 Dec: the photo comes second, right after the name, to bring the
// player's own pet into the game (and on to a Hero Portrait). Skipping it
// builds the pet by hand from the body up.
const STEPS = ['Pet', 'Photo', 'Body', 'Coat', 'Extras'] as const;
type StepName = (typeof STEPS)[number];
const STEP_HINT: Record<StepName, string> = {
  Pet: 'Two quick choices, then the fun part.',
  Photo: 'Optional. Skip it to build your pet yourself.',
  Body: 'Pick the shape closest to your pet. For a mix, go with its body type.',
  Coat: 'Colors, shapes and white markings for this body.',
  Extras: 'All optional. More things to wear unlock as you play.',
};
/** The pet maker's step numbers, for the buttons that open it on a step. */
export const PHOTO_STEP = STEPS.indexOf('Photo');
const BODY_STEP = STEPS.indexOf('Body');
/** The step the pet maker is on (kept while the card redraws after each tap). */
let setupStep = 0;
/** The size filter on the Body step. */
let bodyFilter: 'all' | BodySize = 'all';

/**
 * The pet maker: five short steps (Pet, Photo, Body, Coat, Extras) with the
 * pet on the left, changing with every tap. Every tap saves the choice and
 * redraws the card on the same step.
 */
export function openSetup(host: CardHost, opts: { canGoBack: boolean; step?: number }): void {
  if (opts.step !== undefined) setupStep = Math.max(0, Math.min(STEPS.length - 1, opts.step));
  const step = setupStep;
  const stepName = STEPS[step];
  // the pet maker's funnel: each step once per visit to it
  if (lastMakerStep !== step) {
    lastMakerStep = step;
    track('maker_step', { step: step + 1, name: stepName });
  }
  // Once per visit, take the server's count of free portraits (it's the one
  // that counts) and redraw the card if it differs from the device's.
  if (LIVE && !serverCountChecked) {
    serverCountChecked = true;
    void fetchAllowance().then((a) => {
      // An older server only counts one total; its refusals still show the pop-up.
      if (!a?.pets) return;
      const before = JSON.stringify(petCounts());
      takeServerAllowance(a);
      if (JSON.stringify(petCounts()) === before) return;
      if (!document.querySelector('#ui .card.setup') || document.querySelector('#ui .limitpop')) return;
      // Keep a name typed while the count was on its way.
      const typed = document.querySelector<HTMLInputElement>('#ui .card.setup .name');
      if (typed) saveHero({ ...(loadHero() ?? {}), name: typed.value.trim() });
      openSetup(host, { canGoBack: opts.canGoBack });
    });
  }
  const hero = loadHero();
  const c = host.choice();
  const hasPhoto = Boolean(photoFile);
  // My Pet (mypetUi.ts): the photo match and painting the player's own pet
  const mp: MyPetCtx = {
    choice: () => host.choice(),
    setChoice: (n) => host.setChoice(n),
    back: () => openSetup(host, { canGoBack: opts.canGoBack, step: PHOTO_STEP }),
    redraw: () => openSetup(host, { canGoBack: opts.canGoBack }),
    show: (html) => show(html),
    esc,
    name: () => (document.querySelector<HTMLInputElement>('#ui .card.setup .name')?.value.trim() || loadHero()?.name || displayName(loadHero(), host.choice().species)),
  };
  checkMyPetServer(() => {
    if (document.querySelector('#ui .card.setup') && !document.querySelector('#ui .limitpop')) mp.redraw();
  });
  const name = hero?.name ?? '';
  // A name this phone already asked about: the personal-use box shows before the portrait starts
  if (knownNameVerdict(name) === 'ack' && nameAck(name) === undefined) setNameAck(name, false);
  const allow = allowanceFor(name);
  const pets = petCounts();
  // The live portraits are for players 18 and over for now (hero/age.ts).
  // Asked once, when the player first goes to choose a photo.
  const band = LIVE ? loadAgeBand() : '18+';
  const ageOff = band !== undefined && !portraitsAllowed(band);
  const canPortrait = !ageOff && allow.totalLeft > 0;
  // a photo can be added for the portrait, or for My Pet (painting the pet into the game) once the portraits are used
  const canPhoto = !ageOff && (allow.totalLeft > 0 || myPetOn());

  const seg = (field: string, value: string, items: [string, string][]) =>
    items.map(([v, label]) => `<button class="seg${value === v ? ' on' : ''}" data-${field}="${v}">${label}</button>`).join('');
  const looks = sheetsFor(c.species);
  const look = sheetFor(c);
  const dog = c.species === 'dog' ? c.dog : undefined;
  const breed = breedById(dog?.breed);
  const isChewy = isChewyPet(c);
  /** which entry of the body list this pet is */
  const bodyId = c.species === 'cat' ? catBodyOf(c).id : (breed?.id ?? (look ? look.id : 'chewy'));
  const body = bodiesFor(c.species).find((b) => b.id === bodyId);

  // ---- the pet on the left ----
  const meta = [c.species === 'dog' ? 'Dog' : 'Cat', body?.label, breed && dog ? breed.coats[dog.coat]?.label : c.species === 'cat' ? PALETTES[c.palette]?.label : '', cap(c.size)]
    .filter(Boolean)
    .join(' · ');
  const stage = `<div class="stage">${petPicture(c)}${plate(displayName(hero, c.species))}<span class="meta">${esc(meta)}</span></div>`;

  // ---- each step's content ----
  let pane = '';
  if (stepName === 'Pet') {
    // The pets that already have portraits, to switch between them
    const petRow = pets.length
      ? `<div class="field">Your pets <div class="segs pets">${pets
          .map((p) => {
            const left = Math.max(0, PORTRAITS_PER_PET - p.used);
            const on = petKey(p.name) === petKey(name);
            return `<button class="seg${on ? ' on' : ''}" data-pet="${esc(p.name)}">${esc(p.name)} <small>${left ? `${left} left` : 'all used'}</small></button>`;
          })
          .join('')}${allow.newPetsLeft > 0 && allow.totalLeft > 0 && !allow.isNew ? '<button class="seg add" data-pet="">+ New pet</button>' : ''}</div></div>`
      : '';
    pane = `<h2>Who's your hero?</h2>
      <label class="field">Name
        <input class="name" maxlength="18" placeholder="Your pet's name" value="${esc(name)}" autocomplete="off" enterkeyhint="done" />
      </label>
      ${petRow}
      <div class="species">
        <button class="sp${c.species === 'dog' ? ' on' : ''}" data-species="dog"><img src="art/pets/lab/card-yellow.webp" alt="" />Dog</button>
        <button class="sp${c.species === 'cat' ? ' on' : ''}" data-species="cat"><img src="art/pets/cat/card-ginger.webp" alt="" />Cat</button>
      </div>
      `;
  } else if (stepName === 'Body') {
    const list = bodiesFor(c.species);
    const tiles = list
      .filter((b) => bodyFilter === 'all' || b.size === bodyFilter)
      .map((b) => {
        if (comingSoon(c.species, b)) return `<div class="body soon" data-body-id="${b.id}"><span class="soon-tag">Coming soon</span><div class="ph">🐾</div><b>${esc(b.label)}</b><small>${esc(b.covers)}</small></div>`;
        const pic = bodyCard(c, b.id);
        const on = b.id === bodyId;
        const attr = c.species === 'cat' ? ` data-cat-body="${b.id}"` : ` data-breed="${b.id}"`;
        return `<button class="body${on ? ' on' : ''}" data-body-id="${b.id}"${attr}>${pic ? `<img src="${pic}" alt="" />` : '<div class="ph">🐾</div>'}<b>${esc(b.label)}</b><small>${esc(b.covers)}</small></button>`;
      })
      .join('');
    pane = `<h2>Pick a body</h2>
      <input class="find" type="search" placeholder="${c.species === 'cat' ? 'Type a breed, like Maine Coon or Siamese' : 'Type a breed, like Schnauzer or Pit bull'}" autocomplete="off" enterkeyhint="search" />
      <p class="hit" aria-live="polite"></p>
      <div class="segs">${seg('filter', bodyFilter, [['all', 'All'], ['small', 'Small'], ['medium', 'Medium'], ['large', 'Large']])}</div>
      <div class="bodies">${tiles}</div>
      <div class="field">Size in the game <div class="segs">${seg('size', c.size, [['small', 'Small'], ['medium', 'Medium'], ['large', 'Large']])}</div></div>`;
  } else if (stepName === 'Coat') {
    if (c.species === 'dog' && breed && dog) {
      const coats = Object.entries(breed.coats)
        .map(([k, v]) => {
          const pic = cardArtUrl({ ...c, dog: { ...dog, coat: k } });
          const hex = `#${coatSwatch(breed, k).toString(16).padStart(6, '0')}`;
          // (the coat the player's painted pet is on shows that pet, marked as theirs)
          const mine = pic?.startsWith('blob:') || pic?.startsWith('data:');
          return `<button class="coattile${dog.coat === k ? ' on' : ''}${mine ? ' mine' : ''}" data-coat="${k}" style="--swatch:${hex}">${pic ? `<img src="${pic}" alt="" />` : '<i class="swatchpic"></i>'}<span>${esc(v.label)}</span>${mine ? '<em class="mine-tag">🎨 Your pet</em>' : ''}</button>`;
        })
        .join('');
      const shapes = (['ears', 'tail'] as const)
        .filter((g) => breed.variants[g])
        .map((g) => `<div class="field">${g === 'ears' ? 'Ears' : 'Tail'} <div class="segs">${seg(`shape-${g}`, shapeOption(dog, g)!, breed.variants[g]!.map((o): [string, string] => [o, cap(o)]))}</div></div>`)
        .join('');
      // the white markings painted for this body (whitemarks.py); the old "Coming soon" row is gone (Don, 11 Dec)
      const markings = FEATURES.filter((f) => breed.features[f.id])
        .map((f) => `<button class="seg${dog[f.id] ? ' on' : ''}" data-feature="${f.id}">${f.label}</button>`)
        .join('');
      pane = `<h2>${markings ? 'Coat and markings' : 'Coat'}</h2>
        <div class="field">Coat <span class="coatname">${esc(breed.coats[dog.coat].label)}</span><div class="coats">${coats}</div>${matchNote(c)}</div>
        ${shapes}
        ${markings ? `<div class="field">Markings <div class="segs">${markings}</div></div>` : ''}`;
    } else if (c.species === 'cat') {
      const coats = (Object.keys(PALETTES) as string[])
        .map((k) => `<button class="coattile${c.palette === k ? ' on' : ''}" data-palette="${k}"><img src="art/pets/${catBodyOf(c).dir}/card-${k}.webp" alt="" /><span>${PALETTES[k].label}</span></button>`)
        .join('');
      pane = `<h2>Coat and pattern</h2>
        <div class="field">Coat <div class="coats">${coats}</div>${myPetOn() ? matchNote(c) : hasPhoto ? '<span class="note">Matched to your photo. Tap to change.</span>' : ''}</div>
        ${looks.length ? `<div class="field">Look <div class="segs">${seg('look', look?.id ?? 'drawn', [['drawn', 'Drawn'], ...looks.map((l): [string, string] => [l.id, `\u{1F3A8} ${esc(l.label)}`])])}</div></div>` : ''}
        ${look ? '' : `<div class="field">Pattern <div class="segs">${seg('cat-pattern', catPatternById(c.catPattern).id, CAT_PATTERNS.map((m): [string, string] => [m.id, esc(m.label)]))}</div></div>`}`;
    } else {
      pane = `<h2>Coat</h2><p class="lead">Chewy is painted in his own colors. Pick another body to choose a coat, or go on to Extras.</p>`;
    }
  } else if (stepName === 'Extras') {
    const hexOf = (n: number) => `#${n.toString(16).padStart(6, '0')}`;
    // the colored bandana: breed dogs and every cat (cats' bandanas were painted for all 7 cat bodies on 4 Dec)
    const chips = (on: string | undefined, attr: string) =>
      `<div class="field">Bandana <div class="chips"><button class="chip coat none${on ? '' : ' on'}" ${attr}="" title="No bandana" aria-label="No bandana"></button>${Object.entries(BANDANAS)
        // special colors once bought in the Wardrobe (specialColors.ts)
        .filter(([k]) => !colorUnlockId(k) || isUnlocked(colorUnlockId(k)!, host.progress()))
        .map(([k, v]) => `<button class="chip coat${on === k ? ' on' : ''}" ${attr}="${k}" title="${cap(k)}" aria-label="${cap(k)} bandana" style="--coat:${hexOf(v)}"></button>`)
        .join('')}</div>${c.neck ? '<span class="note">Off while a Wardrobe neck item is on.</span>' : ''}</div>`;
    const bandanas =
      breed && dog
        ? chips(dog.bandana, 'data-bandana')
        : c.species === 'cat'
          ? chips(c.catBandana, 'data-cat-bandana')
          : `<p class="note">Chewy always wears his own blue bandana.</p>`;
    pane = `<h2>Extras</h2>
      <label class="sloth"><input type="checkbox"${slothRides(c) ? ' checked' : ''} />
        <img src="art/sloth/side.webp" alt="" />
        <span>Bring the sloth along <small>${isChewy ? 'He rides on Chewy\'s head in the game.' : `He rides on ${c.species === 'cat' ? 'your cat' : 'your pup'}'s head, in the game and in the portrait.`}</small></span></label>
      ${bandanas}
      <p class="note">Hats, collars, sunglasses and the hero cape are in the Wardrobe on the home screen.</p>
      ${
        canPortrait && hasPhoto
          ? `<div class="shortcut portraitname"><p><b>✨ Free Hero Portrait</b> Design Your Pet paints ${esc(displayName(hero, c.species))} from your photo as an Arcade Hero. Tap <b>Make my hero</b>.</p>
               <p class="small allow">${allowanceLine(name)}</p>${nameAckBox(name, c.species)}${knownNameVerdict(name) === 'no' ? `<p class="error namebad">${esc(messageFor('text_rejected'))}</p>` : ''}</div>`
          : canPortrait
            ? `<div class="shortcut"><p><b>✨ Free Hero Portrait</b> Add a photo and Design Your Pet paints ${esc(displayName(hero, c.species))} as an Arcade Hero, for the end cards and a shirt.</p><button class="btn navy" data-step="${PHOTO_STEP}">📷 Add a photo</button></div>`
            : ''
      }`;
  } else {
    // The example portrait is Chewy (with the sloth). For any other pet, the
    // photo box shows that pet instead, so it never looks like the wrong breed.
    const card = isChewy ? undefined : petCardUrl(c);
    const flip = '<img class="flip pet" alt="" />';
    const example = isChewy
      ? `<img src="./hero-example.webp" alt="" /><span class="tag">Example</span>`
      : card
        ? `<img class="pet card-art" src="${card}" alt="" data-fallback="${esc(flip)}" />`
        : flip;
    const photoBox = ageOff
      ? `<div class="drop used"><img src="${hero?.portrait ?? './hero-example.webp'}" alt="" /></div>
         <p class="small">${ageLine(band!)}</p>`
      : canPhoto
        ? `<label class="drop${hasPhoto ? ' has' : ''}">
             ${hasPhoto ? `<img src="${photoUrl}" alt="" />` : example}
             <input type="file" accept="image/*" />
             <span class="pick">${hasPhoto ? 'Change photo' : '📷 Choose a photo'}</span>
           </label>`
        : `<div class="drop used"><img src="${hero?.portrait ?? './hero-example.webp'}" alt="" /></div>
           <p class="small">You've used all ${TOTAL_PORTRAITS} free hero portraits.</p>
           <button class="btn gold more">Keep designing in Design Your Pet</button>`;
    const who = esc(displayName(hero, c.species));
    pane = `<h2>Bring ${who} into the game <span class="note">optional</span></h2>
      <div class="photostep">
        <div class="col">${photoBox}</div>
        <div class="col">
          <p class="lead">${photoLead(who, myPetOn(), canPortrait)}</p>
          ${hasPhoto ? '' : `<p class="small">No photo handy? <b>Skip</b> and build ${who} yourself.</p>`}
          ${canPortrait ? `<p class="small allow">${allowanceLine(name)}</p>${nameAckBox(name, c.species)}${knownNameVerdict(name) === 'no' ? `<p class="error namebad">${esc(messageFor('text_rejected'))}</p>` : ''}` : ''}
          <p class="fine">Use a photo of just your pet${LIVE ? '' : '. This preview makes a stand-in portrait on your device; the real one comes from Design Your Pet'}.</p>
          ${myPetBox(mp, photoFile)}
          ${LIVE ? `<p class="fine privacy">To have everything deleted from our server, email info@goodwookie.com with your game code <span class="code">${esc(gameCode())}</span>.</p>` : ''}
        </div>
      </div>`;
  }

  // ---- the card ----
  const steps = STEPS.map((l, i) => `<button class="${i < step ? 'done' : i === step ? 'now' : ''}" data-step="${i}"><i>${i < step ? '✓' : i + 1}</i>${l}</button>`).join('');
  const left = step === 0 ? (opts.canGoBack ? '<button class="btn ghost back">Back</button>' : '<button class="btn ghost skip">Skip, just play</button>') : `<button class="btn ghost" data-step="${step - 1}">‹ Back</button>`;
  const right =
    stepName === 'Photo' && !hasPhoto && canPhoto
      ? `<button class="btn ghost" data-step="${BODY_STEP}">Skip, build my own ›</button><button class="btn primary addpic">📷 Add a photo</button>`
      : step < STEPS.length - 1
      ? `<button class="btn primary" data-step="${step + 1}">Next: ${STEPS[step + 1]} ›</button>`
      : canPortrait && hasPhoto
        ? '<button class="btn ghost save">Skip the portrait</button><button class="btn primary go">✨ Make my hero</button>'
        : `<button class="btn primary save">${opts.canGoBack ? 'Save ✓' : 'Play ▶'}</button>`;
  const r = show(
    `<div class="card setup maker">
      <div class="mk-head">
        ${opts.canGoBack ? '<button class="round back" aria-label="Save and go back">‹</button>' : ''}
        <h1>Make your hero</h1>
        <nav class="steps" aria-label="Steps">${steps}</nav>
      </div>
      <div class="mk-main">
        ${stage}
        <div class="pane">${pane}</div>
      </div>
      ${lastError ? `<p class="error">${esc(lastError)}</p>` : ''}
      <div class="mk-foot">${left}<span class="hint">${step === 0 && !opts.canGoBack ? 'Name your pet, then add a photo to bring them into the game. Every step is optional.' : STEP_HINT[stepName]}</span>${right}</div>
    </div>`,
  );
  lastError = '';
  setHomeShowing(true); // the maker covers the trail, so the HUD and the pet on it step aside
  // a body or coat whose card picture isn't painted yet shows a paw or its coat color instead
  r.querySelectorAll<HTMLImageElement>('.body img, .coattile img').forEach((img) => {
    img.onerror = () => {
      img.onerror = null;
      const t = document.createElement('template');
      t.innerHTML = img.closest('.coattile') ? '<i class="swatchpic"></i>' : '<div class="ph">🐾</div>';
      img.replaceWith(t.content);
    };
  });
  startRunner(r, host);
  seatSloths(r);

  const nameInput = r.querySelector<HTMLInputElement>('.name');
  const typedName = () => (nameInput ? nameInput.value.trim() : name);
  const keepName = () => {
    if (nameInput) keepHeroName(host, nameInput.value.trim());
  };
  const redraw = () => openSetup(host, { canGoBack: opts.canGoBack });

  // Steps: the tabs at the top and Back / Next at the bottom
  r.querySelectorAll<HTMLButtonElement>('[data-step]').forEach((b) =>
    b.addEventListener('click', () => {
      keepName();
      if (canPortrait) precheckName(typedName(), () => openSetup(host, { canGoBack: opts.canGoBack }));
      openSetup(host, { canGoBack: opts.canGoBack, step: Number(b.dataset.step) });
    }),
  );

  // Switch to one of the pets with portraits, or start a new one
  r.querySelectorAll<HTMLButtonElement>('[data-pet]').forEach((b) =>
    b.addEventListener('click', () => {
      keepName();
      const next = b.dataset.pet ?? '';
      keepHeroName(host, next);
      redraw();
      if (!next) document.querySelector<HTMLInputElement>('#ui .card.setup .name')?.focus({ preventScroll: true });
    }),
  );
  r.querySelector('.more')?.addEventListener('click', () => openLimitPopup('total', name, redraw));

  r.querySelectorAll<HTMLButtonElement>('[data-species]').forEach((b) =>
    b.addEventListener('click', () => {
      keepName();
      const sp = b.dataset.species as Species;
      if (sp !== host.choice().species) {
        bodyFilter = 'all';
        host.setChoice({ ...host.choice(), species: sp });
      }
      redraw();
    }),
  );
  r.querySelectorAll<HTMLButtonElement>('[data-size]').forEach((b) =>
    b.addEventListener('click', () => {
      host.setChoice({ ...host.choice(), size: b.dataset.size as Size });
      redraw();
    }),
  );
  r.querySelectorAll<HTMLButtonElement>('[data-filter]').forEach((b) =>
    b.addEventListener('click', () => {
      bodyFilter = b.dataset.filter as typeof bodyFilter;
      redraw();
    }),
  );
  r.querySelectorAll<HTMLButtonElement>('[data-look]').forEach((b) =>
    b.addEventListener('click', () => {
      const id = b.dataset.look;
      host.setChoice({ ...host.choice(), look: id === 'drawn' ? undefined : id });
      redraw();
    }),
  );

  // Body search: typing a breed lights up the body it uses
  const find = r.querySelector<HTMLInputElement>('.find');
  const hit = r.querySelector('.hit');
  find?.addEventListener('input', () => {
    const b = findBody(host.choice().species, find.value);
    r.querySelectorAll<HTMLElement>('[data-body-id]').forEach((el) => el.classList.toggle('match', el.dataset.bodyId === b?.id));
    if (hit) {
      const typed = esc(find.value.trim());
      hit.textContent = '';
      if (find.value.trim().length < 3) return;
      hit.innerHTML = !b
        ? 'No match yet. Pick the closest shape.'
        : comingSoon(host.choice().species, b)
          ? `${typed} uses the <b>${esc(b.label)}</b> body. It's coming soon, so pick the closest one for now.`
          : `${typed} uses the <b>${esc(b.label)}</b> body. Tap it to choose it.`;
    }
    // a filter could hide the match
    if (b && bodyFilter !== 'all' && b.size !== bodyFilter) {
      bodyFilter = 'all';
      const keep = find.value;
      redraw();
      const again = document.querySelector<HTMLInputElement>('#ui .card.setup .find');
      if (again) {
        again.value = keep;
        again.focus({ preventScroll: true });
        again.dispatchEvent(new Event('input'));
      }
      return;
    }
    r.querySelector('.body.match')?.scrollIntoView({ block: 'nearest' });
  });
  find?.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      find.blur();
    }
  });

  // Breed dogs: every change saves and redraws the card
  const setDog = (f: (d: DogChoice) => DogChoice | undefined, lookId?: string) => {
    const cur = host.choice();
    const next: PetChoice = { ...cur };
    const d = cur.dog ? f(cur.dog) : undefined;
    if (d) {
      next.dog = d;
      delete next.look;
    } else {
      delete next.dog;
      next.look = lookId;
    }
    host.setChoice(next);
    redraw();
  };
  r.querySelectorAll<HTMLButtonElement>('[data-breed]').forEach((b) =>
    b.addEventListener('click', () => {
      const id = b.dataset.breed!;
      const br = breedById(id);
      const next: PetChoice = { ...host.choice(), species: 'dog' };
      if (br) {
        // keep the bandana when switching breeds
        next.dog = { breed: id as BreedId, coat: br.defaultCoat, ...(next.dog?.bandana ? { bandana: next.dog.bandana } : {}) };
        for (const f of br.startFeatures ?? []) next.dog[f] = true;
        delete next.look;
      } else {
        delete next.dog;
        next.look = 'chewy';
      }
      host.setChoice(next);
      redraw();
    }),
  );
  r.querySelectorAll<HTMLButtonElement>('[data-coat]').forEach((b) => b.addEventListener('click', () => setDog((d) => ({ ...d, coat: b.dataset.coat! }))));
  for (const g of ['ears', 'tail'] as const) {
    r.querySelectorAll<HTMLButtonElement>(`[data-shape-${g}]`).forEach((b) => b.addEventListener('click', () => setDog((d) => ({ ...d, [g]: b.getAttribute(`data-shape-${g}`)! }))));
  }
  r.querySelectorAll<HTMLButtonElement>('[data-bandana]').forEach((b) =>
    b.addEventListener('click', () =>
      setDog((d) => {
        const n = { ...d };
        if (b.dataset.bandana) n.bandana = b.dataset.bandana;
        else delete n.bandana;
        return n;
      }),
    ),
  );
  r.querySelectorAll<HTMLButtonElement>('[data-cat-bandana]').forEach((b) =>
    b.addEventListener('click', () => {
      const n = { ...host.choice() };
      const k = b.getAttribute('data-cat-bandana');
      if (k) n.catBandana = k;
      else delete n.catBandana;
      host.setChoice(n);
      redraw();
    }),
  );
  r.querySelectorAll<HTMLButtonElement>('[data-feature]').forEach((b) =>
    b.addEventListener('click', () =>
      setDog((d) => {
        const k = b.dataset.feature as Feature;
        const n = { ...d };
        if (n[k]) delete n[k];
        else n[k] = true;
        return n;
      }),
    ),
  );
  r.querySelectorAll<HTMLButtonElement>('[data-cat-pattern]').forEach((b) =>
    b.addEventListener('click', () => {
      keepName();
      const n = { ...host.choice() };
      const id = b.getAttribute('data-cat-pattern')!;
      if (id === 'none') delete n.catPattern;
      else n.catPattern = id;
      host.setChoice(n);
      redraw();
    }),
  );
  r.querySelectorAll<HTMLButtonElement>('[data-cat-body]').forEach((b) =>
    b.addEventListener('click', () => {
      keepName();
      const n = { ...host.choice() };
      const id = b.getAttribute('data-cat-body')!;
      if (id === CAT_BODIES[0].id) delete n.catBody;
      else n.catBody = id;
      host.setChoice(n);
      redraw();
    }),
  );
  r.querySelectorAll<HTMLButtonElement>('[data-palette]').forEach((b) =>
    b.addEventListener('click', () => {
      host.setChoice({ ...host.choice(), palette: b.dataset.palette! });
      redraw();
    }),
  );
  // No age answer yet: the age screen comes first, then the photo picker
  if (LIVE && band === undefined) {
    r.querySelector('label.drop')?.addEventListener('click', (e) => {
      e.preventDefault();
      openAgeGate((b) => {
        saveAgeBand(b);
        redraw();
        // Still inside the tap on Continue, so the picker is allowed to open
        if (portraitsAllowed(b)) document.querySelector<HTMLInputElement>('#ui .card.setup input[type=file]')?.click();
      });
    });
  }
  // the footer's Add a photo opens the photo box (the age screen first, when it hasn't been answered)
  r.querySelector('.addpic')?.addEventListener('click', () => r.querySelector<HTMLLabelElement>('label.drop')?.click());
  r.querySelector<HTMLInputElement>('input[type=file]')?.addEventListener('change', async (e) => {
    const f = (e.target as HTMLInputElement).files?.[0];
    if (!f) return;
    photoFile = f;
    if (photoUrl) URL.revokeObjectURL(photoUrl);
    photoUrl = URL.createObjectURL(f);
    try {
      const img = await loadImage(photoUrl);
      host.setChoice({ ...host.choice(), palette: matchPalette(img) });
      // 18+ with My Pet on: goodwookie.com reads the photo and picks the closest body and coat
      onPhotoChosen(mp, f);
    } catch {
      lastError = messageFor('bad_photo');
      photoFile = undefined;
    }
    redraw();
  });

  const finish = () => {
    keepName();
    markPetDesigned();
    lastMakerStep = -1;
    track('maker_done', { species: host.choice().species });
    const h = loadHero();
    if (!h?.name) saveHero({ ...(h ?? {}), name: '' });
    setupStep = 0;
    openHome(host);
  };
  wireMyPetBox(r, mp);
  r.querySelectorAll('.save, .back').forEach((el) => el.addEventListener('click', finish));
  r.querySelector('.skip')?.addEventListener('click', () => {
    keepName();
    setupStep = 0;
    lastMakerStep = -1;
    track('maker_skip');
    host.play(host.progress().current);
  });
  r.querySelector<HTMLInputElement>('.sloth:not(.nameack) input')?.addEventListener('change', (e) => {
    setSlothWanted((e.target as HTMLInputElement).checked);
    host.setChoice(host.choice()); // the sloth hops on (or off) the pet in the game too
    redraw();
  });
  r.querySelector('.go')?.addEventListener('click', () => {
    // This pet's free portraits are used (or 3 pets have theirs): explain where to go next
    const blocked = allowanceFor(typedName()).blocked;
    if (blocked) return openLimitPopup(blocked, typedName(), redraw);
    void makeHero(host, { canGoBack: opts.canGoBack });
  });
  // The portrait letters the name, so it needs one before it can be made
  const go = r.querySelector<HTMLButtonElement>('.go');
  const ackBox = r.querySelector<HTMLElement>('.namebox');
  const ackInput = ackBox?.querySelector<HTMLInputElement>('.nameack input');
  const nameNeeded = () => {
    // Each name is its own pet, so the count follows the name as it's typed
    const k = petKey(typedName());
    r.querySelectorAll<HTMLButtonElement>('.pets [data-pet]').forEach((el) => el.classList.toggle('on', Boolean(el.dataset.pet) && petKey(el.dataset.pet!) === k));
    r.querySelectorAll('.card.setup .plate').forEach((p) => (p.textContent = (typedName() || displayName(null, host.choice().species)).toUpperCase()));
    // The personal-use box shows only for a name the server asked about
    const ack = nameAck(typedName());
    const banner = bannerTitle(typedName());
    if (ackBox && ackInput) {
      ackBox.hidden = ack === undefined;
      ackInput.checked = ack === true && !banner;
      ackBox.querySelectorAll<HTMLButtonElement>('[data-banner]').forEach((b) => b.classList.toggle('on', b.dataset.banner === banner));
      const nb = ackBox.querySelector('.nbname');
      if (nb) nb.textContent = cap(typedName()) || 'This name';
    }
    if (!go) return;
    const empty = !typedName();
    const unticked = ack === false && !banner;
    const refused = knownNameVerdict(typedName()) === 'no';
    r.querySelector('.namebad')?.toggleAttribute('hidden', !refused);
    go.disabled = empty || unticked || refused;
    go.textContent = empty ? 'Add a name first (step 1)' : refused ? 'Pick another name (step 1)' : unticked ? 'Pick a title first' : '✨ Make my hero';
  };
  ackInput?.addEventListener('change', () => {
    setNameAck(typedName(), ackInput.checked);
    if (ackInput.checked) setBannerTitle(typedName(), undefined);
    nameNeeded();
  });
  ackBox?.querySelectorAll<HTMLButtonElement>('[data-banner]').forEach((b) =>
    b.addEventListener('click', () => {
      // a title instead of the name: no personal-use tick needed
      const again = bannerTitle(typedName()) === b.dataset.banner;
      setBannerTitle(typedName(), again ? undefined : b.dataset.banner);
      if (!again) setNameAck(typedName(), false);
      nameNeeded();
    }),
  );
  nameInput?.addEventListener('input', nameNeeded);
  // The keyboard's Go/Done key closes the keyboard, so the whole card shows again
  nameInput?.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      nameInput.blur();
    }
  });
  nameNeeded();
  if (step === 0 && !opts.canGoBack && !name) nameInput?.focus({ preventScroll: true });
}

/** What a photo does on the Photo step: as much as this player can use. */
function photoLead(who: string, myPet: boolean, portrait: boolean): string {
  const does = [
    ...(myPet ? ['match the body and coat', `paint ${who} into the game`] : []),
    ...(portrait ? ['make a free <b>Hero Portrait</b> for the end cards and a shirt'] : []),
  ];
  if (!does.length) return `Build ${who} by hand on the next steps: body, coat and extras.`;
  const list = does.length > 1 ? `${does.slice(0, -1).join(', ')} and ${does[does.length - 1]}` : does[0];
  return `Add a photo of ${who} and we'll ${list}. You can change anything after.`;
}

/** A body's picture for its tile: this pet's coat when it's the same body, else the body's first coat. */
function bodyCard(c: PetChoice, id: string): string | undefined {
  if (c.species === 'cat') return `art/pets/${catBodyById(id).dir}/card-${c.palette}.webp`;
  if (id === 'chewy') return cardArtUrl({ species: 'dog', size: c.size, palette: c.palette, look: 'chewy' });
  const b = breedById(id);
  if (!b) return undefined;
  const coat = c.dog?.breed === id ? c.dog.coat : b.defaultCoat;
  return cardArtUrl({ species: 'dog', size: c.size, palette: c.palette, dog: { breed: b.id, coat } });
}

/**
 * The pet standing, for the pet maker and the home screen: its painted card
 * picture with the sloth on its head when he's riding, or the running pet
 * when it has no card picture.
 */
function petPicture(c: PetChoice, cls = ''): string {
  const card = petCardUrl(c);
  const flip = `<div class="petpic ${cls}"><img class="flip" alt="" /></div>`;
  if (!card) return flip;
  const sloth = slothRides(c) ? `<img class="rider" src="art/sloth/ride.webp" alt="" data-size="${slothFit(c).size}" data-sink="${slothFit(c).sink}" />` : '';
  // the worn hat (seated in seatSloths), and a dog wearing things the card picture can't show is shown
  // as it stands on the trail (gamePet.ts; Don, 10 Dec)
  const worn = wornTopper();
  const hat = worn && topperById(worn.id) ? `<img class="hat" alt="" style="visibility: hidden" data-hat="${esc(JSON.stringify(worn))}" data-on-sloth="${sloth ? 1 : 0}" />` : '';
  // Wardrobe items painted onto the card picture (Elon's layers, cardWear.ts; Dec 10). A pet whose card
  // picture has no layers (a My Pet) still shows as it stands on the trail.
  const dressed = wearsOnCard(c, card);
  const game = !dressed && wantsGamePet(c);
  const src = (dressed && cardWearNow(c, card)) || (game && gamePetNow(c)) || card;
  const later = src === card && (dressed || game) ? ` data-${dressed ? 'wear' : 'game'}="${esc(JSON.stringify(c))}"` : '';
  return `<div class="petpic ${cls}${game ? ' gamepet' : ''}"><img class="card-art" src="${src}" alt="" data-fallback="${esc('<img class="flip" alt="" />')}"${later} />${sloth}${hat}</div>`;
}

/**
 * How the sloth sits on a big card picture (home screen, pet maker, cards).
 * Seated on the very top of the head the way the small in-game pet carries
 * him, his front paws hung over the eyes of a big standing pet (Don, 8 Dec:
 * "awkward" on a Pug). On cards he lies further back, on the crown and the
 * back of the neck like the logo, a little smaller, with his paws over the
 * top of the head instead of the face.
 */
const CARD_SLOTH = {
  /**
   * Where he rides (Dec 14, Don: "he's not riding Chewy's back, he's pasted on
   * top"): on the back, just behind the neck. His tummy's seat goes this far
   * back from the head, as a share of the pet's length.
   */
  back: 0.3,
  /** his size next to the in-game seat */
  size: 0.86,
  /** how far down into the fur he sinks, as a share of the pet's height */
  sink: 0.08,
  /** the band (share of his width) that has to be all pet for him to lie on it */
  band: 0.4,
  /** ...and how much of that band */
  fill: 0.92,
  /** he lies along the slope of the back there, at most this much (degrees) */
  maxTilt: 24,
  /** the soft shadow he casts on the fur: how far down (share of his height) and how dark */
  shade: { drop: 0.05, alpha: 0.35 },
};

/**
 * Seats the sloth on the pet's back in a card picture, lying along it with his
 * arms round the neck (the head is the highest point of the front 40% of the
 * body, pets face right). On a win he points ahead (point.webp has the same
 * size and seat as side.webp). His shadow is cut to the pet's outline.
 */
/**
 * The sloth's soft shadow on the fur: a blurred dark copy of him, a little
 * lower, cut to the pet's outline, drawn into a picture laid between the pet
 * and him (so it falls on the pet and never on the sky).
 */
async function slothShade(pet: HTMLImageElement, sloth: HTMLImageElement, box: { x: number; y: number; w: number; h: number; rot: number }, w: number, h: number): Promise<void> {
  try {
    const parent = sloth.parentElement;
    if (!parent) return;
    parent.querySelector('img.slothshade')?.remove();
    const c = document.createElement('canvas');
    c.width = w;
    c.height = h;
    const g = c.getContext('2d')!;
    // the sloth, turned about his seat, dropped a little
    const ox = box.x + SLOTH.seat.ride.x * box.w;
    const oy = box.y + SLOTH.seat.ride.y * box.h + CARD_SLOTH.shade.drop * box.h;
    g.save();
    g.translate(ox, oy);
    g.rotate((-box.rot * Math.PI) / 180);
    g.drawImage(sloth, -SLOTH.seat.ride.x * box.w, -SLOTH.seat.ride.y * box.h, box.w, box.h);
    g.restore();
    // black, then softened by shrinking and growing
    g.globalCompositeOperation = 'source-in';
    g.fillStyle = '#000';
    g.fillRect(0, 0, w, h);
    const small = document.createElement('canvas');
    small.width = Math.max(1, Math.round(w / 14));
    small.height = Math.max(1, Math.round(h / 14));
    small.getContext('2d')!.drawImage(c, 0, 0, small.width, small.height);
    g.globalCompositeOperation = 'copy';
    g.imageSmoothingEnabled = true;
    g.drawImage(small, 0, 0, w, h);
    // only where the pet is
    g.globalCompositeOperation = 'destination-in';
    g.drawImage(pet, 0, 0, w, h);
    const img = document.createElement('img');
    img.className = 'slothshade';
    img.alt = '';
    img.src = c.toDataURL('image/png');
    img.style.opacity = String(CARD_SLOTH.shade.alpha);
    parent.insertBefore(img, sloth);
  } catch {
    // no shadow: a picture that can't be read back
  }
}

function seatSloths(r: HTMLElement, cheer = false): void {
  r.querySelectorAll<HTMLElement>('.petpic').forEach((box) => {
    const pet = box.querySelector<HTMLImageElement>('img.card-art');
    if (!pet) return;
    const sloth = box.querySelector<HTMLImageElement>('img.rider');
    const hat = box.querySelector<HTMLImageElement>('img.hat');
    if (!sloth && !hat && !pet.dataset.game && !pet.dataset.wear) return;
    if (sloth && cheer) sloth.src = 'art/sloth/ride-point.webp';
    if (sloth) sloth.style.visibility = 'hidden';
    if (hat) hat.style.visibility = 'hidden';
    // the card picture with the Wardrobe items on, once it's made (cardWear.ts)
    if (pet.dataset.wear) {
      try {
        const c = JSON.parse(pet.dataset.wear) as PetChoice;
        const card = pet.getAttribute('src') ?? '';
        void cardWear(c, card).then((url) => {
          if (url && pet.isConnected && pet.getAttribute('src') === card) pet.src = url;
        });
      } catch {
        // the plain card picture stays
      }
      delete pet.dataset.wear;
    }
    // the pet as it stands on the trail, once it's made (gamePet.ts)
    if (pet.dataset.game) {
      try {
        const c = JSON.parse(pet.dataset.game) as PetChoice;
        void gamePet(c).then((url) => {
          if (url && pet.isConnected) pet.src = url;
        });
      } catch {
        // the card picture stays
      }
      delete pet.dataset.game;
    }
    if (hat?.dataset.hat) {
      try {
        void hatPicture(JSON.parse(hat.dataset.hat) as WornTopper).then((url) => {
          if (url && hat.isConnected) hat.src = url;
        });
      } catch {
        hat.remove();
      }
      delete hat.dataset.hat;
    }
    const seat = () => {
      const w = pet.naturalWidth;
      const h = pet.naturalHeight;
      if (!w || !h) return;
      const cv = document.createElement('canvas');
      cv.width = w;
      cv.height = h;
      const ctx = cv.getContext('2d', { willReadFrequently: true });
      if (!ctx) return;
      ctx.drawImage(pet, 0, 0);
      let data: Uint8ClampedArray;
      try {
        data = ctx.getImageData(0, 0, w, h).data;
      } catch {
        return;
      }
      let top = -1;
      let bottom = -1;
      let headX = 0;
      const solid = (x: number, y: number) => data[(y * w + x) * 4 + 3] > 128;
      for (let y = 0; y < h && top < 0; y++) {
        const xs: number[] = [];
        for (let x = Math.floor(w * 0.6); x < w; x++) if (solid(x, y)) xs.push(x);
        if (xs.length) {
          top = y;
          headX = xs.reduce((a, b) => a + b, 0) / xs.length;
        }
      }
      for (let y = h - 1; y >= 0 && bottom < 0; y--) {
        for (let x = 0; x < w; x++)
          if (solid(x, y)) {
            bottom = y;
            break;
          }
      }
      if (top < 0 || bottom <= top) return;
      const petH = bottom - top;
      /** The first row down from the top that's solid across most of a band centred on x. */
      const outlineAt = (cx: number, half: number) => {
        for (let y = top; y < top + petH * 0.6; y++) {
          let n = 0;
          let all = 0;
          for (let x = cx - half; x <= cx + half; x++) {
            if (x < 0 || x >= w) continue;
            all++;
            if (solid(x, y)) n++;
          }
          if (all && n / all >= CARD_SLOTH.fill) return y;
        }
        return undefined;
      };
      let slothBox: { x: number; y: number; w: number; h: number; rot: number } | undefined;
      if (sloth && sloth.naturalWidth) {
        const size = (Number(sloth.dataset.size) || SLOTH.size.dog) * CARD_SLOTH.size;
        const sh = petH * size;
        const sw = sh * (sloth.naturalWidth / sloth.naturalHeight);
        // the pet's length: from its rearmost to its frontmost point at the middle of its height
        let left = w;
        let right = 0;
        const midY = Math.round(top + petH * 0.45);
        for (let x = 0; x < w; x++) if (solid(x, midY)) { left = Math.min(left, x); right = Math.max(right, x); }
        const len = right > left ? right - left : w * 0.6;
        // on the back, behind the neck: the first row down that's solid across a band
        // as wide as his tummy
        const half = Math.max(2, Math.round(sw * CARD_SLOTH.band * 0.5));
        const sx = Math.max(half, Math.round(headX - CARD_SLOTH.back * len));
        const edge = outlineAt(sx, half) ?? top;
        // the slope of the back under him: the outline a little in front and behind
        const reach = sw * 0.35;
        const front = outlineAt(Math.min(w - 1, Math.round(sx + reach)), Math.max(2, Math.round(half * 0.5)));
        const rear = outlineAt(Math.max(0, Math.round(sx - reach)), Math.max(2, Math.round(half * 0.5)));
        const fy = front ?? edge;
        const ry = rear ?? edge;
        // (front higher than the rear: he tips up toward the neck)
        let rot = (Math.atan2(ry - fy, 2 * reach) * 180) / Math.PI;
        rot = Math.max(-CARD_SLOTH.maxTilt, Math.min(CARD_SLOTH.maxTilt, rot));
        const y = edge + petH * CARD_SLOTH.sink;
        const lx = sx - SLOTH.seat.ride.x * sw;
        const tp = y - SLOTH.seat.ride.y * sh;
        sloth.style.width = `${(sw / w) * 100}%`;
        sloth.style.left = `${(lx / w) * 100}%`;
        sloth.style.top = `${(tp / h) * 100}%`;
        // (turned about his seat, the spot on his tummy that rests on the back)
        sloth.style.transformOrigin = `${SLOTH.seat.ride.x * 100}% ${SLOTH.seat.ride.y * 100}%`;
        sloth.style.transform = Math.abs(rot) > 1 ? `rotate(${-rot}deg)` : '';
        sloth.style.visibility = '';
        slothBox = { x: lx, y: tp, w: sw, h: sh, rot };
        void slothShade(pet, sloth, slothBox, w, h);
      }
      if (hat && hat.naturalWidth) {
        // as in the game (GameScene.syncTopper): on the sloth's head when he rides, else on the pet's
        let hx: number;
        let hy: number;
        let size = TOPPER.size.dog;
        let lean = 0;
        if (slothBox) {
          const cr = (cheer ? TOPPER.slothCrown.ridePoint : TOPPER.slothCrown.ride);
          // the crown point turned with him about his seat
          const ox = (cr.x - SLOTH.seat.ride.x) * slothBox.w;
          const oy = (cr.y - SLOTH.seat.ride.y) * slothBox.h;
          const a = (-slothBox.rot * Math.PI) / 180;
          hx = slothBox.x + SLOTH.seat.ride.x * slothBox.w + ox * Math.cos(a) - oy * Math.sin(a);
          hy = slothBox.y + SLOTH.seat.ride.y * slothBox.h + ox * Math.sin(a) + oy * Math.cos(a) + TOPPER.slothSink * petH;
          size *= TOPPER.onSloth;
        } else {
          const alpha = new Uint8Array(w * h);
          for (let i = 0; i < w * h; i++) alpha[i] = data[i * 4 + 3];
          const cr = crownFromAlpha(alpha, w, h, false, Math.max(2, Math.round(TOPPER.skull * petH)), true);
          if (!cr) return;
          hx = cr.x;
          hy = cr.y + TOPPER.sink.side * petH;
          lean = cr.tilt ?? 0;
        }
        const hh = size * petH;
        const hw = hh * (hat.naturalWidth / hat.naturalHeight);
        hat.style.width = `${(hw / w) * 100}%`;
        hat.style.left = `${((hx - TOPPER.seat.side.x * hw) / w) * 100}%`;
        hat.style.top = `${((hy - TOPPER.seat.side.y * hh) / h) * 100}%`;
        // turned about its seat, along the slope of the skull
        hat.style.transformOrigin = `${TOPPER.seat.side.x * 100}% ${TOPPER.seat.side.y * 100}%`;
        hat.style.transform = Math.abs(lean) > 0.01 ? `rotate(${lean}rad)` : '';
        hat.style.visibility = '';
      }
    };
    const all = () => {
      if (pet.complete && (!sloth || sloth.complete) && (!hat || hat.complete || !hat.src)) seat();
    };
    pet.addEventListener('load', () => {
      if (sloth) sloth.style.visibility = 'hidden';
      all();
    });
    sloth?.addEventListener('load', all);
    hat?.addEventListener('load', all);
    all();
  });
}

/**
 * Shown once the name checker says the name also belongs to a brand or
 * character (Don, 9 Dec 2026): pick a fun banner title (the portrait can then
 * go on a shirt), or keep the name for personal use only.
 */
function nameAckBox(name: string, species: Species): string {
  const ack = nameAck(name);
  const pick = bannerTitle(name);
  const shown = esc(cap(name) || 'This name');
  const titles = BANNER_TITLES[species]
    .map((t) => `<button class="seg${pick === t ? ' on' : ''}" data-banner="${esc(t)}">${esc(t)}</button>`)
    .join('');
  return `<div class="namebox"${ack === undefined ? ' hidden' : ''}>
      <p class="small"><b class="nbname">${shown}</b> is also the name of a brand or character. Pick a title for the banner and the portrait can go on a shirt:</p>
      <div class="segs titles">${titles}</div>
      <label class="sloth nameack"><input type="checkbox"${ack && !pick ? ' checked' : ''} />
      <span>Keep the name on the banner <small>It's my pet's name. Personal use only, so it can't be printed on a shirt.</small></span></label>
    </div>`;
}

/**
 * Asks the name checker about a pet name in the background (once per name),
 * as the player moves on from step 1. A brand or character name then shows
 * the "It's my pet's name" box on the Photo step before anything is made.
 */
function precheckName(name: string, onNews: () => void): void {
  if (!LIVE || !name.trim() || knownNameVerdict(name)) return;
  void checkName(name).then((v: NameVerdict) => {
    if (v === 'ack' && nameAck(name) === undefined) setNameAck(name, false);
    // redraw only the Photo step, where the box and the warning are
    if ((v === 'ack' || v === 'no') && document.querySelector('#ui .card.setup .photostep') && !document.querySelector('#ui .limitpop')) onNews();
  });
}

async function makeHero(host: CardHost, opts: { canGoBack: boolean }): Promise<void> {
  if (!photoFile || !photoUrl) return;
  const name = loadHero()?.name ?? '';
  const shown = displayName(loadHero(), host.choice().species);
  const r = show(
    `<div class="card making">
      <div class="orb"><img src="${photoUrl}" alt="" /><i></i></div>
      <h1>Making ${esc(shown)} a hero…</h1>
      <p class="step">Getting ready…</p>
      <p class="small">This usually takes a minute or two. Keep the game open.</p>
    </div>`,
  );
  const step = r.querySelector('.step')!;
  const setStep = (s: string) => (step.textContent = s);
  try {
    let hero: Hero;
    if (LIVE) {
      // The name first (a second or two), so a brand or character name asks
      // for the tick now, not a minute into the portrait.
      setStep('Checking the name…');
      const verdict = await checkName(name || shown);
      if (verdict === 'no') throw new HeroError('text_rejected', messageFor('text_rejected'));
      const banner = bannerTitle(name || shown);
      if (verdict === 'ack' && nameAck(name || shown) !== true && !banner) throw new HeroError('name_ack_needed', messageFor('name_ack_needed'));
      const photo = await preparePhoto(photoFile);
      const res = await generateLive(photo, name || shown, setStep, { sloth: slothWanted(), nameAck: !banner && nameAck(name || shown) === true, banner });
      setStep('Saving your hero…');
      // Kept on the device: the server's copy is deleted after SERVER_PORTRAIT_DAYS.
      hero = {
        name,
        portrait: await keepOnDevice(res.url),
        source: 'live',
        designId: res.designId,
        madeAt: new Date().toISOString(),
        personalUse: !banner && nameAck(name || shown) === true,
        ...(banner ? { banner } : {}),
      };
      track('portrait_made');
      // The server's count already has this one in it
      if (res.allowance?.pets) takeServerAllowance(res.allowance);
      else countPortrait(name || shown);
    } else {
      const img = await loadImage(photoUrl);
      for (const s of HERO_STEPS) {
        setStep(s);
        await new Promise((res) => setTimeout(res, 650));
      }
      hero = { name, portrait: await makeDemoPortrait(img, bannerTitle(name || shown) || name || shown), source: 'demo' };
      countPortrait(name || shown);
    }
    const saved = saveHero(hero);
    markPetDesigned();
    rememberPet(hero, host.choice());
    photoFile = undefined;
    setupStep = 0;
    // A live portrait that couldn't be kept on the phone is lost once the
    // server deletes its copy, so the player is told to save it now.
    openHome(host, { reveal: true, notSaved: hero.source === 'live' && (!saved || !isOnDevice(hero.portrait)) });
  } catch (err) {
    const code = err instanceof HeroError ? err.code : 'failed';
    // The server says no more free portraits: the pop-up says why and where to go next
    const limit: LimitReason | undefined = code === 'limit_pet' ? 'pet' : code === 'limit_pets' ? 'pets' : code === 'limit_game' ? 'total' : undefined;
    if (limit === 'pet') markPetUsedUp(name || shown);
    // The name also belongs to a brand or character: the box under the name asks the player
    if (code === 'name_ack_needed') setNameAck(name || shown, false);
    if (limit) {
      // Pick up the server's count, so the card shows the same thing
      takeServerAllowance(await fetchAllowance());
    } else {
      lastError = err instanceof HeroError ? err.message : messageFor('failed');
    }
    openSetup(host, opts);
    if (limit) openLimitPopup(limit, name || shown, () => openSetup(host, opts));
  }
}

/** Keeps the typed name. A different name is a different pet: the current
 * pet's portrait and look are put aside, and the named pet's come back. */
function keepHeroName(host: CardHost, name: string): void {
  const h = loadHero();
  if (h?.portrait && petKey(h.name) && petKey(h.name) !== petKey(name)) {
    rememberPet(h, host.choice());
    const back = savedPet<PetChoice>(name);
    if (back) {
      host.setChoice(back.choice);
      saveHero({ ...back.hero, name: name || back.hero.name });
    } else {
      saveHero({ name });
    }
    return;
  }
  if (!h?.portrait && petKey(name) && petKey(h?.name ?? '') !== petKey(name)) {
    // Switching back to a pet that has a portrait saved on this device
    const back = savedPet<PetChoice>(name);
    if (back) {
      host.setChoice(back.choice);
      saveHero({ ...back.hero, name });
      return;
    }
  }
  saveHero({ ...(h ?? {}), name });
}

/** The server's count (it's the one that counts): per pet, and the extra portraits for videos. */
function takeServerAllowance(a: ServerAllowance | undefined): void {
  if (a?.pets) setServerPets(a.pets, a.portraitsUsed);
  if (a?.video) setVideoPortraits(a.video);
  if (a?.pets) setShirtLinks(a.shirtLinks === true);
}

/** Once a launch, with a portrait the server still has: does the Design Your
 * Pet page open it yet? (The answer comes with the portrait allowance.) */
let shirtChecked = false;
function checkShirtLinks(): void {
  if (shirtChecked || !LIVE || !shirtDesignId(loadHero())) return;
  shirtChecked = true;
  void fetchAllowance().then(takeServerAllowance);
}

/** "Chewy: 2 of 3 free portraits left · 7 of 9 in all" */
function allowanceLine(name: string): string {
  const a = allowanceFor(name);
  const all = `${a.totalLeft} of ${TOTAL_PORTRAITS} in all`;
  const who = a.petName ? `<b>${esc(a.petName)}</b>` : 'This pet';
  if (a.extra) return `${who}: 1 extra portrait, from a video 🎬`;
  if (a.blocked === 'pets') return `You've made portraits for ${MAX_PETS} pets. Pick one above to make more · ${all}`;
  if (a.blocked === 'pet') return `${who} has used ${PORTRAITS_PER_PET} of ${PORTRAITS_PER_PET} free portraits · ${all}`;
  if (a.isNew && petCounts().length) return `${name ? `New pet ${who}` : 'A new pet'}: ${a.petLeft} free portraits · ${all}`;
  return `${who}: ${a.petLeft} of ${PORTRAITS_PER_PET} free hero portraits left${petCounts().length ? ` · ${all}` : ''}`;
}

function isAndroid(): boolean {
  return /Android/i.test(navigator.userAgent);
}
function isIos(): boolean {
  return /iPhone|iPad|iPod/i.test(navigator.userAgent) || (/Macintosh/i.test(navigator.userAgent) && navigator.maxTouchPoints > 1);
}

/**
 * The pop-up when the free portraits run out (for this pet, for new pets, or
 * all 9): says why, and how to keep designing in the Design Your Pet app or
 * on goodwookie.com.
 */
export function openLimitPopup(reason: LimitReason, name: string, onExtra?: () => void): void {
  document.querySelector('#ui .limitpop')?.remove();
  const pet = allowanceFor(name).petName || 'your pet';
  const others = petCounts()
    .filter((p) => p.used < PORTRAITS_PER_PET)
    .map((p) => p.name);
  const a = allowanceFor('');
  let title: string;
  let why: string;
  if (reason === 'pet') {
    title = `That's all ${PORTRAITS_PER_PET} free portraits for ${esc(cap(pet))}`;
    why = `Fetch Dash gives every pet ${PORTRAITS_PER_PET} free hero portraits, for up to ${MAX_PETS} pets.`;
    if (others.length) why += ` You can still make portraits of ${esc(others.join(' or '))}.`;
    else if (a.newPetsLeft > 0 && a.totalLeft > 0) why += ` You can still make portraits of ${a.newPetsLeft === 1 ? 'one more pet' : `${a.newPetsLeft} more pets`}.`;
  } else if (reason === 'pets') {
    title = `You've made portraits for ${MAX_PETS} pets`;
    why = `Fetch Dash gives free hero portraits to up to ${MAX_PETS} pets per phone${others.length ? `. ${esc(others.join(' and '))} still ${others.length === 1 ? 'has' : 'have'} some left` : ''}.`;
  } else {
    title = `You've used all your free hero portraits`;
    why = `Fetch Dash gives ${PORTRAITS_PER_PET} free portraits per pet, for up to ${MAX_PETS} pets. Your heroes stay in the game.`;
  }
  // One extra portrait a week for watching a video (not for a 4th pet), once the server has it
  const vp = videoPortraits();
  const when = (iso?: string) => (iso ? new Date(iso).toLocaleDateString(undefined, { weekday: 'long' }) : 'next week');
  const videoRow =
    reason === 'pets' || !inAppStore() || !vp
      ? ''
      : vp.ready
        ? `<div class="videoextra"><button class="btn primary watchextra"${rewardedReady() ? '' : ' disabled'}>🎬 Watch a video for 1 extra portrait</button><small>One a week.</small></div>`
        : `<div class="videoextra"><small>You've had this week's extra portrait for a video. The next one is ready ${esc(when(vp.next))}.</small></div>`;
  const appUrl = isAndroid() ? DYP_PLAY : isIos() ? DYP_APP_STORE : DYP_PLAY;
  const appLabel = isAndroid() || isIos() ? '📱 Get the Design Your Pet app' : '📱 Design Your Pet on Google Play';
  const box = document.createElement('div');
  box.className = 'limitpop';
  box.setAttribute('role', 'dialog');
  box.setAttribute('aria-modal', 'true');
  box.innerHTML = `<div class="box">
      <h2>${title}</h2>
      <p>${why}</p>
      ${videoRow}
      <p class="keep">Keep designing ${reason === 'pet' ? esc(pet) : 'your pets'} in <b>Design Your Pet</b>: lots more art styles, up to 5 free designs every 24 hours, and you can put any design on a shirt, sticker or poster.</p>
      <div class="links">
        ${appUrl ? `<a class="btn primary" href="${appUrl}" target="_blank" rel="noopener">${appLabel}</a>` : ''}
        <a class="btn gold" href="${shopUrl(`limit-${reason}`)}" target="_blank" rel="noopener">🌐 Design on goodwookie.com</a>
      </div>
      <button class="btn ghost close">Back to the game</button>
    </div>`;
  const close = () => box.remove();
  box.querySelector('.close')!.addEventListener('click', close);
  box.querySelector<HTMLButtonElement>('.watchextra')?.addEventListener('click', (e) => {
    const b = e.currentTarget as HTMLButtonElement;
    const row = b.parentElement!;
    b.disabled = true;
    watchForPortrait(async (earned) => {
      if (!earned) {
        row.innerHTML = '<small>The video was closed early, so no extra portrait this time.</small>';
        return;
      }
      try {
        takeServerAllowance(await earnVideoPortrait());
        row.innerHTML = `<b>Extra portrait unlocked!</b> <small>Make it now, for ${esc(reason === 'pet' ? cap(pet) : 'any of your pets')}.</small>`;
        b.remove();
        box.querySelector('.close')!.textContent = 'Make my portrait';
        box.querySelector('.close')!.addEventListener('click', () => onExtra?.());
      } catch (err) {
        row.innerHTML = `<small>${esc(err instanceof HeroError ? err.message : messageFor('network'))}</small>`;
        takeServerAllowance(await fetchAllowance());
      }
    });
  });
  box.addEventListener('click', (e) => {
    if (e.target === box) close();
  });
  ui().appendChild(box);
  box.querySelector<HTMLElement>('.close')!.focus({ preventScroll: true });
}

// ---------------------------------------------------------------------------
// Meet your hero + pick a level
// ---------------------------------------------------------------------------

function portraitBlock(host: CardHost, hero: Hero | null, ribbon?: string): string {
  if (hero?.portrait) {
    return `<div class="portrait">
      <img src="${esc(hero.portrait)}" alt="" />
      ${ribbon ? `<div class="ribbon">${ribbon}</div>` : ''}
      ${hero.source === 'demo' ? '<span class="tag">Preview art</span>' : ''}
    </div>`;
  }
  // No portrait yet: show the pet's painted card picture (or the in-game pet) big on a sunburst instead
  const runner = '<div class="runner big"><img alt="" /></div>';
  const c = host.choice();
  const card = petCardUrl(c);
  // with the sloth riding, the card picture gets him on its head (seatSloths)
  const pic = slothRides(c) ? petPicture(c, 'withrider') : `<img class="card-art" src="${card}" alt="" data-fallback="${esc(runner)}" />`;
  return `<div class="portrait empty">
      <div class="burst"></div>
      ${card ? `<div class="card-pic">${pic}</div>` : runner}
      ${plate(displayName(hero, host.choice().species))}
      ${ribbon ? `<div class="ribbon">${ribbon}</div>` : ''}
    </div>`;
}

/** Where each level sits on the trail map, in a 1000 x 260 box. */
/**
 * One world's page of the trail map: its stops in a single winding row from
 * the left edge, then the boss and the bonus stop on the last stretch to the
 * right edge (on to the next world, or the ball after the last one).
 */
function worldPoints(n: number): { x: number; y: number }[] {
  return Array.from({ length: n }, (_, i) => ({ x: 90 + (i * 620) / Math.max(1, n - 1), y: 140 + 46 * Math.sin(i * 1.25 + 0.4) }));
}

function worldTrail(pts: { x: number; y: number }[]): { full: { x: number; y: number }[]; at: (stop: number) => number } {
  const last = pts[pts.length - 1];
  const full = [{ x: 0, y: pts[0].y + 10 }, ...pts, { x: 960, y: last.y < 140 ? 170 : 110 }];
  return { full, at: (k) => k };
}

/** How a level plays, in a few words, on the map. */
const STYLE_LABEL: Record<PlayStyle, string> = {
  run: 'Trail run',
  climb: 'Climbing',
  dig: 'Dig spots and tunnels',
  swim: 'Swimming',
  horizon: 'Run to the horizon',
  dark: 'Night run',
  space: 'Low gravity',
  rocket: 'Rocket pack',
};

/** The middle of the trail's curve from pts[i] to pts[i + 1] (the same curve trailPath draws). */
function curveMid(pts: { x: number; y: number }[], i: number, t = 0.5): { x: number; y: number } {
  const p0 = pts[Math.max(0, i - 1)];
  const p1 = pts[i];
  const p2 = pts[i + 1];
  const p3 = pts[Math.min(pts.length - 1, i + 2)];
  const c1 = { x: p1.x + (p2.x - p0.x) / 6, y: p1.y + (p2.y - p0.y) / 6 };
  const c2 = { x: p2.x - (p3.x - p1.x) / 6, y: p2.y - (p3.y - p1.y) / 6 };
  const u = 1 - t;
  const [a, b, c, d] = [u * u * u, 3 * u * u * t, 3 * u * t * t, t * t * t];
  return { x: a * p1.x + b * c1.x + c * c2.x + d * p2.x, y: a * p1.y + b * c1.y + c * c2.y + d * p2.y };
}

/** A smooth trail through the points (Catmull-Rom turned into curves). */
function trailPath(pts: { x: number; y: number }[]): string {
  if (pts.length < 2) return '';
  let d = `M${pts[0].x.toFixed(1)} ${pts[0].y.toFixed(1)}`;
  for (let i = 0; i < pts.length - 1; i++) {
    const p0 = pts[Math.max(0, i - 1)];
    const p1 = pts[i];
    const p2 = pts[i + 1];
    const p3 = pts[Math.min(pts.length - 1, i + 2)];
    const c1 = { x: p1.x + (p2.x - p0.x) / 6, y: p1.y + (p2.y - p0.y) / 6 };
    const c2 = { x: p2.x - (p3.x - p1.x) / 6, y: p2.y - (p3.y - p1.y) / 6 };
    d += ` C${c1.x.toFixed(1)} ${c1.y.toFixed(1)} ${c2.x.toFixed(1)} ${c2.y.toFixed(1)} ${p2.x.toFixed(1)} ${p2.y.toFixed(1)}`;
  }
  return d;
}

const hex = (n: number) => `#${n.toString(16).padStart(6, '0')}`;

/** The small hero picture in the corner of the map card. */
function heroMedal(hero: Hero | null): string {
  if (hero?.portrait) return `<button class="medal" title="See the full portrait"><img src="${esc(hero.portrait)}" alt="Hero portrait" /></button>`;
  return `<div class="medal empty"><img class="flip" alt="" /></div>`;
}

/**
 * The title screen: the Fetch Dash logo and a Play button, shown once when
 * the game opens, before the hero card or the trail map.
 */
export function openTitle(onPlay: () => void): void {
  const r = show(
    `<div class="titlecard">
      <img class="logo" src="./art/logo.webp" alt="Fetch Dash" />
      <button class="btn primary go">Play ▶</button>
      <p class="by">A Goodwookie game · Design Your Pet</p>
    </div>`,
    () => onPlay(),
  );
  r.classList.add('title');
  r.querySelector('.go')?.addEventListener('click', () => onPlay());
}

// ---------------------------------------------------------------------------
// Home: the pet, Play, and the buttons along the bottom
// ---------------------------------------------------------------------------

const ICON = {
  paw: '<svg viewBox="0 0 40 40" fill="#c8641f" stroke="#5a2c10" stroke-width="2"><ellipse cx="20" cy="27" rx="9" ry="7.5"/><ellipse cx="9" cy="17" rx="3.6" ry="4.6"/><ellipse cx="16" cy="10.5" rx="3.6" ry="4.8"/><ellipse cx="24" cy="10.5" rx="3.6" ry="4.8"/><ellipse cx="31" cy="17" rx="3.6" ry="4.6"/></svg>',
  map: '<svg viewBox="0 0 40 40" stroke="#16202a" stroke-width="2" stroke-linejoin="round"><path d="M5 9l9-3 12 4 9-3v24l-9 3-12-4-9 3z" fill="#f3e2b4"/><path d="M14 6v24M26 10v24" fill="none"/><path d="M9 25c4-1 5-6 9-6s5 4 9 2" fill="none" stroke="#a85433" stroke-dasharray="2 2"/></svg>',
  // a knotted red bandana with its two tails (Don, 11 Dec: the old cup shape read as underwear)
  bandana: '<svg viewBox="0 0 40 40" stroke="#16202a" stroke-width="1.7" stroke-linejoin="round" stroke-linecap="round"><path d="M31 9.5L37.5 3.5 38.5 11z" fill="#c8342c"/><path d="M31.5 12.5L39 16 33.5 20.5z" fill="#c8342c"/><path d="M4 13.5Q18 19.5 32 12.5L21.8 36Q20 39 18.2 36Z" fill="#d23b31"/><path d="M1.5 8.5Q17 15 32 7.5L32.5 13Q17 20.5 3 14Z" fill="#a82a23"/><circle cx="32.4" cy="10.4" r="3.3" fill="#a82a23"/><g fill="#fff" stroke="none"><circle cx="11" cy="20" r="1.7"/><circle cx="19" cy="23" r="1.7"/><circle cx="26.5" cy="19.5" r="1.4"/><circle cx="15.5" cy="28.5" r="1.5"/><circle cx="23" cy="29" r="1.3"/><circle cx="19.5" cy="33.5" r="1.1"/><circle cx="7" cy="11.5" r="0.9"/><circle cx="14" cy="13.8" r="0.9"/><circle cx="21" cy="14" r="0.9"/><circle cx="27.5" cy="11.6" r="0.9"/></g></svg>',
  jar: '<svg viewBox="0 0 40 40" stroke="#16202a" stroke-width="2" stroke-linejoin="round"><rect x="11" y="5" width="18" height="5" rx="1.5" fill="#a85433"/><path d="M10 12h20q3 0 3 4v15q0 5-5 5H12q-5 0-5-5V16q0-4 3-4z" fill="#eaf4f7"/><g transform="translate(12 19) scale(.42)"><path d="M8 3a5 5 0 0 1 4.6 3h14.8A5 5 0 1 1 32 12a5 5 0 1 1-4.6 2H12.6A5 5 0 1 1 8 8a5 5 0 1 1 0-5z" fill="#f6e7c6" stroke="#7a5a28" stroke-width="3"/></g></svg>',
  shirt: '<svg viewBox="0 0 40 40" stroke="#16202a" stroke-width="2" stroke-linejoin="round"><path d="M14 5l-9 5 3 8 4-2v19h16V16l4 2 3-8-9-5q-2 4-6 4t-6-4z" fill="#fff"/><circle cx="20" cy="21" r="4.5" fill="#c79a3e"/></svg>',
  trophy: '<svg viewBox="0 0 24 24" fill="#ffd76a" stroke="#16202a" stroke-width="1.8" stroke-linejoin="round"><path d="M7 3h10v5a5 5 0 0 1-10 0z"/><path d="M7 5H4v1.5A3.5 3.5 0 0 0 7.5 10M17 5h3v1.5a3.5 3.5 0 0 1-3.5 3.5" fill="none"/><path d="M12 13v4M8.5 21h7l-1-4h-5z"/></svg>',
  target: '<svg viewBox="0 0 40 40" stroke="#16202a" stroke-width="2"><circle cx="20" cy="20" r="15" fill="#d8452f"/><circle cx="20" cy="20" r="10" fill="#fffdf6"/><circle cx="20" cy="20" r="5" fill="#d8452f"/><path d="M20 20l13-13M27 6l6 1 1 6" fill="none" stroke-linecap="round" stroke-linejoin="round"/></svg>',
  // a checkered race flag on its pole
  flag: '<svg viewBox="0 0 40 40" stroke="#16202a" stroke-width="2" stroke-linejoin="round"><path d="M9 36V5" fill="none" stroke-linecap="round"/><path d="M9 6h24l-4 8 4 8H9z" fill="#fff"/><path d="M9 6h6v4H9zM21 6h6v4h-6zM15 10h6v4h-6zM27 10h4l-2 4h-2zM9 14h6v4H9zM21 14h6v4h-6zM15 18h6v4h-6zM27 18h2l2 4h-4z" fill="#16202a" stroke="none"/></svg>',
  gear: '<svg viewBox="0 0 24 24" fill="none" stroke="#16202a" stroke-width="2.2"><circle cx="12" cy="12" r="3.2"/><path d="M12 2.5v3M12 18.5v3M2.5 12h3M18.5 12h3M5.3 5.3l2.1 2.1M16.6 16.6l2.1 2.1M5.3 18.7l2.1-2.1M16.6 7.4l2.1-2.1"/></svg>',
};

export { COUPON };

function treatPill(host: CardHost, cls = ''): string {
  const cat = host.choice().species === 'cat';
  return `<button class="treatpill ${cls}" data-open="treats" title="Your treats" aria-label="Your treats: ${host.progress().bonusTreats}"><img src="art/props/${cat ? 'fish' : 'bone'}.webp" alt="" /><b>${host.progress().bonusTreats.toLocaleString()}</b></button>`;
}

// An event that arrives while the home screen is up (the app hands it over after the page loads) shows at once
let homeHost: CardHost | undefined;
onEventChange(() => {
  if (homeHost && root?.querySelector('.homescr')) openHome(homeHost);
});

export function openHome(host: CardHost, opts: { reveal?: boolean; notSaved?: boolean } = {}): void {
  homeHost = host;
  checkShirtLinks();
  const hero = loadHero();
  const p = host.progress();
  const c = host.choice();
  const name = displayName(hero, c.species);
  // the waiting reminders start again from now (nudges.ts)
  planReminders(p, cap(name));
  // Play goes on to the next level to win: after a replay of a level already
  // won (from the map, or the end card's Home), not that level again (Don, 14 Dec)
  const next = p.done.includes(p.current) && p.current < p.unlocked ? p.unlocked : p.current;
  const l = levelById(next);
  const toClaim = missionsToClaim(p);
  // The boss that stands in the way is what Play starts (the map still has every open level)
  const due = bossDue(p);
  const boss = due && due.after === next && host.playBoss ? due : undefined;
  // every boss beaten and the tower not won yet: Play climbs it
  const tower = !boss && host.playTower && towerOpen(p) && !champion(p);
  const play = () => (boss ? host.playBoss!(boss.id) : tower ? host.playTower!() : host.play(next));
  const r = show(
    `<div class="homescr${opts.reveal ? ' reveal' : ''}">
      <img class="logo" src="./art/logo.webp" alt="Fetch Dash" />
      <div class="hero">
        ${petPicture(c, 'home')}
        <button class="plate edit" title="Edit ${esc(name)}">${esc(name.toUpperCase())} <small>✎ edit</small></button>
        ${champion(p) ? `<button class="champbadge" data-open="tower" title="Champion: beat the Boss Tower">🏆 Champion${lapOf(p) > 1 ? ` · Lap ${lapOf(p)}` : ''}</button>` : ''}
      </div>
      <div class="topbar">
        ${hero?.portrait ? `<button class="round portraitbtn seeportrait" title="${esc(cap(name))}'s hero portrait" aria-label="See ${esc(cap(name))}'s hero portrait"><img src="${esc(hero.portrait)}" alt="" /></button>` : ''}
        ${treatPill(host)}
        <button class="round awardsbtn" data-open="awards" aria-label="Awards">${ICON.trophy}</button>
        <button class="round settings" aria-label="Settings">${ICON.gear}</button>
      </div>
      ${
        opts.reveal
          ? `<div class="meet" role="status">
        ${hero?.portrait ? `<button class="thumb seeportrait" aria-label="See the portrait"><img src="${esc(hero.portrait)}" alt="" /></button>` : ''}
        <div class="words"><b>Meet ${esc(cap(name))}!</b><span>Your hero is ready.</span>${hero?.portrait ? '<button class="link seeportrait">See the portrait</button>' : ''}</div>
        <button class="shut" aria-label="Close">×</button>
      </div>`
          : ''
      }
      ${opts.reveal ? "" : eventEndNote(p) || raceNote(host) || guideNote(hero, name) || newsNote()}
      ${opts.notSaved ? `<p class="error homeerr">We couldn't save this portrait on your phone. Use Save picture after your next run: our copy is deleted after ${SERVER_PORTRAIT_DAYS} days.</p>` : ''}
      <div class="playzone">
        ${
          boss
            ? `<button class="lvlribbon" data-open="map">${boss.icon} Boss · ${esc(boss.name)}</button>`
            : tower
              ? `<button class="lvlribbon" data-open="tower">🏰 The Boss Tower</button>`
              : `<button class="lvlribbon" data-open="map">Level ${l.id} · ${esc(l.name)} <span class="stars">${starRow(p.stars[l.id] ?? 0)}</span></button>`
        }
        <button class="btn primary play">Play ▶</button>
        <div class="modes">${dailyButton(host)}${endlessButton(host)}</div>
        ${eventButton()}
      </div>
      <nav class="dock" aria-label="Menu">
        <button class="tile" data-open="pet"><i>${ICON.paw}</i><span>My Pet</span></button>
        <button class="tile" data-open="map"><i>${ICON.map}</i><span>Trail map</span></button>
        <button class="tile" data-open="wardrobe"><i>${ICON.bandana}</i><span>Wardrobe</span></button>
        <button class="tile" data-open="missions"><i>${ICON.target}${toClaim ? `<b class="badge">${toClaim}</b>` : ''}</i><span>Missions</span></button>
        <button class="tile" data-open="treats"><i>${ICON.jar}</i><span>Treats</span></button>
        <button class="tile" data-open="races"><i>${ICON.flag}${newRaces() ? `<b class="badge">${newRaces()}</b>` : ''}</i><span>Races</span></button>
        <button class="tile" data-open="merch"><i>${ICON.shirt}</i><span>Merch</span></button>
      </nav>
    </div>`,
    play,
  );
  r.classList.add('home');
  setHomeShowing(true);
  startRunner(r, host);
  seatSloths(r);
  r.querySelector('.play')?.addEventListener('click', play);
  r.querySelector('.dailybtn')?.addEventListener('click', () => host.playDaily?.());
  r.querySelector('.zoomiesbtn')?.addEventListener('click', () => host.playEndless?.());
  r.querySelector('.edit')?.addEventListener('click', () => openSetup(host, { canGoBack: true, step: 0 }));
  r.querySelector('.settings')?.addEventListener('click', () => openSettings(host));
  const meet = r.querySelector<HTMLElement>('.meet:not(.guide):not(.news)');
  const shutMeet = () => {
    if (!meet?.isConnected || meet.classList.contains('gone')) return;
    meet.classList.add('gone');
    setTimeout(() => meet.remove(), 300);
  };
  // It stays until it's closed or the portrait is opened (it used to step
  // aside after 15 s, and on a phone that was gone before anyone read it).
  meet?.querySelector('.shut')?.addEventListener('click', shutMeet);
  r.querySelectorAll('.seeportrait').forEach((b) => b.addEventListener('click', () => {
    if (!hero?.portrait) return;
    shutMeet();
    r.querySelector('.bigportrait')?.remove();
    const big = document.createElement('button');
    big.className = 'bigportrait';
    big.innerHTML = `<img src="${esc(hero.portrait)}" alt="Hero portrait" /><span>Tap to close</span>`;
    big.addEventListener('click', () => big.remove());
    r.querySelector('.homescr')?.appendChild(big);
  }));
  const guide = r.querySelector<HTMLElement>('.guide');
  guide?.querySelector('.gostep')?.addEventListener('click', () => openSetup(host, { canGoBack: true, step: guide.dataset.guide === 'photo' ? PHOTO_STEP : 0 }));
  guide?.querySelector('.later')?.addEventListener('click', () => {
    guideLater(guide.dataset.guide as GuideStep);
    guide.classList.add('gone');
    setTimeout(() => guide.remove(), 300);
  });
  const rNote = r.querySelector<HTMLElement>('.racenote');
  rNote?.querySelector('.raceit')?.addEventListener('click', (e) => host.playRace?.((e.currentTarget as HTMLButtonElement).dataset.code!));
  rNote?.querySelector('.shut')?.addEventListener('click', () => {
    markRacesSeen();
    rNote.classList.add('gone');
    setTimeout(() => rNote.remove(), 300);
  });
  const evNote = r.querySelector<HTMLElement>('.evend');
  evNote?.querySelector('.shut')?.addEventListener('click', () => {
    evNote.classList.add('gone');
    setTimeout(() => evNote.remove(), 300);
  });
  const news = r.querySelector<HTMLElement>('.news');
  news?.querySelector('.shut')?.addEventListener('click', () => {
    try {
      localStorage.setItem(NEWS_SEEN_KEY, remoteStr('home_message'));
    } catch {
      // shown again next time
    }
    news.classList.add('gone');
    setTimeout(() => news.remove(), 300);
  });
  bindOpeners(r, host);
}

// The home screen's note from Remote Config (home_message, 13 Dec 2026): a
// line Don can change without a store update. Closed, it stays away until
// the message changes.
const NEWS_SEEN_KEY = 'fetch-dash-news-seen';
function newsNote(): string {
  const msg = remoteStr('home_message');
  if (!msg) return '';
  try {
    if (localStorage.getItem(NEWS_SEEN_KEY) === msg) return '';
  } catch {
    // show it
  }
  return `<div class="meet news" role="status"><div class="words">${esc(msg)}</div><button class="shut" aria-label="Close">×</button></div>`;
}

// ---------------------------------------------------------------------------
// Seasonal events (season.ts, 16 Dec 2026): the button on home, the event's
// card with its reward track and daily mission, the line on end cards, and a
// note on home after an event ends.

function eventIcon(ev: LiveEvent, cls = 'evicon'): string {
  return ev.pack.icon ? `<img class="${cls}" src="${esc(ev.base + ev.pack.icon)}" alt="" />` : `<span class="${cls}">${esc(ev.pack.item.emoji)}</span>`;
}

function eventButton(): string {
  const ev = activeEvent();
  if (!ev) return '';
  const r = eventRec(ev.pack.id);
  const n = stepsToClaim(ev.pack.id);
  const left = daysLeft(ev.pack);
  return `<button class="eventbtn" data-open="event">${eventIcon(ev)}<span><b>${esc(ev.pack.name)}</b> · ${(r?.have ?? 0).toLocaleString()} ${esc(ev.pack.item.many)} · ${left} day${left === 1 ? '' : 's'} left</span>${n ? `<b class="badge">${n}</b>` : ''}</button>`;
}

/** "+N blossoms" on an end card, while an event runs. */
function eventRunLine(): string {
  const ev = activeEvent();
  const got = eventRunGot();
  if (!ev || !got) return '';
  const have = eventRec(ev.pack.id)?.have ?? 0;
  return `<p class="jarline evline">${esc(ev.pack.item.emoji)} <b>+${got}</b> ${esc(got === 1 ? ev.pack.item.one : ev.pack.item.many)} for ${esc(ev.pack.name)} (${have.toLocaleString()} in all)</p>`;
}

/** Once an event has ended: what it paid (shown once, on the next home screen). */
let settled: { name: string; treats: number; emoji: string }[] = [];
function eventEndNote(p: Progress): string {
  settled = settled.concat(settleEnded(p));
  const s = settled.shift();
  if (!s) return '';
  return `<div class="meet news evend" role="status"><div class="words"><b>${esc(s.name)} is over.</b> Thanks for playing! ${s.treats ? `Your rewards and leftover ${esc(s.emoji)} made <b>+${s.treats.toLocaleString()}</b> treats in the jar.` : 'Everything you earned is yours to keep.'}</div><button class="shut" aria-label="Close">×</button></div>`;
}

export function openEvent(host: CardHost): void {
  const ev = activeEvent();
  if (!ev) {
    openHome(host);
    return;
  }
  const pk = ev.pack;
  const rec = eventRec(pk.id);
  const have = rec?.have ?? 0;
  const treat = host.choice().species === 'cat' ? '🐟' : '🦴';
  const next = pk.track.find((s) => have < s.at);
  const prevAt = pk.track.filter((s) => have >= s.at).reduce((a, s) => Math.max(a, s.at), 0);
  const pct = next ? Math.round((100 * (have - prevAt)) / (next.at - prevAt)) : 100;
  const steps = pk.track
    .map((s, i) => {
      const reached = have >= s.at;
      const claimed = !!rec?.claimed.includes(i);
      const what = s.kind === 'trophy' ? '🏆' : s.kind === 'item' ? '🎀' : treat;
      return `<li class="award${claimed ? ' done' : ''}">
        <i>${what}</i>
        <div class="grow"><b>${esc(s.label)}</b><small>${s.at.toLocaleString()} ${esc(pk.item.many)}${reached ? '' : ` · ${(s.at - have).toLocaleString()} to go`}</small></div>
        ${claimed ? '<em class="tick" aria-label="Claimed">✓</em>' : reached ? `<button class="btn gold claimstep" data-step="${i}">Claim</button>` : ''}
      </li>`;
    })
    .join('');
  const m = missionView(ev);
  const mission = m
    ? `<h2>Today's ${esc(pk.name)} mission</h2>
      <div class="row mission${m.claimed ? ' done' : ''}"><div class="grow"><b>${esc(m.text)}</b><div class="bar"><span style="width:${Math.round((100 * m.have) / m.goal)}%"></span></div><small>${m.have} / ${m.goal} · reward ${m.reward} ${esc(pk.item.many)}</small></div>
      ${m.claimed ? '<em class="tick">✓</em>' : m.done ? '<button class="btn gold claimmission">Claim</button>' : ''}</div>`
    : '';
  const double = pk.double.length ? ` The ${pk.double.map((d) => (d === 'daily' ? 'Daily Trail' : 'Zoomies Run')).join(' and ')} count${pk.double.length === 1 ? 's' : ''} double.` : '';
  const r = homeCard(
    host,
    'eventcard',
    `${esc(pk.name)}`,
    `<div class="row warm evhead">${eventIcon(ev, 'evbig')}<div class="grow"><b>${esc(pk.tagline)}</b><br><small>${daysLeft(pk)} day${daysLeft(pk) === 1 ? '' : 's'} left · ends ${esc(new Date(`${pk.end}T12:00:00`).toLocaleDateString(undefined, { month: 'long', day: 'numeric' }))}</small></div></div>
     <div class="evcount"><b>${esc(pk.item.emoji)} ${have.toLocaleString()}</b> ${esc(pk.item.many)}${next ? `<div class="bar"><span style="width:${pct}%"></span></div><small>${(next.at - have).toLocaleString()} more for: ${esc(next.label)}</small>` : '<small>Every reward reached!</small>'}</div>
     ${mission}
     <h2>Rewards</h2>
     <ul class="awardlist">${steps}</ul>
     <p class="note">${esc(cap(pk.item.many))} turn up on every trail.${pk.starBonus ? ` 3 stars on a level adds ${pk.starBonus}.` : ''}${double} When the event ends, rewards you reached are yours, and extra ${esc(pk.item.many)} turn into treats. Rewards can't be bought.</p>`,
  );
  r.querySelectorAll<HTMLButtonElement>('.claimstep').forEach((b) =>
    b.addEventListener('click', () => {
      if (claimStep(host.progress(), pk.id, Number(b.dataset.step))) ding();
      openEvent(host);
    }),
  );
  r.querySelector('.claimmission')?.addEventListener('click', () => {
    if (claimEventMission(pk.id)) ding();
    openEvent(host);
  });
  track('event_open', { event: pk.id });
}

// ---------------------------------------------------------------------------
// Getting started (Don, 9 Dec 2026): the first things a player is pointed to
// are designing their pet, then its hero portrait. Every step can be skipped:
// "Not now" puts the note away until the next launch, and after three of
// those it stays away (the maker is still on My Pet, the portrait on Merch).

type GuideStep = 'design' | 'photo';
const DESIGNED_KEY = 'fetch-dash-pet-designed';
const GUIDE_KEY = 'fetch-dash-guide-later';
const guideHidden = new Set<GuideStep>();

/** The player has been through the pet maker (or had a named pet before this note existed). */
function petDesigned(): boolean {
  try {
    if (localStorage.getItem(DESIGNED_KEY) === '1') return true;
  } catch {
    // fall through
  }
  const h = loadHero();
  return Boolean(h?.name || h?.portrait);
}
export function markPetDesigned(): void {
  try {
    localStorage.setItem(DESIGNED_KEY, '1');
  } catch {
    // asked again
  }
}
function guideLaters(): Record<string, number> {
  try {
    return JSON.parse(localStorage.getItem(GUIDE_KEY) ?? '{}') as Record<string, number>;
  } catch {
    return {};
  }
}
function guideLater(step: GuideStep): void {
  guideHidden.add(step);
  try {
    const n = guideLaters();
    localStorage.setItem(GUIDE_KEY, JSON.stringify({ ...n, [step]: (n[step] ?? 0) + 1 }));
  } catch {
    // hidden for this launch anyway
  }
}

/** The next getting-started step, if any is left and wanted. */
function guideStep(hero: Hero | null): GuideStep | undefined {
  const wanted = (st: GuideStep) => !guideHidden.has(st) && (guideLaters()[st] ?? 0) < 3;
  if (!petDesigned()) return wanted('design') ? 'design' : undefined;
  if (hero?.portrait) return undefined;
  const band = LIVE ? loadAgeBand() : '18+';
  if (band !== undefined && !portraitsAllowed(band)) return undefined;
  if (allowanceFor(hero?.name ?? '').totalLeft <= 0) return undefined;
  return wanted('photo') ? 'photo' : undefined;
}

function guideNote(hero: Hero | null, name: string): string {
  const st = guideStep(hero);
  if (!st) return '';
  const who = esc(cap(name));
  const whose = /s$/i.test(name.trim()) ? `${who}'` : `${who}'s`;
  const body =
    st === 'design'
      ? `<b>Step 1 of 2 · Design your pet</b><button class="btn primary gostep">🐾 Design my pet</button>`
      : `<b>Step 2 of 2 · ${whose} free hero portrait</b><button class="btn primary gostep">📷 Add a photo</button>`;
  return `<div class="guide meet" data-guide="${st}" role="note"><div class="words">${body}</div><button class="later shut" aria-label="Not now" title="Not now">×</button></div>`;
}

/** The buttons that open the other cards (home, map, and the cards themselves). */
function bindOpeners(r: HTMLElement, host: CardHost): void {
  r.querySelectorAll<HTMLButtonElement>('[data-open]').forEach((b) =>
    b.addEventListener('click', () => {
      const to = b.dataset.open;
      if (to === 'pet') openSetup(host, { canGoBack: true, step: 0 });
      else if (to === 'map') openMap(host);
      else if (to === 'tower') openMap(host, WORLD_LIST.length);
      else if (to === 'wardrobe') openWardrobe(host);
      else if (to === 'treats') openTreats(host);
      else if (to === 'merch') openMerch(host);
      else if (to === 'awards') openAwards(host);
      else if (to === 'missions') openMissions(host);
      else if (to === 'event') openEvent(host);
      else if (to === 'races') openRaces(host);
      else if (to === 'home') openHome(host);
      if (to && to !== 'home') track('card_open', { card: to });
    }),
  );
}

/** A card over the home screen: a title, the treat count and a close button. */
function homeCard(host: CardHost, cls: string, title: string, body: string): HTMLDivElement {
  const r = show(
    `<div class="card homecard ${cls}">
      <div class="hc-head"><h1>${title}</h1>${treatPill(host)}<button class="round close" data-open="home" aria-label="Close">×</button></div>
      <div class="hc-body">${body}</div>
    </div>`,
  );
  setHomeShowing(true);
  bindOpeners(r, host);
  return r;
}

/** Missions (missions.ts): today's 3 and this week's 3, each with a Claim button once done. */
export function openMissions(host: CardHost): void {
  const p = host.progress();
  const cat = host.choice().species === 'cat';
  const { daily, weekly } = missionList(p);
  const left = missionsLeft();
  const word = cat ? 'fish' : 'treats';
  const row = (m: MissionView) => {
    const pct = Math.round((m.have / m.goal) * 100);
    const btn = m.claimed
      ? '<span class="mdone">✓ Claimed</span>'
      : m.done
        ? `<button class="btn gold claim" data-key="${esc(m.key)}">Claim +${m.reward}</button>`
        : `<span class="mreward">+${m.reward} ${word}</span>`;
    return `<div class="row${m.done && !m.claimed ? ' warm' : ''}"><div class="grow"><b>${esc(m.text)}</b>
      <div class="bar"><span style="width:${pct}%"></span></div><small>${m.have.toLocaleString()} / ${m.goal.toLocaleString()}</small></div>${btn}</div>`;
  };
  const r = homeCard(
    host,
    'missions',
    'Missions',
    `<p class="lead">Finish a mission, then claim its ${word} for your jar.</p>
     <h2 class="mhead">Today <small>new ones in ${left.day}</small></h2>
     ${daily.map(row).join('')}
     <h2 class="mhead">This week <small>${left.week === 'ends tonight' ? 'ends tonight' : `new ones in ${left.week}`}</small></h2>
     ${weekly.map(row).join('')}`,
  );
  r.querySelectorAll<HTMLButtonElement>('.claim').forEach((b) =>
    b.addEventListener('click', () => {
      const got = claimMission(p, b.dataset.key ?? '');
      if (got) ding();
      openMissions(host);
    }),
  );
}

/** A note on the Wardrobe card after tapping a locked item: what it takes, and a Buy button for treat items. */
let wardrobeNote: { id: string; text: string; buy?: number } | undefined;

/** The seasonal shelf: this month's free item, and the next one coming (wardrobe.ts 'month' items). */
function seasonalShelf(p: Progress, now = new Date()): string {
  const months = Object.entries(UNLOCKS).filter((e): e is [string, Extract<Unlock, { kind: 'month' }>] => e[1].kind === 'month');
  if (!months.length) return '';
  const label = (id: string) => topperById(id)?.label ?? neckItemById(id)?.label ?? id;
  const m = now.getMonth();
  const here = months.filter(([, u]) => u.month === m);
  const next = months
    .filter(([, u]) => u.month !== m)
    .sort((a, b) => ((a[1].month - m + 12) % 12) - ((b[1].month - m + 12) % 12))[0];
  const owned = ownedItems();
  const nowLine = here.length
    ? here.map(([id]) => `${owned.has(id) ? '✓ ' : ''}<b>${esc(label(id))}</b>${owned.has(id) ? ' is yours' : ' is free this month, tap it below'}`).join(' · ')
    : 'Nothing this month';
  const nextLine = next ? ` · Next: <b>${esc(label(next[0]))}</b> in ${esc(next[1].name)}` : '';
  void p;
  return `<div class="row seasonal"><div class="grow">🗓 <b>Seasonal shelf</b>: ${nowLine}${nextLine}<br><small>Seasonal items are free in their month and yours to keep.</small></div></div>`;
}

export function openWardrobe(host: CardHost): void {
  const c = host.choice();
  const p = host.progress();
  // Something already worn but not owned (put on while everything was free for testers, before
  // the Wardrobe's rules): it's theirs, so it doesn't show as locked while it's on (Don, 10 Dec)
  for (const id of [wornTopper()?.id, c.neck?.id, c.face?.id, c.back?.id]) if (id && UNLOCKS[id] && !isUnlocked(id, p, c)) grantItem(id);
  const owned = ownedItems(c);
  const open = (id: string) => isUnlocked(id, p, c);
  const dog = c.species === 'dog' ? c.dog : undefined;
  const chewy = isChewyPet(c);
  // the neck, face and back items are painted on the breed and cat bodies and on Chewy
  const fits = !!dog || c.species === 'cat' || chewy;
  const petId = chewy ? 'chewy' : '';
  const hexOf = (n: number) => `#${n.toString(16).padStart(6, '0')}`;
  // a treat item the jar can already pay for isn't locked: it shows its price and Buy (Don, 10 Dec: padlocks
  // on things he had the treats for read as "can't have it")
  const canBuy = (id: string) => {
    const u = UNLOCKS[id];
    return !open(id) && u?.kind === 'treats' && p.bonusTreats >= u.price;
  };
  const tag = (id: string) => {
    if (open(id)) return UNLOCKS[id] && !owned.has(id) ? '<small>Earned</small>' : '';
    const u = UNLOCKS[id];
    if (canBuy(id) && u?.kind === 'treats') return `<small class="buy">${u.price.toLocaleString()} · Buy</small>`;
    return `<small>🔒 ${unlockHint(id, p)}</small>`;
  };
  const item = (attr: string, on: boolean, icon: string, label: string, id: string, disabled = false) =>
    `<button class="item${on ? ' on' : ''}${open(id) || canBuy(id) ? '' : ' locked'}${canBuy(id) ? ' forsale' : ''}" ${attr} data-label="${esc(label)}"${disabled ? ' disabled' : ''}><img src="${icon}" alt="" /><span>${label}</span>${disabled ? '<small>Not on Chewy</small>' : tag(id)}</button>`;
  const none = (attr: string, on: boolean) => `<button class="item${on ? ' on' : ''}" ${attr}><span class="swatch none"></span><span>None</span></button>`;
  // (each color row says whose colors they are, so it isn't read as the item just above it)
  const chips = (attr: string, colors: Record<string, number>, cur: string | undefined, whose = '') =>
    `<div class="chips">${whose ? `<span class="chips-for">${esc(whose)} color</span>` : ''}${Object.entries(colors)
      .map(([k, v]) => {
        // a special color not bought yet: a padlock, and a tap says its price (specialColors.ts)
        const id = colorUnlockId(k);
        const lock = id && !open(id) ? ` data-color-lock="${id}" data-label="${cap(k)} color"` : '';
        return `<button class="chip coat${cur === k ? ' on' : ''}${lock ? (canBuy(id!) ? ' forsale' : ' locked') : ''}" ${attr}="${k}"${lock} title="${cap(k)}${lock ? ` · ${unlockHint(id!, p)}` : ''}" aria-label="${cap(k)}${lock ? ' (locked)' : ''}" style="--coat:${hexOf(v)}"></button>`;
      })
      .join('')}</div>`;

  // hats (one picture fits every pet, so any pet can wear one)
  const worn = wornTopper();
  const hats =
    none('data-topper=""', !worn) +
    TOPPERS.map((t) => item(`data-topper="${t.id}"`, worn?.id === t.id, topperIconUrl(t.id), t.label, t.id)).join('');
  const hatColor = worn && topperById(worn.id)?.tint ? chips('data-topper-color', BANDANAS, worn.color ?? TOPPER.defaultTint[worn.id], topperById(worn.id)?.label) : '';

  // around the neck: the colored bandana (dogs) or a Wardrobe neck item, one at a time
  const neckOn = c.neck?.id;
  const bandanas = dog
    ? Object.entries(BANDANAS)
        .map(([k, v]) => {
          const id = colorUnlockId(k);
          const lock = id && !open(id);
          return `<button class="item${!neckOn && dog.bandana === k ? ' on' : ''}${lock ? (canBuy(id!) ? ' forsale' : ' locked') : ''}" data-bandana="${k}"${lock ? ` data-color-lock="${id}" data-label="${cap(k)} color"` : ''}><span class="swatch" style="background:${hexOf(v)}"></span><span>${cap(k)}</span>${id ? tag(id) : ''}</button>`;
        })
        .join('')
    : '';
  const neck = fits
    ? none('data-neck=""', !neckOn && !dog?.bandana) +
      bandanas +
      NECK_ITEMS.map((n) => item(`data-neck="${n.id}"`, neckOn === n.id, neckIconUrl(n.id), n.label, n.id, !!petId && isNeckHidden(petId, n.id))).join('')
    : '';
  const neckItem = neckItemById(neckOn);
  const neckColor = neckItem && neckItem.fixedTint === undefined ? chips('data-neck-color', NECK_COLORS, c.neck?.color ?? neckItem.defaultColor, neckItem.label) : '';

  const face = fits ? FACE_ITEMS.map((f) => item(`data-face="${f.id}"`, c.face?.id === f.id, faceIconUrl(f.id), f.label, f.id)).join('') : '';
  const back = fits ? BACK_ITEMS.map((b) => item(`data-back="${b.id}"`, c.back?.id === b.id, backIconUrl(b.id), b.label, b.id)).join('') : '';
  const backColor = c.back ? chips('data-back-color', CAPE_COLORS, c.back.color ?? backItemById(c.back.id)?.defaultColor, backItemById(c.back.id)?.label) : '';
  const sloth = `<button class="item${slothRides(c) ? ' on' : ''}" data-sloth><img src="art/sloth/side.webp" alt="" /><span>Sloth</span></button>`;

  const r = homeCard(
    host,
    'wardrobe',
    'Wardrobe',
    `<div class="tryon">${petPicture(c, 'try')}<div class="who"><b>${esc(cap(displayName(loadHero(), c.species)))}</b><p>Tap something to put it on. You'll see it on the trail.</p></div></div>
     ${seasonalShelf(p)}
     <h2>Hats</h2><div class="items">${hats}</div>${hatColor}
     ${neck ? `<h2>Neck</h2><div class="items">${neck}</div>${neckColor}` : ''}
     ${face || back ? `<h2>Face and back</h2><div class="items">${face}${back}${sloth}</div>${backColor}` : `<h2>Rider</h2><div class="items">${sloth}</div>`}
     <p class="note">Buy items with treats, or earn them with stars, bosses and levels. Bandanas and the sloth are always free.</p>`,
  );
  const note = wardrobeNote;
  wardrobeNote = undefined;
  if (note) {
    const box = document.createElement('div');
    box.className = 'row warm wnote';
    box.innerHTML = `<div class="grow">${esc(note.text)}</div>${note.buy !== undefined ? `<button class="btn gold" data-buy="${esc(note.id)}">Buy for ${note.buy.toLocaleString()}</button>` : ''}<button class="btn ghost" data-note-close>OK</button>`;
    r.querySelector('.tryon')?.after(box);
    box.querySelector('[data-note-close]')?.addEventListener('click', () => box.remove());
    box.querySelector<HTMLButtonElement>('[data-buy]')?.addEventListener('click', (e) => {
      const id = (e.currentTarget as HTMLButtonElement).dataset.buy!;
      if (claimItem(id, host.progress()) === 'ok') wear(id);
      else openWardrobe(host);
    });
  }
  /** Puts a just-bought or just-claimed item on. */
  const wear = (id: string) => {
    if (topperById(id)) setWornTopper({ id, color: wornTopper()?.color });
    else if (neckItemById(id)) {
      host.setChoice(((cur) => {
        const { neck: _n, ...rest } = cur;
        return { ...rest, neck: validNeck({ id, color: cur.neck?.color }) };
      })(host.choice()));
    } else if (FACE_ITEMS.some((f) => f.id === id)) host.setChoice({ ...host.choice(), face: validFace({ id }) });
    else if (backItemById(id)) host.setChoice({ ...host.choice(), back: validBack({ id, color: host.choice().back?.color }) });
    openWardrobe(host);
  };
  /**
   * A locked item was tapped: a seasonal hat in its month is claimed and put
   * on; a treat item asks first; anything else says what it takes.
   * Returns true when the tap was handled here.
   */
  const locked = (b: HTMLButtonElement, id: string | undefined): boolean => {
    if (!id || open(id)) return false;
    const u = UNLOCKS[id];
    const label = b.dataset.label ?? id;
    if (u?.kind === 'month' && inSeason(id)) {
      claimItem(id, host.progress());
      wear(id);
      return true;
    }
    const enough = u?.kind === 'treats' && host.progress().bonusTreats >= u.price;
    wardrobeNote = { id, text: unlockHow(id, label, host.progress()), buy: enough && u?.kind === 'treats' ? u.price : undefined };
    openWardrobe(host);
    return true;
  };
  seatSloths(r);
  const update = (f: (cur: PetChoice) => PetChoice) => {
    host.setChoice(f(host.choice()));
    openWardrobe(host);
  };
  // a special color not bought yet: says its price (or offers to buy it) instead of putting it on
  const on = (sel: string, f: (b: HTMLButtonElement) => void) =>
    r.querySelectorAll<HTMLButtonElement>(sel).forEach((b) =>
      b.addEventListener('click', () => {
        if (b.dataset.colorLock && locked(b, b.dataset.colorLock)) return;
        f(b);
      }),
    );
  on('[data-topper]', (b) => {
    const id = b.dataset.topper;
    if (locked(b, id)) return;
    setWornTopper(id ? { id, color: wornTopper()?.color } : undefined);
    update((cur) => cur);
  });
  on('[data-topper-color]', (b) => {
    const w = wornTopper();
    if (w) setWornTopper({ ...w, color: b.dataset.topperColor });
    update((cur) => cur);
  });
  on('[data-bandana]', (b) =>
    update((cur) => {
      if (!cur.dog) return cur;
      const { neck: _n, ...rest } = cur;
      return { ...rest, dog: { ...cur.dog, bandana: b.dataset.bandana } };
    }),
  );
  on('[data-neck]', (b) =>
    locked(b, b.dataset.neck) ||
    update((cur) => {
      const id = b.dataset.neck;
      const { neck: _n, ...rest } = cur;
      const dogNoBandana = cur.dog ? (({ bandana: _b, ...d }) => d)(cur.dog) : undefined;
      if (!id) return { ...rest, ...(dogNoBandana ? { dog: dogNoBandana } : {}) };
      return { ...rest, neck: validNeck({ id, color: cur.neck?.color }) };
    }),
  );
  on('[data-neck-color]', (b) => update((cur) => (cur.neck ? { ...cur, neck: { ...cur.neck, color: b.dataset.neckColor } } : cur)));
  on('[data-face]', (b) =>
    locked(b, b.dataset.face) ||
    update((cur) => {
      const { face: _f, ...rest } = cur;
      return cur.face?.id === b.dataset.face ? rest : { ...rest, face: validFace({ id: b.dataset.face }) };
    }),
  );
  on('[data-back]', (b) =>
    locked(b, b.dataset.back) ||
    update((cur) => {
      const { back: _b, ...rest } = cur;
      return cur.back?.id === b.dataset.back ? rest : { ...rest, back: validBack({ id: b.dataset.back, color: cur.back?.color }) };
    }),
  );
  on('[data-back-color]', (b) => update((cur) => (cur.back ? { ...cur, back: { ...cur.back, color: b.dataset.backColor } } : cur)));
  r.querySelector('[data-sloth]')?.addEventListener('click', () => {
    setSlothWanted(!slothRides(host.choice()));
    update((cur) => cur);
  });
}

/** A note at the top of the Treats card after a video, purchase or coupon. */
let treatsNote: string | undefined;

/**
 * The Treats card is the store: the coupon, free treats for videos, treat
 * packs, Remove ads and Restore purchases (store.ts). Purchases and videos
 * only exist in the phone app.
 */
export function openTreats(host: CardHost): void {
  const p = host.progress();
  const jar = p.bonusTreats;
  const cat = host.choice().species === 'cat';
  const toGo = Math.max(0, COUPON.treats - jar);
  const pct = Math.min(100, Math.round((jar / COUPON.treats) * 100));
  const st = storeStatus();
  const app = inAppStore();
  const mine = couponThisMonth();
  const left = freeVideosLeft();
  const when = (iso: string) => new Date(iso).toLocaleDateString(undefined, { month: 'long', day: 'numeric' });

  const couponRow = mine
    ? `<div class="row warm coupon"><div class="grow"><b>Your $${COUPON.dollars} coupon</b><br>
         <span class="code">${esc(mine.code)}</span> <button class="btn link copycode">Copy</button><br>
         <small>Use it at goodwookie.com by ${when(mine.expires)} on an order of $${COUPON.minimum} or more. Your next coupon: ${when(nextCouponDate().toISOString())}.</small></div>
         <a class="btn gold" href="${shopUrl('coupon')}" target="_blank" rel="noopener">Shop →</a></div>`
    : `<div class="row warm"><div class="grow"><b>Treat rewards</b>${couponsOn() ? '' : ' <span class="soon-tag">Coming soon</span>'}<br>
         <small>${COUPON.treats.toLocaleString()} treats get you a $${COUPON.dollars} Design Your Pet coupon, for a shirt or hoodie with your hero on it. One a month.</small>
         <div class="bar"><span style="width:${pct}%"></span></div>
         <small>${toGo ? `${toGo.toLocaleString()} to go` : 'You have enough!'}</small></div>
         ${couponsOn() && !toGo ? '<button class="btn gold getcoupon">Get my coupon</button>' : ''}</div>`;

  const videoRow = app
    ? `<div class="row"><div class="grow"><b>Free treats</b><br><small>Watch a short video for ${VIDEO_REWARDS.freeTreats} ${cat ? 'fish' : 'treats'}. ${left ? `${left} left today.` : 'Come back tomorrow for more.'}</small></div>
       <button class="btn ghost watch"${left && videoReady() ? '' : ' disabled'}>${left && !videoReady() ? 'No video yet' : '🎬 Watch'}</button></div>`
    : '';

  const price = (id: string) => st.prices[id];
  const packRows = !app
    ? '<div class="row"><div class="grow"><b>Treat packs, free treats and Remove ads</b><br><small>In the Fetch Dash app for Android and iPhone.</small></div></div>'
    : !st.ready
      ? '<div class="row"><div class="grow"><b>Treat packs and Remove ads</b><br><small>The store is loading. Check your connection.</small></div></div>'
      : PRODUCTS.filter((x) => x.items && price(x.id) && !(x.once && packsBought().includes(x.id)))
          .map((x) => `<div class="row warm pack"><div class="grow"><b>⭐ ${x.label}</b><br><small>${esc(x.blurb ?? '')}</small></div><button class="btn gold buy" data-product="${x.id}">${esc(price(x.id)!)}</button></div>`)
          .join('') +
        PRODUCTS.filter((x) => x.treats > 0 && !x.items && price(x.id))
          .map((x) => `<div class="row"><div class="grow"><b>${x.label}</b></div><button class="btn primary buy" data-product="${x.id}">${esc(price(x.id)!)}</button></div>`)
          .join('') +
        (st.removeAds
          ? '<div class="row"><div class="grow"><b>Ads removed</b> ✓<br><small>Videos you choose to watch for rewards are still here.</small></div></div>'
          : price('fd_remove_ads')
            ? `<div class="row"><div class="grow"><b>Remove ads</b><br><small>No more ads between runs. Videos for rewards stay, if you want them.</small></div><button class="btn primary buy" data-product="fd_remove_ads">${esc(price('fd_remove_ads')!)}</button></div>`
            : '') +
        '<div class="row"><button class="btn link restore">Restore purchases</button></div>';

  const r = homeCard(
    host,
    'treats',
    'Treats',
    `<p class="lead">Every ${cat ? 'fish' : 'treat'} your pet catches is saved here: on the trail, in bonus rounds, everywhere.</p>
     ${treatsNote ? `<p class="wnote">${esc(treatsNote)}</p>` : ''}
     ${couponRow}
     ${videoRow}
     ${packRows}
     <div class="row"><div class="grow"><b>Spend them in the Wardrobe</b><br><small>Bow ties, caps, sunglasses, the hero cape and more.</small></div><button class="btn ghost" data-open="wardrobe">Wardrobe</button></div>`,
  );
  treatsNote = undefined;
  // Redraws the card (if it's still the one showing) with a note on top
  const again = (note?: string) => {
    offStatus();
    offGrant();
    if (!r.querySelector('.card.treats')) return;
    treatsNote = note;
    openTreats(host);
  };
  // The app's store can answer after the card opens, and a pack's treats arrive on their own
  const offStatus = onStoreStatus(() => again());
  const offGrant = onGrant((x) => again(x.items ? `Thank you! ${x.label}: treats in your jar, new items in the Wardrobe.` : `Thank you! ${x.label} added to your jar.`));
  r.querySelector('.watch')?.addEventListener('click', (e) => {
    (e.currentTarget as HTMLButtonElement).disabled = true;
    watchForTreats(p, (got) => again(got ? `+${got} treats!` : 'The video was closed early, so no treats this time.'));
  });
  r.querySelectorAll<HTMLButtonElement>('.buy').forEach((b) =>
    b.addEventListener('click', () => {
      // a grown-up first, for players under 13 (or who haven't said)
      grownUpCheck('purchase', () => {
        b.disabled = true;
        buy(b.dataset.product!, (res) => {
          // a pack's treats come separately, as a grant
          if (res === 'ok') return b.dataset.product === 'fd_remove_ads' ? again('Ads removed. Thank you!') : undefined;
          again(res === 'pending' ? 'Your purchase is waiting for approval. The treats arrive once it goes through.' : res === 'failed' ? "That didn't go through. You weren't charged." : undefined);
        });
      });
    }),
  );
  r.querySelector('.restore')?.addEventListener('click', (e) => {
    (e.currentTarget as HTMLButtonElement).disabled = true;
    restorePurchases((res) =>
      again(res === 'ok' ? (storeStatus().removeAds ? 'Remove ads is back on.' : 'Nothing to restore on this account.') : "Couldn't reach the store. Try again later."),
    );
  });
  r.querySelector('.getcoupon')?.addEventListener('click', async (e) => {
    const b = e.currentTarget as HTMLButtonElement;
    b.disabled = true;
    b.textContent = 'Making your code…';
    try {
      const { spent } = await getCoupon(p);
      again(spent ? `${COUPON.treats.toLocaleString()} treats spent. Here's your coupon, and the GoodWookie bandana is in your Wardrobe!` : undefined);
    } catch (err) {
      again(err instanceof HeroError ? err.message : messageFor('coupon_unavailable'));
    }
  });
  r.querySelector('.copycode')?.addEventListener('click', (e) => {
    const b = e.currentTarget as HTMLButtonElement;
    void navigator.clipboard?.writeText(mine!.code).then(
      () => (b.textContent = 'Copied'),
      () => (b.textContent = 'Press and hold to copy'),
    );
  });
}

/** Front or back print, picked on the Merch card (kept while the game is open). */
let merchPrint: 'front' | 'back' = 'front';

/**
 * Merch: the hero portrait on a shirt. "Open Design Your Pet" opens the
 * player's own portrait on the shirt step (with the print side picked here)
 * when the server still has it and the page can open it; otherwise it says
 * why the page starts from a photo.
 */
export function openMerch(host: CardHost): void {
  checkShirtLinks();
  const hero = loadHero();
  const c = host.choice();
  const name = cap(displayName(hero, c.species));
  const pic = hero?.portrait ? `<img class="onshirt${merchPrint === 'back' ? ' back' : ''}" src="${esc(hero.portrait)}" alt="" />` : `<img class="onshirt" src="./hero-example.webp" alt="" />`;
  const id = shirtLinksOn() ? shirtDesignId(hero) : undefined;
  const href = id
    ? `${SHOP}?design=${encodeURIComponent(id)}&print=${merchPrint}&utm_source=fetch-dash&utm_medium=game&utm_campaign=home-merch-portrait`
    : `${shopUrl('home-merch')}&print=${merchPrint}`;
  // Why the page can't open this portrait, when there is one
  let why = '';
  if (hero?.portrait && !id) {
    if (hero.personalUse) why = `${esc(name)} is also the name of a brand or character, so this portrait is for personal use only and can't be printed. Make a new hero portrait with a banner title like Arcade Hero or Top Dog, and it can go on a shirt.`;
    else if (hero.source === 'live' && hero.madeAt && Date.now() - new Date(hero.madeAt).getTime() > (SHIRT_LINK_DAYS * 24 - 6) * 36e5)
      why = `Design Your Pet keeps game portraits for ${SHIRT_LINK_DAYS} days, so this one starts again from your photo there. Make a new hero portrait here to open it straight on a shirt.`;
    else if (hero.source !== 'live') why = 'This is preview art made on your phone. Design Your Pet starts from your photo.';
    else why = 'Design Your Pet opens on its first step: upload the same photo there to put it on a shirt.';
  }
  const r = homeCard(
    host,
    'merch',
    `${esc(name)} on a shirt`,
    `<div class="merchrow">
       <div class="shirt"><svg viewBox="0 0 200 200"><path d="M68 18 22 42l14 42 20-10v110h88V74l20 10 14-42-46-24q-10 18-32 18T68 18z" fill="#26323d" stroke="#16202a" stroke-width="4" stroke-linejoin="round"/></svg>${pic}</div>
       <div class="grow">
         <h2>Put your hero on a shirt</h2>
         <p>${hero?.portrait ? `${esc(name)}'s Arcade Hero portrait` : 'Your pet as an Arcade Hero'}, printed by Design Your Pet. Sizes XS to 5XL.</p>
         <div class="segs printside" role="radiogroup" aria-label="Print side">
           <button class="seg${merchPrint === 'front' ? ' on' : ''}" data-print="front" role="radio" aria-checked="${merchPrint === 'front'}">Front print $26</button>
           <button class="seg${merchPrint === 'back' ? ' on' : ''}" data-print="back" role="radio" aria-checked="${merchPrint === 'back'}">Back print $34</button>
         </div>
         <p class="small printnote">${merchPrint === 'back' ? 'Big on the back, with the Goodwookie logo on the left chest.' : 'On the front, with the Goodwookie logo on the left sleeve.'}</p>
         <div class="actions">${kidMerch() ? '<button class="btn gold growncall" data-where="home-merch">👪 Show a grown-up</button>' : `<a class="btn gold" href="${esc(href)}" target="_blank" rel="noopener">${id ? `Open ${esc(name)} on a shirt →` : 'Open Design Your Pet →'}</a>`}${hero?.portrait ? (hero.personalUse && !id ? '<button class="btn ghost addphoto">Make a new hero portrait</button>' : '') : '<button class="btn ghost addphoto">Make a hero portrait</button>'}</div>
         ${why ? `<p class="small why">${why}</p>` : ''}
         <p class="small">${couponsOn() ? `Save ${COUPON.treats.toLocaleString()} treats for a $${COUPON.dollars} coupon on the Treats card.` : `Treat coupons (${COUPON.treats.toLocaleString()} treats for $${COUPON.dollars}) are coming soon.`}</p>
       </div>
     </div>`,
  );
  r.querySelector('.addphoto')?.addEventListener('click', () => openSetup(host, { canGoBack: true, step: PHOTO_STEP }));
  r.querySelectorAll<HTMLButtonElement>('[data-print]').forEach((b) =>
    b.addEventListener('click', () => {
      merchPrint = b.dataset.print === 'back' ? 'back' : 'front';
      openMerch(host);
    }),
  );
}

/** Achievements and leaderboards (awards.ts): the list on this phone, and Play Games / Game Center in the app. */
export function openAwards(host: CardHost): void {
  const p = host.progress();
  const list = awardList(p);
  const got = list.filter((a) => a.done).length;
  const boards = boardList(p);
  const rows = list
    .map(({ def, value, done }) => {
      const secret = def.hidden && !done;
      const pct = Math.round((100 * value) / def.steps);
      return `<li class="award${done ? ' done' : ''}${secret ? ' secret' : ''}">
        <i>${secret ? '❔' : def.icon}</i>
        <div class="grow"><b>${secret ? 'Secret achievement' : esc(def.name)}</b><small>${secret ? 'Keep playing to find it' : esc(def.desc)}</small>
        ${!done && def.steps > 1 ? `<div class="bar"><span style="width:${pct}%"></span></div><small>${value.toLocaleString()} / ${def.steps.toLocaleString()}</small>` : ''}</div>
        ${done ? '<em class="tick" aria-label="Done">✓</em>' : ''}
      </li>`;
    })
    .join('');
  const r = homeCard(
    host,
    'awards',
    'Awards',
    `<div class="row warm gamesrow"></div>
     <h2>Your scores</h2>
     <div class="scores">${boards.map((b) => `<div><b>${b.def.key === 'tower_time' ? (b.value ? clockTime(b.value * 1000) : '–') : b.def.key === 'zoomies_run' ? `${b.value.toLocaleString()} m` : b.value.toLocaleString()}</b><small>${esc(b.def.name)}</small></div>`).join('')}</div>
     ${eventTrophies().length ? `<h2>Event trophies</h2><div class="scores">${eventTrophies().map((n) => `<div><b>🏆</b><small>${esc(n)}</small></div>`).join('')}</div>` : ''}
     <h2>Achievements · ${got} of ${list.length}</h2>
     <ul class="awardlist">${rows}</ul>`,
  );
  const row = r.querySelector<HTMLElement>('.gamesrow')!;
  const fill = () => {
    if (!row.isConnected) return stop();
    const svc = games.service === 'gamecenter' ? 'Game Center' : 'Google Play Games';
    if (!inApp()) {
      row.innerHTML = `<div class="grow"><b>Leaderboards</b><br><small>In the phone app, your achievements and scores go to Google Play Games or Game Center, so you can see how you rank against other players.</small></div>`;
    } else if (games.off === 'age') {
      row.innerHTML = `<div class="grow"><b>Leaderboards are off</b><br><small>Your achievements are saved on this phone.</small></div>`;
    } else if (!games.available) {
      row.innerHTML = `<div class="grow"><b>Leaderboards</b> <span class="soon-tag">Coming soon</span><br><small>Your achievements are saved on this phone and will carry over.</small></div>`;
    } else if (!games.signedIn) {
      row.innerHTML = `<div class="grow"><b>${svc}</b><br><small>Sign in to see the leaderboards and keep your achievements with your other games.</small></div><button class="btn primary signin">Sign in</button>`;
    } else {
      row.innerHTML = `<div class="grow"><b>${svc}</b><br><small>You're signed in. Leaderboards show your ${svc} name, never your pet's name or picture.</small></div>
        <div class="actions"><button class="btn ghost native" data-what="achievements">Achievements</button><button class="btn primary native" data-what="leaderboards">Leaderboards</button></div>`;
    }
    row.querySelector('.signin')?.addEventListener('click', () => signInNative());
    row.querySelectorAll<HTMLButtonElement>('.native').forEach((b) => b.addEventListener('click', () => showNative(b.dataset.what as 'achievements' | 'leaderboards')));
  };
  const stop = onGamesStatus(fill);
  fill();
}

export function openSettings(host: CardHost): void {
  const seg = (field: string, value: string, items: [string, string][]) =>
    items.map(([v, label]) => `<button class="seg${value === v ? ' on' : ''}" data-${field}="${v}">${label}</button>`).join('');
  const r = homeCard(
    host,
    'settings',
    'Settings',
    `<div class="field">Sound <div class="segs">${seg('sound', isMuted() ? 'off' : 'on', [['on', 'On'], ['off', 'Off']])}</div></div>
     <div class="field">Music <div class="segs">${seg('music', isMusicOn() ? 'on' : 'off', [['on', 'On'], ['off', 'Off']])}</div></div>
     <div class="field">Text size <div class="segs">${seg('bigtext', bigText() ? 'on' : 'off', [['off', 'Normal'], ['on', 'Bigger']])}</div></div>
     <div class="field">Motion <div class="segs">${seg('motion', lessMotion() ? 'less' : 'full', [['full', 'Full'], ['less', 'Less']])}</div></div>
     ${nudgesOn() ? `<div class="field">Reminders <div class="segs">${seg('remind', remindState() === 'on' ? 'on' : 'off', [['on', 'On'], ['off', 'Off']])}</div></div>` : ''}
     <div class="actions left">
       ${tutorialDone() ? '<button class="btn ghost tut">Replay tutorial</button>' : ''}
       ${inAppStore() ? '<button class="btn ghost restore">Restore purchases</button>' : ''}
       ${moveCodeOn() ? '<button class="btn ghost moveout">Move to a new phone</button><button class="btn ghost movein">I have a move code</button>' : ''}
       <a class="btn ghost" href="${shopUrl('settings')}" target="_blank" rel="noopener">Design Your Pet</a>
       <a class="btn ghost feedback" href="${esc(feedbackUrl())}">Send feedback</a>
     </div>
     <p class="small version">${esc(versionLine())}</p>
     ${LIVE ? `<p class="small">Your game code: <span class="code">${esc(gameCode())}</span>. To have everything deleted from our server, email info@goodwookie.com with it.</p>` : ''}
     <div class="actions left privacyrow"></div>`,
  );
  addPrivacyButton(r.querySelector('.privacyrow'));
  // the same switches as the speaker button in a run (sound off silences the music too)
  r.querySelectorAll<HTMLButtonElement>('[data-sound]').forEach((b) =>
    b.addEventListener('click', () => {
      setMuted(b.dataset.sound === 'off');
      openSettings(host);
    }),
  );
  r.querySelectorAll<HTMLButtonElement>('[data-music]').forEach((b) =>
    b.addEventListener('click', () => {
      setMusicOn(b.dataset.music === 'on');
      openSettings(host);
    }),
  );
  // Accessibility (access.ts): bigger words, and no shaking, flashing or moving decoration
  r.querySelectorAll<HTMLButtonElement>('[data-bigtext]').forEach((b) =>
    b.addEventListener('click', () => {
      setBigText(b.dataset.bigtext === 'on');
      track('setting', { name: 'big_text', on: b.dataset.bigtext === 'on' });
      openSettings(host);
    }),
  );
  r.querySelectorAll<HTMLButtonElement>('[data-motion]').forEach((b) =>
    b.addEventListener('click', () => {
      setLessMotion(b.dataset.motion === 'less');
      track('setting', { name: 'less_motion', on: b.dataset.motion === 'less' });
      openSettings(host);
    }),
  );
  r.querySelectorAll<HTMLButtonElement>('[data-remind]').forEach((b) =>
    b.addEventListener('click', () => {
      const name = displayName(loadHero(), host.choice().species);
      setReminders(b.dataset.remind === 'on', host.progress(), cap(name), () => openSettings(host));
    }),
  );
  r.querySelector('.restore')?.addEventListener('click', (e) => {
    const b = e.currentTarget as HTMLButtonElement;
    b.disabled = true;
    b.textContent = 'Checking…';
    restorePurchases((res) => {
      b.textContent = res === 'ok' ? (storeStatus().removeAds ? 'Remove ads is back on' : 'Nothing to restore') : "Couldn't reach the store";
    });
  });
  r.querySelector('.feedback')?.addEventListener('click', () => track('feedback_open'));
  r.querySelector('.moveout')?.addEventListener('click', () => openMoveOut());
  r.querySelector('.movein')?.addEventListener('click', () => openMoveIn());
  r.querySelector('.tut')?.addEventListener('click', () => {
    setTutorialDone(false);
    host.play(1);
  });
}

// ---------------------------------------------------------------------------
// The trail map: pick a level
// ---------------------------------------------------------------------------
export function openMap(host: CardHost, worldIx?: number): void {
  // (one page past the last world: the Boss Tower)
  if (worldIx === WORLD_LIST.length) return openTowerPage(host);
  const hero = loadHero();
  const p = host.progress();
  const name = displayName(hero, host.choice().species);
  // The map shows one world at a time (its 5 levels, then its boss and bonus
  // stop); the arrows page through the worlds. It opens on the world of the
  // level being played, or of the boss standing in the way.
  const dueBoss = bossDue(p);
  const home = dueBoss && p.current === dueBoss.after ? dueBoss.after : p.current;
  const wi = Math.max(0, Math.min(WORLD_LIST.length - 1, worldIx ?? WORLD_LIST.findIndex((w) => w.ids.includes(home))));
  const W = WORLD_LIST[wi];
  const WL = LEVELS.filter((l) => l.world === W.id);
  const first = WL[0].id;
  const lastId = WL[WL.length - 1].id;
  const lastWorld = wi === WORLD_LIST.length - 1;
  const local = (id: number) => id - first + 1;
  const pts = worldPoints(WL.length);
  const { full, at } = worldTrail(pts);
  const ballPt = full[full.length - 1];
  const reach = p.unlocked >= lastId ? full.length : at(Math.max(0, Math.min(WL.length, local(p.unlocked)))) + 1;
  const walked = full.slice(0, reach);
  const worldOpen = p.unlocked >= first;
  const worldDone = WL.filter((l) => p.done.includes(l.id)).length;
  // Each trail gets a soft patch of its own ground color on the map
  const patches = WL.map((l, i) => {
    const c = l.theme.grass;
    const rgba = `rgba(${(c >> 16) & 255}, ${(c >> 8) & 255}, ${c & 255}, 0.55)`;
    return `radial-gradient(ellipse 12% 40% at ${pts[i].x / 10}% ${pts[i].y / 2.6}%, ${rgba}, transparent)`;
  }).join(', ');
  const stops = WL.map((l, i) => {
    const locked = l.id > p.unlocked;
    const done = p.done.includes(l.id);
    const { x, y } = pts[i];
    const above = y >= 140;
    return `<button class="stop${locked ? ' locked' : ''}${done ? ' done' : ''}${l.id === p.current ? ' on' : ''}" data-level="${l.id}"
        style="left:${x / 10}%; top:${y / 2.6}%; --ring:${hex(l.theme.grassDark)}" ${locked ? 'disabled' : ''} title="${esc(l.name)}" aria-label="Level ${l.id}: ${esc(l.name)}">
        <b>${locked ? '🔒' : l.id}</b>
        ${done ? `<em class="mini">${starRow(p.stars[l.id] ?? 0)}</em>` : ''}
      </button>
      <span class="mark" style="left:${x / 10}%; top:${(above ? y - 44 : y + 42) / 2.6}%">${l.icon}</span>`;
  }).join('');
  // Each world ends with its boss, then its bonus game (the reward for beating the boss)
  const cat = host.choice().species === 'cat';
  // (a boss stop and a bonus stop after the same level share the stretch of trail: boss first)
  const bossOn = (a: number) => BOSSES.some((b) => b.after === a);
  const bonusAt = new Map(BONUS_AFTER.filter((a) => a === lastId).map((a) => [a, curveMid(full, at(local(a)), bossOn(a) ? 0.68 : 0.5)]));
  const bonusStops = [...bonusAt].map(([a, { x, y }]) => {
    const open = bonusOpen(p, a);
    const boss = bossAfter(a);
    const game = BONUS_NAMES[bonusGame(a)];
    return `<button class="bstop${open ? '' : ' locked'}" data-after="${a}" style="left:${x / 10}%; top:${y / 2.6}%" ${open ? '' : 'disabled'}
        title="${open ? `Bonus round: ${esc(game)}` : boss ? `Bonus round: beat ${esc(boss.short)} first` : `Bonus round: finish level ${a} first`}" aria-label="Bonus round after level ${a}">${cat ? '🧶' : '🎾'}</button>`;
  }).join('');
  // Boss stops: open once the level before is done, with a tick once beaten
  const bossAt = new Map(BOSSES.filter((b) => b.after > 0 && b.after === lastId).map((b) => [b.id, curveMid(full, at(local(b.after)), BONUS_AFTER.includes(b.after) ? 0.32 : 0.5)]));
  const bossStops = BOSSES.filter((b) => bossAt.has(b.id)).map((b) => {
    const { x, y } = bossAt.get(b.id)!;
    const beaten = bossBeaten(p, b);
    // (a boss beaten before the worlds were laid out can sit after a level not won yet)
    const open = beaten || p.done.includes(b.after);
    const ready = bossOpen(p, b);
    return `<button class="bstop boss${open && ready ? '' : ' locked'}${beaten ? ' beaten' : ''}" data-boss="${b.id}" style="left:${x / 10}%; top:${y / 2.6}%" ${open ? '' : 'disabled'}
        title="${!open ? `${esc(b.name)}: finish level ${b.after} first` : ready ? esc(b.name) : `${esc(b.name)}: win level ${b.after} again for another try`}" aria-label="Boss after level ${b.after}: ${esc(b.name)}">${b.icon}${beaten ? '<em>✓</em>' : ''}</button>`;
  }).join('');

  const r = show(
    `<div class="card home mapcard">
      <div class="maphead">
        ${heroMedal(hero)}
        <div class="who">
          <h1>${esc(cap(name))}</h1>
          <p class="lead">Pick a trail on the map.</p>
        </div>
        <img class="headlogo" src="./art/logo.webp" alt="Fetch Dash" />
        <div class="headbtns">
          <button class="btn ghost homebtn">‹ Home</button>
        </div>
      </div>
      <div class="map" style="background: ${patches}, var(--parchment)">
        <span class="maptitle">${W.icon} World ${wi + 1}: ${esc(W.name)} · ${worldDone} of ${WL.length} done</span>
        ${wi > 0 ? `<button class="wnav prev" aria-label="World ${wi}: ${esc(WORLD_LIST[wi - 1].name)}">‹</button>` : ''}
        ${!lastWorld ? `<button class="wnav next" aria-label="World ${wi + 2}: ${esc(WORLD_LIST[wi + 1].name)}">›</button>` : '<button class="wnav next tower" aria-label="The Boss Tower">›</button>'}
        <svg viewBox="0 0 1000 260" preserveAspectRatio="none" aria-hidden="true">
          <path class="road" d="${trailPath(full)}" />
          <path class="walked" d="${trailPath(walked)}" />
          <path class="dash" d="${trailPath(full)}" />
        </svg>
        ${stops}
        ${bonusStops}
        ${bossStops}
        <span class="jar" title="Treats from bonus rounds">${cat ? '🐟' : '🦴'} Treat jar: ${p.bonusTreats}</span>
        ${lastWorld ? `<span class="ball" style="left:${ballPt.x / 10}%; top:${ballPt.y / 2.6}%" title="On to the Boss Tower">🏰</span>` : ''}
        <span class="compass">🧭</span>
        <div class="mappet"><img class="flip" alt="" /></div>
      </div>
      <div class="mapfoot">
        <div class="info"></div>
        <button class="btn navy play3d" hidden>3D ▶</button>
        <button class="btn primary play"></button>
      </div>
    </div>`,
    () => go(),
  );

  // The bonus round picked on the map, if one is
  let bonusPick: number | undefined;
  let bossPick: string | undefined;
  /** the level the pet stands on (a world paged to by the arrows shows its first level without moving the player's place) */
  let levelPick = p.current;
  const go = () => {
    if (bossPick && host.playBoss) return host.playBoss(bossPick);
    if (bonusPick && host.playBonus) return host.playBonus(bonusPick);
    host.progress().current = levelPick;
    host.play(levelPick);
  };
  // The 3D version of the picked level (World 1 and Bandit, pets with a model), next to Play
  const show3d = (id?: number | string) => {
    const b = r.querySelector<HTMLButtonElement>('.play3d');
    const open = typeof id === 'string' ? !!host.play3dBoss : id !== undefined && !!host.play3d && id <= host.progress().unlocked;
    if (b) b.hidden = !(id !== undefined && open && host.has3d?.(id));
  };
  const standPet = (at: { x: number; y: number }) => {
    const pet = r.querySelector<HTMLElement>('.mappet');
    if (pet) {
      pet.style.left = `${at.x / 10}%`;
      pet.style.top = `${at.y / 2.6}%`;
    }
  };
  const highlight = (level?: number, after?: number, boss?: string) => {
    r.querySelectorAll('.stop').forEach((b) => b.classList.toggle('on', Number((b as HTMLElement).dataset.level) === level));
    r.querySelectorAll('.bstop').forEach((b) => {
      const d = (b as HTMLElement).dataset;
      b.classList.toggle('on', d.boss ? d.boss === boss : Number(d.after) === after);
    });
  };
  const pickBoss = (id: string) => {
    const b = bossById(id);
    if (!b) return;
    bossPick = id;
    bonusPick = undefined;
    show3d(id);
    highlight(undefined, undefined, id);
    standPet(bossAt.get(id)!);
    const beaten = bossBeaten(host.progress(), b);
    const info = r.querySelector('.info');
    const play = r.querySelector('.play');
    if (!bossOpen(host.progress(), b)) {
      // lost the last chase: back to the level before, where the boss steals the ball again
      const before = levelById(b.after);
      bossPick = undefined;
      show3d(b.after);
      host.progress().current = b.after;
      levelPick = b.after;
      if (info) {
        info.innerHTML = `<b>${b.icon} Boss chase · ${esc(b.name)}</b>
          <small>${esc(b.short)} got away! Win Level ${b.after} again and chase ${b.he === 'it' ? 'it' : 'him'} at the end</small>`;
      }
      if (play) play.textContent = `Level ${before.id}: ${before.name} ▶`;
      return;
    }
    if (info) {
      info.innerHTML = `<b>${b.icon} Boss chase · ${esc(b.name)}</b>
        <small>${esc(b.blurb)} · ${beaten ? 'Beaten!' : `Beat ${b.he === 'it' ? 'it' : 'him'} to open Level ${b.after + 1}`}</small>`;
    }
    if (play) play.textContent = `Chase ${b.short} ▶`;
  };
  const pickBonus = (after: number) => {
    bossPick = undefined;
    bonusPick = after;
    show3d();
    highlight(undefined, after);
    standPet(bonusAt.get(after)!);
    const info = r.querySelector('.info');
    if (info) {
      const kind = bonusGame(after);
      info.innerHTML = `<b>Bonus round · ${esc(kind === 'flirt' && cat ? 'Feather Wand' : BONUS_NAMES[kind])}</b>
        <small>${bonusBlurb(kind, cat)} · Treat jar ${host.progress().bonusTreats}</small>`;
    }
    const play = r.querySelector('.play');
    if (play) play.textContent = 'Play bonus round ▶';
  };

  // Show the picked level's name, stars and best score, and stand the pet on its stop
  const pick = (id: number, browsing = false) => {
    bonusPick = undefined;
    bossPick = undefined;
    const prog = host.progress();
    levelPick = id;
    if (!browsing) prog.current = id;
    const l = levelById(id);
    highlight(id);
    standPet(pts[Math.max(0, Math.min(WL.length - 1, local(id) - 1))]);
    const best = prog.best[id];
    const info = r.querySelector('.info');
    if (info) {
      info.innerHTML = `<b>${worldOf(id) ? `${worldOf(id)!.icon} ${esc(worldOf(id)!.name)} · ` : ''}Level ${id} · ${esc(l.name)}</b>
        <span class="stars">${starRow(prog.stars[id] ?? 0)}</span>
        <small>${STYLE_LABEL[playStyle(l)]} · ${esc(l.tagline)} · ${l.goalMeters} m${best ? ` · Best ${best}` : ''} · ${letterLine(prog, id)}${challengesFor(l.name).length ? ` · ${challengeLine(prog, id, l.name)}` : ''}</small>`;
    }
    const play = r.querySelector('.play');
    if (play) play.textContent = `Play Level ${id} ▶`;
    show3d(id);
  };
  // (the boss that's next stands out: the pet waits at its stop)
  // Opened from home: the player's place. Paging through the worlds with the
  // arrows: each world starts on its first level (Don, 11 Dec), and the
  // player's place stays put until a stop is tapped or Play is pressed.
  const due = bossDue(p);
  const browsing = worldIx !== undefined;
  if (browsing && worldOpen) pick(first, true);
  else if (due && p.current === due.after && bossAt.has(due.id)) pickBoss(due.id);
  else if (W.ids.includes(p.current)) pick(p.current);
  else if (worldOpen) pick(Math.min(p.unlocked, lastId));
  else {
    // a world further on: nothing open here yet (Play still starts the level the player is on)
    standPet(full[0]);
    const before = WORLD_LIST[wi - 1];
    const gate = before?.boss ? BOSSES.find((b) => b.id === before.boss && b.after > 0) : undefined;
    const info = r.querySelector('.info');
    if (info) info.innerHTML = `<b>${W.icon} World ${wi + 1}: ${esc(W.name)}</b><small>🔒 ${gate ? `Beat ${esc(gate.name)} to open this world` : `Finish ${esc(before?.name ?? 'the world before')} to open this world`}</small>`;
    const play = r.querySelector('.play');
    if (play) play.textContent = `Play Level ${p.current} ▶`;
  }
  r.querySelector('.wnav.prev')?.addEventListener('click', () => openMap(host, wi - 1));
  r.querySelector('.wnav.next')?.addEventListener('click', () => openMap(host, wi + 1));
  startRunner(r, host);
  r.querySelectorAll<HTMLButtonElement>('.stop').forEach((b) => b.addEventListener('click', () => pick(Number(b.dataset.level))));
  r.querySelectorAll<HTMLButtonElement>('.bstop').forEach((b) =>
    b.addEventListener('click', () => (b.dataset.boss ? pickBoss(b.dataset.boss) : pickBonus(Number(b.dataset.after)))),
  );
  r.querySelector('.play')?.addEventListener('click', go);
  r.querySelector('.play3d')?.addEventListener('click', () => {
    if (bossPick) return host.play3dBoss?.(bossPick);
    host.progress().current = levelPick;
    host.play3d?.(levelPick);
  });
  setHomeShowing(true);
  r.querySelector('.homebtn')?.addEventListener('click', () => openHome(host));
  // Tap the small hero picture to see the whole portrait; tap again to close it
  const medal = r.querySelector<HTMLButtonElement>('button.medal');
  medal?.addEventListener('click', () => {
    const card = r.querySelector('.mapcard');
    if (!card || !hero?.portrait) return;
    const big = document.createElement('button');
    big.className = 'bigportrait';
    big.innerHTML = `<img src="${esc(hero.portrait)}" alt="Hero portrait" /><span>Tap to close</span>`;
    big.addEventListener('click', () => big.remove());
    card.appendChild(big);
  });
}

/**
 * The name plate under the pet's picture. Names wrap between words, and a
 * long word (up to the 18-letter limit) gets smaller letters so it stays on
 * the plate.
 */
function plate(name: string): string {
  const longest = Math.max(1, ...name.split(/\s+/).map((w) => w.length));
  const k = Math.min(1, 11 / longest);
  const size = k < 1 ? ` style="font-size: calc(clamp(18px, 5vh, 34px) * ${k.toFixed(2)})"` : '';
  return `<div class="plate"${size}>${esc(name.toUpperCase())}</div>`;
}

const BOOST_SHORT: Record<PowerKind, string> = { zoomies: 'Zoomies', magnet: 'Magnet', shield: 'Bubble', double: 'Double' };

/**
 * Before a 3D run: the level's name and "Start with a bonus?", as the 2D game's "Tap to run" screen has (showBoosts).
 * freeVideo: the level was just lost, so a short video may win a free bonus. run() says what was picked; the caller
 * takes the treats when the run really begins.
 */
export function openReady3d(host: CardHost, level: { id: number; name: string; tagline?: string }, opts: { freeVideo: boolean }, run: (boost?: PowerKind, free?: boolean) => void): void {
  const jar = host.progress().bonusTreats;
  let pick: PowerKind | undefined;
  let free = false;
  const go = () => {
    closeCards();
    run(pick, free);
  };
  const video = opts.freeVideo && rewardedReady() && freeBonusLeft() > 0;
  const r = show(
    `<div class="card ready3d">
      <h1>${esc(level.name)}</h1>
      <p class="lead">Level ${level.id} in 3D${level.tagline ? ` · ${esc(level.tagline)}` : ''}</p>
      <p class="ask"><b>Start with a bonus?</b> Treat jar: ${jar.toLocaleString()}</p>
      <div class="boosts">
        ${POWER_KINDS.map((k) => `<button class="boost" data-kind="${k}" aria-pressed="false" ${jar < POWERS[k].price ? 'disabled' : ''}><img src="art/props/pw-${k}.webp" alt=""><span><b>${BOOST_SHORT[k]}</b><small>${POWERS[k].price} treats</small></span></button>`).join('')}
      </div>
      <p class="tip" aria-live="polite">Bonuses also turn up on the trail for free.</p>
      ${video ? '<button class="btn ghost freebonus">🎬 Watch a video for a free bonus</button>' : ''}
      <div class="actions">
        <button class="btn ghost close">🏠 Home</button>
        <button class="btn primary go3d">Run ▶</button>
      </div>
    </div>`,
    go,
  );
  const tip = r.querySelector('.tip')!;
  const refresh = () => r.querySelectorAll<HTMLButtonElement>('.boost').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.kind === pick)));
  r.querySelectorAll<HTMLButtonElement>('.boost').forEach((b) =>
    b.addEventListener('click', () => {
      if (free) return;
      const kind = b.dataset.kind as PowerKind;
      pick = pick === kind ? undefined : kind;
      tip.textContent = pick ? `${POWERS[pick].tip}. It comes on when you start.`.replace('!.', '!') : 'Bonuses also turn up on the trail for free.';
      refresh();
    }),
  );
  r.querySelector('.freebonus')?.addEventListener('click', (e) => {
    const b = e.currentTarget as HTMLButtonElement;
    b.disabled = true;
    watchForBonus((earned) => {
      if (!b.isConnected) return;
      if (!earned) {
        b.disabled = false;
        return;
      }
      pick = POWER_KINDS[Math.floor(Math.random() * POWER_KINDS.length)];
      free = true;
      b.remove();
      tip.textContent = `Free ${POWERS[pick].name}! It comes on when you start.`;
      refresh();
    });
  });
  r.querySelector('.go3d')!.addEventListener('click', go);
  r.querySelector('.close')!.addEventListener('click', () => openHome(host));
}

/**
 * Save me (1 December): the last paw is gone. Keep going from here for
 * treats from the jar, or by watching a short video (in the phone app, when
 * one is ready). Once a run. It closes by itself after a few seconds.
 */
export function openSaveMe(
  host: CardHost,
  opts: { price: number; video: boolean; seconds: number },
  on: { treats(): void; video(): void; no(): void },
): void {
  const jar = host.progress().bonusTreats;
  const pay = jar >= opts.price;
  const name = displayName(loadHero(), host.choice().species);
  let done = false;
  let timer = 0;
  // (a tap meant as a jump a moment ago doesn't spend treats: buttons wait half a second)
  const openedAt = performance.now();
  const once = (fn: () => void, now = false) => () => {
    if (done || (!now && performance.now() - openedAt < 500)) return;
    done = true;
    window.clearTimeout(timer);
    closeCards();
    fn();
  };
  const r = show(
    `<div class="card saveme">
      <h1>Save me!</h1>
      <p class="lead">${esc(cap(name))} is out of paws. Keep going from right here?</p>
      <div class="actions">
        <button class="btn ghost no">No thanks</button>
        ${opts.video ? '<button class="btn primary video">▶ Watch a short video</button>' : ''}
        ${pay ? `<button class="btn primary treats">🦴 Keep going · ${opts.price} treats</button>` : ''}
      </div>
      <div class="timer"><i></i></div>
      <small>Treat jar: ${jar}${pay ? '' : ` · Keep going needs ${opts.price}`}</small>
    </div>`,
  );
  r.querySelector('.treats')?.addEventListener('click', once(on.treats));
  r.querySelector('.video')?.addEventListener('click', once(on.video));
  r.querySelector('.no')?.addEventListener('click', once(on.no));
  // the bar runs down, then it's "no thanks"
  const bar = r.querySelector<HTMLElement>('.timer i');
  if (bar) {
    bar.style.transitionDuration = `${opts.seconds}s`;
    requestAnimationFrame(() => requestAnimationFrame(() => (bar.style.width = '0%')));
  }
  timer = window.setTimeout(once(on.no, true), opts.seconds * 1000);
}

/** A happy end card may ask for a store rating; a Daily Trail win may offer reminders (nudges.ts). */
function afterRunNudges(host: CardHost, res: RunResult): void {
  if (!res.won) return;
  const p = host.progress();
  if (res.boss) maybeAskRating(p, 'boss');
  else if (!res.daily && res.stars === 3) maybeAskRating(p, 'stars');
  else if (res.daily && shouldOfferReminders()) setTimeout(() => offerReminders(host), 1400);
}

/** Once, after a Daily Trail win: "Want a reminder?" Settings can change it later. */
function offerReminders(host: CardHost): void {
  if (!shouldOfferReminders() || document.querySelector('#ui .limitpop')) return;
  const name = cap(displayName(loadHero(), host.choice().species));
  const box = document.createElement('div');
  box.className = 'limitpop cloudpop remindpop';
  box.setAttribute('role', 'dialog');
  box.setAttribute('aria-modal', 'true');
  box.innerHTML = `<div class="box">
      <h2>Keep the streak going?</h2>
      <p>We can remind you when tomorrow's Daily Trail is ready, around 6 PM. Only if you haven't played yet.</p>
      <div class="actions">
        <button class="btn ghost close">No thanks</button>
        <button class="btn primary ok">Remind me</button>
      </div>
      <p class="small">You can change this in Settings.</p>
    </div>`;
  box.querySelector('.close')!.addEventListener('click', () => {
    setReminders(false, host.progress(), name);
    box.remove();
  });
  box.querySelector('.ok')!.addEventListener('click', () => {
    box.remove();
    setReminders(true, host.progress(), name);
  });
  (document.querySelector('#ui') ?? document.body).appendChild(box);
}

export function openEnd(host: CardHost, res: RunResult): void {
  afterRunNudges(host, res);
  if (res.boss) {
    openBossEnd(host, res);
    return;
  }
  if (res.daily) {
    openDailyEnd(host, res);
    return;
  }
  if (res.endless) {
    openEndlessEnd(host, res);
    return;
  }
  const hero = loadHero();
  const level = levelById(res.level);
  const next = LEVELS.find((l) => l.id === res.level + 1);
  // a boss after this level comes next until it's beaten
  const step = res.won ? stepAfter(host, res.level) : { gated: false };
  const name = displayName(hero, host.choice().species);
  // Played first, pet not made yet (review action 6): the card offers the pet maker instead of the shop
  const makeYours = !petDesigned();
  if (makeYours) track('make_yours_offer', { level: res.level, won: res.won });
  const ribbon = res.won ? `Level ${level.id} complete!` : `${Math.min(res.meters, level.goalMeters)} of ${level.goalMeters} m`;
  const thief = bossById(res.thief);
  const him = thief?.he === 'it' ? 'it' : 'him';
  const title = thief
    ? `${esc(thief.short)} stole the ball!`
    : res.won
      ? `${esc(cap(name))} caught the ball!`
      : esc(res.reason.replace('!', '')) + '!';
  const boss = step.boss;
  const primary = boss ? `${boss.icon} Boss: ${boss.short} ▶` : res.won && next ? `Level ${next.id}: ${next.name} ▶` : res.won ? 'Play again ▶' : 'Run again ▶';
  // (with the boss in the way, the next level isn't open yet: the map stays on this one)
  const primaryLevel = res.won && next && !step.gated ? next.id : res.level;
  // A world's bonus game is the reward for beating its boss (it comes after the chase);
  // a world without a boss yet has it right after its last level (it can be skipped)
  const bonus = res.won && worldEndingAt(res.level) && !bossAfter(res.level) && host.playBonus ? () => host.playBonus!(res.level) : undefined;
  // Leaving this card is a natural break, where the phone app may show an ad (ads.ts)
  const on = onward(host, res);
  const go = () => adBreak(() => (bonus ? bonus() : boss ? on.playBoss(boss.id) : on.play(primaryLevel)));
  // the skip button: past the bonus round (to the boss, if one's next), or past a boss the player doesn't have to beat
  const skipTo = bonus ? (boss ? `the boss` : next ? `Level ${next.id}` : 'the map') : boss && !step.gated && next ? `Level ${next.id}` : undefined;

  const r = show(
    `<div class="card end${res.won ? ' won' : ''}">
      <div class="cols">
        <div class="col left">${portraitBlock(host, hero, ribbon)}</div>
        <div class="col right">
          <h1>${title}</h1>
          <p class="lead">${level.name}${thief ? ` · Chase ${him} down to get it back!` : res.won && !next ? ' · You finished every level!' : ''}</p>
          <div class="goals">
            <div class="bigstars">${starRow(res.stars)}</div>
            <ul>
              <li class="${res.goals.finish ? 'ok' : ''}">${thief ? 'Reach the ball' : 'Catch the ball'}</li>
              ${res.treatsTotal ? `<li class="${res.goals.treats ? 'ok' : ''}">Grab most of the treats (${res.treats} of ${res.treatsTotal})</li>` : ''}
              <li class="${res.goals.clean ? 'ok' : ''}">No bumps</li>
            </ul>
          </div>
          ${challengeBlock(res)}
          ${raceBlock(host, res)}
          ${eventRunLine()}
          <div class="stats">
            <div><b>${res.score}</b><span>Score${res.newBest ? ' · new best!' : ''}</span></div>
            <div><b>${Math.min(res.meters, level.goalMeters)} m</b><span>Distance</span></div>
            <div><b>${res.treats}</b><span>Treats</span></div>
            <div><b>${res.best}</b><span>Best</span></div>
          </div>
          ${videoReady() ? `<button class="btn ghost double">🎬 Watch a video for ${VIDEO_REWARDS.freeTreats} bonus treats</button>` : ''}
          <div class="actions">
            <button class="btn ghost levels-btn">Levels</button>
            ${skipTo ? `<button class="btn ghost skip">Skip to ${skipTo}</button>` : ''}
            <button class="btn primary again">${bonus ? '\u{1F3BE} Bonus round ▶' : primary}</button>
          </div>
          <div class="shop">
            ${
              makeYours
                ? `<p><b>Want to run as your own pet?</b> Pick the breed, coat and name, and that's who runs the trail.</p>
            <button class="btn gold makeyours">🐾 Make this YOUR pet</button>`
                : `<p>${shopLine(hero, name)}</p>
            ${shopButton(hero, name, res.won ? 'end-won' : 'end')}`
            }
            <button class="btn link savepic">📤 ${shareLabel()}</button>
            ${hero?.portrait ? '' : '<button class="btn link make">✨ Make a hero portrait</button>'}
            ${hero?.source === 'live' && hero.designId ? '<button class="btn link report">Report picture</button>' : ''}
          </div>
        </div>
      </div>
    </div>`,
    go,
  );
  startRunner(r, host);
  wireRaceBlock(r, host, res);
  if (!makeYours) merchOffer(res.won ? 'end-won' : 'end');
  seatSloths(r, res.won);
  r.querySelector('.again')?.addEventListener('click', go);
  r.querySelector('.skip')?.addEventListener('click', () =>
    adBreak(() => (bonus && boss ? on.playBoss(boss.id) : next && !step.gated ? on.play(next.id) : openHome(host))),
  );
  r.querySelector('.levels-btn')?.addEventListener('click', () =>
    adBreak(() => {
      host.progress().current = primaryLevel;
      openHome(host);
    }),
  );
  r.querySelector('.double')?.addEventListener('click', (e) => {
    const b = e.currentTarget as HTMLButtonElement;
    b.disabled = true;
    runBonusTreats(host.progress(), (got) => {
      b.textContent = got ? `+${got} treats in your jar` : 'The video was closed early, so no extra treats.';
      if (got) r.querySelectorAll('.treatpill b').forEach((x) => (x.textContent = host.progress().bonusTreats.toLocaleString()));
    });
  });
  r.querySelector('.make')?.addEventListener('click', () => openSetup(host, { canGoBack: true }));
  r.querySelector('.makeyours')?.addEventListener('click', () => {
    track('make_yours_tap', { level: res.level });
    host.progress().current = primaryLevel;
    openSetup(host, { canGoBack: true, step: 0 });
  });
  r.querySelector('.savepic')?.addEventListener('click', () =>
    void shareHeroPicture({
      card: r,
      portrait: hero?.portrait,
      line1: res.won ? `${cap(name)} finished ${level.name}!` : `${cap(name)} ran ${Math.min(res.meters, level.goalMeters)} m on ${level.name}`,
      line2: `Score ${res.score.toLocaleString()}  ·  ${res.stars} of 3 stars  ·  Fetch Dash by Goodwookie`,
      name,
      where: res.won ? 'end-won' : 'end',
      sloth: slothWanted() ? (res.won ? 'cheer' : 'side') : undefined,
    }),
  );
  r.querySelector('.report')?.addEventListener('click', async (e) => {
    const b = e.currentTarget as HTMLButtonElement;
    b.disabled = true;
    await reportDesign(hero!.designId!, 'other').catch(() => undefined);
    b.textContent = 'Reported. Thank you.';
  });
}

// ---------------------------------------------------------------------------
// Friend races (race.ts, Dec 17 2026): challenge a friend to race your pet's
// ghost on a trail you've won, and race the ghosts friends send you.
// ---------------------------------------------------------------------------

/** A race that arrives while the home screen is up shows at once (home note and badge). */
export function wireRaces(): void {
  const redraw = () => {
    if (homeHost && root?.querySelector('.homescr')) openHome(homeHost);
  };
  onRacesChange(redraw);
  startRaces(() => redraw());
}

function secs(ms: number): string {
  return `${(ms / 1000).toFixed(1)} s`;
}

/** The newest race nobody has looked at, as a note at the top of home. */
function raceNote(host: CardHost): string {
  const r = loadRaces().find((x) => !x.seen);
  if (!r || !host.playRace) return '';
  const l = LEVELS.find((x) => x.id === r.level);
  if (!l) return '';
  return `<div class="meet news racenote" role="status"><div class="words"><b>🏁 ${esc(racer(r))} challenged you!</b> ${esc(l.name)} · time to beat ${secs(r.ms)}<button class="btn primary raceit" data-code="${esc(r.code)}">Race ▶</button></div><button class="shut" aria-label="Close">×</button></div>`;
}

/** Sends a challenge: this run (or a level's ghost) as a link in a message. */
async function sendChallenge(host: CardHost, levelId: number, run: { ms: number; d: number[]; goalPx?: number }, where: string, box: HTMLElement | null): Promise<void> {
  const l = levelById(levelId);
  const goal = run.goalPx ?? Math.max(...run.d);
  const race: Race = { level: levelId, ms: run.ms, splits: splitsOf(run.d, run.ms, goal), name: senderName(displayName(loadHero(), host.choice().species)), cat: host.choice().species === 'cat' };
  const text = challengeText(race, l.name);
  track('race_send', { level: levelId, where });
  const how = await shareText(text, `race-${where}`);
  if (how === 'shared' || !box) return;
  // no share sheet: the link to copy by hand
  box.innerHTML = `<p class="note">${how === 'copied' ? 'Copied! Paste it into a message to a friend:' : 'Send this link to a friend:'}</p><input class="racelink" readonly value="${esc(RACE_LINK + encodeRace(race))}" />`;
  box.querySelector<HTMLInputElement>('.racelink')?.select();
}

/** The race line on a level's end card: how the race went, or the challenge button after a win. */
function raceBlock(host: CardHost, res: RunResult): string {
  if (res.race) {
    const rec = raceResult(res.race.code, res.won ? res.run?.ms : undefined);
    if (!rec) return '';
    const who = esc(racer(rec));
    const mine = res.won ? res.run?.ms : undefined;
    const line = mine
      ? mine < rec.ms
        ? `🏁 <b>You beat ${who} by ${secs(rec.ms - mine)}!</b> ${secs(mine)} to ${secs(rec.ms)}`
        : `🏁 <b>${who} was faster by ${secs(mine - rec.ms)}.</b> ${secs(rec.ms)} to your ${secs(mine)}`
      : `🏁 <b>${who}'s time to beat: ${secs(rec.ms)}</b>`;
    track('race_result', { level: rec.level, won: !!mine && mine < rec.ms, practice: res.race.practice });
    return `<div class="raceline">${line}${res.race.practice ? `<small>Practice race: this level isn't open for you yet, so it doesn't count for stars.</small>` : ''}
      <div class="racebtns"><button class="btn ghost raceagain" data-code="${esc(rec.code)}">🏁 Race again</button>${mine && mine < rec.ms ? '<button class="btn ghost challenge">📤 Send your time back</button>' : ''}</div><div class="racebox"></div></div>`;
  }
  if (!res.run || !host.playRace) return '';
  return `<div class="raceline"><div class="racebtns"><button class="btn ghost challenge">🏁 Challenge a friend to beat ${secs(res.run.ms)}</button></div><div class="racebox"></div></div>`;
}

function wireRaceBlock(r: HTMLElement, host: CardHost, res: RunResult): void {
  r.querySelector<HTMLButtonElement>('.raceagain')?.addEventListener('click', (e) => adBreak(() => host.playRace?.((e.currentTarget as HTMLButtonElement).dataset.code!)));
  r.querySelector('.challenge')?.addEventListener('click', () => {
    if (res.run) void sendChallenge(host, res.level, res.run, res.race ? 'race-back' : 'end', r.querySelector('.racebox'));
  });
}

/** Races: friends' challenges, a box for a code, and challenges to send from your best runs. */
export function openRaces(host: CardHost): void {
  const p = host.progress();
  const races = loadRaces();
  markRacesSeen();
  const got = races
    .map((x: RaceRec) => {
      const l = LEVELS.find((v) => v.id === x.level);
      if (!l) return '';
      const practice = x.level > p.unlocked;
      const how = x.tried === undefined ? 'Not raced yet' : x.won ? `You won with ${secs(x.tried)} ✓` : x.tried ? `Your best ${secs(x.tried)}` : "Didn't finish yet";
      return `<li class="award${x.won ? ' done' : ''}"><i>🏁</i><div class="grow"><b>${esc(racer(x))} · ${esc(l.name)}</b><small>Time to beat ${secs(x.ms)} · ${how}${practice ? ' · practice (level not open yet)' : ''}</small></div><button class="btn primary raceit" data-code="${esc(x.code)}">Race ▶</button></li>`;
    })
    .join('');
  const mine = LEVELS.filter((l) => p.done.includes(l.id))
    .map((l) => ({ l, g: loadGhost(l.id) }))
    .filter((x) => x.g)
    .map(({ l, g }) => `<li class="award done"><i>⏱️</i><div class="grow"><b>${esc(l.name)}</b><small>Your best ${runTime(g!.ms)}</small></div><button class="btn ghost sendbest" data-level="${l.id}">📤 Challenge</button></li>`)
    .join('');
  const r = homeCard(
    host,
    'racecard',
    '🏁 Races',
    `<p class="lead">Race a friend's pet on the same trail. Their ghost runs beside you at their pace. No account needed: a race is just a link.</p>
     <h2>From friends</h2>
     ${got ? `<ul class="awardlist">${got}</ul>` : '<p class="note">No races yet. When a friend sends you a Fetch Dash race link, open it and it shows up here.</p>'}
     <div class="row codebox"><input class="racecode" placeholder="Paste a race link or code" aria-label="Race link or code" autocomplete="off" /><button class="btn ghost addcode">Add</button></div>
     <p class="note codeerr" style="display:none">That isn't a race link. Check it was copied whole.</p>
     <h2>Challenge a friend</h2>
     ${mine ? `<ul class="awardlist">${mine}</ul>` : '<p class="note">Win a level and its best time shows here, ready to send.</p>'}
     <div class="racebox"></div>`,
  );
  track('race_card', { got: races.length });
  r.querySelectorAll<HTMLButtonElement>('.raceit').forEach((b) => b.addEventListener('click', () => host.playRace?.(b.dataset.code!)));
  r.querySelectorAll<HTMLButtonElement>('.sendbest').forEach((b) =>
    b.addEventListener('click', () => {
      const id = Number(b.dataset.level);
      const g = loadGhost(id);
      if (g) void sendChallenge(host, id, g, 'races', r.querySelector('.racebox'));
    }),
  );
  r.querySelector('.addcode')?.addEventListener('click', () => {
    const v = r.querySelector<HTMLInputElement>('.racecode')?.value ?? '';
    if (decodeRace(v) && addRace(v, 'typed')) openRaces(host);
    else r.querySelector<HTMLElement>('.codeerr')?.style.removeProperty('display');
  });
}

// ---------------------------------------------------------------------------
// Daily Trail
// ---------------------------------------------------------------------------

/** The Daily Trail button under Play on the home screen (once it's open), with the streak. */
function dailyButton(host: CardHost): string {
  const p = host.progress();
  if (!host.playDaily) return '';
  if (!dailyOpen(p)) return `<button class="dailybtn locked" disabled>📅 Daily Trail opens after Level ${DAILY_AFTER}</button>`;
  const streak = dailyStreak(p);
  const fire = streak ? ` · 🔥 ${streak} day${streak === 1 ? '' : 's'}` : '';
  return dailyDone(p)
    ? `<button class="dailybtn done">📅 Daily Trail ✓ done today${fire}</button>`
    : `<button class="dailybtn">📅 Daily Trail${fire || ' · new every day'}</button>`;
}

// ---------------------------------------------------------------------------
// Zoomies Run, the endless run (endless.ts)
// ---------------------------------------------------------------------------

/** The Zoomies Run button beside the Daily Trail's (once it's open), with the best so far. */
function endlessButton(host: CardHost): string {
  const p = host.progress();
  if (!host.playEndless || !dailyOpen(p)) return '';
  if (!endlessOpen(p)) return `<button class="dailybtn zoomiesbtn locked" disabled>⚡ Zoomies Run after Level ${ENDLESS_AFTER}</button>`;
  const best = p.endless?.best ?? 0;
  return `<button class="dailybtn zoomiesbtn">⚡ Zoomies Run${best ? ` · best ${best.toLocaleString()} m` : ' · endless'}</button>`;
}

function openEndlessEnd(host: CardHost, res: RunResult): void {
  const z = res.endless!;
  const hero = loadHero();
  const cat = host.choice().species === 'cat';
  const name = displayName(hero, host.choice().species);
  const ribbon = z.newBest ? 'New best!' : `${z.meters.toLocaleString()} m`;
  const title = `${z.meters.toLocaleString()} m${z.newBest ? ': a new best!' : '!'}`;
  const lead = `${esc(res.reason.replace(/!$/, ''))} on ${esc(z.last)}, trail ${z.trails} of today's route${z.newBest || !z.best ? '' : ` · Best ${z.best.toLocaleString()} m`}`;
  const again = () => adBreak(() => host.playEndless!());
  const r = show(
    `<div class="card end endlessend${z.newBest ? ' won' : ''}">
      <div class="cols">
        <div class="col left">${portraitBlock(host, hero, ribbon)}</div>
        <div class="col right">
          <h1>⚡ ${title}</h1>
          <p class="lead">${lead}</p>
          <p class="jarline">Every treat caught went in the jar: <b>+${res.treats}</b> ${cat ? '🐟' : '🦴'}. Each trail runs a little faster than the last.</p>
          ${eventRunLine()}
          <div class="stats">
            <div><b>${z.meters.toLocaleString()} m</b><span>Distance</span></div>
            <div><b>${z.trails}</b><span>Trails</span></div>
            <div><b>${res.treats}</b><span>Treats</span></div>
            <div><b>${z.best.toLocaleString()} m</b><span>Best</span></div>
          </div>
          <div class="actions">
            <button class="btn ghost levels-btn">Home</button>
            <button class="btn primary again">Run again ▶</button>
          </div>
          <div class="shop">
            <div class="grow">
            <p>${shopLine(hero, name)}</p>
            ${shopButton(hero, name, 'endless')}
            <button class="btn link sharepic">📤 ${shareLabel()}</button>
            </div>
          </div>
        </div>
      </div>
    </div>`,
    again,
  );
  startRunner(r, host);
  merchOffer('endless');
  seatSloths(r, z.newBest);
  r.querySelector('.again')?.addEventListener('click', again);
  r.querySelector('.sharepic')?.addEventListener('click', () =>
    void shareHeroPicture({
      card: r,
      portrait: hero?.portrait,
      line1: `${cap(name)} ran ${z.meters.toLocaleString()} m of Zoomies!`,
      line2: `${z.trails} trail${z.trails === 1 ? '' : 's'}  ·  Can you beat it?  ·  Fetch Dash by Goodwookie`,
      name,
      where: 'endless',
      sloth: slothWanted() ? 'cheer' : undefined,
    }),
  );
  r.querySelector('.levels-btn')?.addEventListener('click', () => adBreak(() => openHome(host)));
}

function openDailyEnd(host: CardHost, res: RunResult): void {
  const d = res.daily!;
  // a week in a row is a moment of pride: the shirt shows (review action 2)
  const proudStreak = res.won && d.streak >= 7;
  const hero = loadHero();
  const cat = host.choice().species === 'cat';
  const name = displayName(hero, host.choice().species);
  const level = levelById(res.level);
  const ribbon = res.won ? `🔥 ${d.streak} day${d.streak === 1 ? '' : 's'} in a row` : `${Math.min(res.meters, d.goalMeters)} of ${d.goalMeters} m`;
  const title = res.won ? (d.reward ? `Daily Trail done! +${d.reward} treats` : 'Daily Trail done again!') : esc(res.reason.replace('!', '')) + '!';
  const lead = res.won
    ? d.reward
      ? `${esc(level.name)} · Come back tomorrow to keep the streak going`
      : `${esc(level.name)} · Today's treats are already in the jar. New trail tomorrow!`
    : `${esc(level.name)} · Today's Daily Trail is ${d.goalMeters} m`;
  const go = () => adBreak(() => (res.won ? openHome(host) : host.playDaily!()));
  const r = show(
    `<div class="card end dailyend${res.won ? ' won' : ''}">
      <div class="cols">
        <div class="col left">${portraitBlock(host, hero, ribbon)}</div>
        <div class="col right">
          <h1>📅 ${title}</h1>
          <p class="lead">${lead}</p>
          <div class="goals">
            <div class="bigstars">${starRow(res.stars)}</div>
            <ul>
              <li class="${res.goals.finish ? 'ok' : ''}">Catch the ball</li>
              ${res.treatsTotal ? `<li class="${res.goals.treats ? 'ok' : ''}">Grab most of the treats (${res.treats} of ${res.treatsTotal})</li>` : ''}
              <li class="${res.goals.clean ? 'ok' : ''}">No bumps</li>
            </ul>
          </div>
          ${d.reward ? `<p class="jarline">Streak reward <b>+${d.reward}</b> ${cat ? '🐟' : '🦴'} in the jar (more for each day in a row, up to 5)</p>` : ''}
          ${eventRunLine()}
          <div class="stats">
            <div><b>${res.score}</b><span>Score</span></div>
            <div><b>${Math.min(res.meters, d.goalMeters)} m</b><span>Distance</span></div>
            <div><b>${res.treats}</b><span>Treats</span></div>
            <div><b>🔥 ${d.streak}</b><span>Streak</span></div>
          </div>
          <div class="actions">
            <button class="btn ghost levels-btn">Levels</button>
            ${res.won ? '<button class="btn ghost rerun">Run it again</button>' : ''}
            <button class="btn primary again">${res.won ? 'Home ▶' : 'Run again ▶'}</button>
          </div>
          <div class="shop${proudStreak ? ' proud' : ''}">
            ${proudStreak ? shirtPreview(hero) : ''}
            <div class="grow">
            <p>${shopLine(hero, name, proudStreak ? `${d.streak} days in a row!` : undefined)}</p>
            ${shopButton(hero, name, proudStreak ? 'daily-streak' : 'daily')}
            ${res.won ? `<button class="btn link sharepic">📤 ${shareLabel()}</button>` : ''}
            </div>
          </div>
        </div>
      </div>
    </div>`,
    go,
  );
  startRunner(r, host);
  merchOffer(proudStreak ? 'daily-streak' : 'daily', proudStreak);
  // (the sloth on the pet's head: without this he showed full size over the picture)
  seatSloths(r, res.won);
  r.querySelector('.again')?.addEventListener('click', go);
  r.querySelector('.rerun')?.addEventListener('click', () => adBreak(() => host.playDaily!()));
  r.querySelector('.sharepic')?.addEventListener('click', () =>
    void shareHeroPicture({
      card: r,
      portrait: hero?.portrait,
      line1: `${cap(name)} ran today's Daily Trail!`,
      line2: `${d.streak} day${d.streak === 1 ? '' : 's'} in a row  ·  Score ${res.score.toLocaleString()}  ·  Fetch Dash by Goodwookie`,
      name,
      where: 'daily',
      sloth: slothWanted() ? 'cheer' : undefined,
    }),
  );
  r.querySelector('.levels-btn')?.addEventListener('click', () => adBreak(() => openHome(host)));
}

// ---------------------------------------------------------------------------
// End of a boss chase
// ---------------------------------------------------------------------------

function openBossEnd(host: CardHost, res: RunResult): void {
  const b = bossById(res.boss!.id)!;
  const { tags, chest } = res.boss!;
  const hero = loadHero();
  const cat = host.choice().species === 'cat';
  const name = displayName(hero, host.choice().species);
  const next = LEVELS.find((l) => l.id === b.after + 1);
  const ribbon = res.won ? 'Boss beaten!' : `${tags} of ${BOSS_TAGS} tags`;
  const title = res.won ? `${esc(cap(name))} beat ${esc(b.short)}!` : `${esc(b.short)} got away!`;
  // (lost against a boss not beaten yet: the level before has to be won again first)
  const before = levelById(b.after);
  const retry = !res.won && !bossOpen(host.progress(), b);
  const him = b.he === 'it' ? 'it' : 'him';
  // the reward for a win: the world's bonus game (it can be skipped, straight to the next level)
  const bonus = res.won && host.playBonus ? BONUS_NAMES[bonusGame(b.after)] : undefined;

  const lead = res.won
    ? `${esc(b.name)} dropped the ball and ran off${next ? ` · Level ${next.id} is open` : ''}${bonus ? ` · Your reward: the ${esc(bonus)} bonus round!` : ''}`
    : retry
      ? `${tags ? 'So close! ' : ''}Win Level ${b.after} again to catch up with ${esc(b.short)}. Next time, dodge what ${b.he} throws, then jump into ${him} while ${b.he}\'s dizzy`
      : `${esc(b.name)} · ${tags ? 'So close! ' : ''}Dodge what ${b.he} throws, then jump into ${him} while ${b.he}\'s dizzy`;
  const primary = res.won
    ? bonus
      ? `${cat ? '🧶' : '🎾'} Bonus: ${bonus} ▶`
      : next
        ? `Level ${next.id}: ${next.name} ▶`
        : 'Trail map ▶'
    : retry
      ? `Level ${before.id}: ${before.name} ▶`
      : 'Chase again ▶';
  const on = onward(host, res);
  const toNext = () => (next ? on.play(next.id) : openHome(host));
  const go = () => adBreak(() => (!res.won ? (retry ? on.play(before.id) : on.playBoss(b.id)) : bonus ? host.playBonus!(b.after) : toNext()));
  // (beaten: the boss looking sad without the ball; lost: riding off with it)
  const endPic = res.won ? (b.art.beaten ?? b.art.run) : b.art.ride;
  const r = show(
    `<div class="card end bossend${res.won ? ' won' : ''}">
      <div class="cols">
        <div class="col left">${portraitBlock(host, hero, ribbon)}</div>
        <div class="col right">
          <div class="bosshead">
            <img src="${host.bossPic?.(endPic) ?? `./art/boss/${endPic}.webp`}" alt="${esc(b.name)}" />
            <div>
              <h1>${title}</h1>
              <p class="lead">${lead}</p>
            </div>
          </div>
          <div class="goals">
            <div class="bigstars">${starRow(res.stars)}</div>
            <ul>
              <li class="${res.won ? 'ok' : ''}">Tag ${esc(b.short)} ${BOSS_TAGS} times (${tags} of ${BOSS_TAGS})</li>
              ${res.treatsTotal ? `<li class="${res.goals.treats ? 'ok' : ''}">Grab most of the treats (${res.treats} of ${res.treatsTotal})</li>` : ''}
              <li class="${res.goals.clean ? 'ok' : ''}">No bumps</li>
            </ul>
          </div>
          ${chest ? `<p class="jarline">First win! Treat chest <b>+${chest}</b> ${cat ? '🐟' : '🦴'} in the jar</p>` : ''}
          ${eventRunLine()}
          <div class="stats">
            <div><b>${res.score}</b><span>Score</span></div>
            <div><b>${tags} of ${BOSS_TAGS}</b><span>Tags</span></div>
            <div><b>${res.treats}</b><span>Treats</span></div>
          </div>
          <div class="actions">
            <button class="btn ghost levels-btn">Levels</button>
            ${res.won ? '<button class="btn ghost rematch">Chase again</button>' : ''}
            ${res.won && bonus && next ? `<button class="btn ghost skipbonus">Skip to Level ${next.id}</button>` : ''}
            <button class="btn primary again">${primary}</button>
          </div>
          <div class="shop${res.won ? ' proud' : ''}">
            ${res.won ? shirtPreview(hero) : ''}
            <div class="grow">
            <p>${shopLine(hero, name, res.won ? 'A boss-beating hero!' : undefined)}</p>
            ${shopButton(hero, name, res.won ? 'boss-won' : 'boss')}
            ${res.won ? `<button class="btn link sharepic">📤 ${shareLabel()}</button>` : ''}
            ${hero?.portrait ? '' : '<button class="btn link make">✨ Make a hero portrait</button>'}
            </div>
          </div>
        </div>
      </div>
    </div>`,
    go,
  );
  startRunner(r, host);
  merchOffer(res.won ? 'boss-won' : 'boss', res.won);
  // (the sloth on the pet's head: without this he covered the whole picture on the boss card)
  seatSloths(r, res.won);
  r.querySelector('.again')?.addEventListener('click', go);
  r.querySelector('.rematch')?.addEventListener('click', () => adBreak(() => on.playBoss(b.id)));
  r.querySelector('.sharepic')?.addEventListener('click', () =>
    void shareHeroPicture({
      card: r,
      portrait: hero?.portrait,
      line1: `${cap(name)} beat ${b.name}!`,
      line2: `Got the ball back  ·  Score ${res.score.toLocaleString()}  ·  Fetch Dash by Goodwookie`,
      name,
      where: 'boss-won',
      sloth: slothWanted() ? 'cheer' : undefined,
      beside: host.bossPic?.(endPic) ?? `./art/boss/${endPic}.webp`,
    }),
  );
  r.querySelector('.skipbonus')?.addEventListener('click', () => adBreak(toNext));
  r.querySelector('.levels-btn')?.addEventListener('click', () =>
    adBreak(() => {
      host.progress().current = res.won && next ? next.id : b.after;
      openHome(host);
    }),
  );
  r.querySelector('.make')?.addEventListener('click', () => openSetup(host, { canGoBack: true }));
}

// ---------------------------------------------------------------------------
// End of a bonus round
// ---------------------------------------------------------------------------

/** The map's one-line description of a bonus game (each names its own toy: a disc on the beach, never a ball). */
function bonusBlurb(kind: BonusKind, cat: boolean): string {
  switch (kind) {
    case 'toss':
      return `Throw the ${cat ? 'yarn' : 'ball'}, fetch it and bring it back for treats · ${BONUS.roundSeconds} s`;
    case 'frisbee':
      return `Throw the disc, fetch it and bring it back before a crab grabs it · ${BONUS.roundSeconds} s`;
    case 'spacefetch':
      return `Throw the moon ball in low gravity, fetch it and bring it back · ${BONUS.roundSeconds} s`;
    case 'rain':
      return 'Run left and right to catch falling treats, and dodge the broccoli';
    case 'firefly':
      return 'Jump to catch fireflies in the dark; gold ones are worth more';
    case 'snowdig':
      return 'Stop on snow piles to dig up toys and treats';
    case 'flirt':
      return `Drag the ${cat ? 'feather' : 'toy'}, then let your pet chase and pounce`;
  }
}

export function openBonusEnd(host: CardHost, res: BonusResult): void {
  const hero = loadHero();
  const next = res.after ? LEVELS.find((l) => l.id === res.after! + 1) : undefined;
  const step = res.after ? stepAfter(host, res.after) : { gated: false };
  const boss = step.boss;
  const cat = res.species === 'cat';
  const treat = cat ? '🐟' : '🦴';
  const n = res.returned;
  const toy = cat ? (n === 1 ? 'ball of yarn' : 'balls of yarn') : n === 1 ? 'ball' : 'balls';
  const title = res.title ? esc(res.title) : n ? `${esc(res.name)} brought back ${n} ${toy}!` : "Time's up!";
  const rows: [string, number][] = res.rows ?? [
    [`Brought back (${n} × ${BONUS.perReturn})`, n * BONUS.perReturn],
    [`Air catches (${res.airCatches} × ${BONUS.airCatch})`, res.airCatches * BONUS.airCatch],
    ['Golden treats', res.golden],
    [`Streak bonus (${res.streaks} × ${BONUS.streak.bonus})`, res.streaks * BONUS.streak.bonus],
  ];
  const ahead = next && !step.gated ? next : undefined;
  // after the last world's bonus game: on to the Boss Tower (once every boss is beaten)
  const tower = !boss && !ahead && res.after && host.playTower && towerOpen(host.progress()) ? true : false;
  const primary = boss ? `${boss.icon} Boss: ${boss.short} ▶` : ahead ? `Level ${ahead.id}: ${ahead.name} ▶` : tower ? '🏰 The Boss Tower ▶' : 'Trail map ▶';
  const go = () => adBreak(() => (boss ? host.playBoss!(boss.id) : ahead ? host.play(ahead.id) : tower ? host.playTower!() : openHome(host)));
  const r = show(
    `<div class="card end won bonusend">
      <div class="cols">
        <div class="col left">${portraitBlock(host, hero, 'Bonus round!')}</div>
        <div class="col right">
          <h1>${title}</h1>
          <p class="lead">${esc(res.game ?? BONUS_NAMES[bonusGame(res.after ?? 0)])}${res.rows ? (res.total || !res.tip ? '' : ` · ${esc(res.tip)}`) : n ? '' : ` · Try a shorter throw, then bring the ${cat ? 'yarn' : 'ball'} to the circle`}</p>
          <ul class="tally">
            ${rows.map(([label, v]) => `<li><span>${label}</span><b>${v ? `+${v}` : '0'}</b></li>`).join('')}
            <li class="sum"><span>Bonus treats</span><b>${treat} +${res.total}</b></li>
          </ul>
          <p class="jarline">Treat jar: <b>${res.jar}</b> ${treat}</p>
          ${tower ? '<p class="jarline towerline">🏰 The bosses carried the Golden Ball to the top of the Boss Tower. Climb past all seven to win the game!</p>' : ''}
          <div class="actions">
            ${next ? '<button class="btn ghost levels-btn">Map</button>' : ''}
            <button class="btn ghost toss">${res.rows ? 'Play again' : 'Toss again'}</button>
            <button class="btn primary again">${primary}</button>
          </div>
          <div class="shop">
            <p>${shopLine(hero, displayName(hero, res.species))}</p>
            ${shopButton(hero, displayName(hero, res.species), 'bonus-end')}
          </div>
        </div>
      </div>
    </div>`,
    go,
  );
  startRunner(r, host);
  merchOffer('bonus-end');
  seatSloths(r, true);
  r.querySelector('.again')?.addEventListener('click', go);
  r.querySelector('.toss')?.addEventListener('click', () => adBreak(() => host.playBonus?.(res.after ?? 0)));
  r.querySelector('.levels-btn')?.addEventListener('click', () =>
    adBreak(() => {
      if (next && !step.gated) host.progress().current = next.id;
      openHome(host);
    }),
  );
}

// ---------------------------------------------------------------------------
// The Boss Tower (tower.ts): its page on the trail map, the end of a climb
// (the win screen that ends the game), and Start over
// ---------------------------------------------------------------------------

export interface TowerResult {
  won: boolean;
  /** floors beaten when the climb ended (7 = all) */
  floor: number;
  /** the floor the climb started from (0 = the bottom) */
  from: number;
  /** where the next climb starts (floors beaten, kept by the flags) */
  checkpoint: number;
  treats: number;
  ms: number;
  bestMs?: number;
  newBest: boolean;
  pawsLost: number;
  saves: number;
  stars: number;
  /** the Champion chest (the first win only) */
  chest: number;
  jar: number;
  /** the tower's F-E-T-C-H letters found so far */
  letters: string;
}

function clockTime(ms: number): string {
  const s = Math.round(ms / 1000);
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}

/** The Boss Tower's page on the trail map: one page past Outer Space. */
function openTowerPage(host: CardHost): void {
  const hero = loadHero();
  const p = host.progress();
  const name = displayName(hero, host.choice().species);
  const save = towerSave(p);
  const open = towerOpen(p);
  const gates = towerGates(p);
  const won = champion(p);
  const pic = (key: string) => host.bossPic?.(key) ?? `./art/boss/${key}.webp`;
  const floors = FLOORS.map((f, i) => {
    const b = bossById(f.boss)!;
    const past = i < save.floor;
    const gate = gates.includes(b);
    return `<div class="tfloor${past ? ' past' : ''}${gate ? ' gate' : ''}${i === save.floor && open ? ' here' : ''}">
        <img src="${pic(past ? (b.art.beaten ?? b.art.dizzy) : b.art.ride)}" alt="" />
        <span><b>${i + 1}</b> ${esc(floorWorld(i))} · ${esc(b.short)}</span>
        <em>${past ? '🚩' : gate ? '🔒' : ''}</em>
      </div>`;
  })
    .reverse()
    .join('');
  const last = WORLD_LIST.length - 1;
  const r = show(
    `<div class="card home mapcard towercard">
      <div class="maphead">
        ${heroMedal(hero)}
        <div class="who">
          <h1>${esc(cap(name))}</h1>
          <p class="lead">${won ? `🏆 Champion${lapOf(p) > 1 ? ` · Lap ${lapOf(p)}` : ''}` : 'The last climb of the game.'}</p>
        </div>
        <img class="headlogo" src="./art/logo.webp" alt="Fetch Dash" />
        <div class="headbtns">
          <button class="btn ghost homebtn">‹ Home</button>
        </div>
      </div>
      <div class="map towermap">
        <span class="maptitle">🏰 The Boss Tower · 7 floors, 7 bosses${save.wins ? ` · Won ${save.wins === 1 ? 'once' : `${save.wins} times`}` : ''}</span>
        <button class="wnav prev" aria-label="World ${last + 1}: ${esc(WORLD_LIST[last].name)}">‹</button>
        <div class="tower">
          <div class="tsummit"><span class="goldball">🎾</span> The Golden Ball</div>
          ${floors}
        </div>
        <div class="tside">
          <p>${
            !open
              ? `Beat every boss on the trail to open the tower.<br><small>Still to beat: ${gates.map((b) => `${b.icon} ${esc(b.short)}`).join(', ')}</small>`
              : `Climb past all seven bosses and catch the Golden Ball!<br><small>Jump what rolls or lands, slide under what flies. Dodge enough and the boss gets dizzy: jump into it. A flag on every floor keeps your place.</small>`
          }</p>
          ${save.bestMs ? `<p class="best">Best climb <b>${clockTime(save.bestMs)}</b> · ${starRow(save.stars ?? 0)}</p>` : ''}
          ${won ? '<button class="btn ghost restart">↺ Start over (Lap ' + (lapOf(p) + 1) + ')</button>' : ''}
        </div>
      </div>
      <div class="mapfoot">
        <div class="info"><b>🏰 The Boss Tower</b><small>${open ? (save.floor ? `Your flag is on Floor ${save.floor + 1}: the climb starts there` : 'The climb starts at the bottom') : `🔒 Beat ${gates.length === 1 ? esc(gates[0].name) : `${gates.length} more bosses`} first`}</small></div>
        <button class="btn primary play">${open ? (save.floor ? `Climb from Floor ${save.floor + 1} ▶` : 'Climb the Boss Tower ▶') : `Play Level ${p.current} ▶`}</button>
      </div>
    </div>`,
    () => go(),
  );
  const go = () => (open && host.playTower ? host.playTower() : host.play(host.progress().current));
  r.querySelector('.play')?.addEventListener('click', go);
  r.querySelector('.wnav.prev')?.addEventListener('click', () => openMap(host, last));
  r.querySelector('.homebtn')?.addEventListener('click', () => openHome(host));
  r.querySelector('.restart')?.addEventListener('click', () => openStartOver(host));
  setHomeShowing(true);
}

/** Start over asks once: the trail locks again, and everything owned stays. */
function openStartOver(host: CardHost): void {
  const p = host.progress();
  const lap = lapOf(p) + 1;
  const r = show(
    `<div class="card startover">
      <h1>Start over from Level 1?</h1>
      <p class="lead">Lap ${lap}: the trail locks again, the bosses steal the ball again, and everything runs a little faster.</p>
      <p>Your treats, wardrobe, pet, portraits, achievements and purchases all stay, and so does your Champion trophy.</p>
      <div class="actions">
        <button class="btn ghost keep">Keep playing</button>
        <button class="btn primary sure">Start over</button>
      </div>
    </div>`,
  );
  r.querySelector('.keep')?.addEventListener('click', () => openHome(host));
  r.querySelector('.sure')?.addEventListener('click', () => {
    startOver(host.progress());
    track('start_over', { lap });
    host.play(1);
  });
}

/** The end of a climb: the win screen that ends the game, or a try that ran out of paws. */
export function openTowerEnd(host: CardHost, res: TowerResult): void {
  const hero = loadHero();
  const p = host.progress();
  const cat = host.choice().species === 'cat';
  const name = displayName(hero, host.choice().species);
  const pic = (key: string) => host.bossPic?.(key) ?? `./art/boss/${key}.webp`;
  const again = () => adBreak(() => host.playTower?.());
  if (!res.won) {
    const at = res.checkpoint;
    const r = show(
      `<div class="card end towerend">
        <div class="cols">
          <div class="col left">${portraitBlock(host, hero, `Floor ${Math.min(res.floor + 1, FLOORS.length)} of ${FLOORS.length}`)}</div>
          <div class="col right">
            <h1>Out of paws on Floor ${Math.min(res.floor + 1, FLOORS.length)}!</h1>
            <p class="lead">${at ? `Your flag on Floor ${at + 1} keeps your place: the next climb starts there.` : 'Dodge what the bosses throw: jump what rolls or lands, slide under what flies.'}</p>
            <div class="stats">
              <div><b>${res.floor - res.from}</b><span>Floors this climb</span></div>
              <div><b>${res.treats}</b><span>Treats</span></div>
              <div><b>${clockTime(res.ms)}</b><span>Time</span></div>
              <div><b>${res.letters.length} of 5</b><span>Tower letters</span></div>
            </div>
            <p class="jarline">Treat jar: <b>${res.jar}</b> ${cat ? '🐟' : '🦴'}</p>
            <div class="actions">
              <button class="btn ghost levels-btn">Trail map</button>
              <button class="btn primary again">${at ? `Climb from Floor ${at + 1} ▶` : 'Climb again ▶'}</button>
            </div>
          </div>
        </div>
      </div>`,
      again,
    );
    startRunner(r, host);
    seatSloths(r, false);
    r.querySelector('.again')?.addEventListener('click', again);
    r.querySelector('.levels-btn')?.addEventListener('click', () => adBreak(() => openMap(host, WORLD_LIST.length)));
    return;
  }
  const stars = Object.values(p.stars).reduce((a, b) => a + (Number(b) || 0), 0);
  const bosses = FLOORS.map((f) => bossById(f.boss)!);
  const r = show(
    `<div class="card end won towerend champion">
      <div class="cols">
        <div class="col left">${portraitBlock(host, hero, 'Champion!')}</div>
        <div class="col right">
          <h1>You beat Fetch Dash!</h1>
          <p class="lead">${esc(cap(name))} climbed past all seven bosses and caught the Golden Ball.</p>
          <div class="bossline">${bosses.map((b) => `<img src="${pic(b.art.beaten ?? b.art.dizzy)}" alt="${esc(b.short)}" title="${esc(b.name)}" />`).join('')}</div>
          <div class="goals">
            <div class="bigstars">${starRow(res.stars)}</div>
            <ul>
              <li class="ok">Catch the Golden Ball</li>
              <li class="${res.pawsLost === 0 ? 'ok' : ''}">No bumps</li>
              <li class="${res.from === 0 && res.saves === 0 ? 'ok' : ''}">All the way up in one go</li>
            </ul>
          </div>
          ${res.chest ? `<p class="jarline">Champion chest <b>+${res.chest}</b> ${cat ? '🐟' : '🦴'} in the jar · and a 🏆 on your home screen</p>` : ''}
          <div class="stats">
            <div><b>${stars}</b><span>Stars of ${LEVELS.length * 3}</span></div>
            <div><b>${p.done.length} of ${LEVELS.length}</b><span>Levels</span></div>
            <div><b>${res.treats}</b><span>Treats</span></div>
            <div><b>${clockTime(res.ms)}</b><span>${res.from > 0 ? `From Floor ${res.from + 1}` : res.newBest ? 'New best time!' : res.bestMs ? `Best ${clockTime(res.bestMs)}` : 'Tower time'}</span></div>
          </div>
          <p class="credits">Fetch Dash · made by Goodwookie Productions · thanks for playing!</p>
          <div class="actions">
            <button class="btn ghost keep">Keep playing</button>
            <button class="btn ghost share">📤 ${shareLabel()}</button>
            <button class="btn primary restart">↺ Start over</button>
          </div>
          <div class="shop proud">
            ${shirtPreview(hero)}
            <div class="grow">
            <p>${shopLine(hero, name, 'A champion deserves a shirt!')}</p>
            ${shopButton(hero, name, 'tower-won')}
            ${hero?.portrait ? '' : '<button class="btn link make">✨ Make a hero portrait</button>'}
            </div>
          </div>
        </div>
      </div>
    </div>`,
    () => openHome(host),
  );
  startRunner(r, host);
  merchOffer('tower-won', true);
  seatSloths(r, true);
  r.querySelector('.keep')?.addEventListener('click', () => adBreak(() => openHome(host)));
  r.querySelector('.restart')?.addEventListener('click', () => openStartOver(host));
  r.querySelector('.make')?.addEventListener('click', () => openSetup(host, { canGoBack: true }));
  r.querySelector('.share')?.addEventListener('click', () =>
    void shareHeroPicture({
      card: r,
      portrait: hero?.portrait,
      line1: `🏆 ${cap(name)} beat Fetch Dash!`,
      line2: 'Champion of the Boss Tower  ·  Fetch Dash by Goodwookie',
      name,
      where: 'tower',
      gold: true,
      sloth: slothWanted() ? 'cheer' : undefined,
    }),
  );
}

