// Android PLAY build (Google Play release). Overrides the website's js/build-flags.js.
window.NEON_BUILD = { target: "play", hideTestLevels: true, tester: false,
  // ads: real AdMob ads (js/ads.js). adUnit (interstitial) and rewardedUnit (hints / coins) are filled in by
  // the GitHub Actions build from ADMOB_INTERSTITIAL_ID / ADMOB_REWARDED_ID; empty = Google's test ad units.
  ads: true, adUnit: "", rewardedUnit: "" };
