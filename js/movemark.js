// js/movemark.js — reduce-motion setting + the "tap here" target of the first-run demo.
//
// The AI's move reticle and threat outlines were removed in Dec 2026. The soft gold light
// on the last played cell is drawn by the board itself (renderer.js, .cell.last-move).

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

export function clearMoveMarks() { if (layer) layer.textContent = ""; }

// box = [centreX, centreY, cellSize] in viewport px
function place(el, [cx, cy, size], scale = 1) {
  const s = Math.max(18, size * scale);
  el.style.left = `${cx - s / 2}px`;
  el.style.top = `${cy - s / 2}px`;
  el.style.width = el.style.height = `${s}px`;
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
