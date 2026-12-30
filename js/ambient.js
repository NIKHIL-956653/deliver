// js/ambient.js — shared ambient-background engine for the newer themes
//
// matrix.js and magma.js each own a full-screen canvas and an animation loop.
// Copying that file a third, fourth and fifth time is how codebases die, so the
// themes added after them share this one engine with a particle "mode" each:
//
//   bubbles  — Deep Ocean:  bioluminescent bubbles drifting up + light rays
//   rain     — Storm:       streaking rain, wind-angled; lightning on demand
//   petals   — Sakura:      falling petals that sway and spin
//   meteors  — Neon (default): twinkling stars + meteors streaking down with glowing tails
//   stars    — Synthwave:   slow starfield above the horizon grid (CSS draws the grid)
//   aurora   — Aurora:      green/violet northern-light curtains drifting
//   nebula   — Nebula:      pink/blue space clouds + twinkling stars
//   royal    — Royal Gold:  fine gold pinstripes + a slow shimmer sweep
//   circuit  — Circuit:     copper traces with glowing pulses running along them
//
// Same contract as the older modules: fixed canvas at z-index -1, start/stop,
// gfx-tier aware counts, and the loop parks itself when the tab is hidden.

import { reduceMotion } from "./movemark.js";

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
window.addEventListener("resize", () => { if (mode) { resize(); if (still) draw(); } });

// Reduce motion: the default theme shows its night sky as a still picture, without meteors.
let still = false;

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

// Neon (default theme): a starry night with big fireball meteors, all falling the same way.
// tail colour (fades out) for each kind; the head is always white-hot.
const METEOR_COLORS = ["255,150,50", "255,150,50", "255,176,80", "255,120,40", "150,200,255"];
function makeMeteor(fresh) {
  const big = Math.random();                                      // 0 = small and far, 1 = big and near
  const sp = 2.4 + big * 3.4;
  return {
    x: Math.random() * (innerWidth + innerHeight * 0.22),         // enters from the top, drifts a little left
    y: fresh ? -40 - Math.random() * innerHeight * 0.7 : Math.random() * (innerHeight + 200) - 100,
    vx: -sp * 0.26, vy: sp,
    len: 110 + big * 230,
    w: 2.2 + big * 4.2,
    c: METEOR_COLORS[Math.random() * METEOR_COLORS.length | 0],
    a: 0.5 + big * 0.4,
  };
}
function makeMeteorPart(fresh) {
  if (Math.random() < 0.42) return makeMeteor(fresh);
  return { star: true, x: Math.random() * innerWidth, y: Math.random() * innerHeight, r: 0.4 + Math.random() * 1.1,
           tw: Math.random() * Math.PI * 2, twSp: 0.008 + Math.random() * 0.02 };
}

// The 2026-12 themes draw from normalised points [0..1] and a clock, not moving particles.
const makeField = () => ({ x: Math.random(), y: Math.random(), s: Math.random() });
const SPAWN = { meteors: makeMeteorPart, bubbles: makeBubble, rain: makeDrop, petals: makePetal, stars: makeStar,
                aurora: makeField, nebula: makeField, royal: makeField, circuit: makeField };
const COUNT = { meteors: 90, bubbles: 70, rain: 130, petals: 46, stars: 110, aurora: 1, nebula: 90, royal: 1, circuit: 1 };
let t0 = 0;
const CIRCUIT = [[[0,.12],[.3,.12],[.38,.04],[1,.04]], [[0,.94],[.55,.94],[.62,.86],[1,.86]],
                 [[.08,0],[.08,1]], [[.93,0],[.93,.5],[.86,.58],[.86,1]], [[.2,1],[.2,.8],[.3,.72],[.45,.72]]];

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

  else if (mode === "meteors") {
    for (const p of parts) {
      if (p.star) {
        p.tw += p.twSp;
        ctx.globalAlpha = 0.15 + 0.45 * Math.abs(Math.sin(p.tw));
        ctx.fillStyle = "#cfefff";
        ctx.beginPath(); ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2); ctx.fill();
        continue;
      }
      p.x += p.vx; p.y += p.vy;
      if (p.y - p.len > innerHeight || p.x + p.len < 0) Object.assign(p, makeMeteor(true));
      const sp = Math.hypot(p.vx, p.vy), ux = p.vx / sp, uy = p.vy / sp;       // direction of travel
      const tx = p.x - ux * p.len, ty = p.y - uy * p.len;                       // tail end
      const nx = -uy * p.w * 0.5, ny = ux * p.w * 0.5;                          // half width, across
      const gr = ctx.createLinearGradient(p.x, p.y, tx, ty);
      gr.addColorStop(0, "rgba(255,244,214,1)");                               // white-hot at the head
      gr.addColorStop(0.12, `rgba(${p.c},0.95)`);
      gr.addColorStop(0.55, `rgba(${p.c},0.32)`);
      gr.addColorStop(1, `rgba(${p.c},0)`);
      ctx.globalAlpha = p.a;
      ctx.fillStyle = gr;                                                       // tail: a long tapering wedge
      ctx.beginPath(); ctx.moveTo(p.x + nx, p.y + ny); ctx.lineTo(tx, ty); ctx.lineTo(p.x - nx, p.y - ny); ctx.closePath(); ctx.fill();
      const R = p.w * 3.2, hg = ctx.createRadialGradient(p.x, p.y, 0, p.x, p.y, R);   // glow around the head
      hg.addColorStop(0, "rgba(255,255,255,1)"); hg.addColorStop(0.25, `rgba(${p.c},0.75)`); hg.addColorStop(1, `rgba(${p.c},0)`);
      ctx.fillStyle = hg;
      ctx.beginPath(); ctx.arc(p.x, p.y, R, 0, Math.PI * 2); ctx.fill();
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

  else if (mode) drawScene(mode, innerWidth, innerHeight, performance.now() - t0);

  ctx.globalAlpha = 1;
  if (!still) raf = requestAnimationFrame(draw);
}

function drawScene(m, W, H, t) {
  const g = ctx;
  if (m === "aurora") {
    for (let k = 0; k < 3; k++) {
      g.beginPath(); g.moveTo(0, 0);
      for (let x = 0; x <= W; x += 8) g.lineTo(x, H * (.18 + k * .07) + Math.sin(x / 50 + t / 1400 + k * 2) * 18);
      g.lineTo(W, 0); g.closePath();
      const gr = g.createLinearGradient(0, 0, 0, H * .4);
      gr.addColorStop(0, "rgba(0,0,0,0)"); gr.addColorStop(1, k === 1 ? "#b07cff44" : "#5cffb440");
      g.fillStyle = gr; g.fill();
    }
  } else if (m === "nebula") {
    for (const [x, y, c] of [[.25, .2, "#ff7ad930"], [.8, .75, "#56c8ff30"], [.6, .35, "#9a5cff28"]]) {
      const gr = g.createRadialGradient(W * x, H * y, 0, W * x, H * y, W * .5);
      gr.addColorStop(0, c); gr.addColorStop(1, "rgba(0,0,0,0)");
      g.fillStyle = gr; g.fillRect(0, 0, W, H);
    }
    g.fillStyle = "#fff";
    for (const p of parts) { g.globalAlpha = .4 + .6 * Math.abs(Math.sin(t / 700 + p.s * 9)); g.fillRect(p.x * W, p.y * H, 1.5, 1.5); }
  } else if (m === "royal") {
    g.strokeStyle = "#e6c35c22"; g.lineWidth = 1;
    g.beginPath();
    for (let x = -H; x < W; x += 22) { g.moveTo(x, 0); g.lineTo(x + H, H); }
    g.stroke();
    const sx = ((t / 6) % (W * 2)) - W * .5;
    const gr = g.createLinearGradient(sx - 60, 0, sx + 60, 0);
    gr.addColorStop(0, "rgba(0,0,0,0)"); gr.addColorStop(.5, "#ffe9a222"); gr.addColorStop(1, "rgba(0,0,0,0)");
    g.fillStyle = gr; g.fillRect(0, 0, W, H);
  } else if (m === "circuit") {
    g.strokeStyle = "#c98a3a40"; g.lineWidth = 2;
    for (const p of CIRCUIT) { g.beginPath(); p.forEach(([x, y], i) => i ? g.lineTo(x * W, y * H) : g.moveTo(x * W, y * H)); g.stroke(); }
    g.fillStyle = "#2bffc4"; g.shadowColor = "#2bffc4"; g.shadowBlur = 10;
    CIRCUIT.forEach((p, k) => {
      const u = (t / 2200 + k * .27) % 1, seg = p.length - 1, i = Math.min(seg - 1, u * seg | 0), f = u * seg - i;
      const [ax, ay] = p[i], [bx, by] = p[i + 1];
      g.beginPath(); g.arc((ax + (bx - ax) * f) * W, (ay + (by - ay) * f) * H, 2.5, 0, Math.PI * 2); g.fill();
    });
    g.shadowBlur = 0;
  }
}

/* ── public API ───────────────────────────────────────────────────────────── */

export function startAmbient(m) {
  stopAmbient();
  if (!SPAWN[m]) return;
  mount();                                                     // the canvas also carries the theme's sky gradient (CSS)
  if (window.__gfxTier === "low" && m !== "stars" && m !== "meteors") return;
  t0 = performance.now();    // low tier: sky only, no animation — keep the GPU for the game
  mode = m;
  resize();
  parts = Array.from({ length: tierCount(COUNT[m]) }, () => SPAWN[m](false));
  still = m === "meteors" && reduceMotion();
  if (still) { parts = parts.filter(p => p.star); draw(); return; }
  raf = requestAnimationFrame(draw);
}

export function stopAmbient() {
  cancelAnimationFrame(raf);
  raf = 0; mode = null; parts = []; still = false;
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
  if (!mode || still) return;
  if (document.hidden) cancelAnimationFrame(raf);
  else raf = requestAnimationFrame(draw);
});
