// js/celebrate.js — win celebrations. One of five is picked at random after each
// win (never the same one twice in a row): Star Shower, Confetti Rain, Fireworks,
// Shockwave, Neon Ribbons. Drawn in the winner's colour on one full-screen canvas
// above the result card (it never takes taps). About 4.5 seconds, then it clears.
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
  timers.forEach(clearTimeout); timers = []; parts = [];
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
  d.start(q);
  const t0 = performance.now();
  let prev = t0;
  const loop = now => {
    if (id !== runId) return;
    const dt = Math.min(0.033, (now - prev) / 1000); prev = now;
    const t = (now - t0) / 1000;
    ctx.clearRect(0, 0, W, H);
    if (d.step) d.step(t);
    for (const p of parts) drawP(p, dt);
    parts = parts.filter(p => !p.dead);
    ctx.shadowBlur = 0; ctx.globalAlpha = 1;
    if (t < 5.4) raf = requestAnimationFrame(loop); else stopCelebration();
  };
  raf = requestAnimationFrame(loop);
  return choice;
}
