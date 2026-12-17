import Phaser from 'phaser';
import { BonusScene } from './scenes/BonusScene';
import { GameScene } from './scenes/GameScene';
import { MiniScene } from './scenes/MiniScene';
import { SkyScene } from './scenes/SkyScene';
import { TowerScene } from './scenes/TowerScene';
import { GAME_HEIGHT, GAME_WIDTH, RENDER_SCALE, SAFE_SIDE_PX } from './config';
import { startGames } from './awards';
import { loadProgress } from './levels';
import { startAnalytics } from './analytics';
import { loadMyPets } from './mypet/frames';
import { backButton } from './back';
import { gateLinks } from './ui/grownUp';
import { wireMerch } from './ui/merch';
import { startEvents } from './season';
import { wireRaces } from './ui/cards';
import { applyAccess } from './access';

// The cards keep clear of the phone's camera hole too (cards.css)
document.documentElement.style.setProperty('--fd-safe-x', `${SAFE_SIDE_PX}px`);

// The player's painted pets (My Pet) are read from the phone's storage first, so their pictures are ready to load
let started = false;
const start = () => {
  if (started) return;
  started = true;
  const game = new Phaser.Game({
  type: Phaser.AUTO,
  parent: 'game',
  // Drawn at RENDER_SCALE times the world size; GameScene zooms its camera to match
  width: GAME_WIDTH * RENDER_SCALE,
  height: GAME_HEIGHT * RENDER_SCALE,
  backgroundColor: '#bfe6ff',
  scale: {
    mode: Phaser.Scale.FIT,
    autoCenter: Phaser.Scale.CENTER_BOTH,
  },
  render: { antialias: true, powerPreference: 'high-performance' },
  // A picture that hasn't come in this long (ms) is given up on, and the game
  // draws that thing in code instead (or leaves it out), rather than waiting
  // on a blank screen.
  loader: { timeout: 10000 },
  physics: {
    default: 'arcade',
    // Step physics with each frame's real time (not a fixed 60 Hz), so on
    // 90/120 Hz screens obstacles and jumps move every frame, in step with
    // the scrolling scenery, instead of every other frame.
    arcade: { gravity: { x: 0, y: 2000 }, fixedStep: false, debug: false },
  },
  // The first scene listed starts. ?bonus=1 opens the Backyard Toss bonus round straight away (for testing),
  // and ?bonus=frisbee (rain, firefly, snowdig, flirt, spacefetch) one of the others. ?tower opens the Boss Tower.
  scene: new URLSearchParams(location.search).has('bonus')
    ? [BonusScene, GameScene, MiniScene, SkyScene, TowerScene]
    : new URLSearchParams(location.search).has('tower')
      ? [TowerScene, GameScene, BonusScene, MiniScene, SkyScene]
      : [GameScene, BonusScene, MiniScene, SkyScene, TowerScene],
});
  // Android's Back button asks the game first (back.ts)
  backButton(game);
  wireMerch();
  gateLinks();
  // Handy for debugging and automated checks during development only.
  if (import.meta.env.DEV) {
    (window as unknown as { __game: Phaser.Game }).__game = game;
  }
};
setTimeout(start, 1500); // never hold the game up on slow storage
loadMyPets().finally(start);

// Bigger text and Less motion from Settings (access.ts)
applyAccess();

// A seasonal event, from the phone app's download or the web (season.ts)
startEvents();
// friend races: a race link the phone app hands over (race.ts)
wireRaces();

// Achievements and leaderboards: say hello to the phone app's Play Games / Game Center (awards.ts)
startGames(loadProgress());

// Game statistics and crash reports in the phone app (analytics.ts)
startAnalytics();

