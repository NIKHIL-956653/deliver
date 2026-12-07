// js/ads.js — real interstitial ads (Google AdMob), Android Play build only.
//
// Runs only when BOTH are true: inside the Android app, and the build sets
// NEON_BUILD.ads (the `play` flavor). On the website and in the friends tester
// app every function here just calls back straight away.
//
// When an ad may show: only at a break between games (starting a match, picking
// a level, Next / Retry after a level). Never during a match or a chain.
// How often: not in the player's first 3 games, at most one ad every 3 breaks
// and never two ads within 3 minutes. If no ad is loaded, the game just continues.
//
// IDs: NEON_BUILD.adUnit is filled in by the GitHub Actions build from the
// ADMOB_INTERSTITIAL_ID setting. When it is empty, Google's public TEST ad unit
// is used, which always shows a "Test Ad" and earns nothing.
// Consent: Google's own consent form (UMP) is shown first where the law needs it.
// Uses @capacitor-community/admob.

const TEST_INTERSTITIAL = "ca-app-pub-3940256099942544/1033173712";   // Google's demo unit
const BUILD = window.NEON_BUILD || {};
const MIN_GAMES = 3, EVERY_BREAKS = 3, MIN_GAP_MS = 3 * 60 * 1000;
const K_GAMES = "neon_ad_games";

const cap = window.Capacitor;
const plugin = (cap?.isNativePlatform?.() && BUILD.ads) ? cap.Plugins?.AdMob : null;
const adId = BUILD.adUnit || TEST_INTERSTITIAL;

let ready = false, loading = false, canRequest = false, privacyRequired = false;
let lastShown = 0, breaks = 0, pending = null;

export const adsEnabled = () => !!plugin;
export const adsPrivacyOptionsRequired = () => privacyRequired;
export function showAdPrivacyOptions() { return plugin?.showPrivacyOptionsForm?.().catch(() => {}); }

function finish() { const cb = pending; pending = null; if (cb) cb(); }

async function load() {
  if (!plugin || !canRequest || ready || loading) return;
  loading = true;
  try { await plugin.prepareInterstitial({ adId, immersiveMode: true }); ready = true; }
  catch { ready = false; setTimeout(load, 60000); }            // no fill / offline: try again in a minute
  loading = false;
}

export async function initAds() {
  if (!plugin) return;
  try {
    plugin.addListener("interstitialAdDismissed", () => { ready = false; finish(); load(); });
    plugin.addListener("interstitialAdFailedToShow", () => { ready = false; finish(); load(); });
    let info = await plugin.requestConsentInfo();
    if (info.isConsentFormAvailable && info.status === "REQUIRED") info = await plugin.showConsentForm();
    privacyRequired = info.privacyOptionsRequirementStatus === "REQUIRED";
    canRequest = info.canRequestAds !== false;
    if (!canRequest) return;
    await plugin.initialize();
    load();
  } catch { /* ads must never break the game */ }
}

/** Call at a break between games. Runs next() right away, or after the ad closes. */
export function adBreak(next) {
  if (!plugin) { next(); return; }
  const games = (parseInt(localStorage.getItem(K_GAMES), 10) || 0) + 1;
  localStorage.setItem(K_GAMES, String(games));
  breaks++;
  const due = games > MIN_GAMES && breaks >= EVERY_BREAKS && Date.now() - lastShown >= MIN_GAP_MS;
  if (!due || !ready || pending) { if (!ready) load(); next(); return; }
  breaks = 0; lastShown = Date.now(); ready = false;
  pending = next;
  let shown = false;
  setTimeout(() => { if (pending === next && !shown) finish(); }, 4000);   // ad never opened: carry on
  plugin.showInterstitial().then(() => { shown = true; }).catch(() => { finish(); load(); });
}
