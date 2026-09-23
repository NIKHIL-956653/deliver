// js/ai.worker.js
// Runs the minimax AI (and the 💡 hint search) on a separate CPU thread so the UI never freezes.
import { makeAIMove, getProfessionalHint } from './ai.js';

self.onmessage = function ({ data }) {
  let move = null, hint = null, error = null;
  try {
    const { kind, board, current, difficulty, rows, cols, playerCount, skill = 1 } = data;
    if (kind === "hint") hint = getProfessionalHint(board, current, rows, cols, playerCount);
    else move = makeAIMove(board, current, difficulty, rows, cols, playerCount, skill);
  } catch (e) {
    // A bug in the search must not kill this thread: report it, the game makes a
    // quick rescue move, and the next turn uses this same thread again.
    error = String((e && e.message) || e);
  }
  self.postMessage({ kind: data && data.kind, move, hint, id: data && data.id, error });
};
