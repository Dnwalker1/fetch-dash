// Google Play Games (Android) and Game Center (iPhone) in the phone app
// (1 Dec 2026): achievements and leaderboards.
//
// The game keeps its own achievements and scores (src/awards.ts) and sends
// the numbers here. This passes on whatever changed to Play Games / Game
// Center through the fetch-games module (modules/fetch-games). Only numbers
// go: never the pet's name, photo or portrait.
//
// Players who told the age screen they're under 13 are not connected. Builds
// without Play Console's IDs file (mobile/games/games-ids.xml) leave Play
// Games off; the game says "Coming soon" and keeps everything on the phone.

import { Platform } from 'react-native';
import FetchGames from './modules/fetch-games';

type Reply = (js: string) => void;

interface Status {
  service?: 'play' | 'gamecenter';
  available: boolean;
  signedIn: boolean;
  off?: 'age' | 'setup';
}

interface AwardMsg {
  key: string;
  value: number;
  steps: number;
}

interface GamesMessage {
  fd?: string;
  type?: string;
  age?: unknown;
  what?: unknown;
  awards?: AwardMsg[];
  scores?: { key: string; score: number }[];
}

function call(status: Status): string {
  return `window.__fetchDashGames && window.__fetchDashGames.status(${JSON.stringify(status)}); true;`;
}

const service = Platform.OS === 'ios' ? 'gamecenter' : Platform.OS === 'android' ? 'play' : undefined;

class Games {
  private status: Status = { service, available: false, signedIn: false };
  /** What Play Games / Game Center last got, so only changes are sent. */
  private sent = new Map<string, number>();
  private starting = false;

  /** A message from the game's WebView. Anything not for us is ignored. */
  handle(data: string, reply: Reply): void {
    let msg: GamesMessage;
    try {
      msg = JSON.parse(data);
    } catch {
      return;
    }
    if (!msg || msg.fd !== 'games') return;
    if (msg.type === 'hello') void this.start(msg.age, reply);
    else if (msg.type === 'signin') void this.signIn(reply);
    else if (msg.type === 'show' && (msg.what === 'achievements' || msg.what === 'leaderboards')) void FetchGames?.show(msg.what);
    else if (msg.type === 'sync') this.sync(msg);
  }

  private set(s: Partial<Status>, reply: Reply) {
    this.status = { ...this.status, ...s };
    reply(call(this.status));
  }

  private async start(age: unknown, reply: Reply) {
    if (age === 'under13') return this.set({ available: false, signedIn: false, off: 'age' }, reply);
    if (!FetchGames || !FetchGames.isConfigured()) return this.set({ available: false, signedIn: false, off: 'setup' }, reply);
    // (the game says hello each time its page loads; one sign-in check at a time)
    if (this.starting) return;
    this.starting = true;
    try {
      const signedIn = await FetchGames.start();
      // a fresh page has nothing yet: send it all again
      this.sent.clear();
      this.set({ available: true, signedIn, off: undefined }, reply);
    } catch {
      this.set({ available: true, signedIn: false, off: undefined }, reply);
    } finally {
      this.starting = false;
    }
  }

  private async signIn(reply: Reply) {
    if (!FetchGames || !this.status.available) return;
    try {
      const signedIn = await FetchGames.signIn();
      this.sent.clear();
      this.set({ signedIn }, reply);
    } catch {
      // stays signed out; the button is still there
    }
  }

  private sync(msg: GamesMessage) {
    if (!FetchGames || !this.status.signedIn) return;
    for (const a of msg.awards ?? []) {
      if (typeof a?.key !== 'string' || !(a.value > 0)) continue;
      const id = `a:${a.key}`;
      const value = Math.floor(Math.min(a.value, a.steps));
      if ((this.sent.get(id) ?? 0) >= value) continue;
      if (FetchGames.report(a.key, value, Math.max(1, Math.floor(a.steps)))) this.sent.set(id, value);
    }
    for (const s of msg.scores ?? []) {
      if (typeof s?.key !== 'string' || !(s.score > 0)) continue;
      const id = `s:${s.key}`;
      const score = Math.floor(s.score);
      if (this.sent.get(id) === score) continue;
      if (FetchGames.submitScore(s.key, score)) this.sent.set(id, score);
    }
  }
}

export const games = new Games();
