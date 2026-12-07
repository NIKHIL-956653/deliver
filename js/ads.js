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
// Rewarded ads (further down): only when the player taps a "watch ad" button.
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
    load(); loadRewarded();
  } catch { /* ads must never break the game */ }
}

// ── Rewarded ads (the player chooses to watch one for hints or coins) ────────
// NEON_BUILD.rewardedUnit comes from ADMOB_REWARDED_ID; empty = Google's test unit.
const TEST_REWARDED = "ca-app-pub-3940256099942544/5224354917";       // Google's demo unit
const rewardedId = BUILD.rewardedUnit || TEST_REWARDED;
export const REWARD_CAPS = { hints: 10, coins: 5 };                   // rewarded ads per day, per kind
let rwReady = false, rwLoading = false;

async function loadRewarded() {
  if (!plugin || !canRequest || rwReady || rwLoading) return;
  rwLoading = true;
  try { await plugin.prepareRewardVideoAd({ adId: rewardedId, immersiveMode: true }); rwReady = true; }
  catch { rwReady = false; setTimeout(loadRewarded, 60000); }
  rwLoading = false;
}

const today = () => { const d = new Date(); return `${d.getFullYear()}-${d.getMonth() + 1}-${d.getDate()}`; };
function rwState() {
  let s; try { s = JSON.parse(localStorage.getItem("neon_rewarded")) || {}; } catch { s = {}; }
  if (s.day !== today()) s = { day: today(), hints: 0, coins: 0 };
  return s;
}
/** How many more rewarded ads of this kind ("hints" | "coins") the player may watch today. */
export function rewardsLeft(kind) { return Math.max(0, REWARD_CAPS[kind] - (rwState()[kind] || 0)); }

/**
 * Show a rewarded ad. Resolves "rewarded" (watched to the end: give the reward),
 * "closed" (left early: no reward) or "unavailable" (no ad loaded / offline).
 */
export async function showRewarded(kind) {
  if (!plugin || !canRequest) return "unavailable";
  if (!rwReady) { loadRewarded(); return "unavailable"; }
  rwReady = false;
  let result = "closed";
  try {
    const item = await plugin.showRewardVideoAd();
    if (item) {
      result = "rewarded";
      const s = rwState(); s[kind] = (s[kind] || 0) + 1; localStorage.setItem("neon_rewarded", JSON.stringify(s));
    }
  } catch (e) {
    result = /CANCEL/i.test(String(e?.code || e?.message || "")) ? "closed" : "unavailable";
  }
  lastShown = Date.now();                    // no interstitial right after a rewarded ad
  loadRewarded();
  return result;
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
