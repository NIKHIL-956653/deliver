// js/unlocks.js — what the player owns: themes, orb skins, blast skins, saga levels.
//
// Everything except the three free basics (Neon theme, Classic orb, Classic blast) is locked.
// A locked look can be:
//   • tried FREE for one game, once per item (a "sample"), then it locks again;
//   • after that, used for one more game per rewarded ad (Play app, daily cap in ads.js);
//   • bought with coins, which keeps it for good.
// Saga levels can be bought with coins too (the star rules live in saga.js).
//
// Owned things share one list, so cloud save (cloudsave.js) carries them all:
//   "theme-magma", "skin-marble" (orb skins, as before), "blast-void", "level-12" (level.id)

const OWNED_KEY = "neon_owned_skins";
const SAMPLE_KEY = "neon_samples";

export const PRICES = { theme: 300, blast: 200, level: 100, boss: 150 };   // orb skin prices: orbskins.js

const key = (kind, id) => (kind === "blast" ? "blast-" : kind === "level" ? "level-" : "") + id;
const isFree = (kind, id) => kind !== "level" && (!id || id === "default");

function readList(k) { try { const v = JSON.parse(localStorage.getItem(k)); return Array.isArray(v) ? v : []; } catch { return []; } }

export function owns(kind, id) { return isFree(kind, id) || readList(OWNED_KEY).includes(key(kind, id)); }
export function grant(kind, id) {
  const o = readList(OWNED_KEY), k = key(kind, id);
  if (!o.includes(k)) { o.push(k); localStorage.setItem(OWNED_KEY, JSON.stringify(o)); }
  const s = samples();                                   // bought while trying it: no longer a sample
  if (s.active[kind]?.id === id) { delete s.active[kind]; putSamples(s); }
}

// ── one-game samples ─────────────────────────────────────────────────────────
// { used: ["theme-magma", …], active: { theme: { id, prev, played }, orb: …, blast: … } }
// `played` turns true with the first human move made while a sample is on. The next
// time a game starts (or the menu opens) after that, settleSamples() ends it.
function samples() {
  let s; try { s = JSON.parse(localStorage.getItem(SAMPLE_KEY)); } catch { s = null; }
  s = s && typeof s === "object" ? s : {};
  return { used: Array.isArray(s.used) ? s.used : [], active: s.active || {} };
}
function putSamples(s) { localStorage.setItem(SAMPLE_KEY, JSON.stringify(s)); }

export function sampling(kind, id) { return samples().active[kind]?.id === id; }
export function sampleAvailable(kind, id) { return !owns(kind, id) && !samples().used.includes(key(kind, id)); }
export function canUse(kind, id) { return owns(kind, id) || sampling(kind, id); }

/** Start a one-game trial of this item. prev = what to go back to afterwards.
 *  viaAd = the player watched an ad for it, so the free try does not have to be left. */
export function startSample(kind, id, prev, viaAd = false) {
  if (owns(kind, id) || (!viaAd && !sampleAvailable(kind, id))) return false;
  const s = samples();
  if (!s.used.includes(key(kind, id))) s.used.push(key(kind, id));
  s.active[kind] = { id, prev: s.active[kind]?.prev || (owns(kind, prev) ? prev : "default") };
  putSamples(s);
  return true;
}
/** A human move was made: the sample's game has really begun. */
export function markSamplePlayed() {
  const s = samples(), fresh = Object.values(s.active).filter(v => !v.played);
  if (fresh.length) { for (const v of fresh) v.played = true; putSamples(s); }
}
/** The game is over: lock the sampled items that were played with. Returns [{ kind, id, prev }]. */
export function settleSamples() {
  const s = samples();
  const ended = Object.entries(s.active).filter(([, v]) => v.played).map(([kind, v]) => ({ kind, id: v.id, prev: v.prev }));
  if (!ended.length) return [];
  for (const { kind } of ended) delete s.active[kind];
  putSamples(s);
  return ended;
}
