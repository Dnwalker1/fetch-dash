/**
 * The player's painted pets (My Pet), kept on the phone, and the picture
 * addresses the game draws them from.
 *
 * Each pet is about 0.5 MB of strips (one per pose, the pet's own coat with
 * the eyes and nose already on) plus a card picture. They live in the
 * browser's IndexedDB, not in the small localStorage the rest of the game
 * uses. On a phone or browser where IndexedDB can't be opened they fall back
 * to localStorage as data addresses, which holds 2 pets.
 *
 * A painted pet is drawn as one layer named `mypet-<id>` on its matched body
 * (breeds.ts layersFor, cats.ts catLayersFor), so everything that draws a
 * body (the run, extra poses, views from behind, wardrobe, sloth, cards)
 * works unchanged. If its pictures are gone (a reinstall, cleared storage),
 * the pet is drawn as its matched stock look instead.
 *
 * No Phaser and no art imports here: breeds.ts and cats.ts import this.
 */

const DB = 'fetch-dash-mypet';
const STORE = 'pets';
const LS_PREFIX = 'fetch-dash-mypet-';
export const MYPET_LAYER = 'mypet-';

/** What the game keeps about a painted pet besides its pictures. */
export interface MyPetMeta {
  id: string;
  name: string;
  /** the look it was painted on (rig.ts id, the same as tools/mypet/rig.json) */
  lookId: string;
  species: 'dog' | 'cat';
  /** the matched look's body, coat, ears, tail (dogs) or body, palette, pattern (cats): the pet is drawn painted only on exactly these */
  body: { breed?: string; coat?: string; ears?: string; tail?: string; palette?: string; catPattern?: string; catBody?: string };
  created: number;
  /** cells that missed a check, by `pose-i`; views from behind that missed fall back to the stock look */
  fails?: Record<string, string[]>;
  /** true when the views from behind are the matched stock look in the pet's colors, not painted */
  stockBack?: boolean;
}

export interface MyPetRecord extends MyPetMeta {
  /** one strip per pose (webp or png) */
  strips: Record<string, Blob>;
  card: Blob;
}

interface Loaded {
  meta: MyPetMeta;
  urls: Record<string, string>;
  card: string;
}

const loaded = new Map<string, Loaded>();

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') return reject(new Error('no IndexedDB'));
    const req = indexedDB.open(DB, 1);
    req.onupgradeneeded = () => req.result.createObjectStore(STORE, { keyPath: 'id' });
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error ?? new Error('IndexedDB refused'));
  });
}

function tx<T>(mode: IDBTransactionMode, work: (s: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  return openDb().then(
    (db) =>
      new Promise<T>((resolve, reject) => {
        const t = db.transaction(STORE, mode);
        const req = work(t.objectStore(STORE));
        t.oncomplete = () => {
          db.close();
          resolve(req.result);
        };
        t.onerror = t.onabort = () => {
          db.close();
          reject(t.error ?? new Error('IndexedDB failed'));
        };
      }),
  );
}

function blobToDataUrl(b: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const r = new FileReader();
    r.onload = () => resolve(String(r.result));
    r.onerror = () => reject(r.error);
    r.readAsDataURL(b);
  });
}

async function dataUrlToBlob(u: string): Promise<Blob> {
  return (await fetch(u)).blob();
}

function lsKeys(): string[] {
  const out: string[] = [];
  try {
    for (let i = 0; i < localStorage.length; i++) {
      const k = localStorage.key(i);
      if (k?.startsWith(LS_PREFIX)) out.push(k);
    }
  } catch {
    /* no storage */
  }
  return out;
}

async function readAll(): Promise<MyPetRecord[]> {
  let recs: MyPetRecord[] = [];
  try {
    recs = await tx<MyPetRecord[]>('readonly', (s) => s.getAll() as IDBRequest<MyPetRecord[]>);
  } catch {
    /* fall through to localStorage */
  }
  for (const k of lsKeys()) {
    try {
      const j = JSON.parse(localStorage.getItem(k) || '{}') as MyPetMeta & { strips: Record<string, string>; card: string };
      if (recs.some((r) => r.id === j.id)) continue;
      const strips: Record<string, Blob> = {};
      for (const [p, u] of Object.entries(j.strips)) strips[p] = await dataUrlToBlob(u);
      recs.push({ ...j, strips, card: await dataUrlToBlob(j.card) });
    } catch {
      /* a broken entry is skipped */
    }
  }
  return recs.sort((a, b) => a.created - b.created);
}

/** Where the pet sits in a stock card picture (art/pets/<body>/card-*.webp): this share of the width, feet this far down. */
const CARD_FRAME = { fill: 0.84, feet: 0.945 };

/**
 * The card picture framed like the stock cards. It's saved as the painted
 * "ready" frame as is, where the pet sits small and off to one side of its
 * cell, so it looked smaller and pushed forward next to the stock coats in
 * the pet maker (Don, 11 Dec). Cropped to the pet and set in a square here,
 * when it's read, so pets painted before this are framed too.
 */
async function framedCard(card: Blob): Promise<Blob> {
  try {
    const bmp = await createImageBitmap(card);
    const W = bmp.width;
    const H = bmp.height;
    const cv = document.createElement('canvas');
    cv.width = W;
    cv.height = H;
    const g = cv.getContext('2d', { willReadFrequently: true })!;
    g.drawImage(bmp, 0, 0);
    const a = g.getImageData(0, 0, W, H).data;
    let x0 = W;
    let x1 = -1;
    let y0 = H;
    let y1 = -1;
    for (let y = 0; y < H; y++)
      for (let x = 0; x < W; x++)
        if (a[(y * W + x) * 4 + 3] > 24) {
          if (x < x0) x0 = x;
          if (x > x1) x1 = x;
          if (y < y0) y0 = y;
          if (y > y1) y1 = y;
        }
    if (x1 < 0) return card;
    const bw = x1 - x0 + 1;
    const bh = y1 - y0 + 1;
    const side = 512;
    const k = Math.min((side * CARD_FRAME.fill) / bw, (side * (CARD_FRAME.feet - 0.05)) / bh);
    const out = document.createElement('canvas');
    out.width = side;
    out.height = side;
    const o = out.getContext('2d')!;
    o.imageSmoothingQuality = 'high';
    const dw = bw * k;
    const dh = bh * k;
    o.drawImage(cv, x0, y0, bw, bh, (side - dw) / 2, side * CARD_FRAME.feet - dh, dw, dh);
    return await new Promise<Blob>((ok) => out.toBlob((b) => ok(b ?? card), 'image/png'));
  } catch {
    return card;
  }
}

async function use(rec: MyPetRecord): Promise<void> {
  const old = loaded.get(rec.id);
  if (old) for (const u of [...Object.values(old.urls), old.card]) URL.revokeObjectURL(u);
  const urls: Record<string, string> = {};
  for (const [p, b] of Object.entries(rec.strips)) urls[p] = URL.createObjectURL(b);
  const { strips: _s, card, ...meta } = rec;
  void _s;
  loaded.set(rec.id, { meta, urls, card: URL.createObjectURL(await framedCard(card)) });
}

/** Reads every painted pet on this phone. Call once before the game loads its art. */
export async function loadMyPets(): Promise<void> {
  try {
    for (const r of await readAll()) await use(r);
  } catch (e) {
    console.warn('My Pet: could not read saved pets', e);
  }
}

/** Keeps a painted pet on this phone. */
export async function saveMyPet(rec: MyPetRecord): Promise<void> {
  try {
    await tx('readwrite', (s) => s.put(rec));
  } catch {
    // IndexedDB unavailable: data addresses in localStorage (about 0.7 MB a pet)
    const strips: Record<string, string> = {};
    for (const [p, b] of Object.entries(rec.strips)) strips[p] = await blobToDataUrl(b);
    const { strips: _s, card, ...meta } = rec;
    void _s;
    localStorage.setItem(LS_PREFIX + rec.id, JSON.stringify({ ...meta, strips, card: await blobToDataUrl(card) }));
  }
  await use(rec);
}

export async function deleteMyPet(id: string): Promise<void> {
  try {
    await tx('readwrite', (s) => s.delete(id));
  } catch {
    /* not in IndexedDB */
  }
  try {
    localStorage.removeItem(LS_PREFIX + id);
  } catch {
    /* no storage */
  }
  const old = loaded.get(id);
  if (old) for (const u of [...Object.values(old.urls), old.card]) URL.revokeObjectURL(u);
  loaded.delete(id);
}

export function hasMyPet(id: string | undefined): boolean {
  return !!id && loaded.has(id);
}

export function myPetMeta(id: string | undefined): MyPetMeta | undefined {
  return id ? loaded.get(id)?.meta : undefined;
}

export function listMyPets(): MyPetMeta[] {
  return [...loaded.values()].map((l) => l.meta).sort((a, b) => a.created - b.created);
}

export function myPetLayer(id: string): string {
  return MYPET_LAYER + id;
}

export function isMyPetLayer(layer: string): boolean {
  return layer.startsWith(MYPET_LAYER);
}

/** The picture address for a painted pet's layer in a pose (run, jump, slide, ready, ...). */
export function myPetUrl(layer: string, pose: string): string {
  return loaded.get(layer.slice(MYPET_LAYER.length))?.urls[pose] ?? '';
}

export function myPetCardUrl(id: string | undefined): string | undefined {
  return id ? loaded.get(id)?.card : undefined;
}
