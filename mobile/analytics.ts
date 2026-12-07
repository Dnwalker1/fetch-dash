// Game statistics (Firebase Analytics) and crash reports (Firebase Crashlytics).
//
// Only in builds made with the Firebase files (app.config.js adds the native
// parts when GOOGLE_SERVICES_JSON / GOOGLE_SERVICE_INFO_PLIST are set on EAS).
// Without them every call here quietly does nothing.
//
// Rules (privacy policy, "Game statistics"):
// - Collection starts off (firebase.json) and is switched on once the game
//   says the player's age band: never for under-13s.
// - Nothing is used for ads: ad personalization and ad user data consent are
//   off, and the advertising ID isn't collected (firebase.json, and the iOS
//   build has no ad ID support for Analytics).
// - No names, pet names, photos or emails; the game only sends counts.
// - Crash reports are on for everyone: what broke, the phone model and the
//   app version, nothing about the player.

type AgeBand = 'under13' | '13-17' | '18+';
const isAgeBand = (v: unknown): v is AgeBand => v === 'under13' || v === '13-17' || v === '18+';

type GameMessage =
  | { fd: 'analytics'; type: 'event'; name: string; params?: Record<string, string | number | boolean>; age?: string }
  | { fd: 'analytics'; type: 'age'; age?: string }
  | { fd: 'analytics'; type: 'error'; message: string; stack?: string };

type AnalyticsMod = typeof import('@react-native-firebase/analytics');
type CrashMod = typeof import('@react-native-firebase/crashlytics');

/** The Firebase modules, or null when this build has no Firebase. */
function load(): { a: AnalyticsMod; c: CrashMod } | null {
  try {
    const a = require('@react-native-firebase/analytics') as AnalyticsMod;
    const c = require('@react-native-firebase/crashlytics') as CrashMod;
    // throws when the native side isn't in this build
    a.getAnalytics();
    c.getCrashlytics();
    return { a, c };
  } catch {
    return null;
  }
}

class Stats {
  private fb: ReturnType<typeof load> | undefined;
  private age: AgeBand | undefined;
  private on = false;

  private get firebase() {
    if (this.fb === undefined) this.fb = load();
    return this.fb;
  }

  /** At launch: crash reports on, statistics off until the age band is known. */
  async start(): Promise<void> {
    const fb = this.firebase;
    if (!fb) return;
    try {
      await fb.c.setCrashlyticsCollectionEnabled(fb.c.getCrashlytics(), true);
      const an = fb.a.getAnalytics();
      await fb.a.setConsent(an, { analytics_storage: true, ad_storage: false, ad_user_data: false, ad_personalization: false });
    } catch {
      // statistics are never worth a crash
    }
  }

  private async setAge(v: unknown): Promise<void> {
    if (!isAgeBand(v) || v === this.age) return;
    this.age = v;
    const fb = this.firebase;
    if (!fb) return;
    const want = v !== 'under13';
    try {
      await fb.a.setAnalyticsCollectionEnabled(fb.a.getAnalytics(), want);
      this.on = want;
    } catch {
      this.on = false;
    }
  }

  /** Counts something the app itself saw (an ad shown, a purchase). */
  event(name: string, params: Record<string, string | number | boolean> = {}): void {
    const fb = this.firebase;
    if (!fb || !this.on) return;
    try {
      void Promise.resolve(fb.a.logEvent(fb.a.getAnalytics(), name, params)).catch(() => undefined);
    } catch {
      // never worth a crash
    }
  }

  /** A message from the game's WebView (src/analytics.ts). Anything not for us is ignored. */
  handle(data: string): void {
    let msg: GameMessage;
    try {
      msg = JSON.parse(data);
    } catch {
      return;
    }
    if (!msg || msg.fd !== 'analytics') return;
    if (msg.type === 'age') {
      void this.setAge(msg.age);
    } else if (msg.type === 'event') {
      const { name, params } = msg;
      void this.setAge(msg.age).then(() => this.event(name, params ?? {}));
    } else if (msg.type === 'error') {
      const fb = this.firebase;
      if (!fb) return;
      const err = new Error(msg.message);
      if (msg.stack) err.stack = msg.stack;
      try {
        fb.c.recordError(fb.c.getCrashlytics(), err, 'GameError');
      } catch {
        // nothing more to do
      }
    }
  }
}

export const stats = new Stats();
