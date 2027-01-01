// js/celebrate.js — win celebrations. Every win starts with a Solar Burst (1.6 s: white-gold core, plasma
// arches, golden shockwaves, embers), then one of five follows. One of five is picked at random after each
// win (never the same one twice in a row): Star Shower, Confetti Rain, Fireworks,
// Shockwave, Neon Ribbons. Drawn in the winner's colour on one full-screen canvas
// above the result card (it never takes taps). About 6 seconds, then it clears.
//
// Reduce motion: nothing is drawn. Low graphics: about half the particles.

import { reduceMotion } from "./movemark.js";

export const CELEBRATIONS = ["Star Shower", "Confetti Rain", "Fireworks", "Shockwave", "Neon Ribbons"];
const LAST_KEY = "neon_last_celebration";

let cv = null, ctx = null, W = 0, H = 0, raf = 0, timers = [], parts = [], color = "#00ffcc", runId = 0;
const R = (a, b) => a + Math.random() * (b - a);
const pick = a => a[Math.floor(Math.random() * a.length)];
const PAL = () => [color, "#ffffff", "#ffd700", "#ff5ec4", "#3dea86", "#55aaff"];
const later = (fn, ms) => timers.push(setTimeout(fn, ms));

function canvas() {
  if (!cv || !cv.isConnected) {
    cv = document.createElement("canvas");
    cv.id = "celebrateCanvas";
    cv.setAttribute("aria-hidden", "true");
    cv.style.cssText = "position:fixed;inset:0;width:100vw;height:100vh;pointer-events:none;z-index:9000;display:none";
    document.body.appendChild(cv);
    ctx = cv.getContext("2d");
  }
  const d = Math.min(2, window.devicePixelRatio || 1);
  W = window.innerWidth; H = window.innerHeight;
  cv.width = W * d; cv.height = H * d;
  ctx.setTransform(d, 0, 0, d, 0, 0);
  return cv;
}

export function stopCelebration() {
  runId++;
  cancelAnimationFrame(raf);
  timers.forEach(clearTimeout); timers = []; parts = []; sun = null;
  if (cv) { ctx.clearRect(0, 0, W, H); cv.style.display = "none"; }
}

function P(o) {
  return Object.assign({ x: 0, y: 0, vx: 0, vy: 0, g: 0, drag: 1, life: 1, age: 0, size: 4, c: color, rot: 0, vr: 0, shape: "dot", fade: 2, glow: 0 }, o);
}
function drawP(p, dt) {
  p.age += dt; if (p.age > p.life) { p.dead = true; return; }
  const dr = Math.pow(p.drag, dt * 60);
  p.vy += p.g * dt; p.vx *= dr; p.vy *= dr;
  p.x += p.vx * dt; p.y += p.vy * dt; p.rot += p.vr * dt;
  const k = 1 - p.age / p.life;
  ctx.globalAlpha = Math.min(1, k * p.fade);
  ctx.fillStyle = p.c; ctx.strokeStyle = p.c;
  ctx.shadowColor = p.c; ctx.shadowBlur = p.glow;
  if (p.shape === "dot") { ctx.beginPath(); ctx.arc(p.x, p.y, p.size, 0, 7); ctx.fill(); }
  else if (p.shape === "rect") {
    ctx.save(); ctx.translate(p.x, p.y); ctx.rotate(p.rot); ctx.scale(1, Math.cos(p.age * p.flip));
    ctx.fillRect(-p.size, -p.size * 0.6, p.size * 2, p.size * 1.2); ctx.restore();
  } else if (p.shape === "star") {
    ctx.save(); ctx.translate(p.x, p.y); ctx.rotate(p.rot); ctx.beginPath();
    for (let i = 0; i < 10; i++) { const a = i * Math.PI / 5, rr = i % 2 ? p.size * 0.45 : p.size; ctx.lineTo(Math.sin(a) * rr, -Math.cos(a) * rr); }
    ctx.closePath(); ctx.fill(); ctx.restore();
  } else if (p.shape === "ring") {
    ctx.lineWidth = p.w * k + 1; ctx.beginPath(); ctx.arc(p.x, p.y, p.size + p.grow * p.age, 0, 7); ctx.stroke();
  } else if (p.shape === "streak") {
    ctx.lineWidth = p.size; ctx.lineCap = "round"; ctx.beginPath(); ctx.moveTo(p.x, p.y); ctx.lineTo(p.x - p.vx * 0.06, p.y - p.vy * 0.06); ctx.stroke();
  }
}
function burst(x, y, n, sp, c, o = {}) {
  for (let i = 0; i < n; i++) {
    const a = R(0, 6.283), v = R(sp * 0.3, sp);
    parts.push(P(Object.assign({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, g: 160, drag: 0.97, life: R(0.8, 1.5), size: R(1.5, 3), c: c || pick(PAL()), glow: 10 }, o)));
  }
}

// ── Solar Burst ──────────────────────────────────────────────────────────────
// p = 0..1.25 over 1.6 s. No shadows (slow on phones): glow comes from additive drawing.
const SOLAR_MS = 1600, SOLAR_LEAD = 1.0;        // the follow-up celebration starts after 1.0 s
let sun = null;
function solarStart(q) {
  const base = Math.min(W, H);
  sun = {
    rings: Array.from({ length: 6 }, (_, i) => ({ t: 0.15 + i * 0.045, r: base * R(0.55, 0.95), w: R(2, 6) })),
    loops: Array.from({ length: 14 }, () => ({ a: R(0, 6.283), r: base * R(0.12, 0.3), sw: R(0.5, 1.5) * pick([-1, 1]), w: R(3, 9), d: R(0, 0.08) })),
    embers: Array.from({ length: Math.round(420 * q) }, (_, k) => ({ k, a: R(0, 6.283), sp: base * R(0.06, 0.62), r0: base * R(0, 0.05), sz: R(0.8, 2.8), cur: R(-0.6, 0.6), hue: Math.round(R(26, 52)), life: R(0.6, 1) })),
  };
}
function glow(cx, cy, r, stops) {
  const g = ctx.createRadialGradient(cx, cy, 0, cx, cy, r);
  for (const [o, c] of stops) g.addColorStop(o, c);
  ctx.fillStyle = g; ctx.fillRect(cx - r, cy - r, r * 2, r * 2);
}
function solarStep(ms) {
  const p = ms / SOLAR_MS;
  if (!sun || p > 1.25) { sun = null; return; }
  const cx = W / 2, cy = H / 2, base = Math.min(W, H);
  ctx.save();
  ctx.globalCompositeOperation = "lighter"; ctx.lineCap = "round";
  const neb = Math.min(1, Math.max(0, (p - 0.05) / 0.3)) * Math.max(0, 1 - Math.max(0, p - 0.5) / 0.75);
  if (neb > 0) glow(cx, cy, base * 0.75, [[0, `rgba(255,198,96,${0.42 * neb})`], [0.45, `rgba(214,92,32,${0.22 * neb})`], [1, "rgba(214,60,10,0)"]]);
  const core = base * (0.035 + 0.07 * Math.min(1, p / 0.15)) * (p < 0.45 ? 1 : Math.max(0, 1 - (p - 0.45) / 0.5));
  if (core > 0.5) {
    const k = p < 0.5 ? 1 : Math.max(0, 1 - (p - 0.5) / 0.6);
    glow(cx, cy, core * 3, [[0, `rgba(255,255,250,${k})`], [0.3, `rgba(255,214,120,${0.75 * k})`], [1, "rgba(255,120,30,0)"]]);
  }
  for (const l of sun.loops) {
    const u = (p - l.d) / 0.5; if (u <= 0 || u > 1.2) continue;
    const e = Math.min(1, u), r = l.r * (0.2 + 1.1 * e), a = l.a + l.sw * e * 0.9;
    ctx.strokeStyle = `rgba(255,${Math.round(190 - 60 * e)},${Math.round(110 - 70 * e)},${0.55 * Math.max(0, 1 - Math.max(0, (u - 0.5) / 0.7))})`;
    ctx.lineWidth = l.w * (1 - 0.5 * e);
    ctx.beginPath(); ctx.arc(cx + Math.cos(a) * r * 0.55, cy + Math.sin(a) * r * 0.55, r * 0.5, a - 1.9, a + 1.9); ctx.stroke();
  }
  for (const g of sun.rings) {
    const u = (p - g.t) / 0.55; if (u <= 0 || u > 1) continue;
    ctx.strokeStyle = `rgba(255,${Math.round(226 - 40 * u)},${Math.round(170 - 90 * u)},${Math.pow(1 - u, 1.6) * 0.85})`;
    ctx.lineWidth = g.w * (1 - 0.7 * u);
    ctx.beginPath(); ctx.arc(cx, cy, g.r * (1 - Math.pow(1 - u, 2.2)), 0, 6.283); ctx.stroke();
  }
  for (const e of sun.embers) {
    const u = (p - 0.1) / e.life; if (u <= 0) continue;
    const alpha = (u < 0.12 ? u / 0.12 : Math.max(0, 1 - (u - 0.12) / 0.95)) * (0.6 + 0.4 * Math.sin(ms / 90 + e.k));
    if (alpha <= 0) continue;
    const s = 1 - Math.pow(1 - Math.min(1, u), 2.6), a = e.a + e.cur * s * 0.5, r = e.r0 + e.sp * s, z = e.sz * (1 - 0.45 * Math.min(1, u));
    ctx.globalAlpha = alpha; ctx.fillStyle = `hsl(${e.hue},100%,${Math.round(72 - 22 * Math.min(1, u))}%)`;
    ctx.beginPath(); ctx.arc(cx + Math.cos(a) * r, cy + Math.sin(a) * r + (u > 0.5 ? (u - 0.5) * base * 0.06 : 0), z, 0, 6.283); ctx.fill();
  }
  ctx.restore();
}

// q = particle budget (1 normal, 0.5 on low graphics)
const DESIGNS = {
  "Star Shower": { start(q) {
    for (let i = 0; i < Math.round(46 * q); i++) later(() => {
      const x = R(-W * 0.2, W);
      parts.push(P({ x, y: -20, vx: R(110, 190), vy: R(280, 430), life: Math.max(2.2, H / 300), size: R(6, 13), c: Math.random() < 0.75 ? "#ffd700" : "#ffffff", shape: "star", vr: R(-5, 5), glow: 16, fade: 5 }));
      parts.push(P({ x, y: -20, vx: 150, vy: 350, life: 0.9, size: 2, c: "#ffd700", shape: "streak", glow: 8 }));
    }, i * 75 / q);
  } },
  "Confetti Rain": { start(q) {
    for (let i = 0; i < 26; i++) later(() => {
      for (let k = 0; k < Math.round(6 * q); k++) parts.push(P({ x: R(0, W), y: -10, vx: R(-40, 40), vy: R(90, 220), g: 60, drag: 0.995, life: R(2.5, 4), size: R(3, 6), c: pick(PAL()), shape: "rect", vr: R(-4, 4), flip: R(4, 10), fade: 4 }));
    }, i * 110);
  } },
  "Fireworks": { start(q) {
    for (let i = 0; i < 9; i++) later(() => {
      const x = R(W * 0.15, W * 0.85), ty = R(H * 0.15, H * 0.5), c = pick(PAL());
      parts.push(P({ x, y: H, vy: -(H - ty) / 0.55, life: 0.55, size: 2.5, c: "#fff", shape: "streak", glow: 12, fade: 9 }));
      later(() => {
        burst(x, ty, Math.round(70 * q), 260, c, { life: R(1, 1.6), size: 2.2, glow: 14 });
        parts.push(P({ x, y: ty, shape: "ring", size: 2, grow: 180, w: 4, life: 0.5, c }));
      }, 550);
    }, i * 380);
  } },
  "Shockwave": { start(q) {
    for (let i = 0; i < 7; i++) later(() => {
      parts.push(P({ x: W / 2, y: H / 2, shape: "ring", size: 10, grow: Math.max(W, H) * 0.75, w: 10, life: 1.1, c: i % 2 ? "#ffffff" : color, glow: 22 }));
      burst(W / 2, H / 2, Math.round(26 * q), 420, null, { g: 0, drag: 0.985, shape: "streak", size: 2.2, life: R(0.7, 1.1), c: color, glow: 14 });
    }, i * 480);
  } },
  "Neon Ribbons": {
    start(q) {
      this.rib = [];
      for (let i = 0; i < Math.round(10 * q); i++) this.rib.push({ left: i % 2 === 0, ph: R(0, 6), sp: R(0.55, 0.9), amp: R(0.18, 0.4), c: pick(PAL()), delay: i * 0.18, w: R(3, 6) });
    },
    step(t) {
      for (const r of this.rib) {
        const tt = (t - r.delay) * r.sp;
        if (tt <= 0 || tt > 2.4) continue;
        ctx.lineWidth = r.w; ctx.lineCap = "round"; ctx.strokeStyle = r.c; ctx.shadowColor = r.c; ctx.shadowBlur = 16;
        ctx.globalAlpha = Math.min(1, (2.4 - tt) * 1.5);
        ctx.beginPath();
        for (let k = 0; k <= 26; k++) {
          const u = Math.max(0, tt - k * 0.022);
          const y = H - u * H * 0.75;
          const x = (r.left ? 0 : W) + (r.left ? 1 : -1) * (u * W * 0.55 + Math.sin(u * 7 + r.ph) * W * r.amp * u);
          k ? ctx.lineTo(x, y) : ctx.moveTo(x, y);
        }
        ctx.stroke();
      }
    },
  },
};

/** Play a win celebration in `winnerColor`. `name` forces one (tests); otherwise random, no repeat. */
export function celebrate(winnerColor, name) {
  stopCelebration();
  if (reduceMotion()) return null;
  let last = null;
  try { last = localStorage.getItem(LAST_KEY); } catch {}
  const choice = DESIGNS[name] ? name : pick(CELEBRATIONS.filter(n => n !== last));
  try { localStorage.setItem(LAST_KEY, choice); } catch {}
  color = winnerColor || "#00ffcc";
  canvas().style.display = "block";
  const d = DESIGNS[choice], q = window.__gfxTier === "low" ? 0.5 : 1, id = runId;
  solarStart(q);
  later(() => d.start(q), SOLAR_LEAD * 1000);
  const t0 = performance.now();
  let prev = t0;
  const loop = now => {
    if (id !== runId) return;
    const dt = Math.min(0.033, (now - prev) / 1000); prev = now;
    const t = (now - t0) / 1000;
    ctx.clearRect(0, 0, W, H);
    solarStep(now - t0);
    if (d.step && t > SOLAR_LEAD) d.step(t - SOLAR_LEAD);
    for (const p of parts) drawP(p, dt);
    parts = parts.filter(p => !p.dead);
    ctx.shadowBlur = 0; ctx.globalAlpha = 1;
    if (t < 5.4 + SOLAR_LEAD) raf = requestAnimationFrame(loop); else stopCelebration();
  };
  raf = requestAnimationFrame(loop);
  return choice;
}
