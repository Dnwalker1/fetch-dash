// Google Play Games (Android) and Game Center (iPhone) for Fetch Dash.
// Optional: builds made before this module existed (and Expo Go) don't have
// it, so everything here is a no-op there. See mobile/games.ts.
import { requireOptionalNativeModule } from 'expo';

export interface FetchGamesNative {
  service(): 'play' | 'gamecenter';
  isConfigured(): boolean;
  start(): Promise<boolean>;
  signIn(): Promise<boolean>;
  report(key: string, value: number, steps: number): boolean;
  submitScore(key: string, score: number): boolean;
  show(what: 'achievements' | 'leaderboards'): Promise<boolean>;
}

export default requireOptionalNativeModule<FetchGamesNative>('FetchGames');
