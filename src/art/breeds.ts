import Phaser from 'phaser';
import { neckLayers, wearsNeck, type NeckPick } from './neck';
import { SPECIAL_COLORS } from './specialColors';
import { darkCoat, faceLayers, type FacePick } from './face';
import { backLayers, type BackPick } from './cape';
import { isMyPetLayer, myPetLayer, myPetMeta, myPetUrl } from '../mypet/frames';

/**
 * Playable breeds, painted in layers (Elon's breed drop, v1; see
 * docs/painted-pets.md). Every layer has the same cells as Chewy's sheets:
 * run 1512x112 (8 cells of 189x112), jump 176x150, slide 198x79, painted at
 * 2x, nose on the right edge and paws on the bottom edge.
 *
 * A dog is drawn as a stack of layers, back to front: the coat's body layers
 * (a tinted light coat or a painted black coat, then marks, then patterns),
 * the chosen ear or tail shape for each body layer, the Lab's optional tail
 * tip and gray muzzle, the bandana, and last the eyes and nose (never tinted).
 * Files: public/art/pets/<breed>/<layer>-<state>.webp.
 *
 * Batch 1 of the new bodies (Nov 28, 2026; see docs in the drop's README):
 * 'golden' (feathered retriever: Goldens, golden mixes, setters, Flat-coats,
 * Tollers) and 'terrier' (wiry, bearded: Schnauzers, Westie, Scottie, Cairn,
 * Wire Fox, Border, Airedale, scruffy mixes), each in all 11 poses.
 *
 * Batch 2: 'bully' (pit mixes, Staffy, American Bulldog, Boxer), 'doodle'
 * (curly: doodles, Poodle, Bichon) and 'fluffy' (small long-coated: Shih Tzu,
 * Maltese, Yorkie, Havanese, Pomeranian, Lhasa), each in all 11 poses.
 *
 * Batch 3: 'bully' reworked (blockier head, deeper chest, shorter legs, short
 * whip tail), 'fluffy' with a longer plume tail, and three new bodies:
 * 'smallsmooth' (Chihuahua, Min Pin, Rat Terrier, Jack Russell, Italian
 * Greyhound mixes), 'spitz' (Husky, Malamute, Shiba, Akita, Samoyed, Keeshond)
 * and 'corgi' (Pembroke, Cardigan, corgi mixes), each in all 11 poses.
 *
 * Batch 4: 'spaniel' (Cavalier, Cocker, Springer, spaniel mixes) and
 * 'athletic' (Rottweiler, Doberman, pointers, Vizsla, Weimaraner, Great Dane
 * via size), each in all 11 poses, and per-body sizes (`fit`) turned on.
 */

export type BreedId = 'lab' | 'gsd' | 'collie' | 'doxie' | 'beagle' | 'frenchie' | 'golden' | 'terrier' | 'bully' | 'doodle' | 'fluffy' | 'smallsmooth' | 'spitz' | 'corgi' | 'spaniel' | 'athletic' | 'pug' | 'bulldog' | 'dane' | 'jrt' | 'papillon' | 'bullterrier' | 'sighthound' | 'walker' | 'setter' | 'afghan' | 'lhasa' | 'mastiff' | 'tibetan';
export type BreedState = 'run' | 'jump' | 'slide';

/** One coat layer: its tint (none for painted black) and see-through amount. */
export interface CoatLayer {
  layer: string;
  tint?: number;
  alpha?: number;
}

/** What the player picked for a breed dog. Saved as-is, so keep it plain data. */
export interface DogChoice {
  breed: BreedId;
  coat: string;
  /** shape option for the breed's ears (Shepherd, Collie), else the default */
  ears?: string;
  /** shape option for the breed's tail (Frenchie), else the default */
  tail?: string;
  /** a bandana color name, or none */
  bandana?: string;
  /** white tail tip (the Lab, and bodies with white-marking layers) */
  tailtip?: boolean;
  /** white chest, white socks, white blaze: bodies with white-marking layers (whitemarks.py) */
  chest?: boolean;
  socks?: boolean;
  blaze?: boolean;
  /** Lab only: gray muzzle */
  muzzle?: boolean;
  /**
   * the Wardrobe neck item (see neck.ts). It's saved on the PetChoice, not
   * here: petLook.ts copies it in before drawing, and validDog drops it.
   */
  neck?: NeckPick;
  /** the Wardrobe face item (see face.ts), copied in the same way as neck */
  face?: FacePick;
  /** the Wardrobe back item (the hero cape; see cape.ts), copied in the same way */
  back?: BackPick;
  /** a My Pet painted on this body (see mypet/frames.ts), copied in from the PetChoice the same way */
  myPet?: string;
}

export interface Breed {
  id: BreedId;
  label: string;
  defaultCoat: string;
  /**
   * coat name -> layers, back to front. A coat painted in full color (no tint, such as
   * the Mastiff's brindle) gives its chip colors in swatch and swatch2.
   */
  coats: Record<string, { label: string; layers: CoatLayer[]; swatch?: number; swatch2?: number }>;
  /** shape groups ('ears', 'tail'): options, default first */
  variants: Partial<Record<'ears' | 'tail', string[]>>;
  /** optional Lab features */
  features: Partial<Record<Feature, boolean>>;
  /**
   * Size of the drawn body against the shared painted scale (1 = as painted).
   * Only the picture changes; the hit box stays PET.width x PET.height.
   * Used by petLookFor (petLook.ts). Batch 4 values: small smooth and fluffy
   * 0.8, corgi 0.9, bully 1.05, athletic 1.1, the rest 1 (to tune in game).
   */
  fit?: number;
  /**
   * Ears painted into the coat (the Corgi, Dec 6 2026): each ear option other
   * than the first has its own coat pictures, coat-ears-<opt>[-black], in place
   * of the coat layer, and no ear layer goes on top. Each coat picture has its
   * own eyes-and-ball layer to match: detail[-ears-<opt>][-black].
   */
  earsInCoat?: boolean;
  /** white markings already on when the player picks this body in the pet maker (the Corgi: red-and-white) */
  startFeatures?: Feature[];
}

/** The optional markings a body can have: each is a layer, mark-<feature>, drawn white over the coat. */
export type Feature = 'chest' | 'socks' | 'blaze' | 'tailtip' | 'muzzle';
export const FEATURES: { id: Feature; label: string }[] = [
  { id: 'chest', label: 'White chest' },
  { id: 'socks', label: 'White socks' },
  { id: 'blaze', label: 'White blaze' },
  { id: 'tailtip', label: 'White tail tip' },
  { id: 'muzzle', label: 'Gray muzzle' },
];

export const CELL = { frameWidth: 189, frameHeight: 112, frames: 8, frameRate: 16 };
/** Same as Chewy: painted at 2x, a little bigger to match the drawn pets, hit box center 0.66 across. */
export const BREED_RES = 2;
export const BREED_FIT = 1.15;
export const BREED_ORIGIN_X = 0.66;

const DARK = 0x4a4548;
const L = (layer: string, tint?: number, alpha?: number): CoatLayer => ({ layer, tint, alpha });

export const BREEDS: Breed[] = [
  {
    id: 'lab',
    label: 'Lab',
    defaultCoat: 'yellow',
    coats: {
      yellow: { label: 'Yellow', layers: [L('coat', 0xffd192)] },
      black: { label: 'Black', layers: [L('coat-black')] },
      chocolate: { label: 'Chocolate', layers: [L('coat', 0x7e5034)] },
    },
    variants: {},
    features: { tailtip: true, muzzle: true },
  },
  {
    id: 'gsd',
    label: 'Shepherd',
    defaultCoat: 'black-and-tan',
    coats: {
      'black-and-tan': { label: 'Black and tan', layers: [L('coat', 0xc98a4b), L('mark-saddle', DARK)] },
      sable: { label: 'Sable', layers: [L('coat', 0xc29560), L('mark-saddle-light', 0x5e4a38, 0.9)] },
      black: { label: 'Black', layers: [L('coat-black')] },
    },
    variants: { ears: ['up', 'soft'] },
    features: { chest: true, socks: true, blaze: true, tailtip: true },
  },
  {
    id: 'collie',
    label: 'Collie',
    defaultCoat: 'black-white',
    coats: {
      'black-white': { label: 'Black and white', layers: [L('coat', 0xf6efe6), L('mark-black', DARK)] },
      'red-white': { label: 'Red and white', layers: [L('coat', 0xf6efe6), L('mark-black', 0xd99a63)] },
      'blue-merle': { label: 'Blue merle', layers: [L('coat', 0xf3efea), L('mark-black-light', 0x9ca3ae), L('mark-merle', DARK)] },
    },
    variants: { ears: ['tipped', 'prick', 'drop'] },
    features: { chest: true, socks: true, blaze: true, tailtip: true },
  },
  {
    id: 'doxie',
    label: 'Dachshund',
    defaultCoat: 'red',
    coats: {
      red: { label: 'Red', layers: [L('coat', 0xc8692a)] },
      'black-and-tan': { label: 'Black and tan', layers: [L('coat', 0xc67a35), L('mark-blacktan', DARK)] },
      dapple: { label: 'Dapple', layers: [L('coat', 0xc67a35), L('mark-blacktan', DARK), L('mark-dapple', 0xbfb3a2, 0.8)] },
    },
    variants: {},
    features: { chest: true, socks: true, blaze: true, tailtip: true },
  },
  {
    id: 'beagle',
    label: 'Beagle',
    defaultCoat: 'tricolor',
    coats: {
      tricolor: { label: 'Tricolor', layers: [L('coat', 0xf6eee4), L('mark-tan', 0xe0914d), L('mark-black', DARK)] },
      lemon: { label: 'Lemon', layers: [L('coat-light', 0xfff8ec), L('mark-tan-light', 0xf3d08a), L('mark-black-light', 0xefcb7e)] },
    },
    variants: {},
    features: { chest: true, socks: true, blaze: true, tailtip: true },
  },
  {
    id: 'frenchie',
    label: 'Frenchie',
    defaultCoat: 'fawn',
    coats: {
      fawn: { label: 'Fawn', layers: [L('coat', 0xe8b67e), L('mark-mask', 0x5a4636)] },
      brindle: { label: 'Brindle', layers: [L('coat', 0xa27850), L('mark-brindle', 0x3b2a1e, 0.92), L('mark-mask', 0x33261f)] },
      cream: { label: 'Cream', layers: [L('coat', 0xffdfae), L('mark-mask-light', 0xb0906f)] },
    },
    variants: { tail: ['stub', 'screw'] },
    features: { chest: true, socks: true, blaze: true },
  },
  {
    // Pug and flat-faced mixes: grown from the Frenchie body with OpenAI (Dec 3 2026, tools/mypet/newbody.py).
    // The face, its dark muzzle and the eyes are painted into the coat layer, so the detail layer only holds the ball.
    id: 'pug',
    label: 'Pug',
    defaultCoat: 'fawn',
    coats: {
      fawn: { label: 'Fawn', layers: [L('coat', 0xe8bf86)] },
      apricot: { label: 'Apricot', layers: [L('coat', 0xd99a5b)] },
      silver: { label: 'Silver', layers: [L('coat', 0xd6d0c6)] },
      black: { label: 'Black', layers: [L('coat-black')] },
    },
    variants: {},
    features: { chest: true, socks: true, blaze: true, tailtip: true },
  },
  {
    // English Bulldog and flat-faced bulldogs: grown from the Bully body (Dec 3 2026, newbody.py)
    id: 'bulldog',
    label: 'Bulldog',
    defaultCoat: 'fawn',
    coats: {
      fawn: { label: 'Fawn', layers: [L('coat', 0xe2bb86)] },
      white: { label: 'White', layers: [L('coat', 0xf4eee4)] },
      red: { label: 'Red', layers: [L('coat', 0xc9844c)] },
      black: { label: 'Black', layers: [L('coat-black')] },
    },
    variants: {},
    features: { chest: true, socks: true, blaze: true, tailtip: true },
  },
  {
    // Great Dane, Mastiff, giant breeds: grown from the Athletic body, drawn bigger
    id: 'dane',
    label: 'Great Dane',
    defaultCoat: 'fawn',
    coats: {
      fawn: { label: 'Fawn', layers: [L('coat', 0xdcb57c)] },
      blue: { label: 'Blue', layers: [L('coat', 0x9a9fa6)] },
      black: { label: 'Black', layers: [L('coat-black')] },
    },
    variants: {},
    features: { chest: true, socks: true, blaze: true, tailtip: true },
    fit: 1.2,
  },
  {
    // English Mastiff, Cane Corso, Bullmastiff, mastiff mixes: grown from the Great Dane body (Dec 10 2026, newbody.py).
    // Heavy build, short blunt muzzle, jowls; the dark mask is painted into the coat. Brindle is painted in full color.
    id: 'mastiff',
    label: 'Mastiff',
    defaultCoat: 'fawn',
    coats: {
      fawn: { label: 'Fawn', layers: [L('coat', 0xdcb57c)] },
      apricot: { label: 'Apricot', layers: [L('coat', 0xc98c55)] },
      gray: { label: 'Gray', layers: [L('coat', 0x8e9196)] },
      brindle: { label: 'Brindle', layers: [L('coat-brindle')], swatch: 0x9a7350, swatch2: 0x2e2420 },
      black: { label: 'Black', layers: [L('coat-black')] },
    },
    variants: {},
    features: { chest: true, socks: true, blaze: true, tailtip: true },
    fit: 1.2,
  },
  {
    // Tibetan Mastiff and other giant long-coated guardians (Leonberger, Caucasian Shepherd, Newfoundland-type):
    // grown from the Husky body (Dec 10 2026, newbody.py). Mane, trousers, curled bushy tail. Black and tan painted in full color.
    id: 'tibetan',
    label: 'Tibetan Mastiff',
    defaultCoat: 'red',
    coats: {
      red: { label: 'Red', layers: [L('coat', 0xb0622f)] },
      gold: { label: 'Gold', layers: [L('coat', 0xd9a05b)] },
      cream: { label: 'Cream', layers: [L('coat', 0xeed9b5)] },
      blue: { label: 'Blue gray', layers: [L('coat', 0x8e9196)] },
      'black-and-tan': { label: 'Black and tan', layers: [L('coat-blacktan')], swatch: 0x2b2724, swatch2: 0xb5743c },
      black: { label: 'Black', layers: [L('coat-black')] },
    },
    variants: {},
    features: { chest: true, socks: true, blaze: true, tailtip: true },
    fit: 1.2,
  },
  {
    // Jack Russell, Rat Terrier, Fox Terrier, small terrier mixes: grown from the Small smooth body
    id: 'jrt',
    label: 'Jack Russell',
    defaultCoat: 'white',
    coats: {
      white: { label: 'White', layers: [L('coat', 0xf6f1e8)] },
      tan: { label: 'Tan', layers: [L('coat', 0xd9a76a)] },
      black: { label: 'Black', layers: [L('coat-black')] },
    },
    variants: {},
    features: { chest: true, socks: true, blaze: true, tailtip: true },
    fit: 0.8,
  },
  {
    // Papillon, Russian Toy, big-eared toy breeds: grown from the Small fluffy body
    id: 'papillon',
    label: 'Papillon',
    defaultCoat: 'white',
    coats: {
      white: { label: 'White', layers: [L('coat', 0xf6f1e8)] },
      red: { label: 'Red', layers: [L('coat', 0xc77a3f)] },
      sable: { label: 'Sable', layers: [L('coat', 0xa8774c)] },
      black: { label: 'Black', layers: [L('coat-black')] },
    },
    variants: {},
    features: { chest: true, socks: true, blaze: true, tailtip: true },
    fit: 0.75,
  },
  {
    // Bull Terrier (egg-shaped head): grown from the Bully body
    id: 'bullterrier',
    label: 'Bull Terrier',
    defaultCoat: 'white',
    coats: {
      white: { label: 'White', layers: [L('coat', 0xf6f1e8)] },
      red: { label: 'Red', layers: [L('coat', 0xc0703c)] },
      brindle: { label: 'Brindle', layers: [L('coat', 0x9c7552)] },
      black: { label: 'Black', layers: [L('coat-black')] },
    },
    variants: {},
    features: { chest: true, socks: true, blaze: true, tailtip: true },
  },
  {
    // Greyhound, Whippet, Italian Greyhound, sighthound mixes: grown from the Athletic body
    id: 'sighthound',
    label: 'Greyhound',
    defaultCoat: 'fawn',
    coats: {
      fawn: { label: 'Fawn', layers: [L('coat', 0xdcb57c)] },
      gray: { label: 'Gray', layers: [L('coat', 0x9aa0a6)] },
      white: { label: 'White', layers: [L('coat', 0xf2ece2)] },
      black: { label: 'Black', layers: [L('coat-black')] },
    },
    variants: {},
    features: { chest: true, socks: true, blaze: true, tailtip: true },
    fit: 1.05,
  },
  {
    // Treeing Walker, Coonhounds, Foxhounds, leggy hounds: grown from the Athletic body (Dec 4 2026, newbody.py)
    id: 'walker',
    label: 'Walker hound',
    defaultCoat: 'tan',
    coats: {
      tan: { label: 'Tan', layers: [L('coat', 0xc98f55)] },
      red: { label: 'Red', layers: [L('coat', 0xa5532c)] },
      lemon: { label: 'Lemon', layers: [L('coat', 0xe6c98e)] },
      'black-and-tan': { label: 'Black and tan', layers: [L('coat-black')] },
    },
    variants: {},
    features: { chest: true, socks: true, blaze: true, tailtip: true },
    fit: 1.1,
  },
  {
    // Irish, English and Gordon Setters: grown from the Golden body (Dec 4 2026, newbody.py)
    id: 'setter',
    label: 'Setter',
    defaultCoat: 'red',
    coats: {
      red: { label: 'Irish red', layers: [L('coat', 0xa8482a)] },
      mahogany: { label: 'Mahogany', layers: [L('coat', 0x7e3a22)] },
      white: { label: 'White', layers: [L('coat', 0xf2ece2)] },
      black: { label: 'Black', layers: [L('coat-black')] },
    },
    variants: {},
    features: { chest: true, socks: true, blaze: true, tailtip: true },
  },
  {
    // Afghan Hound, Saluki-type long-coated sighthounds: grown from the Greyhound body (Dec 4 2026)
    id: 'afghan',
    label: 'Afghan',
    defaultCoat: 'cream',
    coats: {
      cream: { label: 'Cream', layers: [L('coat', 0xecd9b4)] },
      gold: { label: 'Gold', layers: [L('coat', 0xd9a868)] },
      silver: { label: 'Silver', layers: [L('coat', 0xc4c2bd)] },
      black: { label: 'Black', layers: [L('coat-black')] },
    },
    variants: {},
    features: { chest: true, socks: true, blaze: true, tailtip: true },
    fit: 1.05,
  },
  {
    // Lhasa Apso, Shih Tzu and Maltese in a long show coat: grown from the Small fluffy body (Dec 4 2026)
    id: 'lhasa',
    label: 'Lhasa',
    defaultCoat: 'gold',
    coats: {
      gold: { label: 'Gold', layers: [L('coat', 0xe2c08a)] },
      cream: { label: 'Cream', layers: [L('coat', 0xf1e4cc)] },
      white: { label: 'White', layers: [L('coat', 0xf6f1e8)] },
      silver: { label: 'Silver', layers: [L('coat', 0xbdbab4)] },
      black: { label: 'Black', layers: [L('coat-black')] },
    },
    variants: {},
    features: { chest: true, socks: true, blaze: true, tailtip: true },
    fit: 0.8,
  },
  {
    // feathered retriever body (no sloth): Golden, golden mixes, setters, Flat-coat, Toller
    id: 'golden',
    label: 'Golden',
    defaultCoat: 'golden',
    coats: {
      golden: { label: 'Golden', layers: [L('coat', 0xe0a458)] },
      cream: { label: 'Cream', layers: [L('coat', 0xf1d29c)] },
      red: { label: 'Red', layers: [L('coat', 0xb9652f)] },
      black: { label: 'Black', layers: [L('coat-black')] },
    },
    variants: {},
    features: { chest: true, socks: true, blaze: true, tailtip: true },
    fit: 1,
  },
  {
    // wiry, bearded terrier body: Schnauzer, Westie, Scottie, Cairn, Wire Fox, Border, Airedale, scruffy mixes
    id: 'terrier',
    label: 'Terrier',
    defaultCoat: 'gray',
    coats: {
      gray: { label: 'Salt and pepper', layers: [L('coat', 0x9c9a96)] },
      white: { label: 'White', layers: [L('coat', 0xf4f1ea)] },
      wheaten: { label: 'Wheaten', layers: [L('coat', 0xe2c48e)] },
      tan: { label: 'Tan', layers: [L('coat', 0xb07a45)] },
      black: { label: 'Black', layers: [L('coat-black')] },
    },
    variants: { ears: ['folded', 'prick'], tail: ['docked', 'natural'] },
    features: { chest: true, socks: true, blaze: true },
    fit: 1,
  },
  {
    // bully / pit body (blocky head, deep chest, short whip tail): pit mixes, Staffy, American Bulldog, Boxer
    id: 'bully',
    label: 'Bully',
    defaultCoat: 'fawn',
    coats: {
      fawn: { label: 'Fawn', layers: [L('coat', 0xd8b080)] },
      blue: { label: 'Blue', layers: [L('coat', 0x8e9196)] },
      red: { label: 'Red', layers: [L('coat', 0xa8643a)] },
      white: { label: 'White', layers: [L('coat', 0xf2eee6)] },
      black: { label: 'Black', layers: [L('coat-black')] },
    },
    variants: { ears: ['rose', 'cropped'] },
    features: { chest: true, socks: true, blaze: true, tailtip: true },
    fit: 1.05,
  },
  {
    // curly doodle / poodle body, teddy-bear cut: doodles, Poodle, Bichon (via size)
    id: 'doodle',
    label: 'Doodle',
    defaultCoat: 'apricot',
    coats: {
      apricot: { label: 'Apricot', layers: [L('coat', 0xe8b77e)] },
      cream: { label: 'Cream', layers: [L('coat', 0xf2deb8)] },
      red: { label: 'Red', layers: [L('coat', 0xb46a3a)] },
      chocolate: { label: 'Chocolate', layers: [L('coat', 0x6e4a33)] },
      black: { label: 'Black', layers: [L('coat-black')] },
    },
    variants: {},
    features: { chest: true, socks: true, blaze: true, tailtip: true },
    fit: 1,
  },
  {
    // small long-coated body, plumed tail over the back: Shih Tzu, Maltese, Yorkie, Havanese, Pomeranian, Lhasa
    id: 'fluffy',
    label: 'Fluffy',
    defaultCoat: 'white',
    coats: {
      white: { label: 'White', layers: [L('coat', 0xf6f2ea)] },
      cream: { label: 'Cream', layers: [L('coat', 0xeed9b5)] },
      gold: { label: 'Gold', layers: [L('coat', 0xd9a05b)] },
      silver: { label: 'Silver', layers: [L('coat', 0xa9a7a4)] },
      black: { label: 'Black', layers: [L('coat-black')] },
    },
    variants: { ears: ['drop', 'prick'] },
    features: { chest: true, socks: true, blaze: true, tailtip: true },
    fit: 0.8,
  },
  {
    // small smooth-coated body, fine legs: Chihuahua, Min Pin, Rat Terrier, Jack Russell (folded ears), Italian Greyhound mixes
    id: 'smallsmooth',
    label: 'Small smooth',
    defaultCoat: 'fawn',
    coats: {
      fawn: { label: 'Fawn', layers: [L('coat', 0xd9b07c)] },
      cream: { label: 'Cream', layers: [L('coat', 0xefddbb)] },
      tan: { label: 'Tan', layers: [L('coat', 0xb9773f)] },
      white: { label: 'White', layers: [L('coat', 0xf4f0e8)] },
      black: { label: 'Black', layers: [L('coat-black')] },
    },
    variants: { ears: ['upright', 'folded'] },
    features: { chest: true, socks: true, blaze: true, tailtip: true },
    fit: 0.8,
  },
  {
    // thick-coated spitz body, tail curled over the back: Husky, Malamute, Shiba, Akita, Samoyed, Keeshond
    id: 'spitz',
    label: 'Husky',
    defaultCoat: 'gray',
    coats: {
      gray: { label: 'Gray', layers: [L('coat', 0x9c9a96)] },
      red: { label: 'Red', layers: [L('coat', 0xc27a45)] },
      cream: { label: 'Cream', layers: [L('coat', 0xead3a8)] },
      white: { label: 'White', layers: [L('coat', 0xf4f1ea)] },
      black: { label: 'Black', layers: [L('coat-black')] },
    },
    variants: { ears: ['prick', 'soft'] },
    features: { chest: true, socks: true, blaze: true, tailtip: true },
    fit: 1,
  },
  {
    // long low herding body, big upright ears: Pembroke (stub tail), Cardigan (full tail), corgi mixes.
    // Regrown Dec 6 2026 from the Dachshund body (tools/mypet/corgi.py): ears and stub tail are in the coat.
    id: 'corgi',
    label: 'Corgi',
    defaultCoat: 'red',
    coats: {
      red: { label: 'Red', layers: [L('coat', 0xd08a4e)] },
      sable: { label: 'Sable', layers: [L('coat', 0xa77a4e)] },
      fawn: { label: 'Fawn', layers: [L('coat', 0xddb27a)] },
      cream: { label: 'Cream', layers: [L('coat', 0xefddb8)] },
      black: { label: 'Black', layers: [L('coat-black')] },
    },
    variants: { ears: ['up', 'tipped'], tail: ['stub', 'full'] },
    features: { chest: true, socks: true, blaze: true },
    fit: 0.9,
    earsInCoat: true,
    startFeatures: ['chest', 'socks', 'blaze'],
  },
  {
    // spaniel body, long feathered ears and a medium feathered tail: Cavalier, Cocker, Springer, spaniel mixes
    id: 'spaniel',
    label: 'Spaniel',
    defaultCoat: 'red',
    coats: {
      red: { label: 'Red', layers: [L('coat', 0xb9773f)] },
      golden: { label: 'Golden', layers: [L('coat', 0xd9a05b)] },
      liver: { label: 'Liver', layers: [L('coat', 0x7a4a33)] },
      cream: { label: 'Cream', layers: [L('coat', 0xefddb8)] },
      black: { label: 'Black', layers: [L('coat-black')] },
    },
    variants: {},
    features: { chest: true, socks: true, blaze: true, tailtip: true },
    fit: 1,
  },
  {
    // large athletic smooth body, deep chest and long legs: Rottweiler, Doberman, GSP, Vizsla, Weimaraner, Great Dane (via size)
    id: 'athletic',
    label: 'Athletic',
    defaultCoat: 'chocolate',
    coats: {
      chocolate: { label: 'Chocolate', layers: [L('coat', 0x6e4a33)] },
      rust: { label: 'Rust', layers: [L('coat', 0xb0703a)] },
      fawn: { label: 'Fawn', layers: [L('coat', 0xc9a06a)] },
      gray: { label: 'Gray', layers: [L('coat', 0x8e9196)] },
      black: { label: 'Black', layers: [L('coat-black')] },
    },
    variants: { ears: ['drop', 'cropped'], tail: ['docked', 'natural'] },
    features: { chest: true, socks: true, blaze: true },
    fit: 1.1,
  },
];

/** The six free bandana colors, then the special colors bought in the Wardrobe (specialColors.ts). */
export const FREE_BANDANAS: Record<string, number> = {
  red: 0xc8362e,
  blue: 0x2f6fb5,
  green: 0x3e8e4e,
  yellow: 0xe3b23c,
  purple: 0x7a4fa8,
  pink: 0xe07aa6,
};
export const BANDANAS: Record<string, number> = { ...FREE_BANDANAS, ...SPECIAL_COLORS };

const FEATURE_TINT: Record<Feature, number> = { chest: 0xf7f3ec, socks: 0xf7f3ec, blaze: 0xf7f3ec, tailtip: 0xf4efe6, muzzle: 0xd9d3ca };
/** Swatch for painted black coats on the coat chips. */
const BLACK_SWATCH = 0x2b2724;

export function breedById(id: string | undefined): Breed | undefined {
  return id ? BREEDS.find((b) => b.id === id) : undefined;
}

/** A saved choice that still matches the breed list, or undefined (a bad save falls back to Chewy). */
export function validDog(raw: unknown): DogChoice | undefined {
  if (!raw || typeof raw !== 'object') return undefined;
  const r = raw as Record<string, unknown>;
  const b = breedById(typeof r.breed === 'string' ? r.breed : undefined);
  if (!b || typeof r.coat !== 'string' || !(r.coat in b.coats)) return undefined;
  const d: DogChoice = { breed: b.id, coat: r.coat };
  for (const g of ['ears', 'tail'] as const) {
    if (r[g] === undefined) continue;
    if (typeof r[g] !== 'string' || !b.variants[g]?.includes(r[g] as string)) return undefined;
    d[g] = r[g] as string;
  }
  if (r.bandana !== undefined) {
    if (typeof r.bandana !== 'string' || !(r.bandana in BANDANAS)) return undefined;
    d.bandana = r.bandana;
  }
  for (const f of FEATURES) if (r[f.id] === true && b.features[f.id]) d[f.id] = true;
  return d;
}

/** The shape layer that goes with a body layer: ears-prick, ears-prick-black, ears-prick-mark-black ... */
function shapeName(group: string, opt: string, body: string): string {
  if (body === 'coat') return `${group}-${opt}`;
  if (body === 'coat-black') return `${group}-${opt}-black`;
  if (body === 'coat-light') return `${group}-${opt}-light`;
  return `${group}-${opt}-${body}`;
}

/** A coat layer with a shape option painted in: coat-ears-tipped, coat-ears-tipped-black ... */
function bakedName(group: string, opt: string, body: string): string {
  if (body === 'coat') return `coat-${group}-${opt}`;
  if (body === 'coat-black') return `coat-${group}-${opt}-black`;
  return `${body}-${group}-${opt}`;
}

/** The option of a shape group this dog shows (the breed default when none is picked). */
export function shapeOption(c: DogChoice, group: 'ears' | 'tail'): string | undefined {
  const opts = breedById(c.breed)?.variants[group];
  if (!opts) return undefined;
  const pick = c[group];
  return pick && opts.includes(pick) ? pick : opts[0];
}

/**
 * Looks repainted whole by My Pet (2026-11-28 run on Elon's quality-pass art): coat, ears, tail
 * and eyes are baked into one picture per pose, `painted-<coat>-ears-<e>[-tail-<t>]-<pose>.webp`.
 * Only the looks that passed My Pet's checks are here; every other look keeps its tinted layers.
 */
const PAINTED: Partial<Record<BreedId, ReadonlySet<string>>> = {
  bully: new Set([
    'black-ears-cropped',
    'black-ears-rose',
    'blue-ears-cropped',
    'blue-ears-rose',
    'fawn-ears-cropped',
    'fawn-ears-rose',
    'red-ears-cropped',
    'red-ears-rose',
    // white: the refined layers (the repaint gave white backs dark ears and paws)
  ]),
  smallsmooth: new Set([
    'fawn-ears-folded',
    'fawn-ears-upright',
    'tan-ears-upright',
  ]),
};

/** The painted layer for this dog, if its exact look was repainted (see PAINTED). */
export function paintedLayer(c: DogChoice): string | undefined {
  const set = PAINTED[c.breed];
  if (!set) return undefined;
  const b = breedById(c.breed)!;
  const coat = b.coats[c.coat] ? c.coat : b.defaultCoat;
  const parts = [coat];
  for (const group of ['ears', 'tail'] as const) {
    const opt = shapeOption(c, group);
    if (opt) parts.push(`${group}-${opt}`);
  }
  const name = parts.join('-');
  return set.has(name) ? `painted-${name}` : undefined;
}

/**
 * True when this dog is a My Pet whose pictures are on this phone and whose
 * body, coat, ears and tail are still the ones it was painted on (picking
 * another coat in the maker shows the stock look again, until My Pet is picked).
 */
export function myPetFits(c: DogChoice): boolean {
  const m = myPetMeta(c.myPet);
  if (!m || m.species !== 'dog' || m.body.breed !== c.breed || m.body.coat !== c.coat) return false;
  const b = breedById(c.breed);
  if (!b) return false;
  return (['ears', 'tail'] as const).every((g) => (m.body[g] ?? b.variants[g]?.[0]) === shapeOption(c, g));
}

/** Layers back to front, with tints. layers[0] is the base, the one that animates. */
export function layersFor(c: DogChoice): CoatLayer[] {
  const b = breedById(c.breed)!;
  // a My Pet: its own painted pictures (coat, markings, ears, tail, eyes in one), then the wardrobe on top
  if (myPetFits(c)) {
    const out = [L(myPetLayer(c.myPet!)), ...backLayers(c.back, b.id)];
    if (wearsNeck(c.neck, b.id)) out.push(...neckLayers(c.neck, b.id));
    else if (c.bandana && BANDANAS[c.bandana] !== undefined) out.push(L('acc-bandana', BANDANAS[c.bandana]));
    out.push(...faceLayers(c.face, b.id, darkCoat((b.coats[c.coat] ?? b.coats[b.defaultCoat]).layers)));
    return out;
  }
  const painted = paintedLayer(c);
  const body = (b.coats[c.coat] ?? b.coats[b.defaultCoat]).layers;
  // a repainted look is one untinted picture with the ears, tail and eyes already in it
  // ears painted into the coat: the picked ear option swaps the coat pictures (see Breed.earsInCoat)
  const ears = b.earsInCoat ? shapeOption(c, 'ears') : undefined;
  const coatLayers = ears && ears !== b.variants.ears?.[0] ? body.map((l) => ({ ...l, layer: bakedName('ears', ears, l.layer) })) : body;
  const out = painted ? [L(painted)] : [...coatLayers];
  // the hero cape goes right on the body, under the neck item and under the ear and tail options, so tails always show over it
  out.push(...backLayers(c.back, b.id));
  // painted looks have their own coat painted in, so the white markings only go on the layered ones
  for (const f of FEATURES) if (c[f.id] && b.features[f.id] && (!painted || f.id === 'tailtip' || f.id === 'muzzle')) out.push(L(`mark-${f.id}`, FEATURE_TINT[f.id]));
  // everything round the neck goes over the coat and its white markings but under the ear and tail
  // options, so a drop ear hangs over it the way it does in life. One neck item at a time: the
  // colored bandana is off while a Wardrobe neck item is on.
  if (wearsNeck(c.neck, b.id)) out.push(...neckLayers(c.neck, b.id));
  else if (c.bandana && BANDANAS[c.bandana] !== undefined) out.push(L('acc-bandana', BANDANAS[c.bandana]));
  if (!painted) {
    for (const group of ['ears', 'tail'] as const) {
      if (group === 'ears' && b.earsInCoat) continue;
      const opt = shapeOption(c, group);
      if (opt) for (const l of body) out.push({ ...l, layer: shapeName(group, opt, l.layer) });
    }
  }
  // a body with its ears in the coat has a ball layer per coat picture (each painting holds the ball in its own spot)
  if (!painted) out.push(L(b.earsInCoat ? coatLayers[0].layer.replace(/^coat/, 'detail') : 'detail'));
  // sunglasses go last, over the eyes and the ear options (a painted look keeps its coat in its name)
  out.push(...faceLayers(c.face, b.id, painted ? /black/.test(painted) : darkCoat(body)));
  return out;
}

export function breedKey(b: BreedId, layer: string, st: BreedState): string {
  return `pet-${b}-${layer}-${st}`;
}

export function breedDir(b: BreedId): string {
  return `art/pets/${b}/`;
}

/** The picture for one of a dog's layers in a pose (a My Pet's own layer comes from the phone's storage). */
export function breedLayerUrl(b: BreedId, layer: string, pose: string): string {
  return isMyPetLayer(layer) ? myPetUrl(layer, pose) : `${breedDir(b)}${layer}-${pose}.webp`;
}

/** The chip color for a coat. */
export function coatSwatch(b: Breed, coat: string): number {
  const c = b.coats[coat];
  return c?.swatch ?? c?.layers[0].tint ?? BLACK_SWATCH;
}

/** The chip's second color: the first marking layer, so two-tone coats (Collie, Beagle) read apart. */
export function coatSwatch2(b: Breed, coat: string): number {
  const c = b.coats[coat];
  return c?.swatch2 ?? c?.layers[1]?.tint ?? coatSwatch(b, coat);
}

/** True once every layer this dog draws is loaded. */
export function breedReady(scene: Phaser.Scene, c: DogChoice): boolean {
  return layersFor(c).every((l) => (['run', 'jump', 'slide'] as const).every((st) => scene.textures.exists(breedKey(c.breed, l.layer, st))));
}

/** Queues only the sheets this dog draws. Returns true if anything was queued. */
export function queueBreed(scene: Phaser.Scene, c: DogChoice): boolean {
  let queued = false;
  for (const { layer } of layersFor(c)) {
    for (const st of ['run', 'jump', 'slide'] as const) {
      const k = breedKey(c.breed, layer, st);
      if (scene.textures.exists(k)) continue;
      const url = breedLayerUrl(c.breed, layer, st);
      if (st === 'run') scene.load.spritesheet(k, url, { frameWidth: CELL.frameWidth, frameHeight: CELL.frameHeight });
      else scene.load.image(k, url);
      queued = true;
    }
  }
  return queued;
}

/** Makes (once) the run animation on the base layer's sheet. Returns its key. */
export function makeBreedAnim(scene: Phaser.Scene, c: DogChoice): string {
  const k = breedKey(c.breed, layersFor(c)[0].layer, 'run');
  if (!scene.anims.exists(k)) {
    scene.anims.create({ key: k, frames: scene.anims.generateFrameNumbers(k, { start: 0, end: CELL.frames - 1 }), frameRate: CELL.frameRate, repeat: -1 });
  }
  return k;
}

/** A short id for a dog's look, for caching its card flipbook. */
export function dogKey(c: DogChoice): string {
  return layersFor(c)
    .map((l) => `${l.layer}:${l.tint ?? ''}:${l.alpha ?? ''}`)
    .join(',');
}

/** The run frames as picture URLs for the cards' flipbook: every layer, tinted, stacked. */
export function breedFrameUrls(scene: Phaser.Scene, c: DogChoice): string[] {
  const layers = layersFor(c);
  const tmp = document.createElement('canvas');
  return Array.from({ length: CELL.frames }, (_, i) => {
    const cv = document.createElement('canvas');
    cv.width = CELL.frameWidth;
    cv.height = CELL.frameHeight;
    const g = cv.getContext('2d')!;
    for (const l of layers) {
      const fr = scene.textures.getFrame(breedKey(c.breed, l.layer, 'run'), i);
      tmp.width = fr.cutWidth;
      tmp.height = fr.cutHeight;
      const t = tmp.getContext('2d')!;
      t.clearRect(0, 0, tmp.width, tmp.height);
      t.drawImage(fr.source.image as CanvasImageSource, fr.cutX, fr.cutY, fr.cutWidth, fr.cutHeight, 0, 0, fr.cutWidth, fr.cutHeight);
      if (l.tint !== undefined) {
        // multiply by the tint, then keep only the layer's own shape
        t.globalCompositeOperation = 'multiply';
        t.fillStyle = `#${l.tint.toString(16).padStart(6, '0')}`;
        t.fillRect(0, 0, tmp.width, tmp.height);
        t.globalCompositeOperation = 'destination-in';
        t.drawImage(fr.source.image as CanvasImageSource, fr.cutX, fr.cutY, fr.cutWidth, fr.cutHeight, 0, 0, fr.cutWidth, fr.cutHeight);
        t.globalCompositeOperation = 'source-over';
      }
      g.globalAlpha = l.alpha ?? 1;
      g.drawImage(tmp, 0, 0);
      g.globalAlpha = 1;
    }
    return cv.toDataURL();
  });
}
