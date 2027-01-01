// Android PLAY build (Google Play release). Overrides the website's js/build-flags.js.
window.NEON_BUILD = { target: "play", hideTestLevels: true, tester: false,
  // ads: real AdMob ads (js/ads.js). adUnit (interstitial) and rewardedUnit (hints / coins) are filled in by
  // the GitHub Actions build from ADMOB_INTERSTITIAL_ID / ADMOB_REWARDED_ID; empty = Google's test ad units.
  // lookUnit: optional separate rewarded unit for "watch an ad: use a theme for one game" (ADMOB_REWARDED_LOOK_ID);
  // empty = the same unit as hints / coins.
  // billing: No ads and coin packs through Google Play (js/billing.js).
  ads: true, adUnit: "", rewardedUnit: "", lookUnit: "", billing: true };
