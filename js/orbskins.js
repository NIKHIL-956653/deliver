// js/orbskins.js — orb-skin artwork for the GPU renderer
//
// Every skin is drawn ONCE per board build on 2D canvases and handed to the
// renderer as textures — after that a skin costs exactly what the default orb
// costs: one tinted sprite per orb (plus one untinted detail sprite).
//
// The two-layer trick that makes tinting work:
//   base   — grayscale art. PIXI tint multiplies, so white takes the player's
//            colour fully, grays go darker, black stays black.
//   detail — fixed-colour art drawn ON TOP and never tinted: dice pips, the
//            billiard number, an eyeball's white, a skull's sockets.
//
// Two skin modes:
//   "orb"      — the skin restyles the orbs themselves; counts still show as
//                1 orb / 2 orbs / bomb, so nothing about reading the board changes.
//   "counter"  — one sprite whose FACE is the cell count (die pips, billiard
//                number, electron rings). A readability upgrade, not just a look:
//                you read the count even when orbs would overlap. Sai's pick.
//
// This module knows nothing about PIXI — it returns canvases. renderer.js turns
// them into textures so texture lifetime stays in one place.

export const ORB_SKIN_DEFS = [
  { id: "default",       label: "Classic",  preview: "🔵", coinPrice: 0,   mode: "orb"     },
  { id: "skin-fire",     label: "Fire",     preview: "🔴", coinPrice: 200, mode: "orb"     },
  { id: "skin-ice",      label: "Ice",      preview: "🩵", coinPrice: 400, mode: "orb"     },
  { id: "skin-electric", label: "Electric", preview: "💚", coinPrice: 600, mode: "orb"     },
  { id: "skin-coin",     label: "Coin",     preview: "🪙", coinPrice: 250, mode: "orb"     },
  { id: "skin-planet",   label: "Planet",   preview: "🪐", coinPrice: 300, mode: "orb"     },
  { id: "skin-dice",     label: "Dice",     preview: "🎲", coinPrice: 400, mode: "counter" },
  { id: "skin-billiard", label: "Billiard", preview: "🎱", coinPrice: 400, mode: "counter" },
  { id: "skin-eye",      label: "Eyeball",  preview: "👁️", coinPrice: 450, mode: "orb"     },
  { id: "skin-gem",      label: "Gem",      preview: "💎", coinPrice: 500, mode: "orb"     },
  { id: "skin-skull",    label: "Skull",    preview: "💀", coinPrice: 550, mode: "orb"     },
  { id: "skin-atom",     label: "Atom",     preview: "⚛️", coinPrice: 600, mode: "counter" },
  { id: "skin-love",     label: "Love",     preview: "💗", coinPrice: 350, mode: "orb"     },   // Valentine's pack
];

export function orbSkinMode(id) {
  return ORB_SKIN_DEFS.find(s => s.id === id)?.mode || "orb";
}

/* ── canvas helpers ───────────────────────────────────────────────────────── */

// roundRect shipped in Chromium 99; older Android webviews still turn up.
function rr(g, x, y, w, h, r) {
  g.beginPath();
  g.moveTo(x + r, y);
  g.arcTo(x + w, y, x + w, y + h, r);
  g.arcTo(x + w, y + h, x, y + h, r);
  g.arcTo(x, y + h, x, y, r);
  g.arcTo(x, y, x + w, y, r);
  g.closePath();
}

function cv(px) {
  const c = document.createElement("canvas");
  c.width = c.height = px;
  return [c, c.getContext("2d")];
}
// The default glossy ball, reused as the base of several skins.
function ball(g, px, coreX = 0.38, coreY = 0.32) {
  const grad = g.createRadialGradient(px * coreX, px * coreY, px * 0.05, px * 0.5, px * 0.5, px * 0.5);
  grad.addColorStop(0, "rgba(255,255,255,1)");
  grad.addColorStop(0.25, "rgba(255,255,255,0.86)");
  grad.addColorStop(0.7, "rgba(200,200,200,0.95)");
  grad.addColorStop(1, "rgba(90,90,90,1)");
  g.fillStyle = grad;
  g.beginPath(); g.arc(px / 2, px / 2, px / 2 - 1, 0, Math.PI * 2); g.fill();
}
function shine(g, px) {
  g.fillStyle = "rgba(255,255,255,0.85)";
  g.beginPath(); g.ellipse(px * 0.38, px * 0.3, px * 0.14, px * 0.09, -0.5, 0, Math.PI * 2); g.fill();
}

/* ── orb-mode skins: {base, detail} ───────────────────────────────────────── */

function skinFire(px) {
  const [b, bg] = cv(px);
  // hot core, dark rim — reads as an ember in any player colour
  const grad = bg.createRadialGradient(px * 0.5, px * 0.55, px * 0.04, px * 0.5, px * 0.5, px * 0.5);
  grad.addColorStop(0, "#ffffff"); grad.addColorStop(0.35, "#e8e8e8");
  grad.addColorStop(0.75, "#8a8a8a"); grad.addColorStop(1, "#3c3c3c");
  bg.fillStyle = grad;
  bg.beginPath(); bg.arc(px / 2, px / 2, px / 2 - 1, 0, Math.PI * 2); bg.fill();

  const [d, dg] = cv(px);
  dg.strokeStyle = "rgba(20,0,0,0.55)"; dg.lineWidth = px * 0.03; dg.lineCap = "round";
  for (let i = 0; i < 4; i++) {                       // magma cracks
    const a = (i / 4) * Math.PI * 2 + 0.5;
    dg.beginPath();
    dg.moveTo(px / 2 + Math.cos(a) * px * 0.16, px / 2 + Math.sin(a) * px * 0.16);
    dg.quadraticCurveTo(px / 2 + Math.cos(a + 0.5) * px * 0.3, px / 2 + Math.sin(a + 0.5) * px * 0.3,
                        px / 2 + Math.cos(a + 0.3) * px * 0.44, px / 2 + Math.sin(a + 0.3) * px * 0.44);
    dg.stroke();
  }
  const core = dg.createRadialGradient(px * 0.5, px * 0.52, 0, px * 0.5, px * 0.52, px * 0.26);
  core.addColorStop(0, "rgba(255,255,230,1)"); core.addColorStop(0.45, "rgba(255,240,180,0.7)"); core.addColorStop(1, "rgba(255,220,120,0)");
  dg.fillStyle = core;
  dg.beginPath(); dg.arc(px * 0.5, px * 0.52, px * 0.26, 0, Math.PI * 2); dg.fill();
  return { base: b, detail: d };
}

function skinIce(px) {
  const [b, bg] = cv(px);
  ball(bg, px);
  const [d, dg] = cv(px);
  dg.strokeStyle = "rgba(230,248,255,0.85)"; dg.lineWidth = px * 0.028; dg.lineCap = "round";
  // frost facets: three straight fracture lines + tick branches
  const lines = [[0.2, 0.65, 0.75, 0.25], [0.3, 0.25, 0.68, 0.72], [0.18, 0.42, 0.6, 0.5]];
  for (const [x1, y1, x2, y2] of lines) {
    dg.beginPath(); dg.moveTo(px * x1, px * y1); dg.lineTo(px * x2, px * y2); dg.stroke();
    const mx = px * (x1 + x2) / 2, my = px * (y1 + y2) / 2;
    dg.beginPath(); dg.moveTo(mx, my); dg.lineTo(mx + px * 0.09, my - px * 0.07); dg.stroke();
  }
  dg.fillStyle = "rgba(240,252,255,0.5)";
  dg.beginPath(); dg.ellipse(px * 0.36, px * 0.3, px * 0.13, px * 0.08, -0.5, 0, Math.PI * 2); dg.fill();
  return { base: b, detail: d };
}

function skinElectric(px) {
  const [b, bg] = cv(px);
  ball(bg, px);
  const [d, dg] = cv(px);
  dg.strokeStyle = "#ffffff"; dg.lineWidth = px * 0.05; dg.lineJoin = "round"; dg.lineCap = "round";
  dg.shadowColor = "#ffffff"; dg.shadowBlur = px * 0.08;
  dg.beginPath();                                     // bolt across the orb
  dg.moveTo(px * 0.34, px * 0.18);
  dg.lineTo(px * 0.52, px * 0.44); dg.lineTo(px * 0.42, px * 0.5);
  dg.lineTo(px * 0.66, px * 0.82);
  dg.stroke();
  dg.shadowBlur = 0;
  dg.fillStyle = "rgba(255,255,255,0.9)";
  for (const [x, y] of [[0.24, 0.62], [0.74, 0.3], [0.68, 0.6]]) {
    dg.beginPath(); dg.arc(px * x, px * y, px * 0.025, 0, Math.PI * 2); dg.fill();
  }
  return { base: b, detail: d };
}

function skinCoin(px) {
  const [b, bg] = cv(px);
  const grad = bg.createRadialGradient(px * 0.42, px * 0.36, px * 0.05, px * 0.5, px * 0.5, px * 0.52);
  grad.addColorStop(0, "#ffffff"); grad.addColorStop(0.55, "#d8d8d8");
  grad.addColorStop(0.8, "#9a9a9a"); grad.addColorStop(1, "#5a5a5a");
  bg.fillStyle = grad;
  bg.beginPath(); bg.arc(px / 2, px / 2, px / 2 - 1, 0, Math.PI * 2); bg.fill();
  bg.fillStyle = "#c4c4c4";                            // inner face plate
  bg.beginPath(); bg.arc(px / 2, px / 2, px * 0.36, 0, Math.PI * 2); bg.fill();

  const [d, dg] = cv(px);
  dg.strokeStyle = "rgba(60,40,0,0.35)"; dg.lineWidth = px * 0.02;
  for (let i = 0; i < 24; i++) {                       // milled edge
    const a = (i / 24) * Math.PI * 2;
    dg.beginPath();
    dg.moveTo(px / 2 + Math.cos(a) * px * 0.42, px / 2 + Math.sin(a) * px * 0.42);
    dg.lineTo(px / 2 + Math.cos(a) * px * 0.47, px / 2 + Math.sin(a) * px * 0.47);
    dg.stroke();
  }
  dg.fillStyle = "rgba(60,40,0,0.55)";
  dg.font = `bold ${Math.round(px * 0.4)}px system-ui, sans-serif`;
  dg.textAlign = "center"; dg.textBaseline = "middle";
  dg.fillText("⚡", px / 2, px * 0.54);
  return { base: b, detail: d };
}

function skinPlanet(px) {
  const [b, bg] = cv(px);
  const R = px * 0.34;
  const grad = bg.createRadialGradient(px * 0.42, px * 0.4, px * 0.03, px * 0.5, px * 0.5, R);
  grad.addColorStop(0, "#ffffff"); grad.addColorStop(0.6, "#c8c8c8"); grad.addColorStop(1, "#585858");
  bg.fillStyle = grad;
  bg.beginPath(); bg.arc(px / 2, px / 2, R, 0, Math.PI * 2); bg.fill();
  bg.strokeStyle = "#e0e0e0"; bg.lineWidth = px * 0.055;   // the ring, tintable
  bg.beginPath(); bg.ellipse(px / 2, px / 2, px * 0.47, px * 0.15, -0.35, 0, Math.PI * 2); bg.stroke();

  const [d, dg] = cv(px);
  dg.fillStyle = "rgba(0,0,0,0.18)";                   // craters
  for (const [x, y, r] of [[0.42, 0.36, 0.05], [0.58, 0.52, 0.04], [0.46, 0.58, 0.03]]) {
    dg.beginPath(); dg.arc(px * x, px * y, px * r, 0, Math.PI * 2); dg.fill();
  }
  dg.save();                                           // ring shadow crossing the globe
  dg.translate(px / 2, px / 2); dg.rotate(-0.35);
  dg.fillStyle = "rgba(0,0,0,0.22)";
  dg.fillRect(-px * 0.3, px * 0.02, px * 0.6, px * 0.045);
  dg.restore();
  return { base: b, detail: d };
}

function skinEye(px) {
  const [b, bg] = cv(px);
  ball(bg, px);                                        // tinted base = the iris colour
  const [d, dg] = cv(px);
  // white sclera with a transparent iris window punched out of it
  dg.fillStyle = "#f4f2ec";
  dg.beginPath(); dg.arc(px / 2, px / 2, px / 2 - 1, 0, Math.PI * 2); dg.fill();
  dg.globalCompositeOperation = "destination-out";
  dg.beginPath(); dg.arc(px / 2, px / 2, px * 0.26, 0, Math.PI * 2); dg.fill();
  dg.globalCompositeOperation = "source-over";
  dg.strokeStyle = "rgba(0,0,0,0.4)"; dg.lineWidth = px * 0.015;   // iris rim
  dg.beginPath(); dg.arc(px / 2, px / 2, px * 0.26, 0, Math.PI * 2); dg.stroke();
  dg.fillStyle = "#111111";                             // pupil
  dg.beginPath(); dg.arc(px / 2, px / 2, px * 0.11, 0, Math.PI * 2); dg.fill();
  dg.fillStyle = "rgba(255,255,255,0.9)";               // glint
  dg.beginPath(); dg.arc(px * 0.44, px * 0.42, px * 0.035, 0, Math.PI * 2); dg.fill();
  // faint veins in the corners
  dg.strokeStyle = "rgba(200,60,60,0.35)"; dg.lineWidth = px * 0.012;
  for (const [x1, y1, x2, y2] of [[0.1, 0.42, 0.24, 0.46], [0.9, 0.56, 0.76, 0.52]]) {
    dg.beginPath(); dg.moveTo(px * x1, px * y1);
    dg.quadraticCurveTo(px * (x1 + x2) / 2, px * (y1 - 0.05), px * x2, px * y2);
    dg.stroke();
  }
  return { base: b, detail: d };
}

function skinGem(px) {
  const [b, bg] = cv(px);
  const cx = px / 2, cy = px / 2, R = px * 0.46;
  const pts = [];
  for (let i = 0; i < 6; i++) {                        // hex cut
    const a = -Math.PI / 2 + (i / 6) * Math.PI * 2;
    pts.push([cx + Math.cos(a) * R, cy + Math.sin(a) * R]);
  }
  const grad = bg.createLinearGradient(0, 0, px, px);
  grad.addColorStop(0, "#ffffff"); grad.addColorStop(0.5, "#c0c0c0"); grad.addColorStop(1, "#606060");
  bg.fillStyle = grad;
  bg.beginPath(); pts.forEach(([x, y], i) => i ? bg.lineTo(x, y) : bg.moveTo(x, y));
  bg.closePath(); bg.fill();
  bg.strokeStyle = "#f0f0f0"; bg.lineWidth = px * 0.02;  // facet lines to the table
  for (const [x, y] of pts) { bg.beginPath(); bg.moveTo(cx, cy); bg.lineTo(x, y); bg.stroke(); }

  const [d, dg] = cv(px);
  dg.fillStyle = "rgba(255,255,255,0.8)";
  dg.beginPath();                                      // specular streak
  dg.moveTo(px * 0.3, px * 0.22); dg.lineTo(px * 0.42, px * 0.18);
  dg.lineTo(px * 0.34, px * 0.4); dg.closePath(); dg.fill();
  dg.fillStyle = "rgba(255,255,255,0.5)";
  dg.beginPath(); dg.arc(px * 0.62, px * 0.6, px * 0.03, 0, Math.PI * 2); dg.fill();
  return { base: b, detail: d };
}

function skinSkull(px) {
  const [b, bg] = cv(px);
  const cx = px / 2;
  const grad = bg.createRadialGradient(px * 0.44, px * 0.34, px * 0.04, cx, px * 0.44, px * 0.42);
  grad.addColorStop(0, "#ffffff"); grad.addColorStop(0.7, "#d0d0d0"); grad.addColorStop(1, "#787878");
  bg.fillStyle = grad;
  bg.beginPath(); bg.arc(cx, px * 0.42, px * 0.34, 0, Math.PI * 2); bg.fill();   // cranium
  bg.fillRect(cx - px * 0.2, px * 0.56, px * 0.4, px * 0.22);                     // jaw block
  const [d, dg] = cv(px);
  dg.fillStyle = "#141414";
  dg.beginPath(); dg.ellipse(px * 0.38, px * 0.44, px * 0.085, px * 0.1, 0, 0, Math.PI * 2); dg.fill();
  dg.beginPath(); dg.ellipse(px * 0.62, px * 0.44, px * 0.085, px * 0.1, 0, 0, Math.PI * 2); dg.fill();
  dg.beginPath();                                      // nose
  dg.moveTo(cx, px * 0.52); dg.lineTo(cx - px * 0.04, px * 0.6); dg.lineTo(cx + px * 0.04, px * 0.6);
  dg.closePath(); dg.fill();
  dg.strokeStyle = "#141414"; dg.lineWidth = px * 0.022;
  for (let i = -1; i <= 1; i++) {                      // teeth gaps
    dg.beginPath();
    dg.moveTo(cx + i * px * 0.09, px * 0.64); dg.lineTo(cx + i * px * 0.09, px * 0.76);
    dg.stroke();
  }
  return { base: b, detail: d };
}

function heartPath(g, cx, cy, r) {
  g.beginPath();
  g.moveTo(cx, cy + r);
  g.bezierCurveTo(cx - r * 1.6, cy - r * 0.3, cx - r * 0.6, cy - r * 1.5, cx, cy - r * 0.5);
  g.bezierCurveTo(cx + r * 0.6, cy - r * 1.5, cx + r * 1.6, cy - r * 0.3, cx, cy + r);
  g.closePath();
}
function skinLove(px) {
  const [b, bg] = cv(px);
  const grad = bg.createRadialGradient(px * 0.4, px * 0.38, px * 0.04, px * 0.5, px * 0.55, px * 0.5);
  grad.addColorStop(0, "#ffffff"); grad.addColorStop(0.5, "#e6e6e6"); grad.addColorStop(1, "#6e6e6e");
  bg.fillStyle = grad;
  heartPath(bg, px * 0.5, px * 0.5, px * 0.36);
  bg.fill();
  const [d, dg] = cv(px);
  dg.fillStyle = "rgba(255,255,255,0.85)";                       // glossy highlight
  dg.beginPath(); dg.ellipse(px * 0.36, px * 0.36, px * 0.1, px * 0.06, -0.6, 0, Math.PI * 2); dg.fill();
  dg.strokeStyle = "rgba(255,255,255,0.55)"; dg.lineWidth = px * 0.02;   // small inner heart
  heartPath(dg, px * 0.5, px * 0.52, px * 0.16);
  dg.stroke();
  return { base: b, detail: d };
}

/* ── counter-mode skins: faces[count 1..4] of {base, detail} ──────────────── */

function faceDice(px, n) {
  const [b, bg] = cv(px);
  const r = px * 0.18;
  const grad = bg.createLinearGradient(0, 0, px, px);
  grad.addColorStop(0, "#ffffff"); grad.addColorStop(1, "#a8a8a8");
  bg.fillStyle = grad;
  rr(bg, px * 0.08, px * 0.08, px * 0.84, px * 0.84, r); bg.fill();
  bg.strokeStyle = "#6a6a6a"; bg.lineWidth = px * 0.025;
  rr(bg, px * 0.08, px * 0.08, px * 0.84, px * 0.84, r); bg.stroke();

  const [d, dg] = cv(px);
  const P = { 1: [[0.5, 0.5]], 2: [[0.32, 0.32], [0.68, 0.68]],
              3: [[0.28, 0.28], [0.5, 0.5], [0.72, 0.72]],
              4: [[0.32, 0.32], [0.68, 0.32], [0.32, 0.68], [0.68, 0.68]] }[n];
  dg.fillStyle = "#101010";
  for (const [x, y] of P) {
    dg.beginPath(); dg.arc(px * x, px * y, px * 0.085, 0, Math.PI * 2); dg.fill();
    dg.fillStyle = "#101010";
  }
  return { base: b, detail: d };
}

function faceBilliard(px, n) {
  const [b, bg] = cv(px);
  ball(bg, px); shine(bg, px);
  const [d, dg] = cv(px);
  dg.fillStyle = "#f4f4f4";
  dg.beginPath(); dg.arc(px / 2, px * 0.54, px * 0.2, 0, Math.PI * 2); dg.fill();
  dg.fillStyle = "#101010";
  dg.font = `bold ${Math.round(px * 0.26)}px system-ui, sans-serif`;
  dg.textAlign = "center"; dg.textBaseline = "middle";
  dg.fillText(String(n), px / 2, px * 0.555);
  return { base: b, detail: d };
}

function faceAtom(px, n) {
  const [b, bg] = cv(px);
  const core = bg.createRadialGradient(px * 0.47, px * 0.47, 0, px * 0.5, px * 0.5, px * 0.16);
  core.addColorStop(0, "#ffffff"); core.addColorStop(1, "#909090");
  bg.fillStyle = core;
  bg.beginPath(); bg.arc(px / 2, px / 2, px * 0.15, 0, Math.PI * 2); bg.fill();

  const [d, dg] = cv(px);
  dg.strokeStyle = "rgba(255,255,255,0.85)"; dg.lineWidth = px * 0.022;
  dg.fillStyle = "#ffffff";
  for (let i = 0; i < n; i++) {                        // one orbit per orb in the cell
    const rot = (i / n) * Math.PI;
    dg.save(); dg.translate(px / 2, px / 2); dg.rotate(rot);
    dg.beginPath(); dg.ellipse(0, 0, px * 0.44, px * 0.17, 0, 0, Math.PI * 2); dg.stroke();
    const a = (i * 1.7) % (Math.PI * 2);               // electron on the orbit
    dg.beginPath(); dg.arc(Math.cos(a) * px * 0.44, Math.sin(a) * px * 0.17, px * 0.045, 0, Math.PI * 2); dg.fill();
    dg.restore();
  }
  return { base: b, detail: d };
}

/* ── entry point ──────────────────────────────────────────────────────────── */

/**
 * Build a skin's artwork at `px` pixels.
 * orb mode      → { mode: "orb", base, detail }
 * counter mode  → { mode: "counter", faces: [ {base, detail} ×4 ] }  (index = count-1)
 * default skin  → null (renderer keeps its built-in glossy orb)
 */
export function makeSkinArt(id, px) {
  px = Math.max(48, Math.round(px));
  switch (id) {
    case "skin-fire":     return { mode: "orb", ...skinFire(px) };
    case "skin-ice":      return { mode: "orb", ...skinIce(px) };
    case "skin-electric": return { mode: "orb", ...skinElectric(px) };
    case "skin-coin":     return { mode: "orb", ...skinCoin(px) };
    case "skin-planet":   return { mode: "orb", ...skinPlanet(px) };
    case "skin-eye":      return { mode: "orb", ...skinEye(px) };
    case "skin-gem":      return { mode: "orb", ...skinGem(px) };
    case "skin-skull":    return { mode: "orb", ...skinSkull(px) };
    case "skin-love":     return { mode: "orb", ...skinLove(px) };
    case "skin-dice":     return { mode: "counter", faces: [1, 2, 3, 4].map(n => faceDice(px, n)) };
    case "skin-billiard": return { mode: "counter", faces: [1, 2, 3, 4].map(n => faceBilliard(px, n)) };
    case "skin-atom":     return { mode: "counter", faces: [1, 2, 3, 4].map(n => faceAtom(px, n)) };
    default:              return null;
  }
}
