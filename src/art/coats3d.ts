import type { Coat3d } from '../three3d/coat';
import { breedById, FEATURES, type BreedId } from './breeds';
import { catBodyOf } from './cats';
import { PALETTES, type PetChoice } from './pets';
import { isChewy } from './rider';

/**
 * The stock 3D pet for a player's pet: which model (models site, <name>.glb) and the coat painted onto it
 * (src/three3d/coat.ts). The colors are the 2D pet maker's own (breeds.ts, pets.ts), so a pet looks the same in both.
 */
export interface Pet3d {
  model: string;
  /** none = the coat the model was made in */
  coat?: Coat3d;
}

const BLACK = 0x2b2724;
const DARK = 0x3a3538;
/** The coat each dog's model was made in; picked without markings, it needs no painting. */
const OWN: Record<BreedId, string> = {
  lab: 'yellow', gsd: 'black-and-tan', collie: '', doxie: 'red', beagle: 'tricolor', frenchie: 'fawn', golden: 'golden', terrier: 'wheaten',
  bully: 'fawn', doodle: 'apricot', fluffy: 'gold', smallsmooth: 'fawn', spitz: 'gray', corgi: 'red', spaniel: 'golden', athletic: 'fawn',
  pug: 'fawn', bulldog: 'fawn', dane: 'fawn', jrt: 'tan', papillon: 'red', bullterrier: 'red', sighthound: 'fawn', walker: 'tan', setter: 'red',
  afghan: 'gold', lhasa: 'gold', mastiff: 'fawn', tibetan: 'gold',
}; // (the Collie's is always painted: its black and white pieces lie close together, and show thin lines unpainted)

/** Coats that are more than one color all over. */
const COATS: Record<string, Coat3d> = {
  'gsd/sable': { fur: 0xc29560, dark: 0x5e4a38 },
  'collie/black-white': { fur: 0x242124 },
  'collie/red-white': { fur: 0xb8743c },
  'collie/blue-merle': { fur: 0x9ca3ae, pattern: 'merle', p1: DARK },
  'doxie/black-and-tan': { fur: 0xc67a35, pattern: 'blacktan', p1: DARK },
  'doxie/dapple': { fur: 0xbfb3a2, pattern: 'merle', p1: DARK },
  'beagle/lemon': { fur: 0xecc68c, dark: 0xe6b978 },
  'frenchie/brindle': { fur: 0xa27850, pattern: 'brindle', p1: 0x3b2a1e },
  'frenchie/cream': { fur: 0xffdfae, dark: 0xb0906f },
  'mastiff/brindle': { fur: 0x9a7350, pattern: 'brindle', p1: 0x2e2420 },
  'bullterrier/brindle': { fur: 0x9c7552, pattern: 'brindle', p1: 0x3b2a1e },
  'tibetan/black-and-tan': { fur: 0xb5743c, pattern: 'blacktan', p1: BLACK },
  'walker/black-and-tan': { fur: 0xb5743c, pattern: 'blacktan', p1: BLACK },
};

function dogCoat(c: NonNullable<PetChoice['dog']>): Coat3d | undefined {
  const b = breedById(c.breed)!;
  const id = c.coat in b.coats ? c.coat : b.defaultCoat;
  const marks = FEATURES.filter((f) => c[f.id] && b.features[f.id]);
  if (id === OWN[b.id] && !marks.length) return undefined;
  const tint = b.coats[id].layers[0].tint;
  // (a black coat is black all over, but a Husky keeps its white face and legs)
  const coat: Coat3d = { ...(COATS[`${b.id}/${id}`] ?? (tint === undefined ? { fur: BLACK, dark: BLACK, light: BLACK } : { fur: tint })) };
  if (b.id === 'spitz' || (b.id === 'smallsmooth' && tint !== undefined)) coat.light = 0xf4efe6;
  for (const f of marks) coat[f.id] = true;
  return coat;
}

function catCoat(c: PetChoice): Coat3d | undefined {
  const pattern = c.catPattern && c.catPattern !== 'none' ? c.catPattern : undefined;
  if (c.palette === 'ginger' && !pattern) return undefined;
  const p = PALETTES[c.palette] ?? PALETTES.ginger;
  const black = c.palette === 'black';
  const coat: Coat3d = { fur: p.fur, light: black ? p.fur : p.light, tail: p.dark };
  if (pattern === 'tabby') return { ...coat, pattern: 'tabby', p1: p.dark };
  if (pattern === 'calico') return { ...coat, tail: undefined, pattern: 'calico', p1: 0xd9782f, p2: 0x3a3330 };
  if (pattern === 'tortie') return { ...coat, light: p.fur, tail: undefined, pattern: 'tortie', p1: black ? 0xc8692a : 0xd9a06c };
  if (pattern === 'tuxedo' || pattern === 'bicolor') return { ...coat, light: 0xf6f2ea, pattern };
  if (pattern === 'pointed') return { ...coat, tail: undefined, pattern: 'points', p1: 0x5a4030 };
  return coat;
}

export function pet3d(c: PetChoice): Pet3d | undefined {
  if (c.species === 'cat') {
    const body = catBodyOf(c).id;
    return { model: body === 'shorthair' ? 'cat_ginger' : `cat_${body}`, coat: catCoat(c) };
  }
  if (c.species !== 'dog') return undefined;
  if (isChewy(c)) return { model: 'chewy' };
  const breed = breedById(c.dog?.breed);
  if (c.dog && breed) return { model: breed.id === 'smallsmooth' ? 'chihuahua' : breed.id, coat: dogCoat(c.dog) };
  // an older pick with only a size and a color
  const fur = (PALETTES[c.palette] ?? PALETTES.golden).fur;
  return { model: c.size === 'small' ? 'chihuahua' : c.size === 'large' ? 'lab' : 'jrt', coat: c.palette === 'black' ? { fur, dark: fur, light: fur } : { fur } };
}
