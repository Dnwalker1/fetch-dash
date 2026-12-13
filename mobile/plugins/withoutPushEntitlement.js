// Fetch Dash only uses LOCAL reminders (expo-notifications schedules them on
// the phone; no push server), so the iPhone app doesn't need Apple's push
// entitlement. expo-notifications adds "aps-environment" on its own, which
// would make the App ID need the Push Notifications capability (and its
// default "development" value is wrong for the App Store). This takes it out.
const { withEntitlementsPlist } = require('expo/config-plugins');

module.exports = function withoutPushEntitlement(config) {
  return withEntitlementsPlist(config, (c) => {
    delete c.modResults['aps-environment'];
    return c;
  });
};
