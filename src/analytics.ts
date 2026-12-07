// Game statistics and crash reports (Dec 2026).
//
// The game only says what happened; the phone app (mobile/analytics.ts) passes
// it to Firebase Analytics, and JavaScript errors to Firebase Crashlytics. On
// the web, and in an app built without the Firebase files, nothing is sent.
//
// What is counted (privacy policy, "Game statistics"): levels started,
// finished and failed, bonus rounds, videos watched, store and coupon taps,
// shop clicks and portraits made. Never a name, pet name, photo or email.
// Players under 13 aren't counted at all (the app turns collection off), and
// nothing is used for ads.

interface AnalyticsWindow {
  ReactNativeWebView?: { postMessage(msg: string): void };
}

const w = window as unknown as AnalyticsWindow;

type Param = string | number | boolean;

function send(msg: Record<string, unknown>): void {
  const bridge = w.ReactNativeWebView;
  if (!bridge) return;
  try {
    bridge.postMessage(JSON.stringify({ fd: 'analytics', ...msg }));
  } catch {
    // the game never stops for statistics
  }
}

function ageBand(): string | undefined {
  try {
    return localStorage.getItem('fetch-dash-age') ?? undefined;
  } catch {
    return undefined;
  }
}

/** Counts one thing that happened. Names are lower_snake_case, at most 40 characters. */
export function track(name: string, params: Record<string, Param | undefined> = {}): void {
  const clean: Record<string, Param> = {};
  for (const [k, v] of Object.entries(params)) if (v !== undefined) clean[k] = typeof v === 'string' ? v.slice(0, 100) : v;
  send({ type: 'event', name: name.slice(0, 40), params: clean, age: ageBand() });
}

/** Tells the app the player's age band (so under-13s aren't counted). */
export function analyticsAge(): void {
  send({ type: 'age', age: ageBand() });
}

let errorsSent = 0;

function reportError(message: string, stack?: string): void {
  // a broken frame can throw every frame: a handful per session is plenty
  if (++errorsSent > 5) return;
  send({ type: 'error', message: message.slice(0, 500), stack: (stack ?? '').slice(0, 4000) });
}

/** Sends the game's uncaught errors to Crashlytics, and counts shop clicks. Called once at start-up. */
export function startAnalytics(): void {
  window.addEventListener('error', (e) => reportError(String(e.message || 'error'), e.error instanceof Error ? e.error.stack : undefined));
  window.addEventListener('unhandledrejection', (e) => {
    const r = e.reason as unknown;
    reportError(r instanceof Error ? r.message : String(r), r instanceof Error ? r.stack : undefined);
  });
  // Every Design Your Pet link in the game carries utm_campaign=<where> (cards.ts shopUrl)
  document.addEventListener(
    'click',
    (e) => {
      const a = (e.target as Element | null)?.closest?.('a[href*="utm_source=fetch-dash"]') as HTMLAnchorElement | null;
      if (!a) return;
      const where = /utm_campaign=([^&]+)/.exec(a.href)?.[1];
      track('shop_click', { where });
    },
    true,
  );
  analyticsAge();
}
