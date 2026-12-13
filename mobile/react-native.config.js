// Without the Firebase config files (firebaseFiles.js), react-native-firebase's
// native code is left out of the build entirely, so a build without them is
// exactly as before (on iPhone its pods would also need static frameworks,
// which app.config.js only turns on with the files). analytics.ts then does
// nothing.
const firebaseFiles = require('./firebaseFiles');

const off = { platforms: { android: null, ios: null } };

module.exports = {
  dependencies: firebaseFiles()
    ? {}
    : {
        '@react-native-firebase/app': off,
        '@react-native-firebase/analytics': off,
        '@react-native-firebase/crashlytics': off,
        '@react-native-firebase/remote-config': off,
      },
};
