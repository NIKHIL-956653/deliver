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

import { noAds } from "./billing.js";

const TEST_INTERSTITIAL = "ca-app-pub-3940256099942544/1033173712";   // Google's demo unit
const BUILD = window.NEON_BUILD || {};
const MIN_GAMES = 3, EVERY_BREAKS = 3, MIN_GAP_MS = 3 * 60 * 1000;
const K_GAMES = "neon_ad_games";

const cap = window.Capacitor;
const plugin = (cap?.isNativePlatform?.() && BUILD.ads) ? cap.Plugins?.AdMob : null;
const adId = BUILD.adUnit || TEST_INTERSTITIAL;

let ready = false, loading = false, canRequest = false, privacyRequired = false;
let lastShown = 0, breaks = 0, pending = null, loadT = 0;

export const adsEnabled = () => !!plugin;
export const adsPrivacyOptionsRequired = () => privacyRequired;
export function showAdPrivacyOptions() { return plugin?.showPrivacyOptionsForm?.().catch(() => {}); }

function finish() { const cb = pending; pending = null; if (cb) cb(); }

// Why the last ad did not load. Shown in logcat, so "no ad" can be told apart from "no internet" / "app not approved".
function note(where, e) { console.warn("[ads]", where, e?.code ?? "", e?.message || String(e)); }

async function load() {
  if (!started || ready || loading || noAds()) return;   // "No ads" bought: never load one
  loading = true;
  try { await plugin.prepareInterstitial({ adId, immersiveMode: true }); ready = true; }
  catch (e) { ready = false; note("interstitial", e); clearTimeout(loadT); loadT = setTimeout(load, 60000); }   // no fill / offline: try again in a minute
  loading = false;
}

// Consent + start-up. If the phone is offline when the app opens, Google's consent check fails; it used
// to stay failed until the app was restarted. Now it is tried again: after 15 s, 30 s, 1 min … (max 5 min),
// when the internet returns, when the app comes back to the front, and when a "watch ad" button is tapped.
const K_OK = "neon_ads_ok";                   // Google allowed ads the last time it answered
let consentDone = false, started = false, starting = null, tries = 0, retryT = 0, onReady = () => {};

async function startSdk() {
  if (!canRequest || started) return;
  await plugin.initialize();
  started = true;
  load(); loadRewarded();
}

function start() {
  if (!plugin || (consentDone && (started || !canRequest))) return Promise.resolve();
  if (starting) return starting;
  clearTimeout(retryT);
  starting = (async () => {
    try {
      if (!consentDone) {
        let info = await plugin.requestConsentInfo();
        if (info.isConsentFormAvailable && info.status === "REQUIRED") info = await plugin.showConsentForm();
        privacyRequired = info.privacyOptionsRequirementStatus === "REQUIRED";
        canRequest = info.canRequestAds !== false;
        consentDone = true; tries = 0;
        localStorage.setItem(K_OK, canRequest ? "1" : "0");
      }
      await startSdk();
      onReady();
    } catch (e) {                               // ads must never break the game
      note("start", e);
      // The answer from the last time still stands (Google keeps the player's choice on the phone).
      if (!consentDone && localStorage.getItem(K_OK) === "1") { canRequest = true; await startSdk().catch(x => note("sdk", x)); }
      retryT = setTimeout(start, Math.min(300000, 15000 * 2 ** tries++));
    }
  })().finally(() => { starting = null; });
  return starting;
}

/** cb runs each time the ads have (re)started, so buttons can refresh. */
export async function initAds(cb) {
  if (!plugin) return;
  onReady = cb || onReady;
  plugin.addListener("interstitialAdDismissed", () => { ready = false; finish(); load(); });
  plugin.addListener("interstitialAdFailedToShow", () => { ready = false; finish(); load(); });
  window.addEventListener("online", () => { start(); load(); loadRewarded(); });
  document.addEventListener("visibilitychange", () => { if (!document.hidden) { start(); load(); loadRewarded(); } });
  await start();
}

// ── Rewarded ads (the player chooses to watch one: hints, coins, or a look for one game) ────────
// NEON_BUILD.rewardedUnit comes from ADMOB_REWARDED_ID; empty = Google's test unit.
const TEST_REWARDED = "ca-app-pub-3940256099942544/5224354917";       // Google's demo unit
const rewardedId = BUILD.rewardedUnit || TEST_REWARDED;
// NEON_BUILD.lookUnit (ADMOB_REWARDED_LOOK_ID) = an optional unit of its own for theme / skin trials, so AdMob
// reports show them separately. Empty = the same unit.
export const REWARD_CAPS = { hints: 10, coins: 5, looks: 5 };         // rewarded ads per day, per kind
const unitOf = kind => (kind === "looks" && BUILD.lookUnit) || rewardedId;
const rw = {};                                                        // ad unit -> { ready, wait, retry }
function loadUnit(id) {
  const s = rw[id] ||= { ready: false, wait: null, retry: 0 };
  if (!started || s.ready) return Promise.resolve();
  return s.wait ||= plugin.prepareRewardVideoAd({ adId: id, immersiveMode: true })
    .then(() => { s.ready = true; })
    .catch(e => { note("rewarded", e); clearTimeout(s.retry); s.retry = setTimeout(() => loadUnit(id), 60000); })
    .finally(() => { s.wait = null; });
}
function loadRewarded() { return Promise.all([...new Set([unitOf("coins"), unitOf("looks")])].map(loadUnit)); }

const today = () => { const d = new Date(); return `${d.getFullYear()}-${d.getMonth() + 1}-${d.getDate()}`; };
function rwState() {
  let s; try { s = JSON.parse(localStorage.getItem("neon_rewarded")) || {}; } catch { s = {}; }
  if (s.day !== today()) s = { day: today(), hints: 0, coins: 0, looks: 0 };
  return s;
}
/** How many more rewarded ads of this kind ("hints" | "coins" | "looks") the player may watch today. */
export function rewardsLeft(kind) { return Math.max(0, REWARD_CAPS[kind] - (rwState()[kind] || 0)); }

/**
 * Show a rewarded ad. Resolves "rewarded" (watched to the end: give the reward),
 * "closed" (left early: no reward) or "unavailable" (no ad loaded / offline).
 */
export async function showRewarded(kind) {
  if (!plugin) return "unavailable";
  const adId = unitOf(kind);
  if (!rw[adId]?.ready) {                      // not loaded yet: try now, wait up to 8 s
    await Promise.race([start().then(() => loadUnit(adId)), new Promise(r => setTimeout(r, 8000))]);
    if (!rw[adId]?.ready) return "unavailable";
  }
  rw[adId].ready = false;
  let result = "closed";
  try {
    const item = await plugin.showRewardVideoAd({ adId });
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
  if (!plugin || noAds()) { next(); return; }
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
