// Seasonal event packs (Dec 2026, see docs/events.md). An event is pictures
// and settings only, never code: event.json plus a few small pictures that
// live on apps.goodwookie.com/events/. The app saves the pack for the event
// that is on (or starts within 3 days) into the game's folder, so the game
// can show it offline, and tells the game about it (window.__fdEvent). The
// game checks every value again (src/season.ts) and shows nothing it doesn't
// like. A pack is only used once every file has arrived (the .complete file).
//
// Remote Config's event_off stops an event in the game at once (remote.ts).

import { Directory, File } from 'expo-file-system';

/** Where packs live: the goodwookie.com address, and Firebase's own one if that doesn't answer. */
const HOSTS = ['https://apps.goodwookie.com/events/', 'https://fetch-dash-516713.web.app/events/'];
/** How early a pack is saved before its event starts. */
const EARLY_DAYS = 3;
/** A pack is small; anything bigger is a mistake on the server, so it isn't kept. */
const MAX_BYTES = 3.5 * 1024 * 1024;
const ID = /^[a-z0-9][a-z0-9-]{0,40}$/;
const FILE_NAME = /^[a-z0-9][a-z0-9._-]{0,60}\.(json|webp|png)$/i;
const DATE = /^\d{4}-\d{2}-\d{2}$/;

type Listed = { id: string; version: number; start: string; end: string; files: string[] };
type Saved = { id: string; version: number; start: string; end: string; pack: unknown };

/** The phone's date, YYYY-MM-DD (events change at local midnight, like the Daily Trail). */
function today(offsetDays = 0): string {
  const d = new Date(Date.now() + offsetDays * 86400000);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

function listed(raw: unknown): Listed | undefined {
  const e = raw as Partial<Listed> | null;
  if (!e || typeof e !== 'object') return undefined;
  if (typeof e.id !== 'string' || !ID.test(e.id)) return undefined;
  if (typeof e.version !== 'number' || !Number.isInteger(e.version) || e.version < 1) return undefined;
  if (typeof e.start !== 'string' || !DATE.test(e.start) || typeof e.end !== 'string' || !DATE.test(e.end) || e.end < e.start) return undefined;
  if (!Array.isArray(e.files) || e.files.length > 12 || !e.files.includes('event.json')) return undefined;
  if (!e.files.every((f) => typeof f === 'string' && FILE_NAME.test(f))) return undefined;
  return { id: e.id, version: e.version, start: e.start, end: e.end, files: e.files };
}

async function fetchJson(url: string): Promise<unknown> {
  const ctl = new AbortController();
  const timer = setTimeout(() => ctl.abort(), 15000);
  try {
    const r = await fetch(url, { signal: ctl.signal, headers: { 'Cache-Control': 'no-cache' } });
    if (!r.ok) throw new Error(`${r.status}`);
    return await r.json();
  } finally {
    clearTimeout(timer);
  }
}

/** The page script that hands the event to the game (null: none). */
export function eventScript(s: Saved | null): string {
  const v = s ? { pack: s.pack, base: `events/${s.id}/` } : null;
  return `window.__fdEvent=${JSON.stringify(v)};window.__fetchDashEvent&&window.__fetchDashEvent.set(window.__fdEvent);true;`;
}

class Events {
  current: Saved | null = null;
  private root: Directory | null = null;
  private listeners = new Set<(s: Saved | null) => void>();
  private started = false;

  onChange(fn: (s: Saved | null) => void): () => void {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  }

  /**
   * Right after the game's folder is ready, before the game opens: the pack
   * already on the phone, so the first page load has it. Never throws.
   */
  loadSaved(gameDir: Directory): void {
    try {
      this.root = new Directory(gameDir, 'events');
      this.current = this.pick(this.saved());
    } catch {
      this.current = null;
    }
  }

  /** Then, in the background: is there a new pack to fetch, or an old one to remove? */
  async start(): Promise<void> {
    if (this.started || !this.root) return;
    this.started = true;
    try {
      let list: { events?: unknown[] } | null = null;
      let host = HOSTS[0];
      for (const h of HOSTS) {
        try {
          list = (await fetchJson(`${h}current.json`)) as { events?: unknown[] } | null;
          host = h;
          break;
        } catch (err) {
          if (h === HOSTS[HOSTS.length - 1]) throw err;
        }
      }
      const want = (Array.isArray(list?.events) ? list.events : [])
        .map(listed)
        .filter((e): e is Listed => !!e && e.start <= today(EARLY_DAYS) && today() <= e.end);
      for (const e of want) await this.fetchPack(e, host);
      // packs the server no longer lists, or that have ended, go
      this.prune(new Set(want.map((e) => `${e.id}@${e.version}`)));
    } catch {
      // no network: the saved pack stays, and ended ones still go
      this.prune(null);
    }
    this.update(this.pick(this.saved()));
  }

  private update(next: Saved | null): void {
    const same = JSON.stringify(next) === JSON.stringify(this.current);
    this.current = next;
    if (!same) this.listeners.forEach((fn) => fn(next));
  }

  /** The complete packs on the phone. */
  private saved(): Saved[] {
    const root = this.root;
    if (!root?.exists) return [];
    const out: Saved[] = [];
    for (const d of root.list()) {
      if (!(d instanceof Directory)) continue;
      try {
        const done = new File(d, '.complete');
        if (!done.exists) continue;
        const info = JSON.parse(done.textSync()) as Omit<Saved, 'pack'>;
        const pack = JSON.parse(new File(d, 'event.json').textSync()) as unknown;
        if (ID.test(info.id) && DATE.test(info.start) && DATE.test(info.end)) out.push({ ...info, pack });
      } catch {
        // a broken pack is skipped (and removed by prune)
      }
    }
    return out;
  }

  /** The event on today (the one that started last, if two overlap). */
  private pick(all: Saved[]): Saved | null {
    const t = today();
    const on = all.filter((s) => s.start <= t && t <= s.end).sort((a, b) => (a.start < b.start ? 1 : -1));
    return on[0] ?? null;
  }

  private async fetchPack(e: Listed, host: string): Promise<void> {
    const root = this.root!;
    const dir = new Directory(root, e.id);
    const done = new File(dir, '.complete');
    try {
      if (done.exists && (JSON.parse(done.textSync()) as { version?: number }).version === e.version) return;
    } catch {
      // unreadable: fetch it again
    }
    if (dir.exists) dir.delete();
    dir.create({ intermediates: true });
    try {
      let bytes = 0;
      for (const f of e.files) {
        const file = await File.downloadFileAsync(`${host}${e.id}/${f}`, new File(dir, f), { idempotent: true });
        bytes += file.size ?? 0;
        if (bytes > MAX_BYTES) throw new Error('pack too big');
      }
      // the pack's own dates must match the list's, or the two disagree on when it's on
      const pack = JSON.parse(new File(dir, 'event.json').textSync()) as { id?: unknown; start?: unknown; end?: unknown };
      if (pack.id !== e.id || pack.start !== e.start || pack.end !== e.end) throw new Error('pack does not match the list');
      new File(dir, '.complete').write(JSON.stringify({ id: e.id, version: e.version, start: e.start, end: e.end }));
    } catch {
      // a half-fetched pack is never shown; the next launch tries again
      try {
        dir.delete();
      } catch {
        /* ignore */
      }
    }
  }

  /** Removes packs that have ended or that the server no longer lists (keep: id@version, or null when offline). */
  private prune(keep: Set<string> | null): void {
    const root = this.root;
    if (!root?.exists) return;
    const t = today();
    for (const d of root.list()) {
      if (!(d instanceof Directory)) continue;
      let drop = true;
      try {
        const info = JSON.parse(new File(d, '.complete').textSync()) as { id: string; version: number; end: string };
        drop = info.end < t || (keep !== null && !keep.has(`${info.id}@${info.version}`));
      } catch {
        drop = keep !== null; // half-fetched: only cleared when we know what's wanted
      }
      if (drop) {
        try {
          d.delete();
        } catch {
          /* ignore */
        }
      }
    }
  }
}

export const events = new Events();
