// Android PLAY build (Google Play release). Overrides the website's js/build-flags.js.
window.NEON_BUILD = { target: "play", lockLevels: true, noAds: true, tester: false, hideTestLevels: true,
  // ads: real AdMob interstitials (js/ads.js). adUnit is filled in by the GitHub Actions build from
  // ADMOB_INTERSTITIAL_ID; empty = Google's test ad unit.
  ads: true, adUnit: "" };
