// Store ratings and reminders (13 Dec 2026, review action 4).
//
// The game decides when (src/nudges.ts); the app only does what the phone
// does:
// - { fd:'review' }: Apple's or Google's own "Enjoying Fetch Dash?" rating
//   card. The store decides whether it really shows (Apple: at most 3 times
//   a year), and the game never knows what the player chose.
// - { fd:'reminders', type:'ask' }: the phone's notification permission
//   question, answered back to the game (window.__fetchDashNudges.asked).
// - { fd:'reminders', type:'plan', items:[{ at, title, body }] }: replaces
//   every reminder waiting on the phone with these. Local notifications only,
//   made on the phone; there is no push server and nothing leaves the phone.
//   The game plans again each time it opens, so a reminder only shows if the
//   player hasn't come back.
// - { fd:'reminders', type:'off' }: cancels them all.

import { Platform } from 'react-native';
import * as Notifications from 'expo-notifications';
import * as StoreReview from 'expo-store-review';

type Reply = (js: string) => void;

interface Item {
  at: string;
  title: string;
  body: string;
}

type Msg =
  | { fd: 'review' }
  | { fd: 'reminders'; type: 'ask' }
  | { fd: 'reminders'; type: 'off' }
  | { fd: 'reminders'; type: 'plan'; items?: Item[] };

const CHANNEL = 'reminders';
const MAX = 3;
const clip = (s: unknown, n: number) => String(s ?? '').slice(0, n);

class Nudges {
  private ready: Promise<void> | undefined;

  private setup(): Promise<void> {
    this.ready ??= (async () => {
      // A reminder that comes while the game is open isn't shown
      Notifications.setNotificationHandler({
        handleNotification: async () => ({ shouldShowBanner: false, shouldShowList: false, shouldPlaySound: false, shouldSetBadge: false }),
      });
      if (Platform.OS === 'android') {
        await Notifications.setNotificationChannelAsync(CHANNEL, { name: 'Reminders', importance: Notifications.AndroidImportance.DEFAULT });
      }
    })().catch(() => undefined);
    return this.ready;
  }

  private async allowed(): Promise<boolean> {
    const p = await Notifications.getPermissionsAsync();
    return p.granted || p.ios?.status === Notifications.IosAuthorizationStatus.PROVISIONAL;
  }

  private async ask(reply: Reply): Promise<void> {
    let ok = false;
    try {
      await this.setup();
      ok = (await this.allowed()) || (await Notifications.requestPermissionsAsync()).granted;
    } catch {
      ok = false;
    }
    reply(`window.__fetchDashNudges && window.__fetchDashNudges.asked(${ok ? 'true' : 'false'}); true;`);
  }

  private async plan(items: Item[]): Promise<void> {
    try {
      await this.setup();
      await Notifications.cancelAllScheduledNotificationsAsync();
      if (!(await this.allowed())) return;
      const now = Date.now();
      for (const it of items.slice(0, MAX)) {
        const date = new Date(it.at);
        if (!(date.getTime() > now + 60_000)) continue;
        await Notifications.scheduleNotificationAsync({
          content: { title: clip(it.title, 60), body: clip(it.body, 160) },
          trigger: { type: Notifications.SchedulableTriggerInputTypes.DATE, date, channelId: CHANNEL },
        });
      }
    } catch {
      // reminders are never worth a crash
    }
  }

  private async review(): Promise<void> {
    try {
      if (await StoreReview.hasAction()) await StoreReview.requestReview();
    } catch {
      // nothing to do
    }
  }

  handle(raw: string, reply: Reply): void {
    if (!raw.includes('"fd":"re')) return;
    let m: Msg;
    try {
      m = JSON.parse(raw);
    } catch {
      return;
    }
    if (m.fd === 'review') void this.review();
    else if (m.fd === 'reminders') {
      if (m.type === 'ask') void this.ask(reply);
      else if (m.type === 'off') void this.plan([]);
      else if (m.type === 'plan') void this.plan(Array.isArray(m.items) ? m.items : []);
    }
  }
}

export const nudges = new Nudges();
