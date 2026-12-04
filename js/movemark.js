// js/movemark.js — "where did the AI just play?" markers.
//
// One fixed overlay above whichever board is live (GPU canvas or Classic DOM),
// so both renderers get the same marker with no renderer code.
//
//   aiMove   — a target reticle on the cell the AI just played: a ring plus four
//              corner brackets, drawn white over a dark outline. It reads by SHAPE,
//              not by colour, so it works for colour-blind players and on every
//              theme. Pulses for ~2.6 s, then fades (the board's own gold last-move
//              border stays as the permanent marker).
//   threats  — after the AI's move settles, the AI's cells that are now one orb
//              from bursting next to one of your cells get a dashed square with a
//              "!" for ~1.8 s: "these are about to chain".
//
// Reduce motion (Settings → Game, or the phone's own setting): the reticle is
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
export function clearMoveMarks() { if (layer) layer.textContent = ""; }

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

export function markAiMove(box) {
  if (!box) return;
  for (const old of getLayer().querySelectorAll(".mm-reticle")) old.remove();
  const el = document.createElement("div");
  el.className = "mm-reticle";
  el.innerHTML = '<i class="mm-ring"></i><b class="tl"></b><b class="tr"></b><b class="bl"></b><b class="br"></b>';
  place(el, box, 1.18);
  addTimed(el, 2600);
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
