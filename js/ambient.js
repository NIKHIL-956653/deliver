// js/ambient.js — shared ambient-background engine for the newer themes
//
// matrix.js and magma.js each own a full-screen canvas and an animation loop.
// Copying that file a third, fourth and fifth time is how codebases die, so the
// themes added after them share this one engine with a particle "mode" each:
//
//   bubbles  — Deep Ocean:  bioluminescent bubbles drifting up + light rays
//   rain     — Storm:       streaking rain, wind-angled; lightning on demand
//   petals   — Sakura:      falling petals that sway and spin
//   stars    — Synthwave:   slow starfield above the horizon grid (CSS draws the grid)
//
// Same contract as the older modules: fixed canvas at z-index -1, start/stop,
// gfx-tier aware counts, and the loop parks itself when the tab is hidden.

const canvas = document.createElement("canvas");
const ctx = canvas.getContext("2d");
let raf = 0;
let mode = null;
let parts = [];
let flash = 0;               // lightning flash brightness 0..1
let boltPts = null;          // current lightning bolt polyline
let boltLife = 0;

function tierCount(base) {
  const t = window.__gfxTier || "med";
  return Math.round(base * (t === "low" ? 0.35 : t === "high" ? 1 : 0.6));
}

function mount() {
  if (canvas.parentElement) return;
  canvas.id = "ambientCanvas";
  Object.assign(canvas.style, {
    position: "fixed", top: "0", left: "0",
    width: "100vw", height: "100vh",
    zIndex: "-1", pointerEvents: "none",
  });
  document.body.appendChild(canvas);
  resize();
}
function resize() {
  const d = Math.min(window.devicePixelRatio || 1, window.__gfxTier === "high" ? 2 : 1.25);
  canvas.width = Math.round(innerWidth * d);
  canvas.height = Math.round(innerHeight * d);
  ctx.setTransform(d, 0, 0, d, 0, 0);
}
window.addEventListener("resize", () => { if (mode) resize(); });

/* ── spawners ─────────────────────────────────────────────────────────────── */

function makeBubble(fresh) {
  return {
    x: Math.random() * innerWidth,
    y: fresh ? innerHeight + 10 : Math.random() * innerHeight,
    r: 1 + Math.random() * 3.2,
    vy: 0.25 + Math.random() * 0.7,
    sway: Math.random() * Math.PI * 2,
    swaySp: 0.008 + Math.random() * 0.02,
    a: 0.15 + Math.random() * 0.4,
  };
}
function makeDrop(fresh) {
  const sp = 9 + Math.random() * 7;
  return {
    x: Math.random() * (innerWidth + 200) - 100,
    y: fresh ? -20 : Math.random() * innerHeight,
    len: 10 + Math.random() * 16,
    vx: 1.6, vy: sp,
    a: 0.12 + Math.random() * 0.25,
  };
}
function makePetal(fresh) {
  return {
    x: Math.random() * innerWidth,
    y: fresh ? -14 : Math.random() * innerHeight,
    r: 3 + Math.random() * 4,
    vy: 0.45 + Math.random() * 0.8,
    sway: Math.random() * Math.PI * 2,
    swaySp: 0.01 + Math.random() * 0.02,
    rot: Math.random() * Math.PI * 2,
    rotSp: (Math.random() - 0.5) * 0.04,
    a: 0.5 + Math.random() * 0.4,
  };
}
function makeStar() {
  return {
    x: Math.random() * innerWidth,
    y: Math.random() * innerHeight * 0.55,          // stay above the grid horizon
    r: 0.5 + Math.random() * 1.4,
    tw: Math.random() * Math.PI * 2,
    twSp: 0.01 + Math.random() * 0.03,
  };
}

const SPAWN = { bubbles: makeBubble, rain: makeDrop, petals: makePetal, stars: makeStar };
const COUNT = { bubbles: 70, rain: 130, petals: 46, stars: 110 };

/* ── per-mode draw ────────────────────────────────────────────────────────── */

function draw() {
  ctx.clearRect(0, 0, innerWidth, innerHeight);

  if (mode === "bubbles") {
    // faint light rays from the surface
    const g = ctx.createLinearGradient(0, 0, 0, innerHeight);
    g.addColorStop(0, "rgba(80,200,255,0.05)");
    g.addColorStop(0.5, "rgba(80,200,255,0.012)");
    g.addColorStop(1, "rgba(0,0,0,0)");
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, innerWidth, innerHeight);
    for (const p of parts) {
      p.sway += p.swaySp;
      p.y -= p.vy;
      p.x += Math.sin(p.sway) * 0.3;
      if (p.y < -12) Object.assign(p, makeBubble(true));
      ctx.globalAlpha = p.a;
      ctx.strokeStyle = "#7fe6ff";
      ctx.lineWidth = 1;
      ctx.beginPath(); ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2); ctx.stroke();
      ctx.globalAlpha = p.a * 0.5;
      ctx.fillStyle = "#bff4ff";
      ctx.beginPath(); ctx.arc(p.x - p.r * 0.3, p.y - p.r * 0.3, p.r * 0.3, 0, Math.PI * 2); ctx.fill();
    }
  }

  else if (mode === "rain") {
    ctx.strokeStyle = "#9fb8ff";
    ctx.lineWidth = 1;
    for (const p of parts) {
      p.x += p.vx; p.y += p.vy;
      if (p.y > innerHeight + 20) Object.assign(p, makeDrop(true));
      ctx.globalAlpha = p.a;
      ctx.beginPath();
      ctx.moveTo(p.x, p.y);
      ctx.lineTo(p.x - p.vx * (p.len / p.vy), p.y - p.len);
      ctx.stroke();
    }
    // lightning: bolt + sky flash, both decaying fast
    if (boltLife > 0) {
      boltLife -= 0.08;
      ctx.globalAlpha = Math.max(0, boltLife);
      ctx.strokeStyle = "#ffffff";
      ctx.lineWidth = 2.2;
      ctx.shadowColor = "#aac8ff"; ctx.shadowBlur = 16;
      ctx.beginPath();
      boltPts.forEach(([x, y], i) => i ? ctx.lineTo(x, y) : ctx.moveTo(x, y));
      ctx.stroke();
      ctx.shadowBlur = 0;
    }
    if (flash > 0) {
      flash -= 0.06;
      ctx.globalAlpha = Math.max(0, flash) * 0.22;
      ctx.fillStyle = "#cdd8ff";
      ctx.fillRect(0, 0, innerWidth, innerHeight);
    }
  }

  else if (mode === "petals") {
    for (const p of parts) {
      p.sway += p.swaySp; p.rot += p.rotSp;
      p.y += p.vy;
      p.x += Math.sin(p.sway) * 0.8;
      if (p.y > innerHeight + 14) Object.assign(p, makePetal(true));
      ctx.globalAlpha = p.a;
      ctx.save();
      ctx.translate(p.x, p.y);
      ctx.rotate(p.rot);
      ctx.fillStyle = "#ffb7d0";
      ctx.beginPath();                                  // petal = squashed teardrop
      ctx.ellipse(0, 0, p.r, p.r * 0.62, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = "rgba(255,255,255,0.35)";
      ctx.beginPath();
      ctx.ellipse(-p.r * 0.25, -p.r * 0.15, p.r * 0.35, p.r * 0.2, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
  }

  else if (mode === "stars") {
    for (const p of parts) {
      p.tw += p.twSp;
      ctx.globalAlpha = 0.35 + 0.55 * Math.abs(Math.sin(p.tw));
      ctx.fillStyle = "#ffd9f2";
      ctx.beginPath(); ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2); ctx.fill();
    }
  }

  ctx.globalAlpha = 1;
  raf = requestAnimationFrame(draw);
}

/* ── public API ───────────────────────────────────────────────────────────── */

export function startAmbient(m) {
  stopAmbient();
  if (!SPAWN[m]) return;
  mount();                                                     // the canvas also carries the theme's sky gradient (CSS)
  if (window.__gfxTier === "low" && m !== "stars") return;    // low tier: sky only, no animation — keep the GPU for the game
  mode = m;
  resize();
  parts = Array.from({ length: tierCount(COUNT[m]) }, () => SPAWN[m](false));
  raf = requestAnimationFrame(draw);
}

export function stopAmbient() {
  cancelAnimationFrame(raf);
  raf = 0; mode = null; parts = [];
  flash = 0; boltLife = 0; boltPts = null;
  if (canvas.parentElement) ctx.clearRect(0, 0, innerWidth, innerHeight);
  canvas.remove();
}

/** Storm theme: fork a bolt across the sky + flash. Called on big chain waves. */
export function triggerLightning() {
  if (mode !== "rain") return;
  const x0 = innerWidth * (0.15 + Math.random() * 0.7);
  const pts = [[x0, -10]];
  let x = x0, y = -10;
  while (y < innerHeight * (0.45 + Math.random() * 0.3)) {
    x += (Math.random() - 0.5) * 60;
    y += 24 + Math.random() * 40;
    pts.push([x, y]);
  }
  boltPts = pts; boltLife = 1; flash = 1;
}

document.addEventListener("visibilitychange", () => {
  if (!mode) return;
  if (document.hidden) cancelAnimationFrame(raf);
  else raf = requestAnimationFrame(draw);
});
