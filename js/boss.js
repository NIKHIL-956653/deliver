// js/boss.js — boss mechanics for Saga boss levels.
//
//   CORE    one enemy cell is the boss's core. While the enemy still holds it (or
//           it is empty), it grows one enemy orb at the start of every enemy turn,
//           up to one short of bursting. Capture the cell and the core is destroyed.
//   SHIELD  the core starts behind a shield of 1–3 layers. An orb you blast into a
//           shielded cell is absorbed and strips one layer instead of capturing it.
//           You cannot place directly on a shielded cell either.
//
// Both live on the board cell itself ({ core: true, shield: n }), so undo, resume
// and the AI worker carry them along for free. The markers are drawn on one fixed
// overlay above whichever board is live (GPU canvas or Classic DOM).

export const ENEMY = 1;

// level.boss = { core: [x, y], shield: n } overrides the automatic pick.
export function bossConfig(level, index) {
  if (!level) return null;
  if (level.boss) return level.boss;
  if (!level.isBoss) return null;
  const mine = level.presetOrbs.filter(o => o.player === 0);
  const foes = level.presetOrbs.filter(o => o.player === ENEMY);
  if (!foes.length) return null;
  const far = o => mine.length ? Math.min(...mine.map(m => Math.abs(m.x - o.x) + Math.abs(m.y - o.y))) : 0;
  const core = foes.slice().sort((a, b) => (b.count - a.count) || (far(b) - far(a)))[0];
  const n = index + 1;
  return { core: [core.x, core.y], shield: n >= 150 ? 3 : n >= 80 ? 2 : n >= 20 ? 1 : 0 };
}

export function applyBoss(board, level, index) {
  const cfg = bossConfig(level, index);
  if (!cfg) return null;
  const [x, y] = cfg.core;
  const cell = board[y]?.[x];
  if (!cell || cell.isBlocked) return null;
  cell.core = true;
  if (cfg.shield > 0) cell.shield = cfg.shield;
  return cfg;
}

export function hasBoss(board) {
  for (const row of board) for (const c of row) if (c.core || c.shield > 0) return true;
  return false;
}

// Start of the enemy's turn: every living core grows one orb. Returns the cells that changed.
export function regenCores(board, capOf) {
  const changed = [];
  for (let y = 0; y < board.length; y++)
    for (let x = 0; x < board[y].length; x++) {
      const c = board[y][x];
      if (!c.core || (c.owner !== -1 && c.owner !== ENEMY)) continue;
      if (c.count >= capOf(x, y) - 1) continue;
      c.owner = ENEMY; c.count += 1;
      changed.push([x, y]);
    }
  return changed;
}

// After a move settles: a core cell now held by anyone but the enemy is destroyed.
export function destroyCapturedCores(board) {
  let n = 0;
  for (const row of board) for (const c of row)
    if (c.core && c.owner !== -1 && c.owner !== ENEMY) { c.core = false; c.shield = 0; n++; }
  return n;
}

let layer = null;
function getLayer() {
  if (layer && layer.isConnected) return layer;
  layer = document.createElement("div");
  layer.id = "bossMarks";
  layer.setAttribute("aria-hidden", "true");
  document.body.appendChild(layer);
  return layer;
}
export function clearBossMarks() { if (layer) layer.textContent = ""; }

// boxOf(x, y) → [centreX, centreY, cellSize] in viewport px
export function drawBossMarks(board, boxOf) {
  const L = getLayer();
  L.textContent = "";
  for (let y = 0; y < board.length; y++)
    for (let x = 0; x < board[y].length; x++) {
      const c = board[y][x];
      if (!c.core && !(c.shield > 0)) continue;
      const box = boxOf(x, y);
      if (!box) continue;
      const [cx, cy, s] = box;
      const el = document.createElement("div");
      el.className = "bm" + (c.core ? " bm-core" : "") + (c.shield > 0 ? " bm-shield" : "");
      el.style.left = `${cx - s / 2}px`; el.style.top = `${cy - s / 2}px`;
      el.style.width = el.style.height = `${s}px`;
      if (c.core) el.insertAdjacentHTML("beforeend", `<i class="bm-gem"></i>`);
      if (c.shield > 0) el.insertAdjacentHTML("beforeend",
        `<span class="bm-pips">${"<b></b>".repeat(c.shield)}</span>`);
      L.appendChild(el);
    }
}
