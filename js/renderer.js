// js/renderer.js — GPU board renderer (PixiJS / WebGL)
//
// Draws the board, cells, orbs and bombs as GPU sprites — the Candy Crush way:
// tintable white textures generated once, batched in a single draw pass, so a
// 100-wave chain costs the GPU barely more than an idle board.
//
// game.js talks to it through a small API (build / updateCell / pop / press /
// hint / lastMove / cellCenter / setTheme / resize). If WebGL is unavailable
// (or the player picks "Classic" in Settings), game.js keeps the DOM renderer —
// this file is an upgrade, never a requirement.

/* global PIXI */

import { makeSkinArt, orbSkinMode } from "./orbskins.js";

function webglAvailable() {
  try {
    const c = document.createElement("canvas");
    return !!(window.WebGLRenderingContext && (c.getContext("webgl") || c.getContext("experimental-webgl")));
  } catch { return false; }
}

function cssColor(str, fallback = 0xffffff) {
  try { return new PIXI.Color(str).toNumber(); } catch { return fallback; }
}
function cssAlpha(str) {
  try { return new PIXI.Color(str).alpha; } catch { return 1; }
}

// ── texture factory (white → tintable) ───────────────────────────────────────
function makeTextures(app, size) {
  const r = Math.min(10, size * 0.22);
  const t = {};

  const g = new PIXI.Graphics();
  g.beginFill(0xffffff).drawRoundedRect(0, 0, size, size, r).endFill();
  t.cell = app.renderer.generateTexture(g); g.destroy();

  const b = new PIXI.Graphics();
  b.lineStyle(2, 0xffffff, 1).drawRoundedRect(1, 1, size - 2, size - 2, r);
  t.border = app.renderer.generateTexture(b); b.destroy();

  const b3 = new PIXI.Graphics();
  b3.lineStyle(3, 0xffffff, 1).drawRoundedRect(1.5, 1.5, size - 3, size - 3, r);
  t.borderThick = app.renderer.generateTexture(b3); b3.destroy();

  // glossy orb, drawn on a 2D canvas for the gradient, white so tint = player colour
  const os = Math.max(24, Math.round(size * 1.2));
  const oc = document.createElement("canvas"); oc.width = oc.height = os;
  const c2 = oc.getContext("2d");
  const grad = c2.createRadialGradient(os * 0.38, os * 0.32, os * 0.05, os * 0.5, os * 0.5, os * 0.5);
  grad.addColorStop(0, "rgba(255,255,255,1)");
  grad.addColorStop(0.25, "rgba(255,255,255,0.86)");
  grad.addColorStop(0.7, "rgba(200,200,200,0.95)");
  grad.addColorStop(1, "rgba(90,90,90,1)");
  c2.fillStyle = grad;
  c2.beginPath(); c2.arc(os / 2, os / 2, os / 2 - 1, 0, Math.PI * 2); c2.fill();
  c2.fillStyle = "rgba(255,255,255,0.85)";
  c2.beginPath(); c2.ellipse(os * 0.38, os * 0.3, os * 0.14, os * 0.09, -0.5, 0, Math.PI * 2); c2.fill();
  t.orb = PIXI.Texture.from(oc);

  // soft round glow (additive)
  const gs = os * 2;
  const gc = document.createElement("canvas"); gc.width = gc.height = gs;
  const g2 = gc.getContext("2d");
  const gg = g2.createRadialGradient(gs / 2, gs / 2, 0, gs / 2, gs / 2, gs / 2);
  gg.addColorStop(0, "rgba(255,255,255,0.55)");
  gg.addColorStop(0.5, "rgba(255,255,255,0.18)");
  gg.addColorStop(1, "rgba(255,255,255,0)");
  g2.fillStyle = gg; g2.fillRect(0, 0, gs, gs);
  t.glow = PIXI.Texture.from(gc);

  // bomb: white body with fuse notch (tinted), plus a spark dot
  const bs = os;
  const bc = document.createElement("canvas"); bc.width = bc.height = bs;
  const b2 = bc.getContext("2d");
  const bg = b2.createRadialGradient(bs * 0.4, bs * 0.42, bs * 0.05, bs * 0.5, bs * 0.55, bs * 0.45);
  bg.addColorStop(0, "rgba(255,255,255,1)");
  bg.addColorStop(0.6, "rgba(210,210,210,1)");
  bg.addColorStop(1, "rgba(80,80,80,1)");
  b2.fillStyle = bg;
  b2.beginPath(); b2.arc(bs * 0.5, bs * 0.55, bs * 0.37, 0, Math.PI * 2); b2.fill();
  b2.strokeStyle = "#bbb"; b2.lineWidth = Math.max(2, bs * 0.045); b2.lineCap = "round";
  b2.beginPath(); b2.moveTo(bs * 0.5, bs * 0.2); b2.quadraticCurveTo(bs * 0.5, bs * 0.06, bs * 0.68, bs * 0.08); b2.stroke();
  t.bomb = PIXI.Texture.from(bc);

  // colourblind marks — a distinct shape per player, high-contrast on any orb colour
  t.marks = [];
  for (let pi = 0; pi < 8; pi++) {
    const ms = 40;
    const mc = document.createElement("canvas"); mc.width = mc.height = ms;
    const m2 = mc.getContext("2d");
    m2.lineWidth = 5; m2.lineJoin = "round"; m2.lineCap = "round";
    m2.strokeStyle = "rgba(0,0,0,0.85)"; m2.fillStyle = "#ffffff";
    const cx = ms / 2, cy = ms / 2, q = ms * 0.30;
    const draw = fill => {
      m2.beginPath();
      switch (pi) {
        case 0: m2.arc(cx, cy, q * 0.75, 0, Math.PI * 2); break;                      // ● dot
        case 1: m2.rect(cx - q, cy - q * 0.85, q * 2, q * 0.55);                      // ☰ stripes
                m2.rect(cx - q, cy + q * 0.3, q * 2, q * 0.55); break;
        case 2: m2.moveTo(cx, cy - q); m2.lineTo(cx + q, cy + q * 0.8);               // ▲ triangle
                m2.lineTo(cx - q, cy + q * 0.8); m2.closePath(); break;
        case 3: m2.moveTo(cx, cy - q); m2.lineTo(cx + q, cy);                          // ◆ diamond
                m2.lineTo(cx, cy + q); m2.lineTo(cx - q, cy); m2.closePath(); break;
        case 4: m2.moveTo(cx - q, cy - q); m2.lineTo(cx + q, cy + q);                  // ✕ cross
                m2.moveTo(cx + q, cy - q); m2.lineTo(cx - q, cy + q); break;
        case 5: m2.arc(cx, cy, q * 0.8, 0, Math.PI * 2); break;                        // ◯ ring
        case 6: m2.rect(cx - q * 0.8, cy - q * 0.8, q * 1.6, q * 1.6); break;          // ■ square
        case 7: for (let k = 0; k < 5; k++) {                                          // ★ star
                  const a = -Math.PI / 2 + k * Math.PI * 2 / 5, bb = a + Math.PI / 5;
                  const x1 = cx + Math.cos(a) * q,        y1 = cy + Math.sin(a) * q;
                  const x2 = cx + Math.cos(bb) * q * 0.45, y2 = cy + Math.sin(bb) * q * 0.45;
                  if (k === 0) m2.moveTo(x1, y1); else m2.lineTo(x1, y1);
                  m2.lineTo(x2, y2);
                } m2.closePath(); break;
      }
      if (fill) { if (pi === 4) { m2.lineWidth = 7; m2.strokeStyle = "#fff"; m2.stroke(); } else if (pi === 5) { m2.lineWidth = 6; m2.strokeStyle = "#fff"; m2.stroke(); } else m2.fill(); }
      else { m2.stroke(); }
    };
    draw(false);   // dark outline first
    m2.lineWidth = 5; m2.strokeStyle = "rgba(0,0,0,0.85)";
    draw(true);    // white shape on top
    t.marks.push(PIXI.Texture.from(mc));
  }

  // wall hatch: diagonal strokes, tinted at paint time — walls must be readable
  // by luminance alone (never colour-only), especially on the walled saga levels.
  const hs = 48;
  const hc = document.createElement("canvas"); hc.width = hc.height = hs;
  const h2 = hc.getContext("2d");
  h2.strokeStyle = "#ffffff"; h2.lineWidth = 3; h2.lineCap = "round";
  for (let k = -1; k < 4; k++) {
    h2.beginPath();
    h2.moveTo(k * 16 - 8, hs + 4); h2.lineTo(k * 16 + hs - 8, -4);
    h2.stroke();
  }
  t.hatch = PIXI.Texture.from(hc);

  const sc = document.createElement("canvas"); sc.width = sc.height = 16;
  const s2 = sc.getContext("2d");
  const sg = s2.createRadialGradient(8, 8, 0, 8, 8, 8);
  sg.addColorStop(0, "rgba(255,255,255,1)"); sg.addColorStop(0.5, "rgba(255,200,80,0.9)"); sg.addColorStop(1, "rgba(255,140,0,0)");
  s2.fillStyle = sg; s2.fillRect(0, 0, 16, 16);
  t.spark = PIXI.Texture.from(sc);

  return t;
}

export class GPUBoard {
  static available() { return typeof PIXI !== "undefined" && webglAvailable(); }

  constructor(host, onTap) {
    this.host = host;                 // .board-container element
    this.onTap = onTap;               // (x, y) => void
    this.rows = 0; this.cols = 0; this.size = 48; this.gap = 4;
    this.cells = [];                  // per-cell {root,bg,border,glow,content,state}
    this.theme = { cellBg: 0x151515, cellBgA: 1, border: 0x333333, borderA: 0.6, primary: 0x47f2ff, wire: false };
    this.hintCell = null; this.lastMoveCell = null; this.pulseOwner = -1; this.players = [];
    this.t = 0;
    this.skinId = "default"; this.skin = null;   // active orb skin + its textures
    this.fliers = null; this.flightLayer = null; this._waves = new Map();   // travelling orbs (see launch)

    const dprCap = (window.__gfxTier === "low") ? 1 : (window.__gfxTier === "high" ? 2 : 1.5);
    this.app = new PIXI.Application({
      backgroundAlpha: 0,
      antialias: true,
      autoDensity: true,
      resolution: Math.min(window.devicePixelRatio || 1, dprCap),
      powerPreference: "high-performance",
    });
    this.app.view.id = "gpuBoard";
    this.app.view.style.touchAction = "none";
    this.board = new PIXI.Container();
    this.fxLayer = new PIXI.Container();      // pops/rings above cells
    this.app.stage.addChild(this.board, this.fxLayer);

    this.app.view.addEventListener("pointerdown", e => {
      const rect = this.app.view.getBoundingClientRect();
      const px = e.clientX - rect.left, py = e.clientY - rect.top;
      const step = this.size + this.gap;
      const x = Math.floor(px / step), y = Math.floor(py / step);
      const cc = this.cells[y * this.cols + x];
      if (x >= 0 && x < this.cols && y >= 0 && y < this.rows && !(cc && cc.state && cc.state.hidden) &&
          px - x * step <= this.size && py - y * step <= this.size) {
        this.press(x, y, true);
        this.onTap(x, y, e);
      }
    }, { passive: true });
    const rel = () => this.cells.forEach(c => c && this._pressAnim(c, false));
    this.app.view.addEventListener("pointerup", rel, { passive: true });
    this.app.view.addEventListener("pointercancel", rel, { passive: true });

    this.app.ticker.add(dt => this._tick(dt));
  }

  mount() { if (!this.app.view.parentElement) this.host.appendChild(this.app.view); }
  unmount() { this.app.view.remove(); }
  destroy() { this._destroySkinTex(); this.app.destroy(true, { children: true, texture: true, baseTexture: true }); }

  // ── grid ───────────────────────────────────────────────────────────────────
  build(rows, cols, size) {
    this.rows = rows; this.cols = cols;
    this._setSize(size);
    this.board.removeChildren().forEach(c => c.destroy({ children: true }));
    this.fxLayer.removeChildren().forEach(c => c.destroy({ children: true }));
    this.pcont = null; this.pool = null;          // pooled particles died with fxLayer
    this.fliers = null; this.flightLayer = null;  // travelling orbs too
    this._waves = new Map();                      // waveId → { fliers, resolve } (see launch/waitLanding)
    this.cells = new Array(rows * cols);
    const step = this.size + this.gap;
    for (let y = 0; y < rows; y++) {
      for (let x = 0; x < cols; x++) {
        const root = new PIXI.Container();
        root.position.set(x * step + this.size / 2, y * step + this.size / 2);
        const mk = tex => { const s = new PIXI.Sprite(tex); s.anchor.set(0.5); return s; };
        const bg = mk(this.tex.cell);
        const glow = mk(this.tex.glow); glow.blendMode = PIXI.BLEND_MODES.ADD; glow.visible = false; glow.scale.set((this.size * 1.6) / glow.texture.width);
        const border = mk(this.tex.border);
        const hatch = mk(this.tex.hatch); hatch.visible = false;
        hatch.width = hatch.height = this.size * 0.82;
        const lastMv = mk(this.tex.borderThick); lastMv.tint = 0xffd700; lastMv.visible = false;
        const content = new PIXI.Container();
        root.addChild(glow, bg, hatch, border, content, lastMv);
        this.board.addChild(root);
        this.cells[y * cols + x] = { root, bg, border, hatch, glow, content, lastMv, x, y,
          state: { owner: -1, count: 0, blocked: false, critical: false }, pressT: 0, popT: 0, landT: 0 };
      }
    }
    this.applyTheme();
    this.mount();
  }

  _setSize(size) {
    this.size = size;
    const g = parseFloat(getComputedStyle(document.documentElement).getPropertyValue("--cell-gap"));
    this.gap = Number.isFinite(g) ? g : 4;
    const w = this.cols * size + (this.cols - 1) * this.gap;
    const h = this.rows * size + (this.rows - 1) * this.gap;
    this.app.renderer.resize(w, h);
    this.app.view.style.width = w + "px";
    this.app.view.style.height = h + "px";
    if (this.tex) for (const t of Object.values(this.tex)) {
      if (Array.isArray(t)) t.forEach(x => x?.destroy?.(true));
      else t?.destroy?.(true);
    }
    this.tex = makeTextures(this.app, size);
    this._buildSkinTex();
  }

  // ── orb skins ──────────────────────────────────────────────────────────────
  setOrbSkin(id) {
    if (this.skinId === (id || "default")) return;
    this.skinId = id || "default";
    this._buildSkinTex();
    if (this.rows) this.refreshAll();
  }

  _destroySkinTex() {
    if (!this.skin) return;
    const kill = t => t?.destroy?.(true);
    if (this.skin.faces) this.skin.faces.forEach(f => { kill(f.base); kill(f.detail); });
    else { kill(this.skin.base); kill(this.skin.detail); }
    this.skin = null;
  }

  _buildSkinTex() {
    this._destroySkinTex();
    const px = Math.max(24, Math.round(this.size * 1.2)) * 2;   // 2x for crisp downscale
    const art = makeSkinArt(this.skinId, px);
    if (!art) return;                                            // default: built-in orb
    const T = c => PIXI.Texture.from(c);
    this.skin = art.faces
      ? { mode: "counter", faces: art.faces.map(f => ({ base: T(f.base), detail: T(f.detail) })) }
      : { mode: "orb", base: T(art.base), detail: T(art.detail) };
  }

  resize(size) {
    if (!this.rows) return;
    const snap = this.cells.map(c => ({ ...c.state }));
    this.build(this.rows, this.cols, size);
    snap.forEach((s, i) => this.updateCell(i % this.cols, Math.floor(i / this.cols), s, this._ownerColor(s.owner)));
  }

  setPlayers(players) { this.players = players || []; }
  _ownerColor(owner) {
    const c = this.players[owner]?.color;
    return c ? cssColor(c) : 0xcccccc;
  }

  // ── theme ──────────────────────────────────────────────────────────────────
  applyTheme() {
    const cs = getComputedStyle(document.body);
    const wire = document.body.classList.contains("board-wire");
    const cellBg = cs.getPropertyValue("--cell-bg").trim() || "#151515";
    const borderC = cs.getPropertyValue("--border-color").trim() || "#ffffff22";
    const primary = cs.getPropertyValue("--primary").trim() || "#47f2ff";
    this.theme = {
      wire,
      cellBg: cssColor(cellBg), cellBgA: wire ? 0 : cssAlpha(cellBg),
      border: wire ? cssColor(primary) : cssColor(borderC),
      borderA: wire ? 0.85 : Math.max(0.35, cssAlpha(borderC)),
      primary: cssColor(primary),
    };
    for (const c of this.cells) if (c) this._paintBase(c);
  }

  _paintBase(c) {
    const s = c.state, th = this.theme;
    if (s.hidden) {                       // custom-board hole: no tile, no border
      c.bg.visible = false; c.border.visible = false; c.glow.visible = false;
      c.lastMv.visible = false; c.hatch.visible = false;
      return;
    }
    c.border.visible = true;
    if (s.blocked) {                      // wall: dark slab + hatch, readable at a glance
      c.bg.visible = true; c.bg.tint = 0x14161c; c.bg.alpha = th.wire ? 0.6 : 0.95;
      c.border.tint = 0x555b66; c.border.alpha = 0.7;
      c.hatch.visible = true; c.hatch.tint = 0x4a505c; c.hatch.alpha = 0.85;
      c.glow.visible = false;
      return;
    }
    c.hatch.visible = false;
    c.bg.visible = !th.wire;
    c.bg.tint = th.cellBg; c.bg.alpha = th.cellBgA;
    if (s.critical) { c.border.tint = 0xff3b3b; c.border.alpha = 1; }
    else if (s.owner !== -1) { c.border.tint = this._ownerColor(s.owner); c.border.alpha = 0.9; }
    else { c.border.tint = th.border; c.border.alpha = th.borderA; }
    c.glow.visible = s.owner !== -1 && !th.wire;
    if (c.glow.visible) { c.glow.tint = this._ownerColor(s.owner); c.glow.alpha = 0.35; }
  }

  // ── cell content ───────────────────────────────────────────────────────────
  // Settings → Orb Size, read from the same CSS variable the DOM renderer uses.
  orbScale() {
    const v = parseFloat(getComputedStyle(document.documentElement).getPropertyValue("--orb-scale"));
    return isFinite(v) && v > 0 ? v : 1;
  }

  /** Repaint every cell — used when orb size changes mid-match. */
  refreshAll() {
    for (const c of this.cells) {
      if (!c || !c.state) continue;
      this.updateCell(c.x, c.y, { owner: c.state.owner, count: c.state.count, isBlocked: c.state.blocked, critical: c.state.critical },
                      this._ownerColor(c.state.owner));
    }
  }

  // Per-cell sprite pool. Built once, then only toggled/resized/tinted — a long
  // chain used to destroy and re-create hundreds of sprites per second, and the
  // garbage collection behind that is what made big blasts stutter.
  _ensureParts(c) {
    if (c.parts) return c.parts;
    const mkWrap = () => {
      const wrap = new PIXI.Container();
      const s = new PIXI.Sprite(this.tex.orb); s.anchor.set(0.5);
      const d = new PIXI.Sprite(PIXI.Texture.EMPTY); d.anchor.set(0.5); d.visible = false;  // skin detail, untinted
      const m = new PIXI.Sprite(this.tex.marks[0]); m.anchor.set(0.5); m.visible = false;
      wrap.addChild(s, d, m);
      wrap.visible = false;
      return { wrap, s, d, m };
    };
    const o1 = mkWrap(), o2 = mkWrap();
    const bomb = new PIXI.Sprite(this.tex.bomb); bomb.anchor.set(0.5); bomb.visible = false;
    const spark = new PIXI.Sprite(this.tex.spark); spark.anchor.set(0.5); spark.visible = false;
    const bmark = new PIXI.Sprite(this.tex.marks[0]); bmark.anchor.set(0.5); bmark.visible = false;
    c.content.addChild(o1.wrap, o2.wrap, bomb, spark, bmark);
    c.parts = { o1, o2, bomb, spark, bmark };
    c.spark = spark;
    return c.parts;
  }

  updateCell(x, y, data, colorStr) {
    const c = this.cells[y * this.cols + x];
    if (!c) return;
    c.state = { owner: data.owner, count: data.count, blocked: !!data.isBlocked, critical: !!data.critical, hidden: !!data.hidden };
    this._paintBase(c);
    const P = this._ensureParts(c);

    if (c.state.hidden || c.state.blocked || data.count === 0) {
      P.o1.wrap.visible = P.o2.wrap.visible = P.bomb.visible = P.spark.visible = P.bmark.visible = false;
      return;
    }

    const tint = colorStr ? cssColor(colorStr) : this._ownerColor(data.owner);
    const cb = document.body.classList.contains("colorblind-mode") ||
               document.body.classList.contains("many-players");   // 5+ seats: shapes always
    const oS = this.orbScale();
    const M = this.tex.marks.length;
    const markTex = this.tex.marks[((data.owner % M) + M) % M];

    const setOrb = (o, scale, px) => {
      o.wrap.visible = true;
      o.wrap.x = px; o.wrap.y = 0; o.baseX = px;
      const sk = this.skin && this.skin.mode === "orb" ? this.skin : null;
      o.s.texture = sk ? sk.base : this.tex.orb;
      o.s.width = o.s.height = this.size * scale * oS;
      o.s.tint = tint;
      o.d.visible = !!sk;
      if (sk) {
        o.d.texture = sk.detail;
        o.d.width = o.d.height = this.size * scale * oS;
      }
      o.m.visible = cb;
      if (cb) {
        o.m.texture = markTex;
        o.m.width = o.m.height = this.size * scale * oS * 0.6;
      }
    };

    // Counter skins (dice / billiard / atom): ONE face shows the count itself.
    if (this.skin && this.skin.mode === "counter") {
      const face = this.skin.faces[Math.min(4, Math.max(1, data.count)) - 1];
      P.o2.wrap.visible = P.bomb.visible = false;
      const o = P.o1;
      o.wrap.visible = true; o.wrap.x = 0;
      o.s.texture = face.base;
      o.s.width = o.s.height = this.size * 0.86 * oS;
      o.s.tint = tint;
      o.d.visible = true;
      o.d.texture = face.detail;
      o.d.width = o.d.height = this.size * 0.86 * oS;
      o.m.visible = cb;
      if (cb) { o.m.texture = markTex; o.m.width = o.m.height = this.size * 0.32 * oS; }
      const hot = data.count >= 3;                       // fuse spark still warns
      P.spark.visible = hot;
      if (hot) {
        P.spark.position.set(this.size * 0.3, -this.size * 0.34);
        P.spark.width = P.spark.height = this.size * 0.24;
      }
      P.bmark.visible = false;
      return;
    }

    if (data.count >= 3) {
      P.o1.wrap.visible = P.o2.wrap.visible = false;
      P.bomb.visible = true;
      P.bomb.width = P.bomb.height = this.size * 1.05 * oS;
      P.bomb.tint = tint;
      P.spark.visible = true;
      P.spark.position.set(this.size * 0.18, -this.size * 0.42);
      P.spark.width = P.spark.height = this.size * 0.28;
      P.bmark.visible = cb;
      if (cb) {
        P.bmark.texture = markTex;
        P.bmark.width = P.bmark.height = this.size * 0.4;
        P.bmark.position.set(0, this.size * 0.05);
      }
    } else if (data.count === 2) {
      P.bomb.visible = P.spark.visible = P.bmark.visible = false;
      setOrb(P.o1, 0.44, -this.size * 0.22);
      setOrb(P.o2, 0.44, this.size * 0.22);
    } else {
      P.bomb.visible = P.spark.visible = P.bmark.visible = false;
      P.o2.wrap.visible = false;
      setOrb(P.o1, 0.72, 0);
    }
  }

  // ── GPU PARTICLES ──────────────────────────────────────────────────────────
  // Blast sparks as pooled sprites inside the board's own WebGL layer. The old
  // path drew them on a separate full-screen 2D canvas, so every frame of a
  // chain composited two full-screen layers; this draws them in one batch.
  _ensureParticles() {
    if (this.pcont) return;
    const cap = window.__gfxTier === "low" ? 180 : window.__gfxTier === "high" ? 700 : 420;
    this.pcont = new PIXI.ParticleContainer(cap, { position: true, scale: true, tint: true, alpha: true });
    this.fxLayer.addChild(this.pcont);
    this.pool = [];
    for (let i = 0; i < cap; i++) {
      const s = new PIXI.Sprite(this.tex.orb);
      s.anchor.set(0.5);
      // Park every idle particle: invisible, transparent, zero-size and off-canvas.
      // A pooled sprite left at its defaults sits at (0,0) — the board's top-left
      // corner — at full texture size and untinted, which is a white orb ghosting
      // out of that corner if it is ever drawn before its first burst().
      s.visible = false; s.alpha = 0;
      s.width = s.height = 0;
      s.position.set(-9999, -9999);
      this.pcont.addChild(s);
      this.pool.push({ s, life: 0, vx: 0, vy: 0, decay: 0.02 });
    }
    this.pHead = 0;
  }

  /** Spark burst at a SCREEN position (same coordinates the DOM path uses). */
  burst(screenX, screenY, colorStr, count) {
    this._ensureParticles();
    const n = count || (window.__gfxTier === "low" ? 6 : window.__gfxTier === "high" ? 22 : 12);
    const rect = this.app.view.getBoundingClientRect();
    const x = screenX - rect.left, y = screenY - rect.top;
    const tint = cssColor(colorStr);
    for (let i = 0; i < n; i++) {
      this.pHead = (this.pHead + 1) % this.pool.length;
      const p = this.pool[this.pHead];
      const a = Math.random() * Math.PI * 2, v = 1.6 + Math.random() * 3.4;
      p.vx = Math.cos(a) * v; p.vy = Math.sin(a) * v;
      p.grav = 0.14; p.drag = 0.985;
      p.life = 1; p.decay = 0.02 + Math.random() * 0.025;
      const sz = Math.max(3, this.size * (0.09 + Math.random() * 0.06));
      p.s.width = p.s.height = sz;
      p.s.tint = tint; p.s.alpha = 1; p.s.visible = true;
      p.s.position.set(x, y);
    }
  }

  _tickParticles(dt) {
    if (!this.pool) return;
    const S = (window.__blastTime || 1) * dt;          // blast-speed timescale
    for (const p of this.pool) {
      if (p.life <= 0) continue;
      p.life -= p.decay * S;
      if (p.life <= 0) { p.s.visible = false; p.s.alpha = 0; p.s.position.set(-9999, -9999); continue; }
      p.s.x += p.vx * S;
      p.s.y += p.vy * S;
      p.vy += (p.grav ?? 0.14) * S;      // comets fly straight: grav 0
      const dr = p.drag ?? 0.985;
      p.vx *= dr; p.vy *= dr;
      p.s.alpha = p.life;
    }
  }

  /**
   * Orb comets: on an explosion, one bright head + two tail sparks fly from the
   * exploding cell to each neighbour it feeds. targets = [[x,y], ...] cell coords.
   */
  flyOrbs(x, y, targets, colorStr) {
    this._ensureParticles();
    const step = this.size + this.gap;
    const sx = x * step + this.size / 2, sy = y * step + this.size / 2;
    const tint = cssColor(colorStr);
    const F = 9;                                        // ~9 ticks of flight at 100%
    for (const [txc, tyc] of targets) {
      const dx = (txc * step + this.size / 2) - sx, dy = (tyc * step + this.size / 2) - sy;
      for (let k = 0; k < 3; k++) {                     // head + two lagging tail sparks
        this.pHead = (this.pHead + 1) % this.pool.length;
        const p = this.pool[this.pHead];
        const lag = k === 0 ? 1 : k === 1 ? 0.82 : 0.66;
        p.vx = (dx / F) * lag; p.vy = (dy / F) * lag;
        p.grav = 0; p.drag = 1;
        p.life = 1; p.decay = 1 / F;
        const sz = this.size * (k === 0 ? 0.3 : 0.14);
        p.s.width = p.s.height = sz;
        p.s.tint = k === 0 ? tint : 0xffffff;
        p.s.alpha = k === 0 ? 1 : 0.6;
        p.s.visible = true;
        p.s.position.set(sx, sy);
      }
    }
  }

  // ── TRAVELLING ORBS ────────────────────────────────────────────────────────
  // A blast used to be a hard cut: the exploded cell emptied and its neighbours
  // showed the new orb in the same instant, with comets drawn afterwards. Now the
  // orbs themselves fly (ease-out) and game.js repaints a neighbour only when
  // its orb has landed, so motion and state agree. Fliers are real orb sprites
  // (skin base + detail), so Fire / Ice / Electric orbs fly as themselves.
  _ensureFliers() {
    if (this.fliers) return;
    this.flightLayer = new PIXI.Container();
    this.fxLayer.addChild(this.flightLayer);
    const cap = window.__gfxTier === "low" ? 96 : 160;
    this.fliers = [];
    for (let i = 0; i < cap; i++) this._newFlier();
    this.fHead = 0;
  }
  _newFlier() {
    const wrap = new PIXI.Container();
    const s = new PIXI.Sprite(this.tex.orb); s.anchor.set(0.5);
    const d = new PIXI.Sprite(PIXI.Texture.EMPTY); d.anchor.set(0.5); d.visible = false;
    wrap.addChild(s, d);
    wrap.visible = false;
    wrap.position.set(-9999, -9999);
    this.flightLayer.addChild(wrap);
    const f = { wrap, s, d, u: 2, T: 1, sx: 0, sy: 0, tx: 0, ty: 0, size: 0, wave: 0, landed: true };
    this.fliers.push(f);
    return f;
  }

  /**
   * Launch one orb from cell (x,y) to each target cell. `T` is the flight time
   * in ms at 100% blast speed; the ticker scales it by window.__blastTime, so
   * slow motion (and the mega-chain dip) slows the flight itself.
   * Fliers that have landed stay parked on the target until finishWave(waveId)
   * — game.js paints the landed cell first, then calls it, so an orb is never
   * invisible for a frame between "flying" and "in the cell".
   */
  launch(waveId, x, y, targets, colorStr, T, walls = []) {
    this._ensureFliers();
    const step = this.size + this.gap;
    const sx = x * step + this.size / 2, sy = y * step + this.size / 2;
    const tint = cssColor(colorStr);
    const sk = this.skin && this.skin.mode === "orb" ? this.skin : null;
    const size = this.size * 0.5 * this.orbScale();
    let w = this._waves.get(waveId);
    if (!w) { w = { n: 0, resolve: null, promise: null }; w.promise = new Promise(r => { w.resolve = r; }); this._waves.set(waveId, w); }
    const spawn = ([txc, tyc], absorbed) => {
      this.fHead = (this.fHead + 1) % this.fliers.length;
      let f = this.fliers[this.fHead];
      // Pool wrapped onto a flier of THIS wave (25+ cells blowing at once on a
      // crowded board): reusing it would count it twice, the wave would never
      // reach zero and the chain froze for good. Grow the pool instead.
      if (!f.landed && f.wave === waveId) { f = this._newFlier(); this.fHead = this.fliers.length - 1; }
      else if (!f.landed) { const old = this._waves.get(f.wave); if (old) this._settle(old); }   // an older wave: retire it
      f.sx = sx; f.sy = sy;
      f.tx = txc * step + this.size / 2; f.ty = tyc * step + this.size / 2;
      f.u = 0; f.T = Math.max(1, T); f.wave = waveId; f.landed = false; f.size = size; f.absorbed = absorbed;
      f.s.texture = sk ? sk.base : this.tex.orb;
      f.s.width = f.s.height = size; f.s.tint = tint;
      f.d.visible = !!sk;
      if (sk) { f.d.texture = sk.detail; f.d.width = f.d.height = size; }
      f.wrap.position.set(sx, sy); f.wrap.alpha = 1; f.wrap.visible = true;
      w.n++;
    };
    for (const t of targets) spawn(t, false);
    for (const t of walls) spawn(t, true);          // absorbed: flies into the wall and fizzles there
    return w.promise;
  }
  /** Resolves when every flier launched under this waveId has reached its target (or at once if none). */
  waitLanding(waveId) {
    const w = this._waves.get(waveId);
    return w ? w.promise : Promise.resolve();
  }
  /** The landed cells have been painted: hide the parked fliers. */
  finishWave(waveId) {
    const w = this._waves.get(waveId);
    if (!w) return;
    for (const f of this.fliers || []) if (f.wave === waveId) { f.landed = true; f.u = 2; f.wrap.visible = false; f.wrap.position.set(-9999, -9999); }
    this._settle(w);
    this._waves.delete(waveId);
  }
  _settle(w) { w.n = 0; if (w.resolve) { const r = w.resolve; w.resolve = null; r(); } }
  /** Cancel everything in flight (match left mid-chain, board rebuilt). */
  clearFlights() {
    for (const w of this._waves.values()) this._settle(w);
    this._waves.clear();
    for (const f of this.fliers || []) { f.landed = true; f.u = 2; f.wrap.visible = false; f.wrap.position.set(-9999, -9999); }
  }
  _tickFliers(dt) {
    if (!this.fliers) return;
    const S = (window.__blastTime || 1) * dt * (1000 / 60);     // dt is in 60Hz frames → ms
    for (const f of this.fliers) {
      if (f.landed) continue;
      f.u = Math.min(1, f.u + S / f.T);
      const e = 1 - (1 - f.u) * (1 - f.u);                        // ease-out: fast leave, soft landing
      f.wrap.x = f.sx + (f.tx - f.sx) * e;
      f.wrap.y = f.sy + (f.ty - f.sy) * e;
      const sc = f.absorbed ? Math.max(0.05, 1 - f.u * f.u)          // into a wall: shrinks away to nothing
                            : 1 + 0.25 * Math.sin(Math.PI * f.u);   // swells mid-flight
      f.s.width = f.s.height = f.size * sc;
      if (f.d.visible) f.d.width = f.d.height = f.size * sc;
      if (f.absorbed) f.wrap.alpha = Math.max(0, 1 - f.u * 1.15);
      if (f.u >= 1) {
        f.landed = true;                                            // parked on the target until finishWave()
        if (f.absorbed) { f.wrap.visible = false; f.wrap.position.set(-9999, -9999); }
        const w = this._waves.get(f.wave);
        if (w && --w.n <= 0) this._settle(w);
      }
    }
  }
  /** Landing squash on a cell's orbs (not the tile — the tile pop is the explosion). */
  squash(x, y) { const c = this.cells[y * this.cols + x]; if (c) c.landT = 1; }
  /** A few sparks where an orb lands — board coordinates, no layout read. */
  landSpark(x, y, colorStr, n = 3) {
    this._ensureParticles();
    const step = this.size + this.gap;
    const cx = x * step + this.size / 2, cy = y * step + this.size / 2;
    const tint = cssColor(colorStr);
    for (let i = 0; i < n; i++) {
      this.pHead = (this.pHead + 1) % this.pool.length;
      const p = this.pool[this.pHead];
      const a = Math.random() * Math.PI * 2, v = 0.8 + Math.random() * 1.6;
      p.vx = Math.cos(a) * v; p.vy = Math.sin(a) * v;
      p.grav = 0.05; p.drag = 0.96;
      p.life = 1; p.decay = 0.05 + Math.random() * 0.03;
      const sz = Math.max(2, this.size * 0.07);
      p.s.width = p.s.height = sz;
      p.s.tint = tint; p.s.alpha = 1; p.s.visible = true;
      p.s.position.set(cx, cy);
    }
  }

  // ── effects ────────────────────────────────────────────────────────────────
  pop(x, y) { const c = this.cells[y * this.cols + x]; if (c) c.popT = 1; }
  press(x, y, on) { const c = this.cells[y * this.cols + x]; if (c) this._pressAnim(c, on); }
  _pressAnim(c, on) { c.pressT = on ? 1 : 0; if (!on) c.root.scale.set(1); }

  lastMove(x, y) {
    if (this.lastMoveCell) this.lastMoveCell.lastMv.visible = false;
    const c = x >= 0 ? this.cells[y * this.cols + x] : null;
    this.lastMoveCell = c || null;
    if (c) c.lastMv.visible = true;
  }

  hint(x, y) {
    this.hintCell = this.cells[y * this.cols + x] || null;
    this.board.alpha = 1;
    for (const c of this.cells) if (c) c.root.alpha = (c === this.hintCell) ? 1 : 0.25;
  }
  clearHint() {
    if (this.hintCell && this.hintCell.root.destroyed) this.hintCell = null;   // board was rebuilt while a hint was showing
    if (this.hintCell) {
      this.hintCell.root.scale.set(1);
      this.hintCell.lastMv.visible = (this.hintCell === this.lastMoveCell);
      this.hintCell.lastMv.alpha = 1;
    }
    this.hintCell = null;
    for (const c of this.cells) if (c) c.root.alpha = 1;
  }

  setPulseOwner(owner) { this.pulseOwner = (window.__gfxTier === "high" && !document.body.classList.contains("reduce-motion")) ? owner : -1; }

  cellCenter(x, y) {
    const rect = this.app.view.getBoundingClientRect();
    const step = this.size + this.gap;
    return [rect.left + x * step + this.size / 2, rect.top + y * step + this.size / 2];
  }

  // ── ticker ─────────────────────────────────────────────────────────────────
  _tick(dt) {
    this.t += dt;
    this._tickParticles(dt);
    this._tickFliers(dt);
    const low = window.__gfxTier === "low";
    if (!(this._rmN = ((this._rmN || 0) + 1) % 30)) this._rm = document.body.classList.contains("reduce-motion");
    const float = !this._rm;                    // cheap (two sprite positions), so every graphics tier gets it
    const counter = this.skin && this.skin.mode === "counter";
    for (const c of this.cells) {
      if (!c) continue;
      if (c.popT > 0) { c.popT = Math.max(0, c.popT - dt * 0.12 * (window.__blastTime || 1)); c.root.scale.set(1 + 0.14 * Math.sin(Math.PI * (1 - c.popT))); }
      else if (c.pressT > 0) { c.root.scale.set(0.9); }
      else if (c.root.scale.x !== 1) c.root.scale.set(1);
      if (c.landT > 0) {                                         // orbs squash as they land
        c.landT = Math.max(0, c.landT - dt * 0.11 * (window.__blastTime || 1));
        const u = 1 - c.landT;
        c.content.scale.set(1 + 0.22 * Math.sin(Math.PI * u) * (1 - u * 0.4));
      } else if (c.content.scale.x !== 1) c.content.scale.set(1);
      // Orbs float inside their cell: one drifts in a slow loop, two cross each
      // other along the diagonals (an X), quicker when the cell is one from bursting.
      if (float && c.parts && c.state.count > 0 && c.state.count < 3 && !counter && c.parts.o1.wrap.visible) {
        const P = c.parts, ph = this.t * (c.state.critical ? 0.085 : 0.045) + c.x * 1.7 + c.y * 2.3;
        if (c.state.count === 2) {
          const a = this.size * 0.25, s1 = Math.sin(ph), s2 = Math.cos(ph);
          P.o1.wrap.position.set(a * s1, a * s1);
          P.o2.wrap.position.set(-a * s2, a * s2);
        } else {
          const a = this.size * 0.09;
          P.o1.wrap.position.set(a * Math.sin(ph), a * Math.sin(ph * 1.6 + 1));
        }
        c.floated = true;
      } else if (c.floated) {
        c.floated = false;
        if (c.parts) for (const o of [c.parts.o1, c.parts.o2]) o.wrap.position.set(o.baseX || 0, 0);
      }
      if (!low && c.state.count >= 3 && c.spark) {
        c.spark.alpha = 0.55 + 0.45 * Math.sin(this.t * 0.55 + c.x);
        if (window.__gfxTier === "high") c.content.rotation = 0.02 * Math.sin(this.t * 0.5 + c.y);
      }
      if (this.pulseOwner >= 0 && c.state.owner === this.pulseOwner && c.glow.visible) {
        c.glow.alpha = 0.3 + 0.15 * Math.sin(this.t * 0.1 + (c.x + c.y));
      }
    }
    if (this.hintCell && this.hintCell.root.destroyed) this.hintCell = null;
    if (this.hintCell) {
      const k = 1 + 0.1 * Math.sin(this.t * 0.25);
      this.hintCell.root.scale.set(k);
      this.hintCell.lastMv.visible = true;
      this.hintCell.lastMv.alpha = 0.7 + 0.3 * Math.sin(this.t * 0.3);
    }
  }
}
