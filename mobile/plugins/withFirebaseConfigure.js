// Starts Firebase on iPhone (see app.config.js, analytics.ts).
//
// @react-native-firebase/app's own plugin adds FirebaseApp.configure() to
// AppDelegate.swift by looking for a line Expo 58's template no longer has, so
// it skips it with a warning ("Unable to determine correct Firebase insertion
// point"; still printed, harmless once this runs). Without that call Firebase
// never starts on iPhone. This puts it at the start of
// didFinishLaunchingWithOptions instead, once.
//
// Android needs nothing: Firebase starts itself there from google-services.json.

const { withAppDelegate } = require('expo/config-plugins');

const CALL = 'FirebaseApp.configure()';
const LAUNCH = /(didFinishLaunchingWithOptions launchOptions:[^{]*\{\n)/;

function addConfigure(src) {
  if (src.includes(CALL)) return src;
  if (!LAUNCH.test(src)) throw new Error('withFirebaseConfigure: no didFinishLaunchingWithOptions in AppDelegate.swift');
  let out = src.replace(LAUNCH, `$1    ${CALL}\n`);
  // react-native-firebase's plugin adds this import itself; this is a fallback
  if (!/^import FirebaseCore$/m.test(out)) out = out.replace(/^((?:internal |public )?import Expo)$/m, '$1\nimport FirebaseCore');
  return out;
}

module.exports = function withFirebaseConfigure(config) {
  return withAppDelegate(config, (c) => {
    if (c.modResults.language !== 'swift') throw new Error('withFirebaseConfigure: expected a Swift AppDelegate');
    c.modResults.contents = addConfigure(c.modResults.contents);
    return c;
  });
};

module.exports.addConfigure = addConfigure;
