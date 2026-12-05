// js/movemark.js — "where did the AI just play?" markers.
//
// One fixed overlay above whichever board is live (GPU canvas or Classic DOM),
// so both renderers get the same marker with no renderer code.
//
//   aiMove   — a bold outline in the AI's colour around the cell it just played
//              (white line outside it), kept until the next move.
//   threats  — after the AI's move settles, the AI's cells that are now one orb
//              from bursting next to one of your cells get a dashed square with a
//              "!" for ~1.8 s: "these are about to chain".
//
// Reduce motion (Settings → Game, or the phone's own setting): markers are
// drawn still, with no pulse or scale.

const KEY = "neon_reduce_motion";

export function reduceMotion() {
  const v = localStorage.getItem(KEY);
  if (v === "1") return true;
  if (v === "0") return false;
  return !!window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
}
export function setReduceMotion(on) {
  localStorage.setItem(KEY, on ? "1" : "0");
  document.body.classList.toggle("reduce-motion", on);
}
export function applyReduceMotion() { document.body.classList.toggle("reduce-motion", reduceMotion()); }

let layer = null;
function getLayer() {
  if (layer && layer.isConnected) return layer;
  layer = document.createElement("div");
  layer.id = "moveMarks";
  layer.setAttribute("aria-hidden", "true");
  document.body.appendChild(layer);
  return layer;
}

export function clearThreatMarks() { layer?.querySelectorAll(".mm-threat").forEach(e => e.remove()); }
export function clearMoveMarks() { clearInterval(aiTimer); if (layer) layer.textContent = ""; }

// box = [centreX, centreY, cellSize] in viewport px
function place(el, [cx, cy, size], scale = 1) {
  const s = Math.max(18, size * scale);
  el.style.left = `${cx - s / 2}px`;
  el.style.top = `${cy - s / 2}px`;
  el.style.width = el.style.height = `${s}px`;
}

function addTimed(el, ms) {
  getLayer().appendChild(el);
  setTimeout(() => el.classList.add("mm-out"), ms - 400);
  setTimeout(() => el.remove(), ms);
}

// The AI's last move: a bold outline in the AI's own colour around the cell it
// played, with a thin white line outside so it also reads on a same-colour cell.
// It stays until the next move (clearAiMark) or the next AI move.
let aiTimer = 0;
export function clearAiMark() { clearInterval(aiTimer); layer?.querySelectorAll(".mm-outline").forEach(e => e.remove()); }
// getBox: () => [cx, cy, size]. Asked again while the outline is up, because the
// board can shift a little after the move (move log line, trophy banner, resize).
export function markAiMove(getBox, color) {
  const box = getBox();
  if (!box) return;
  clearAiMark();
  const el = document.createElement("div");
  el.className = "mm-outline";
  el.style.setProperty("--mm-col", color || "#ffd700");
  place(el, box, 1.06);
  getLayer().appendChild(el);
  aiTimer = setInterval(() => { const b = el.isConnected && getBox(); if (b) place(el, b, 1.06); else clearAiMark(); }, 200);
}

// sticky = "Show AI threats" setting: outlines stay until the player's next move.
export function markThreats(boxes, sticky = false) {
  for (const old of getLayer().querySelectorAll(".mm-threat")) old.remove();
  if (!boxes?.length) return;
  for (const box of boxes.slice(0, 12)) {          // a dense board stays readable
    const el = document.createElement("div");
    el.className = "mm-threat";
    el.innerHTML = "<span>!</span>";
    place(el, box, 0.92);
    if (sticky) { el.classList.add("mm-sticky"); getLayer().appendChild(el); }
    else addTimed(el, 1800);
  }
}

// Onboarding: "tap here" reticle that stays until the next clearMoveMarks().
export function markTarget(box) {
  if (!box) return;
  for (const old of getLayer().querySelectorAll(".mm-target")) old.remove();
  const el = document.createElement("div");
  el.className = "mm-reticle mm-target";
  el.innerHTML = '<i class="mm-ring"></i><b class="tl"></b><b class="tr"></b><b class="bl"></b><b class="br"></b>';
  place(el, box, 1.25);
  getLayer().appendChild(el);
}
