// Settings that can change without a store update (Firebase Remote Config,
// 13 Dec 2026). Don edits them in the Firebase console, Remote Config, and
// phones pick them up the next time the app opens (at most every 12 hours).
//
// Only in builds made with the Firebase files, like analytics.ts. Without
// them, and until the first fetch, everything keeps the values in DEFAULTS,
// which are what the game did before. The game gets the values too
// (src/remote.ts); it checks every value and keeps its own when one is odd.
//
// The list of keys and what each does: docs/remote-config.md.

type RemoteMod = typeof import('@react-native-firebase/remote-config');

/** Every setting and the value it has when the console doesn't set it. */
export const DEFAULTS = {
  /** between-runs ad: seconds at least between two */
  ad_min_gap_seconds: 180,
  /** between-runs ad: breaks each launch before the first one */
  ad_free_breaks: 2,
  /** ad revenue events to Analytics (turn off if AdMob's own ones double them) */
  ad_revenue_events: true,
  /** Save me: treats it costs */
  save_me_treats: 200,
  /** treats for one "watch a video" */
  video_treats: 10,
  /** videos a day on the Treats card */
  videos_per_day: 5,
  /** treat coupons on the Treats card (only ever turns them off) */
  coupons_on: true,
  /** stops a seasonal event early (src/season.ts) */
  event_off: false,
  /** the 3D levels' button on the trail map (only ever turns it off) */
  three_d_on: true,
  /** a short note on the home screen ("" for none) */
  home_message: '',
};

export type RemoteValues = typeof DEFAULTS;
type Key = keyof RemoteValues;

function load(): RemoteMod | null {
  try {
    const m = require('@react-native-firebase/remote-config') as RemoteMod;
    m.getRemoteConfig(); // throws when the native side isn't in this build
    return m;
  } catch {
    return null;
  }
}

/** The page script that hands the values to the game. */
export function remoteScript(v: RemoteValues): string {
  return `window.__fdRemote=${JSON.stringify(v)};window.__fetchDashRemote&&window.__fetchDashRemote.set(window.__fdRemote);true;`;
}

class Remote {
  values: RemoteValues = { ...DEFAULTS };
  private listeners = new Set<(v: RemoteValues) => void>();
  private started = false;

  onChange(fn: (v: RemoteValues) => void): () => void {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  }

  /** The values from the last launch at once, then a fresh fetch when it's due. */
  async start(): Promise<void> {
    if (this.started) return;
    this.started = true;
    const m = load();
    if (!m) return;
    try {
      const rc = m.getRemoteConfig();
      rc.settings = { minimumFetchIntervalMillis: __DEV__ ? 0 : 12 * 3600_000, fetchTimeoutMillis: 10_000 };
      await m.ensureInitialized(rc);
      this.read(m, rc);
      await m.fetchAndActivate(rc);
      this.read(m, rc);
    } catch {
      // no network or no Firebase: the values stay as they are
    }
  }

  private read(m: RemoteMod, rc: ReturnType<RemoteMod['getRemoteConfig']>): void {
    const all = m.getAll(rc);
    const next: RemoteValues = { ...DEFAULTS };
    (Object.keys(DEFAULTS) as Key[]).forEach((k) => {
      const v = all[k];
      if (!v || v.getSource() !== 'remote') return;
      const d = DEFAULTS[k];
      if (typeof d === 'number') {
        const n = v.asNumber();
        if (Number.isFinite(n)) (next as Record<Key, unknown>)[k] = n;
      } else if (typeof d === 'boolean') (next as Record<Key, unknown>)[k] = v.asBoolean();
      else (next as Record<Key, unknown>)[k] = v.asString();
    });
    this.values = next;
    this.listeners.forEach((fn) => fn(next));
  }

  /** The game asks for the values once it has loaded (src/remote.ts). */
  handle(data: string, reply: (js: string) => void): void {
    if (data !== '{"fd":"remote","type":"hello"}') return;
    reply(remoteScript(this.values));
  }
}

export const remote = new Remote();
