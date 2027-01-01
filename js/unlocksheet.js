// js/unlocksheet.js — the bottom sheet shown when a locked theme, skin or level is tapped.
// openUnlock({ icon, title, sub, note, preview, price, coins, onTry, tryLabel, onBuy })
//   onTry  (optional) one-game trial, free or for an ad     onBuy  pay with coins
//   onMore (optional) "Get more coins", shown only when the player is short
let sheet = null, back = null;

function build() {
  back = document.createElement("div"); back.id = "unlockBackdrop"; back.className = "ul-backdrop";
  sheet = document.createElement("div"); sheet.id = "unlockSheet"; sheet.className = "ul-sheet";
  sheet.setAttribute("role", "dialog"); sheet.setAttribute("aria-modal", "true");
  sheet.innerHTML = `<button id="unlockClose" class="ul-close" type="button" aria-label="Close">×</button>
    <div class="ul-icon"></div><div class="ul-title"></div><div class="ul-sub"></div>
    <div class="ul-preview"></div><div class="ul-note"></div>
    <button id="unlockTry" class="ul-btn ul-try" type="button"></button>
    <button id="unlockBuy" class="ul-btn ul-buy" type="button"></button>
    <div class="ul-coins"></div>
    <button id="unlockMore" class="link-btn" type="button">🪙 Get more coins</button>`;
  document.body.append(back, sheet);
  back.onclick = closeUnlock;
  sheet.querySelector("#unlockClose").onclick = closeUnlock;
}

export function openUnlock(o) {
  if (!sheet) build();
  const q = s => sheet.querySelector(s);
  q(".ul-icon").textContent = o.icon || "🔒";
  q(".ul-title").textContent = o.title;
  q(".ul-sub").textContent = o.sub || "";
  q(".ul-note").textContent = o.note || "";
  q(".ul-preview").replaceChildren(...(o.preview ? [o.preview] : []));
  const t = q("#unlockTry"), b = q("#unlockBuy"), short = o.price - o.coins;
  t.style.display = o.onTry ? "" : "none";
  t.textContent = o.tryLabel || "▶ Try free for 1 game";
  t.disabled = !!o.tryDisabled;
  t.onclick = () => { closeUnlock(); o.onTry(); };
  b.textContent = `🔓 Unlock for ${o.price} 🪙`;
  b.disabled = short > 0;
  b.onclick = () => { b.onclick = null; closeUnlock(); o.onBuy(); };     // one tap = one purchase
  q(".ul-coins").textContent = short > 0 ? `You have ${o.coins} 🪙. ${short} more needed.` : `You have ${o.coins} 🪙.`;
  const more = q("#unlockMore");
  more.style.display = short > 0 && o.onMore ? "" : "none";
  more.onclick = () => { closeUnlock(); o.onMore(); };
  requestAnimationFrame(() => { back.classList.add("active"); sheet.classList.add("active"); });
}
export function closeUnlock() { back?.classList.remove("active"); sheet?.classList.remove("active"); }

/** Small picture of a level's board. */
export function levelPreview(level) {
  const g = document.createElement("div");
  g.className = "ul-board";
  g.style.gridTemplateColumns = `repeat(${level.cols}, 1fr)`;
  g.style.width = `min(${Math.round(150 * Math.min(1.4, level.cols / level.rows))}px, 70vw)`;
  const wall = new Set(level.blockedCells.map(([x, y]) => `${x},${y}`));
  const orb = new Map(level.presetOrbs.map(o => [`${o.x},${o.y}`, o.player]));
  for (let y = 0; y < level.rows; y++) for (let x = 0; x < level.cols; x++) {
    const c = document.createElement("i"), k = `${x},${y}`;
    c.className = wall.has(k) ? "w" : orb.has(k) ? "p" + orb.get(k) : "";
    g.appendChild(c);
  }
  return g;
}

let toastEl = null, toastT = 0;
/** One-line message that also shows on the menu and over Settings (the in-game info panel does not). */
export function toast(msg) {
  if (!toastEl) { toastEl = document.createElement("div"); toastEl.id = "unlockToast"; toastEl.className = "cloud-toast"; document.body.appendChild(toastEl); }
  toastEl.textContent = msg; toastEl.classList.add("show");
  clearTimeout(toastT); toastT = setTimeout(() => toastEl.classList.remove("show"), 3200);
}
