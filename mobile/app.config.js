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

module.exports = ({ config }) => {
  if (process.env.EAS_BUILD_PROFILE !== 'preview') return config;
  const plugins = config.plugins.map((p) =>
    Array.isArray(p) && p[0] === 'expo-build-properties'
      ? [p[0], { ...p[1], android: { ...p[1].android, ...PREVIEW_ANDROID } }]
      : p,
  );
  return { ...config, plugins };
};
