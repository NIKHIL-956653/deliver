// js/cloudsave.js — optional sign-in with Google Play Games + cloud save of progress.
// Only inside the Play app (native plugin "PlayGames", android/.../PlayGamesPlugin.java).
// On the website, in the friends' test app, or before a Play Games project ID is set, it does nothing
// and its buttons stay hidden. The game is fully playable without signing in.
//
// How it works: the progress keys of localStorage are saved as one JSON "saved game" called "progress".
// On start (when signed in) the cloud copy is read. If another install wrote it (new phone, reinstall),
// it is MERGED with this phone's progress: best of both (levels, stars, XP, coins, trophies, skins).
import { bookCoins, deviceId } from "./storage.js";

const SNAP = "progress";
const MAIN = "neon_chain_reaction_v1";
const LEDGER = "neon_coin_ledger";   // who received / spent how many coins (storage.js)
const CHEST = "neon_chest";
// merged field by field
const MAX_NUM = ["sagaProgress", "gameCount", "neon_saga_legacy", CHEST];
const MAX_MAP = ["neon_stars", "neon_puzzle_stars", "neon_ach_counters", LEDGER];
const UNION = ["neon_owned_skins", "neon_iap_tokens"];
// taken whole from the side with more XP (this phone wins a tie)
const WHOLE = ["neon_daily", "neon_records", "neon_goals", "neon_ghosts", "neon_seasons", "neon_custom_boards",
  "neon_skin", "neon_blast_skin", "neon_coin_claim", "neon_tutorial_done"];
const KEYS = [MAIN, ...MAX_NUM, ...MAX_MAP, ...UNION, ...WHOLE];
const KEYSET = new Set(KEYS);
const BIG = ["neon_ghosts", "neon_custom_boards"];   // dropped first if the save ever gets too large
const LIMIT = 2500000;                                // Saved Games allow 3 MB

const plugin = () => window.Capacitor?.isNativePlatform?.() ? window.Capacitor.Plugins?.PlayGames : null;
const state = { available: false, signedIn: false, name: "", lastSaved: 0 };
let dirty = false, timer = null, busy = false, onChange = () => {};

const parse = (s, d) => { try { const v = JSON.parse(s); return v ?? d; } catch { return d; } };
const xpOf = raw => (parse(raw, {})?.settings?.xp) || 0;

/** Balance from two coin books, or null when one side has none (saves from before version 1.2). */
function ledgerCoins(a, b) {
  const l = parse(a, null), c = parse(b, null);
  if (!l || !c) return null;
  let n = 0;
  for (const e of Object.values(maxMap(l, c))) n += (e.i || 0) - (e.o || 0);
  return Math.max(0, n);
}

function collect() {
  bookCoins();
  const keys = {};
  for (const k of KEYS) { const v = localStorage.getItem(k); if (v !== null) keys[k] = v; }
  let out = JSON.stringify({ v: 1, dev: deviceId(), t: Date.now(), keys });
  for (const k of BIG) {
    if (out.length <= LIMIT) break;
    delete keys[k];
    out = JSON.stringify({ v: 1, dev: deviceId(), t: Date.now(), keys });
  }
  return out;
}

const maxNum = (a, b) => Math.max(Number(a) || 0, Number(b) || 0);
function maxMap(a, b) {            // objects of numbers (nested allowed): highest value of each
  const out = { ...a };
  for (const k of Object.keys(b || {})) {
    const x = out[k], y = b[k];
    if (typeof y === "number") out[k] = typeof x === "number" ? Math.max(x, y) : (x ?? y);
    else if (y && typeof y === "object" && !Array.isArray(y)) out[k] = maxMap(x && typeof x === "object" ? x : {}, y);
    else if (x === undefined) out[k] = y;
  }
  return out;
}
const union = (a, b) => [...new Set([...(Array.isArray(a) ? a : []), ...(Array.isArray(b) ? b : [])])];

// Pure: (this phone's keys, cloud keys) -> merged keys. Exported for tests.
export function mergeProgress(local, cloud) {
  const out = { ...local };
  // Saved by version 1.0 (levels opened one by one): keep every level that player had reached.
  if (!("neon_saga_legacy" in cloud) && cloud.sagaProgress) cloud = { ...cloud, neon_saga_legacy: cloud.sagaProgress };
  // Reward chests already opened (an XP mark). A save without the mark counts as "opened up to its XP".
  if (MAIN in cloud && !(CHEST in cloud)) cloud = { ...cloud, [CHEST]: String(xpOf(cloud[MAIN])) };
  const cloudWins = xpOf(cloud[MAIN]) > xpOf(local[MAIN]);
  for (const k of MAX_NUM) if (k in cloud) out[k] = String(maxNum(local[k], cloud[k]));
  for (const k of MAX_MAP) if (k in cloud) out[k] = JSON.stringify(maxMap(parse(local[k], {}), parse(cloud[k], {})));
  for (const k of UNION) if (k in cloud) out[k] = JSON.stringify(union(parse(local[k], []), parse(cloud[k], [])));
  for (const k of WHOLE) if (k in cloud && (!(k in local) || cloudWins)) out[k] = cloud[k];
  if (MAIN in cloud) {
    const l = parse(local[MAIN], null), c = parse(cloud[MAIN], {});
    if (!l) out[MAIN] = cloud[MAIN];
    else {
      const m = { ...c, ...l };
      m.settings = { ...(c.settings || {}), ...(l.settings || {}) };          // this phone's settings (theme etc.) stay
      m.settings.xp = maxNum(l.settings?.xp, c.settings?.xp);
      m.settings.coins = ledgerCoins(local[LEDGER], cloud[LEDGER]) ?? maxNum(l.settings?.coins, c.settings?.coins);
      m.stats = maxMap(l.stats || {}, c.stats || {});
      m.achievements = union(l.achievements, c.achievements);
      out[MAIN] = JSON.stringify(m);
    }
  }
  return out;
}

function toast(msg) {
  let el = document.getElementById("cloudToast");
  if (!el) { el = document.createElement("div"); el.id = "cloudToast"; el.className = "cloud-toast"; document.body.appendChild(el); }
  el.textContent = msg;
  el.classList.add("show");
  clearTimeout(toast.t);
  toast.t = setTimeout(() => el.classList.remove("show"), 3200);
}

// true while no match is on screen (menu, loading screen): safe to restart the page
const inMenu = () => !document.getElementById("gameView")?.classList.contains("active");

async function upload() {
  const p = plugin();
  if (!p || !state.signedIn || busy) return false;
  busy = true; dirty = false;
  try {
    await p.save({ name: SNAP, data: collect(), description: "Level " + (parseInt(localStorage.getItem("sagaProgress") || "0", 10) + 1) + " · " + xpOf(localStorage.getItem(MAIN)) + " XP" });
    state.lastSaved = Date.now();
    return true;
  } catch (e) { dirty = true; console.warn("[cloud] save failed", e); return false; }
  finally { busy = false; onChange(state); }
}

function schedule() {
  dirty = true;
  if (!state.signedIn) return;
  clearTimeout(timer);
  timer = setTimeout(upload, 8000);
}

// Read the cloud copy and bring both sides to the same, merged progress.
async function sync() {
  const p = plugin();
  if (!p || !state.signedIn) return;
  let cloud = null;
  try { const r = await p.load({ name: SNAP }); cloud = r?.data ? parse(r.data, null) : null; }
  catch (e) { console.warn("[cloud] load failed", e); return; }
  if (cloud?.keys && cloud.dev !== deviceId()) {
    bookCoins();
    const local = {};
    for (const k of KEYS) { const v = localStorage.getItem(k); if (v !== null) local[k] = v; }
    const merged = mergeProgress(local, cloud.keys);
    let changed = false;
    for (const k of Object.keys(merged)) if (merged[k] !== local[k]) { rawSet.call(localStorage, k, merged[k]); changed = true; }
    await upload();
    if (changed) {
      // The screens already on show were drawn from the old numbers: start again from the menu.
      if (inMenu()) { sessionStorage.setItem("neon_cloud_restored", "1"); location.reload(); }
      else toast("☁ Cloud progress added. It shows after this match.");
    }
    return;
  }
  await upload();   // first save, or this phone wrote the cloud copy last: just refresh it
}

async function refresh() {
  const p = plugin();
  if (!p) return state;
  try { Object.assign(state, await p.status()); } catch { state.available = false; }
  onChange(state);
  return state;
}

export async function cloudSignIn() {
  const p = plugin();
  if (!p) return state;
  try { Object.assign(state, await p.signIn()); } catch { /* cancelled */ }
  onChange(state);
  if (state.signedIn) { toast("☁ Signed in. Your progress is now saved."); await sync(); }
  else toast("Sign-in was cancelled. You can keep playing without it.");
  return state;
}

export async function cloudSaveNow() {
  if (await upload()) toast("☁ Progress saved.");
  else toast("Could not save right now. Check your internet.");
}

export const cloudState = () => state;

const rawSet = Storage.prototype.setItem;

// render(state) is called whenever the sign-in state changes.
export async function initCloudSave(render) {
  onChange = render || onChange;
  if (!plugin()) { onChange(state); return state; }
  await refresh();
  if (!state.available) return state;
  if (sessionStorage.getItem("neon_cloud_restored")) { sessionStorage.removeItem("neon_cloud_restored"); toast("☁ Cloud progress restored."); }
  // any change to a progress key -> save a little later
  Storage.prototype.setItem = function (k, v) {
    rawSet.call(this, k, v);
    if (this === localStorage && KEYSET.has(k)) schedule();
  };
  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "hidden") { if (dirty) { clearTimeout(timer); upload(); } }
    else if (!state.signedIn) refresh().then(s => { if (s.signedIn) sync(); });   // signed in from the Play Games prompt
  });
  if (state.signedIn) sync();
  return state;
}
