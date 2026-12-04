// js/ghost.js — ghost challenges on Saga levels (all on-device, no server).
//
// Your best win on a level (fewest of your own moves, then highest Chain Score) is
// kept as that level's ghost. Replay the level and the HUD races you against it.
// A ghost can be sent to a friend as a short code: "NCG1.<level>.<moves>.<score>".
// They paste it, play the same level and try to beat your number of moves.

const KEY = "neon_ghosts";
const load = () => { try { return JSON.parse(localStorage.getItem(KEY)) || {}; } catch { return {}; } };

export function getGhost(levelId) { return load()[levelId] || null; }

/** Keep the better run. Returns true when `run` became the new ghost. */
export function saveGhost(levelId, run) {
  const all = load(), old = all[levelId];
  const better = !old || run.moves < old.moves || (run.moves === old.moves && run.score > old.score);
  if (better) { all[levelId] = { moves: run.moves, score: run.score }; localStorage.setItem(KEY, JSON.stringify(all)); }
  return better;
}

export function encodeGhost(levelNum, moves, score) { return `NCG1.${levelNum}.${moves}.${score}`; }

export function decodeGhost(code, levelCount) {
  const m = /^NCG1\.(\d{1,3})\.(\d{1,3})\.(\d{1,4})$/.exec(String(code || "").trim());
  if (!m) return { ok: false, error: "That is not a ghost code." };
  const level = +m[1], moves = +m[2], score = +m[3];
  if (level < 1 || level > levelCount) return { ok: false, error: "That level does not exist in this version." };
  if (moves < 1) return { ok: false, error: "That is not a ghost code." };
  return { ok: true, level, moves, score };
}

/** Compare a finished run with the ghost it raced. diff > 0 = you were faster. */
export function versus(ghost, moves) { return ghost ? ghost.moves - moves : 0; }
