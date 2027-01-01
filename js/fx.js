/* js/fx.js */

// 1. SETUP HIGH-PERFORMANCE CANVAS LAYER
const canvas = document.createElement("canvas");
const ctx = canvas.getContext("2d", { alpha: true });
canvas.id = "fxCanvas";
Object.assign(canvas.style, {
    position: "fixed", top: "0", left: "0",
    width: "100%", height: "100%",
    pointerEvents: "none", zIndex: "9999"
});
document.body.appendChild(canvas);

// 2. SETUP FLASH OVERLAY
const flashOverlay = document.createElement("div");
flashOverlay.id = "flash-overlay";
Object.assign(flashOverlay.style, {
    position: "fixed", top: "0", left: "0",
    width: "100vw", height: "100vh",
    pointerEvents: "none", zIndex: "9000",
    backgroundColor: "white", opacity: "0",
    transition: "opacity 0.1s ease-out",
    mixBlendMode: "overlay"
});
document.body.appendChild(flashOverlay);

// PARTICLE SYSTEM DATA
let particles = [];
let rings = [];   // For Shockwave blast skin
let arcs = [];    // Lightning arcs between chaining cells

// Blast-speed timescale (game.js sets window.__blastTime from the Settings
// slider: 1 = full speed, 0.125 = 8x slow motion). Motion, decay and stagger
// delays all stretch by it, so slow motion is real slow motion — the same
// animation, longer — not just longer pauses.
const TS = () => window.__blastTime || 1;
const stag = ms => ms / TS();
const isMobile = /iPhone|iPad|iPod|Android/i.test(navigator.userAgent);

// Cap the backing-store resolution: a 3× phone screen is ~9× the pixels of 1× for
// particles nobody can tell apart. 1.5× on mobile, 2× on desktop.
function gfxTier() { return window.__gfxTier || (isMobile ? "med" : "high"); }
function dpr() {
    const t = gfxTier();
    return Math.min(window.devicePixelRatio || 1, t === "low" ? 1 : t === "high" ? 2 : 1.5);
}
function resize() {
    const D = dpr();
    canvas.width = Math.round(window.innerWidth * D);
    canvas.height = Math.round(window.innerHeight * D);
    ctx.setTransform(D, 0, 0, D, 0, 0);
}
window.addEventListener('resize', resize);
window.addEventListener('gfxchange', resize);
resize();

// CORE ANIMATION LOOP — runs only while there is something to draw.
// Idle: no rAF, no clearRect, no GPU upload of a full-screen canvas 60×/s.
let fxRunning = false;
let fxIdleFrames = 0;
function maxParticles() { const t = gfxTier(); return t === "low" ? 250 : t === "high" ? 2000 : 600; }
function ensureFXLoop() {
    if (fxRunning) return;
    fxRunning = true;
    fxIdleFrames = 0;
    requestAnimationFrame(updateFX);
}
function updateFX() {
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    if (!particles.length && !rings.length && !arcs.length) {
        if (++fxIdleFrames > 2) { fxRunning = false; return; }   // one extra clear, then sleep
        requestAnimationFrame(updateFX);
        return;
    }
    fxIdleFrames = 0;

    // --- Shockwave rings ---
    const S = TS();
    for (let i = rings.length - 1; i >= 0; i--) {
        const rng = rings[i];
        rng.r += rng.speed * S;
        rng.life -= rng.decay * S;
        if (rng.life <= 0) { rings.splice(i, 1); continue; }
        ctx.globalAlpha = rng.life;
        ctx.strokeStyle = rng.color;
        ctx.lineWidth = rng.width * rng.life;
        ctx.shadowBlur = isMobile ? 0 : 18;
        ctx.shadowColor = rng.color;
        ctx.beginPath();
        ctx.arc(rng.x, rng.y, rng.r, 0, Math.PI * 2);
        ctx.stroke();
    }

    // --- Lightning arcs ---
    for (let i = arcs.length - 1; i >= 0; i--) {
        const a = arcs[i];
        a.life -= a.decay * S;
        if (a.life <= 0) { arcs.splice(i, 1); continue; }
        if (--a.jitterIn <= 0) { a.pts = jitterArc(a.x1, a.y1, a.x2, a.y2); a.jitterIn = 3; }
        ctx.globalAlpha = Math.min(1, a.life * 1.4);
        ctx.strokeStyle = a.color;
        ctx.lineWidth = 2.4;
        ctx.shadowBlur = isMobile ? 0 : 12;
        ctx.shadowColor = a.color;
        ctx.beginPath();
        a.pts.forEach(([px, py], k) => k ? ctx.lineTo(px, py) : ctx.moveTo(px, py));
        ctx.stroke();
        ctx.lineWidth = 1;                              // white core
        ctx.strokeStyle = "#ffffff";
        ctx.stroke();
    }

    // --- Standard particles ---
    for (let i = particles.length - 1; i >= 0; i--) {
        const p = particles[i];
        p.x += p.vx * S;
        p.y += p.vy * S;
        if (p.wob) p.x += Math.sin((p.wobT += p.wob * S)) * 0.6;   // bubbles wobble
        if (p.g) p.vy += p.g * S;                                    // lava falls
        p.life -= p.decay * S;
        p.size *= 1 - 0.04 * S;

        if (p.life <= 0) {
            particles.splice(i, 1);
            continue;
        }

        ctx.globalAlpha = p.life;
        ctx.fillStyle = p.color;
        ctx.shadowBlur = isMobile ? 0 : 10;
        ctx.shadowColor = p.color;

        if (p.char) {                                    // glyph particles (Matrix)
            ctx.font = `${Math.max(8, p.size * 3)}px monospace`;
            ctx.fillText(p.char, p.x, p.y);
        } else if (p.shard) {                            // elongated shard (Ice)
            ctx.strokeStyle = p.color;
            ctx.lineWidth = Math.max(1, p.size * 0.5);
            ctx.beginPath();
            ctx.moveTo(p.x, p.y);
            ctx.lineTo(p.x - p.vx * 2.4, p.y - p.vy * 2.4);
            ctx.stroke();
        } else if (p.heart) {                            // ♥ (Love orb blast)
            const r = p.size;
            ctx.beginPath();
            ctx.moveTo(p.x, p.y + r);
            ctx.bezierCurveTo(p.x - r * 1.6, p.y - r * 0.3, p.x - r * 0.6, p.y - r * 1.5, p.x, p.y - r * 0.5);
            ctx.bezierCurveTo(p.x + r * 0.6, p.y - r * 1.5, p.x + r * 1.6, p.y - r * 0.3, p.x, p.y + r);
            ctx.fill();
        } else if (p.ringP) {                            // hollow bubble (Ocean)
            ctx.strokeStyle = p.color;
            ctx.lineWidth = 1.2;
            ctx.beginPath(); ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2); ctx.stroke();
        } else {
            ctx.beginPath();
            ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
            ctx.fill();
        }
    }

    ctx.shadowBlur = 0;
    ctx.globalAlpha = 1;
    requestAnimationFrame(updateFX);
}
// Wrap the arrays' push so every spawner automatically wakes the loop and respects the cap.
for (const arr of [particles, rings, arcs]) {
    const push = arr.push.bind(arr);
    arr.push = (...items) => {
        if (arr === particles && particles.length + items.length > maxParticles()) particles.splice(0, items.length);
        const r = push(...items);
        ensureFXLoop();
        return r;
    };
}

export function spawnParticles(x, y, color) {
    const t = gfxTier();
    const count = t === "low" ? 6 : t === "high" ? 24 : 12;
    const baseSize = isMobile ? 4 : 3;

    for (let i = 0; i < count; i++) {
        const angle = Math.random() * Math.PI * 2;
        const velocity = 2 + Math.random() * 4;
        
        particles.push({
            x: x,
            y: y,
            vx: Math.cos(angle) * velocity,
            vy: Math.sin(angle) * velocity,
            size: baseSize + Math.random() * 2,
            color: color,
            life: 1.0,
            decay: 0.02 + Math.random() * 0.02
        });
    }
}

export function triggerShake() {
    if (document.body.classList.contains('reduce-motion')) return;
    const board = document.getElementById('gpuBoard') || document.querySelector('.board');
    if (!board) return;
    board.classList.remove('shake-active');
    void board.offsetWidth; 
    board.classList.add('shake-active');
    setTimeout(() => board.classList.remove('shake-active'), 200);
}

// Cyberpunk Glitch Effect
export function triggerGlitch() {
    const board = document.querySelector('.board');
    if (!board || !document.body.classList.contains('theme-cyberpunk')) return;
    board.style.filter = `hue-rotate(${Math.random() * 90}deg) brightness(1.5)`;
    board.style.transform = `translate3d(${Math.random() * 4 - 2}px, 0, 0) skew(${Math.random() * 2 - 1}deg)`;
    setTimeout(() => {
        board.style.filter = '';
        board.style.transform = '';
    }, 150);
}

// Magma Heat Surge Effect
export function triggerHeat() {
    const board = document.querySelector('.board');
    if (!board || !document.body.classList.contains('theme-magma')) return;
    board.style.filter = `contrast(1.2) brightness(1.3) saturate(1.5)`;
    board.style.transform = `scale(1.01)`;
    triggerFlash('#ff4500'); 
    setTimeout(() => {
        board.style.filter = '';
        board.style.transform = '';
    }, 200);
}

export function triggerFlash(color = "white") {
    if (document.body.classList.contains("reduce-motion")) return;
    flashOverlay.style.backgroundColor = color;
    flashOverlay.style.opacity = "0.4";
    setTimeout(() => flashOverlay.style.opacity = "0", 100);
}

export function setBackgroundPulse(color) {
    document.documentElement.style.setProperty('--glow', color);
    document.documentElement.style.setProperty('--turn', color);   // not overridden by owned cells
}

// ── BLAST SKIN: SHOCKWAVE ─────────────────────────────────────────────────────
// Three crisp concentric rings expand outward + white cell flash.
export function spawnShockwave(x, y, color) {
    // Instant white overload flash
    flashOverlay.style.backgroundColor = 'white';
    flashOverlay.style.opacity = '0.55';
    setTimeout(() => { flashOverlay.style.opacity = '0'; }, 80);

    // Three staggered rings: white → player color → cyan
    const config = [
        { delay: 0,  color: '#ffffff',  width: 3.5, speed: 5,   decay: 0.038 },
        { delay: 45, color: color,      width: 2.5, speed: 6.5, decay: 0.042 },
        { delay: 90, color: '#88eeff',  width: 1.5, speed: 8,   decay: 0.048 },
    ];
    config.forEach(c => {
        setTimeout(() => {
            rings.push({ x, y, r: 4, speed: c.speed, width: c.width, color: c.color, life: 1.0, decay: c.decay });
        }, stag(c.delay));
    });
}

// ── BLAST SKIN: VOID COLLAPSE ─────────────────────────────────────────────────
// Phase 1: particles implode inward (darkness gathering).
// Phase 2: 8 sharp shards erupt outward + colored flash.
export function spawnVoidCollapse(x, y, color) {
    // Phase 1 — inward pull (particles start spread, converge to center)
    const pullCount = isMobile ? 8 : 14;
    const spread = 48;
    for (let i = 0; i < pullCount; i++) {
        const angle = (i / pullCount) * Math.PI * 2;
        particles.push({
            x: x + Math.cos(angle) * spread,
            y: y + Math.sin(angle) * spread,
            vx: -Math.cos(angle) * 3.5,
            vy: -Math.sin(angle) * 3.5,
            size: 3 + Math.random() * 2,
            color: '#1a0030',
            life: 0.75,
            decay: 0.09
        });
    }

    // Phase 2 (80ms delay) — eruption shards
    setTimeout(() => {
        flashOverlay.style.backgroundColor = color;
        flashOverlay.style.opacity = '0.5';
        setTimeout(() => { flashOverlay.style.opacity = '0'; }, 110);

        const shardCount = isMobile ? 6 : 8;
        for (let i = 0; i < shardCount; i++) {
            const angle = (i / shardCount) * Math.PI * 2;
            const vel = 6 + Math.random() * 3;
            // Two layers: big bright shard + small white core shard
            particles.push({
                x, y,
                vx: Math.cos(angle) * vel,
                vy: Math.sin(angle) * vel,
                size: isMobile ? 5 : 8,
                color: i % 2 === 0 ? color : '#ffffff',
                life: 1.0,
                decay: 0.022
            });
            particles.push({
                x, y,
                vx: Math.cos(angle) * vel * 0.55,
                vy: Math.sin(angle) * vel * 0.55,
                size: isMobile ? 3 : 4,
                color: '#ffffff',
                life: 0.9,
                decay: 0.035
            });
        }
    }, stag(80));
}

// ── BLAST SKIN: PULSE ─────────────────────────────────────────────────────────
// Heartbeat double-pulse: glowing orb particles fan out in a ring formation — two
// waves separated by ~230ms. Visually distinct from Shockwave (no line rings).
export function spawnPulse(x, y, color) {
    function spawnWave(lifeStart) {
        const count = isMobile ? 12 : 20;
        for (let i = 0; i < count; i++) {
            const angle = (i / count) * Math.PI * 2;
            const vel = 1.6 + Math.random() * 1.4;
            particles.push({
                x: x + Math.cos(angle) * 5,
                y: y + Math.sin(angle) * 5,
                vx: Math.cos(angle) * vel,
                vy: Math.sin(angle) * vel,
                size: (isMobile ? 4 : 6) + Math.random() * 3,
                color: i % 4 === 0 ? '#ffffff' : color,
                life: lifeStart,
                decay: 0.016 + Math.random() * 0.008
            });
        }
    }

    // Wave 1 — first beat
    spawnWave(1.0);
    flashOverlay.style.backgroundColor = color;
    flashOverlay.style.opacity = '0.30';
    setTimeout(() => { flashOverlay.style.opacity = '0'; }, 100);

    // Wave 2 — second beat (heartbeat pause)
    setTimeout(() => {
        spawnWave(0.8);
        flashOverlay.style.backgroundColor = color;
        flashOverlay.style.opacity = '0.20';
        setTimeout(() => { flashOverlay.style.opacity = '0'; }, 80);
    }, stag(230));
}

// ── BLAST SKIN: RIPPLE ────────────────────────────────────────────────────────
// Soft water-ripple effect: 5 thin translucent rings expanding slowly at varying speeds.
export function spawnRipple(x, y, color) {
    const config = [
        { delay: 0,   color: color,     width: 1.5, speed: 2.0, decay: 0.018, life: 0.70 },
        { delay: 80,  color: '#aaffee', width: 1.0, speed: 2.6, decay: 0.016, life: 0.55 },
        { delay: 160, color: color,     width: 1.2, speed: 3.2, decay: 0.015, life: 0.45 },
        { delay: 240, color: '#ffffff', width: 0.8, speed: 3.8, decay: 0.014, life: 0.35 },
        { delay: 320, color: color,     width: 0.7, speed: 4.4, decay: 0.013, life: 0.25 },
    ];
    config.forEach(c => {
        setTimeout(() => {
            rings.push({ x, y, r: 2, speed: c.speed, width: c.width, color: c.color, life: c.life, decay: c.decay });
        }, stag(c.delay));
    });
    // No flash — purely gentle ripple with no impact
}

// ── BLAST SKIN: VOID IMPLOSION ────────────────────────────────────────────────
// Pure inward collapse — particles converge to vanish at center, no outward burst.
export function spawnVoidImplosion(x, y, color) {
    const pullCount = isMobile ? 10 : 20;
    const spread = 60;
    for (let i = 0; i < pullCount; i++) {
        const angle = (i / pullCount) * Math.PI * 2;
        const dist = spread * (0.5 + Math.random() * 0.5);
        const vel = 2.8 + Math.random() * 2;
        particles.push({
            x: x + Math.cos(angle) * dist,
            y: y + Math.sin(angle) * dist,
            vx: -Math.cos(angle) * vel,
            vy: -Math.sin(angle) * vel,
            size: 3 + Math.random() * 3,
            color: i % 3 === 0 ? '#ffffff' : (i % 3 === 1 ? color : '#330050'),
            life: 0.85,
            decay: 0.055
        });
    }
    // Faint dark flash to sell the collapse
    flashOverlay.style.backgroundColor = '#000000';
    flashOverlay.style.opacity = '0.30';
    setTimeout(() => { flashOverlay.style.opacity = '0'; }, 150);
}

// ── MEGA BLAST — auto-fires on 13+ orb chain reactions ───────────────────────
// Five escalating rings + double shake + massive particle burst from board center.
export function spawnMegaBlast(x, y, color) {
    // Phase 1: nuke-level white overload flash
    flashOverlay.style.backgroundColor = 'white';
    flashOverlay.style.opacity = '0.85';
    setTimeout(() => { flashOverlay.style.opacity = '0'; }, 200);

    // Phase 1b: immediate board shake
    triggerShake();

    // Phase 2: 5 staggered rings — bigger, faster, slower-decaying than shockwave
    const ringConfig = [
        { delay: 0,   color: '#ffffff', width: 5,   speed: 7,   decay: 0.020 },
        { delay: 60,  color: color,     width: 4,   speed: 9,   decay: 0.024 },
        { delay: 120, color: '#ffffff', width: 3,   speed: 11,  decay: 0.028 },
        { delay: 180, color: color,     width: 2,   speed: 13,  decay: 0.032 },
        { delay: 240, color: '#88eeff', width: 1.5, speed: 16,  decay: 0.038 },
    ];
    ringConfig.forEach(c => {
        setTimeout(() => {
            rings.push({ x, y, r: 6, speed: c.speed, width: c.width, color: c.color, life: 1.0, decay: c.decay });
        }, stag(c.delay));
    });

    // Phase 3: massive particle burst — 40 desktop / 20 mobile
    const count = isMobile ? 20 : 40;
    const colors = [color, color, '#ffffff', '#ffffff', '#ffffff', '#88eeff', '#88eeff'];
    for (let i = 0; i < count; i++) {
        const angle = (i / count) * Math.PI * 2 + Math.random() * 0.4;
        const vel = 6 + Math.random() * 8;
        particles.push({
            x, y,
            vx: Math.cos(angle) * vel,
            vy: Math.sin(angle) * vel,
            size: (isMobile ? 4 : 7) + Math.random() * 5,
            color: colors[Math.floor(Math.random() * colors.length)],
            life: 1.0,
            decay: 0.010 + Math.random() * 0.008
        });
    }

    // Phase 4: second shake 150ms later — double rumble for weight
    setTimeout(() => triggerShake(), stag(150));
}

// ── LIGHTNING ARCS — chain waves link up ─────────────────────────────────────
// A jagged bolt from a cell that just blew to a cell it set off. game.js calls
// this per wave (capped) so long chains read as one connected event.
function jitterArc(x1, y1, x2, y2) {
    const pts = [[x1, y1]];
    const n = 6, dx = (x2 - x1) / n, dy = (y2 - y1) / n;
    const len = Math.hypot(x2 - x1, y2 - y1) || 1;
    const nx = -(y2 - y1) / len, ny = (x2 - x1) / len;   // normal for side-jitter
    for (let i = 1; i < n; i++) {
        const j = (Math.random() - 0.5) * Math.min(18, len * 0.22);
        pts.push([x1 + dx * i + nx * j, y1 + dy * i + ny * j]);
    }
    pts.push([x2, y2]);
    return pts;
}
export function spawnArc(x1, y1, x2, y2, color) {
    arcs.push({ x1, y1, x2, y2, color, pts: jitterArc(x1, y1, x2, y2), jitterIn: 2, life: 1, decay: 0.09 });
}

// ── BLAST SKIN: ELEMENTAL — matches the active theme ─────────────────────────
// One skin, many looks: the theme decides the particle. Falls back to sparks.
export function spawnElemental(x, y, themeId, color) {
    const t = gfxTier();
    const n = t === "low" ? 6 : t === "high" ? 18 : 10;
    const push = extra => {
        const angle = Math.random() * Math.PI * 2;
        const vel = 1.5 + Math.random() * 3.5;
        particles.push({ x, y, vx: Math.cos(angle) * vel, vy: Math.sin(angle) * vel,
                         size: 3 + Math.random() * 3, color, life: 1, decay: 0.02 + Math.random() * 0.02, ...extra });
    };
    switch (themeId) {
        case "theme-magma":                                   // lava splatter: heavy, falls, orange-white
            for (let i = 0; i < n; i++) push({ color: i % 3 ? "#ff7a1a" : "#ffe08a", vy: -2 - Math.random() * 3, size: 4 + Math.random() * 4, decay: 0.014, g: 0.12 });
            break;
        case "theme-ice":                                     // shatter into shards
            for (let i = 0; i < n; i++) push({ color: i % 2 ? "#dff6ff" : color, shard: true, decay: 0.03 });
            break;
        case "theme-matrix":                                  // glyph scatter
            for (let i = 0; i < n; i++) push({ color: "#00ff41", char: "01アカサタナ"[Math.floor(Math.random() * 7)], decay: 0.025 });
            break;
        case "theme-ocean":                                   // bubbles rise
            for (let i = 0; i < n; i++) push({ color: "#9ff0ff", ringP: true, vy: -1 - Math.random() * 2, vx: (Math.random() - 0.5) * 1.2, wob: 0.15 + Math.random() * 0.1, wobT: Math.random() * 6, decay: 0.014 });
            break;
        case "theme-electric":                                // storm sparks: fast, white-hot, short
            for (let i = 0; i < n; i++) push({ color: i % 2 ? "#ffffff" : "#ffe066", size: 2 + Math.random() * 2, decay: 0.05 });
            spawnArc(x - 18, y - 18, x + 18, y + 18, "#cfe3ff");
            break;
        case "theme-sakura":                                  // petals drift down
            for (let i = 0; i < n; i++) push({ color: i % 2 ? "#ffb7d0" : "#ffe4ee", vy: 0.4 + Math.random() * 1.2, vx: (Math.random() - 0.5) * 2, wob: 0.08, wobT: Math.random() * 6, decay: 0.012 });
            break;
        case "theme-synthwave":                               // neon streaks in magenta/cyan
            for (let i = 0; i < n; i++) push({ color: i % 2 ? "#ff2bd6" : "#2bf0ff", shard: true, decay: 0.028 });
            break;
        default:
            spawnParticles(x, y, color);
    }
}

// ── BLAST SKIN: HEARTS — the Love orb's blast (Valentine's pack) ─────────────
export function spawnHearts(x, y, color) {
    const t = gfxTier();
    const n = t === "low" ? 5 : t === "high" ? 14 : 8;
    for (let i = 0; i < n; i++) {
        const angle = Math.random() * Math.PI * 2;
        const vel = 1.2 + Math.random() * 2.6;
        particles.push({
            x, y,
            vx: Math.cos(angle) * vel, vy: Math.sin(angle) * vel - 1.2,   // hearts float up
            size: 3 + Math.random() * 3,
            color: i % 3 === 0 ? "#ffffff" : (i % 3 === 1 ? "#ff4d8d" : color),
            life: 1, decay: 0.016 + Math.random() * 0.012,
            heart: true, wob: 0.06, wobT: Math.random() * 6,
        });
    }
}

// Victory screen handles Matrix, Cyber, and Magma
export function startCelebration() {
    const isCyber = document.body.classList.contains('theme-cyberpunk');
    const isMagma = document.body.classList.contains('theme-magma');
    let color = isCyber ? '#fcee0a' : (isMagma ? '#ff3300' : '#00ff41');

    for (let i = 0; i < 100; i++) {
        setTimeout(() => {
            spawnParticles(Math.random() * window.innerWidth, Math.random() * window.innerHeight, color); 
            if (isCyber && i % 10 === 0) triggerFlash('#00f0ff');
            if (isMagma && i % 8 === 0) triggerFlash('#ffaa00');
        }, i * 40);
    }
}