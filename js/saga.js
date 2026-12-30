// js/saga.js — which saga levels are open.
//
// Levels come in chapters of 10. Levels 1-10 are open from the start. Each level gives up
// to 3 stars; 20 of a chapter's 30 stars open the next chapter. One level can also be
// bought with coins. The same rules apply in Solo, 1v1 and 3-player saga games.
// Always open as well: any level that already has stars, and (Play app) every level the
// player had reached under the old one-by-one rule, so an update never takes levels away.

import { SAGA_LEVELS } from "./levels.js";
import { getAllLevelStars } from "./storage.js";
import { owns } from "./unlocks.js";

export const CHAPTER = 10;
export const STARS_TO_OPEN = 20;
const BUILD = window.NEON_BUILD || {};
const LEGACY = "neon_saga_legacy";
const OLD_TEST_LEVELS = 5;

export const sagaProgress = () => parseInt(localStorage.getItem("sagaProgress") || "0", 10) || 0;
export const chapterOf = i => Math.floor(i / CHAPTER);
export const chapterCount = () => Math.ceil(SAGA_LEVELS.length / CHAPTER);
export const chapterRange = c => [c * CHAPTER + 1, Math.min((c + 1) * CHAPTER, SAGA_LEVELS.length)];

// One-time move from version 1.0 saves.
(function migrate() {
  if (localStorage.getItem(LEGACY) !== null) return;
  if (BUILD.target === "play") { localStorage.setItem(LEGACY, String(sagaProgress())); return; }
  // Website / tester app: every level used to be open, so "progress" says nothing about what was
  // earned (stars do). They also listed 5 test levels first, so saved level numbers move down by 5.
  localStorage.setItem(LEGACY, "0");
  if (sagaProgress()) localStorage.setItem("sagaProgress", String(Math.max(0, sagaProgress() - OLD_TEST_LEVELS)));
  try {
    const m = JSON.parse(localStorage.getItem("neon_match_v1") || "null");
    if (m?.mode === "saga") {
      m.sagaCurrentLevel -= OLD_TEST_LEVELS;
      if (m.sagaCurrentLevel >= 0) localStorage.setItem("neon_match_v1", JSON.stringify(m));
      else localStorage.removeItem("neon_match_v1");
    }
  } catch { localStorage.removeItem("neon_match_v1"); }
})();

/** Tester app only: Settings switch that opens every level. */
export const testAllOpen = () => !!BUILD.tester && localStorage.getItem("neon_test_open") === "1";

export function chapterStars(c, stars = getAllLevelStars()) {
  let n = 0;
  for (const l of SAGA_LEVELS.slice(c * CHAPTER, (c + 1) * CHAPTER)) n += stars[l.id] || 0;
  return n;
}
export function chapterOpen(c, stars = getAllLevelStars()) {
  return c <= 0 || testAllOpen() || chapterStars(c - 1, stars) >= STARS_TO_OPEN;
}
export function levelOpen(i, stars = getAllLevelStars()) {
  const l = SAGA_LEVELS[i];
  if (!l) return false;
  const legacy = parseInt(localStorage.getItem(LEGACY) || "0", 10) || 0;
  return chapterOpen(chapterOf(i), stars) || (stars[l.id] || 0) > 0 || (legacy > 0 && i <= legacy) || owns("level", l.id);
}
/** The level to suggest next: the first open, unfinished one from the player's progress on, else any. -1 = none. */
export function nextLevel(stars = getAllLevelStars()) {
  const todo = i => levelOpen(i, stars) && !(stars[SAGA_LEVELS[i].id] > 0);
  const from = Math.min(sagaProgress(), SAGA_LEVELS.length);
  for (let i = from; i < SAGA_LEVELS.length; i++) if (todo(i)) return i;
  for (let i = 0; i < from; i++) if (todo(i)) return i;
  return -1;
}

/** Wide boards leave most of a tall phone empty: turn them on their side (same level, same moves). */
export function fitLevelToScreen(level) {
  if (level.cols <= level.rows || window.innerHeight <= window.innerWidth) return level;
  const t = { ...level, cols: level.rows, rows: level.cols,
    blockedCells: level.blockedCells.map(([x, y]) => [y, x]),
    presetOrbs: level.presetOrbs.map(o => ({ ...o, x: o.y, y: o.x })) };
  if (level.boss?.core) t.boss = { ...level.boss, core: [level.boss.core[1], level.boss.core[0]] };
  return t;
}
