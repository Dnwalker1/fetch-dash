// Adds build-profile-specific settings on top of app.json.
//
// Test APKs ("preview" profile, from the "Android test build" workflow) are one
// file that has to hold the native code for every kind of phone it might be
// installed on. By default that is 4 kinds of processor, which is most of the
// APK's size. Test phones are all 64-bit ARM (every phone sold since about
// 2019), and the workflow's launch check runs on a 64-bit Intel emulator, so
// test APKs carry just those two, packed compressed.
//
// Google Play builds (.aab) keep all four: Play sends each phone only its own,
// so the extra kinds cost players nothing and older 32-bit phones still work.
const PREVIEW_ANDROID = {
  buildArchs: ['arm64-v8a', 'x86_64'],
  // Store native libraries compressed inside the APK (smaller download; they
  // are unpacked once at install).
  useLegacyPackaging: true,
};

// Firebase (game statistics and crash reports, analytics.ts) is built in only
// when its two config files are there: on EAS as the file environment
// variables GOOGLE_SERVICES_JSON (Android) and GOOGLE_SERVICE_INFO_PLIST
// (iPhone), or as local files beside this one (never committed). Without both,
// the build is exactly as before (react-native.config.js leaves the native
// code out) and analytics.ts does nothing.
const firebaseFiles = require('./firebaseFiles');

function withFirebase(config, files) {
  const plugins = config.plugins.map((p) =>
    // Firebase's iOS SDK (react-native-firebase 26) needs static frameworks
    Array.isArray(p) && p[0] === 'expo-build-properties' ? [p[0], { ...p[1], ios: { ...p[1].ios, useFrameworks: 'static' } }] : p,
  );
  return {
    ...config,
    android: { ...config.android, googleServicesFile: files.android },
    ios: { ...config.ios, googleServicesFile: files.ios },
    plugins: [
      ...plugins,
      // Firebase from CocoaPods, not Swift packages: with static frameworks the
      // Swift packages put a copy of Firebase in every Firebase pod and pod
      // install stops ("SPM + static linkage is not supported").
      ['@react-native-firebase/app', { ios: { disableSPM: true } }],
      '@react-native-firebase/crashlytics',
      ['@react-native-firebase/analytics', { ios: { withoutAdIdSupport: true } }],
      './plugins/withFirebaseConfigure',
    ],
  };
}

module.exports = ({ config }) => {
  const files = firebaseFiles();
  if (files) config = withFirebase(config, files);
  if (process.env.EAS_BUILD_PROFILE !== 'preview') return config;
  const plugins = config.plugins.map((p) =>
    Array.isArray(p) && p[0] === 'expo-build-properties'
      ? [p[0], { ...p[1], android: { ...p[1].android, ...PREVIEW_ANDROID } }]
      : p,
  );
  return { ...config, plugins };
};
