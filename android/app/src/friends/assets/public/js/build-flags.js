// Android TESTER build (for friends testing). Overrides js/build-flags.js. Same locks as the Play app;
// Settings > Game > TESTING has a switch that opens every level and a button that adds coins.
window.NEON_BUILD = { target: "tester", hideTestLevels: true, tester: true, ads: false };
