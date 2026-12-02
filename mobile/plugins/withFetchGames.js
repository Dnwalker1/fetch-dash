// Config plugin for Play Games (Android) and Game Center (iPhone), used by the
// fetch-games module (modules/fetch-games). See docs/play-games.md.
//
// Android: Play Console's "Get resources" gives an XML file of IDs (the
// game's app_id, plus one string per achievement and leaderboard). Saved as
// mobile/games/games-ids.xml, it is copied into the app as
// res/values/games-ids.xml and its app_id is named in the manifest, which is
// what Play Games needs to start. With no file, builds carry on without Play
// Games (the game keeps its achievements on the phone).
//
// iPhone: with { gameCenter: true } adds the Game Center entitlement. The
// App ID and its App Store provisioning profile must include Game Center
// first (EAS did not add it on 2 Dec 2026, so the build failed); until then
// leave it false and the game says "Coming soon".

const fs = require('fs');
const path = require('path');
const { AndroidConfig, withAndroidManifest, withDangerousMod, withEntitlementsPlist, withInfoPlist } = require('expo/config-plugins');

const IDS_FILE = path.join(__dirname, '..', 'games', 'games-ids.xml');

function playIds() {
  if (!fs.existsSync(IDS_FILE)) return null;
  const xml = fs.readFileSync(IDS_FILE, 'utf8');
  return /<string\s+name="app_id"[^>]*>\s*\d+\s*<\/string>/.test(xml) ? xml : null;
}

function withPlayGames(config) {
  const xml = playIds();
  if (!xml) return config;
  config = withDangerousMod(config, [
    'android',
    (c) => {
      const dir = path.join(c.modRequest.platformProjectRoot, 'app', 'src', 'main', 'res', 'values');
      fs.mkdirSync(dir, { recursive: true });
      fs.writeFileSync(path.join(dir, 'games-ids.xml'), xml);
      return c;
    },
  ]);
  return withAndroidManifest(config, (c) => {
    const app = AndroidConfig.Manifest.getMainApplicationOrThrow(c.modResults);
    AndroidConfig.Manifest.addMetaDataItemToMainApplication(app, 'com.google.android.gms.games.APP_ID', '@string/app_id');
    return c;
  });
}

function withGameCenter(config) {
  return withEntitlementsPlist(config, (c) => {
    c.modResults['com.apple.developer.game-center'] = true;
    return c;
  });
}

// FetchDashGameCenter in Info.plist tells the app whether Game Center is in
// this build. Turn it on (gameCenter: true in app.json) only once the App ID's
// provisioning profile includes Game Center, or the iPhone build fails.
function withGameCenterFlag(config, on) {
  return withInfoPlist(config, (c) => {
    c.modResults.FetchDashGameCenter = on;
    return c;
  });
}

module.exports = function withFetchGames(config, opts = {}) {
  config = withPlayGames(config);
  const gameCenter = opts.gameCenter === true;
  if (gameCenter) config = withGameCenter(config);
  return withGameCenterFlag(config, gameCenter);
};
