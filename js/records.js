// js/records.js — Chain Score, grades and personal records (all on-device).
//
// Chain Score is worked out when you WIN (vs AI, a saga level or the daily):
//   400 for the win
// + 80 per wave of your biggest chain that match (max 800)
// + up to 600 for speed (fewer of your own moves = more)
// + 200 vs Hard AI   · + 100 per saga star      (highest possible: 2300)
// Grades: C <1000 · B 1000 · A 1350 · S 1700 · S+ 2000.
//
// Records kept: best score, biggest chain, fewest moves to win (per board size).
// Beating one pays a small coin reward (game.js adds the coins).

const KEY = "neon_records";
const load = () => { try { return JSON.parse(localStorage.getItem(KEY)) || {}; } catch { return {}; } };
const save = r => localStorage.setItem(KEY, JSON.stringify(r));

export const GRADES = [["S+", 2000], ["S", 1700], ["A", 1350], ["B", 1000], ["C", 0]];
export function gradeFor(score) { return GRADES.find(([, min]) => score >= min)[0]; }

export function chainScore({ bestChain = 0, moves = 0, hardAI = false, stars = 0 }) {
  const chain = Math.min(800, bestChain * 80);
  const speed = Math.max(0, Math.min(600, 600 - Math.max(0, moves - 6) * 12));
  return 400 + chain + speed + (hardAI ? 200 : 0) + stars * 100;
}

export function getRecords() { return load(); }

/** Save a finished win; returns which records it beat and the coins earned. */
export function submitWin({ score, bestChain, moves, grid }) {
  const r = load();
  const beat = [];
  let coins = 0;
  if (score > (r.bestScore || 0)) { if (r.bestScore) { beat.push("score"); coins += 15; } r.bestScore = score; r.bestGrade = gradeFor(score); }
  if (bestChain > (r.bestChain || 0)) { if (r.bestChain && bestChain >= 5) { beat.push("chain"); coins += 10; } r.bestChain = bestChain; }
  r.fewest = r.fewest || {};
  if (grid && moves > 0 && (!r.fewest[grid] || moves < r.fewest[grid])) { if (r.fewest[grid]) { beat.push("moves"); coins += 10; } r.fewest[grid] = moves; }
  r.wins = (r.wins || 0) + 1;
  save(r);
  return { beat, coins };
}

export function scoreLineHTML(score, beat = []) {
  const g = gradeFor(score);
  const label = { score: "best score", chain: "biggest chain", moves: "fewest moves" };
  const rec = beat.length ? `<div class="cs-rec">🏅 New record: ${beat.map(b => label[b]).join(", ")}</div>` : "";
  return `<div class="cs-line"><span class="cs-grade g-${g.replace("+", "p")}">${g}</span><span class="cs-num">${score}</span><span class="cs-lab">Chain Score</span></div>${rec}`;
}

/** Survival: rounds cleared in one run. */
export function submitSurvival(rounds) {
  const r = load();
  const isNew = rounds > (r.survivalBest || 0);
  if (isNew) { r.survivalBest = rounds; save(r); }
  return { best: r.survivalBest || 0, isNew };
}
