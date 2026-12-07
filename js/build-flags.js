// js/build-flags.js — which build is running. Classic script, loaded before game.js.
// This copy is the WEBSITE (GitHub Pages) build. The Android app replaces this file
// per flavor (android/app/src/<play|friends>/assets/public/js/build-flags.js):
//   play   : the Google Play release — levels unlock in order, no ads/premium UI yet
//   friends: the friends' test app    — every level open, no ads/premium UI
window.NEON_BUILD = {
  target: "web",
  lockLevels: false,   // website keeps every level open (as before)
  noAds: false,        // website keeps the placeholder ad / premium screens
  tester: false,
  ads: false,          // real AdMob interstitials: Play build only
  hideTestLevels: false, // true only in the Play build: drops the five "Test" saga levels
};
