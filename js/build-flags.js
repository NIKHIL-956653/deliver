// js/build-flags.js — which build is running. Classic script, loaded before game.js.
// This copy is the WEBSITE (GitHub Pages) build: the same game as the Play app, without ads.
// The Android app replaces this file per flavor
// (android/app/src/<play|friends>/assets/public/js/build-flags.js):
//   play   : the Google Play release, with AdMob ads
//   friends: the tester app: same rules, no ads, plus a Settings switch that opens every level
window.NEON_BUILD = {
  target: "web",
  hideTestLevels: true,  // leave out the five "Test" saga levels
  tester: false,
  ads: false,            // real AdMob ads: Play build only
  billing: false,        // Google Play purchases: Play build only
};
