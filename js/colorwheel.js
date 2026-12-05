// js/colorwheel.js — one simple colour picker for every colour input in the game.
// The phone's own picker shows a wheel plus three Hue / Saturation / Value bars,
// which confused players. This shows only a big colour wheel: tap or drag on it,
// then Done. Angle = hue, distance from the centre = how strong the colour is.

const SIZE = 264;
let overlay = null, canvas, dot, preview, target = null, picked = "#00ffcc";

function hsvToHex(h, s) {
  const f = n => { const k = (n + h / 60) % 6; return Math.round(255 * (1 - s * Math.max(0, Math.min(k, 4 - k, 1)))); };
  return "#" + [f(5), f(3), f(1)].map(v => v.toString(16).padStart(2, "0")).join("");
}
function hexToHs(hex) {
  const m = /^#?([0-9a-f]{6})$/i.exec(hex || ""); if (!m) return [160, 1];
  const n = parseInt(m[1], 16), r = (n >> 16) / 255, g = ((n >> 8) & 255) / 255, b = (n & 255) / 255;
  const max = Math.max(r, g, b), d = max - Math.min(r, g, b);
  let h = 0;
  if (d) h = max === r ? ((g - b) / d) % 6 : max === g ? (b - r) / d + 2 : (r - g) / d + 4;
  return [(h * 60 + 360) % 360, max ? d / max : 0];
}

function drawWheel() {
  const dpr = Math.min(2, window.devicePixelRatio || 1), px = Math.round(SIZE * dpr);
  canvas.width = canvas.height = px;
  const ctx = canvas.getContext("2d"), img = ctx.createImageData(px, px), R = px / 2;
  for (let y = 0; y < px; y++) for (let x = 0; x < px; x++) {
    const dx = x + 0.5 - R, dy = y + 0.5 - R, r = Math.hypot(dx, dy) / R;
    if (r > 1) continue;
    const h = (Math.atan2(dy, dx) * 180 / Math.PI + 360) % 360, hex = hsvToHex(h, r), i = (y * px + x) * 4;
    img.data[i] = parseInt(hex.slice(1, 3), 16); img.data[i + 1] = parseInt(hex.slice(3, 5), 16);
    img.data[i + 2] = parseInt(hex.slice(5, 7), 16);
    img.data[i + 3] = r > 0.985 ? Math.round(255 * (1 - r) / 0.015) : 255;      // soft edge
  }
  ctx.putImageData(img, 0, 0);
}

function show(h, s) {
  picked = hsvToHex(h, s);
  const a = h * Math.PI / 180, R = SIZE / 2;
  dot.style.left = `${R + Math.cos(a) * s * R}px`;
  dot.style.top = `${R + Math.sin(a) * s * R}px`;
  dot.style.background = picked;
  preview.style.background = picked;
  preview.style.boxShadow = `0 0 16px ${picked}`;
}
function pickAt(e) {
  const r = canvas.getBoundingClientRect(), R = r.width / 2;
  const dx = e.clientX - r.left - R, dy = e.clientY - r.top - R;
  show((Math.atan2(dy, dx) * 180 / Math.PI + 360) % 360, Math.min(1, Math.hypot(dx, dy) / R));
}

function build() {
  overlay = document.createElement("div");
  overlay.id = "colorWheelOverlay";
  overlay.innerHTML = `<div class="cw-card" role="dialog" aria-label="Pick a colour">
      <div class="cw-title">Pick a colour</div>
      <div class="cw-wheel"><canvas></canvas><i class="cw-dot"></i></div>
      <div class="cw-row"><span class="cw-preview"></span>
        <button type="button" class="modal-btn secondary cw-cancel">Cancel</button>
        <button type="button" class="modal-btn primary cw-done">Done</button></div>
    </div>`;
  document.body.appendChild(overlay);
  canvas = overlay.querySelector("canvas"); dot = overlay.querySelector(".cw-dot"); preview = overlay.querySelector(".cw-preview");
  drawWheel();
  let down = false;
  canvas.addEventListener("pointerdown", e => { down = true; canvas.setPointerCapture?.(e.pointerId); pickAt(e); });
  canvas.addEventListener("pointermove", e => { if (down) pickAt(e); });
  const up = () => { down = false; };
  canvas.addEventListener("pointerup", up); canvas.addEventListener("pointercancel", up);
  overlay.querySelector(".cw-cancel").addEventListener("click", close);
  overlay.addEventListener("click", e => { if (e.target === overlay) close(); });
  overlay.querySelector(".cw-done").addEventListener("click", () => {
    if (target) {
      target.value = picked;
      target.dispatchEvent(new Event("input", { bubbles: true }));
      target.dispatchEvent(new Event("change", { bubbles: true }));
    }
    close();
  });
}
function close() { if (overlay) overlay.style.display = "none"; target = null; }
export function colorWheelOpen() { return !!overlay && overlay.style.display === "flex"; }
export function closeColorWheel() { close(); }

// Every <input type="color"> opens this wheel instead of the system picker.
export function initColorWheel() {
  document.addEventListener("click", e => {
    const inp = e.target.closest?.('input[type="color"]');
    if (!inp || inp.disabled) return;
    e.preventDefault();
    if (!overlay) build();
    target = inp;
    show(...hexToHs(inp.value));
    overlay.style.display = "flex";
  }, true);
}
