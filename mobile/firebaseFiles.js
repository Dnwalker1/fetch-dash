// Where this build's Firebase config files are, or undefined when it has none
// (see app.config.js). On EAS they come from the file environment variables
// GOOGLE_SERVICES_JSON (Android) and GOOGLE_SERVICE_INFO_PLIST (iPhone);
// locally from files beside this one (never committed).
const fs = require('fs');
const path = require('path');

module.exports = function firebaseFiles() {
  const local = (f) => (fs.existsSync(path.join(__dirname, f)) ? `./${f}` : undefined);
  const android = process.env.GOOGLE_SERVICES_JSON || local('google-services.json');
  const ios = process.env.GOOGLE_SERVICE_INFO_PLIST || local('GoogleService-Info.plist');
  return android && ios ? { android, ios } : undefined;
};
