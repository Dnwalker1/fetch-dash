/**
 * My Pet's calls to goodwookie.com (wix-backend/backend/fetchDashMyPet.js).
 * The Wix site only makes the two OpenAI calls and keeps the count; the
 * phone builds the sheets and cleans the pictures (Don, 4 Dec 2026).
 *
 *   POST /fetchDashMyPetUpload {kind, mimeType, ageBand}  an upload address (photo or sheet)
 *   POST /fetchDashPetMatch {fileId, ageBand, looks}      start the photo match (1-3 cents)
 *   POST /fetchDashMyPetPaint {...}                       start one painted sheet (side or back)
 *   GET  /fetchDashMyPetJob/<id>                          how a match or paint is going
 *   POST /fetchDashMyPetDone {jobIds}                     the phone has it: delete photo and pictures for good
 *   GET  /fetchDashMyPetAllowance                         painted pets left on this phone
 *
 * Every call carries the game's headers (hero/api.ts call), so the same
 * app key, player ID and 18+ rule apply as for portraits.
 */

import { HeroError, LIVE, call, messageFor, type Json } from '../hero/api';
import { loadAgeBand } from '../hero/age';

export const MYPET_LIVE = LIVE;

export interface MatchResult {
  is_pet_photo: boolean;
  has_person: boolean;
  species: 'dog' | 'cat' | 'other';
  look_id: string;
  confidence: number;
  coat_length?: 'short' | 'medium' | 'long';
  coat?: { base?: string; light?: string; dark?: string };
  markings?: string;
  why?: string;
}

export interface MyPetAllowance {
  petsLeft: number;
  paintsLeft: number;
  paintsToday: number;
}

const MESSAGES: Record<string, string> = {
  mypet_limit: "You've painted all the pets this test allows on this phone.",
  mypet_today: "That's today's painting done. Try again tomorrow.",
  match_today: "That's a lot of photos today. Pick your pet's body yourself for now.",
  mypet_refused: "The painter couldn't use that photo. Try another photo with just your pet in it.",
  mypet_busy: 'The painter is busy right now. Try again in a minute.',
  mypet_failed: "The painting didn't come out. Try again; it isn't counted.",
  mypet_no_pet: "We couldn't find a pet in that photo. Try one where your pet is easy to see.",
  mypet_person: 'Please use a photo of just your pet.',
  mypet_off: 'Painting your own pet is not switched on yet.',
};

export function myPetMessage(code: string): string {
  return MESSAGES[code] ?? messageFor(code);
}

const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));

function failOf(d: Json): HeroError {
  const code = typeof d.code === 'string' ? d.code : 'mypet_failed';
  return new HeroError(code, myPetMessage(code));
}

/** Uploads a photo (JPEG) or a sheet (PNG). Returns the Wix file id. */
export async function upload(kind: 'photo' | 'sheet', file: Blob): Promise<string> {
  const mimeType = kind === 'photo' ? 'image/jpeg' : 'image/png';
  const u = await call('/fetchDashMyPetUpload', { method: 'POST', body: JSON.stringify({ kind, mimeType, ageBand: loadAgeBand() ?? '' }) });
  if (u.ok !== true || typeof u.uploadUrl !== 'string') throw failOf(u);
  let put: Response;
  try {
    put = await fetch(`${u.uploadUrl}?filename=${kind === 'photo' ? 'pet.jpg' : 'sheet.png'}`, { method: 'PUT', body: file, headers: { 'Content-Type': mimeType } });
  } catch {
    throw new HeroError('upload_unavailable', messageFor('upload_unavailable'));
  }
  const f = ((await put.json().catch(() => ({}))) as { file?: { id?: string } }).file;
  if (!f?.id) throw new HeroError('upload_unavailable', messageFor('upload_unavailable'));
  return f.id;
}

/** Waits for a match or paint job. Most matches take 5 to 20 s, a sheet 40 to 120 s. */
async function waitFor(jobId: string, limitMs: number, onTick?: (ms: number) => void): Promise<Json> {
  const started = Date.now();
  while (Date.now() - started < limitMs) {
    await wait(2500);
    onTick?.(Date.now() - started);
    let d: Json;
    try {
      d = await call(`/fetchDashMyPetJob/${encodeURIComponent(jobId)}`);
    } catch (e) {
      if (e instanceof HeroError && e.code === 'network') continue;
      throw e;
    }
    if (d.ok !== true) throw failOf(d);
    if (d.status === 'ready') return d;
    if (d.status !== 'working') throw failOf({ code: typeof d.code === 'string' ? d.code : 'mypet_failed' });
  }
  throw new HeroError('timeout', messageFor('timeout'));
}

/** Reads the photo: is it a pet, and which of the game's looks is closest (the free preview). */
export async function matchPhoto(fileId: string, looks: { id: string; label: string }[]): Promise<{ jobId: string; match: MatchResult }> {
  const s = await call('/fetchDashPetMatch', { method: 'POST', body: JSON.stringify({ fileId, ageBand: loadAgeBand() ?? '', looks }) });
  if (s.ok !== true || typeof s.jobId !== 'string') throw failOf(s);
  const d = await waitFor(s.jobId, 120_000);
  const m = d.match as MatchResult | undefined;
  if (!m || typeof m.look_id !== 'string') throw new HeroError('mypet_failed', myPetMessage('mypet_failed'));
  return { jobId: s.jobId, match: m };
}

export interface PaintAsk {
  kind: 'side' | 'back';
  photoFileId: string;
  sheetFileId: string;
  /** for the views from behind: the side job, whose painting is the third picture */
  sideJobId?: string;
  species: 'dog' | 'cat';
  markings?: string;
  /** the match job this paint belongs to, so the server knows the photo was read and passed */
  matchJobId: string;
  /** true for the one free retry after an empty sheet */
  retry?: boolean;
}

/** Paints one sheet. Returns the job id and the painted picture's address. */
export async function paintSheet(ask: PaintAsk, onTick?: (ms: number) => void): Promise<{ jobId: string; url: string }> {
  const s = await call('/fetchDashMyPetPaint', { method: 'POST', body: JSON.stringify({ ...ask, ageBand: loadAgeBand() ?? '' }) });
  if (s.ok !== true || typeof s.jobId !== 'string') throw failOf(s);
  const d = await waitFor(s.jobId, 420_000, onTick);
  if (typeof d.imageUrl !== 'string') throw new HeroError('mypet_failed', myPetMessage('mypet_failed'));
  return { jobId: s.jobId, url: d.imageUrl };
}

/** The phone has everything: the server deletes the photo, sheets and paintings for good. */
export async function finishJobs(jobIds: string[]): Promise<void> {
  try {
    await call('/fetchDashMyPetDone', { method: 'POST', body: JSON.stringify({ jobIds }) });
  } catch {
    // the nightly clean-up removes anything left after a day
  }
}

export async function fetchMyPetAllowance(): Promise<MyPetAllowance | undefined> {
  const r = await askMyPetAllowance();
  return r.state === 'on' ? r.allowance : undefined;
}

/**
 * The same question, telling apart "the server said no" (off) from "the
 * server couldn't be reached" (unreachable: a dropped connection, worth
 * asking again once the phone is back online).
 */
export async function askMyPetAllowance(): Promise<{ state: 'on'; allowance: MyPetAllowance } | { state: 'off' | 'unreachable' }> {
  if (!LIVE) return { state: 'off' };
  let d: Json;
  try {
    d = await call('/fetchDashMyPetAllowance');
  } catch {
    return { state: 'unreachable' };
  }
  if (d.ok !== true) return { state: 'off' };
  return { state: 'on', allowance: { petsLeft: Number(d.petsLeft) || 0, paintsLeft: Number(d.paintsLeft) || 0, paintsToday: Number(d.paintsToday) || 0 } };
}
