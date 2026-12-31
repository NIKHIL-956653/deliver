// js/menu.js — the main menu around the game: bottom tabs (Shop / Looks / Play), the level or match card in the
// middle, the reward chest, and the Shop page. game.js owns the match itself and passes what is needed here.
import { getXPInfo, getCoins, addCoins, getAllLevelStars, canClaimDailyCoins } from "./storage.js";
import { SAGA_LEVELS } from "./levels.js";
import { nextLevel, fitLevelToScreen, chapterOf, chapterCount, chapterRange, chapterStars, chapterOpen, STARS_TO_OPEN } from "./saga.js";
import { levelPreview, toast } from "./unlocksheet.js";
import { getGoals } from "./goals.js";
import { billingEnabled, billingStatus, priceOf, noAds, buy, refreshBilling, NO_ADS, COIN_PACKS } from "./billing.js";
import { cloudState, cloudSignIn } from "./cloudsave.js";

const $ = id => document.getElementById(id);

/** Icon, label and small text of a square button on the left or right of the menu. */
export function setTile(b, icon, label, small = "") {
  if (!b) return;
  b.innerHTML = `<span class="t-ic"></span><b></b><small></small>`;
  b.children[0].textContent = icon; b.children[1].textContent = label; b.children[2].textContent = small;
}

// ── tabs ─────────────────────────────────────────────────────────────────────
const TAB = { play: "bnHome", shop: "bnShop", looks: "bnLooks" };
export function showPage(name, anchor) {
  document.querySelectorAll(".menu-page").forEach(p => p.classList.toggle("active", p.dataset.page === name));
  for (const [k, id] of Object.entries(TAB)) $(id).classList.toggle("active", k === name);
  $("mainMenu").scrollTop = 0;
  if (name === "shop") {
    renderShop();
    if (billingEnabled() && billingStatus() === "error") refreshBilling();
  }
  if (anchor) $(anchor)?.scrollIntoView({ block: "start" });
}

// ── reward chest: every 500 XP gives 30 coins ────────────────────────────────
export const CHEST_XP = 500, CHEST_COINS = 30;
const K_CHEST = "neon_chest";                        // the XP mark of the last opened chest
function chestMark() {
  const v = parseInt(localStorage.getItem(K_CHEST), 10);
  if (Number.isFinite(v)) return v;
  const xp = getXPInfo().xp;                         // first start of 1.2: counting begins now
  localStorage.setItem(K_CHEST, String(xp));
  return xp;
}
export function renderChest() {
  const have = Math.max(0, getXPInfo().xp - chestMark()), full = have >= CHEST_XP;
  $("chestBtn").classList.toggle("ready", full);
  $("chestText").textContent = full ? "COLLECT!" : `Next chest: ${have} / ${CHEST_XP} XP`;
  $("chestFill").style.width = Math.min(100, have / CHEST_XP * 100) + "%";
  $("chestPrize").textContent = `+${CHEST_COINS} 🪙`;
}
function openChest(onCoins) {
  const mark = chestMark();
  if (getXPInfo().xp - mark < CHEST_XP) { toast(`Win matches and levels: every ${CHEST_XP} XP opens a chest`); return; }
  localStorage.setItem(K_CHEST, String(mark + CHEST_XP));
  addCoins(CHEST_COINS);
  onCoins();
  toast(`🎁 +${CHEST_COINS} coins`);
}

// ── the card in the middle ───────────────────────────────────────────────────
function drawBoard(level) {
  const g = levelPreview(level);
  const w = Math.min(190, window.innerWidth - 190), h = Math.max(110, Math.min(200, (window.innerHeight - 440) * 0.6));
  g.style.width = Math.floor(Math.min(w / level.cols, h / level.rows)) * level.cols + "px";
  $("heroBoard").replaceChildren(g);
}
/** s = { mode, dims: [cols, rows], gridLabel, players, types, wins } */
export function renderHero(s) {
  const stars = getAllLevelStars(), next = nextLevel(stars), start = $("startGameBtn"), seats = $("heroSeats");
  const saga = s.mode === "saga";
  $("allLevelsBtn").style.display = saga ? "" : "none";
  $("playerSettingsContainer").style.display = saga ? "none" : "";
  if (saga) {
    const i = next < 0 ? SAGA_LEVELS.length - 1 : next, level = SAGA_LEVELS[i], c = chapterOf(i);
    $("heroTitle").textContent = next < 0 ? "SAGA" : `LEVEL ${i + 1}`;
    $("heroSub").textContent = next < 0 ? "Every open level is done" : `${level.isBoss ? "💀 Boss · " : ""}${level.name}`;
    drawBoard(fitLevelToScreen(level));
    const have = chapterStars(c, stars), more = c + 1 < chapterCount();
    seats.textContent = more && !chapterOpen(c + 1, stars) ? `⭐ ${have}/${STARS_TO_OPEN} opens levels ${chapterRange(c + 1).join("-")}` : `⭐ ${have} in levels ${chapterRange(c).join("-")}`;
    const who = $("sagaPlayerCountSelect").value, hard = $("sagaAiDifficultySelect").value === "hard";
    $("setupText").textContent = who === "ai" ? `vs ${hard ? "Hard" : "Easy"} AI` : who === "2" ? "1v1, same phone" : "3 players";
    start.textContent = next < 0 ? "🗺 ALL LEVELS" : `▶ LEVEL ${i + 1}`;
  } else {
    const [cols, rows] = s.dims;
    $("heroTitle").textContent = s.mode === "timeAttack" ? "BLITZ" : "QUICK MATCH";
    $("heroSub").textContent = s.wins > 0 ? `${s.wins} win${s.wins === 1 ? "" : "s"} against the AI` : "AI or friends on this phone";
    drawBoard({ cols, rows, blockedCells: [], presetOrbs: [{ x: 0, y: 0, player: 0 }, { x: 1, y: 2, player: 0 }, { x: cols - 1, y: rows - 1, player: 1 }, { x: cols - 2, y: rows - 3, player: 1 }] });
    seats.replaceChildren(...s.players.map((p, i) => {
      const d = document.createElement("span"), t = s.types[i];
      d.className = "seat-dot"; d.style.background = p.color; d.title = p.name;
      d.textContent = t?.type === "ai" ? (t.difficulty === "hard" ? "💀" : "🤖") : (p.name.trim()[0] || "?").toUpperCase() + (/ (\d+)$/.exec(p.name)?.[1] || "");
      return d;
    }));
    $("setupText").textContent = `${s.gridLabel} · ${s.players.length} players`;
    start.textContent = "▶ START";
  }
}

// ── Shop page ────────────────────────────────────────────────────────────────
const node = (tag, cls, text) => { const n = document.createElement(tag); if (cls) n.className = cls; if (text) n.textContent = text; return n; };
function offer(cls, icon, title, sub, price, onTap) {
  const b = node("button", cls); b.type = "button";
  b.append(node("span", "of-ic", icon), node("b", "", title));
  if (sub) b.append(node("small", "", sub));
  b.append(node("span", "of-price", price));
  if (onTap) b.onclick = onTap; else b.disabled = true;
  return b;
}
export function renderShop() {
  const claim = canClaimDailyCoins(), g = getGoals(), price = priceOf(NO_ADS);
  $("shopDot").classList.toggle("on", claim);
  const tile = $("noAdsTile");
  tile.style.display = price && !noAds() ? "" : "none";
  tile.lastElementChild.textContent = price || "";
  const cb = $("shopClaimBtn");
  cb.disabled = !claim;
  cb.textContent = claim ? "🎁 Daily gift: +25 🪙" : "✓ Daily gift taken. Next one tomorrow";
  $("shopGoalsBtn").textContent = `🎯 Daily goals: ${g.daily.filter(x => x.done).length}/3 done`;

  const box = $("shopMoney"), out = [];
  if (noAds()) out.push(offer("of-wide owned", "🚫", "No ads", "Active on this account. Thank you!", "✓"));
  else if (price) out.push(offer("of-wide", "🚫", "No ads", "No more ads between games. One payment, for good.", price, () => buy(NO_ADS)));
  const packs = COIN_PACKS.filter(p => priceOf(p.id));
  if (packs.length) {
    const row = node("div", "of-packs");
    packs.forEach((p, i) => row.append(offer("of-pack", ["🪙", "💰", "🏦"][i] || "🪙", p.coins.toLocaleString("en-US"), "coins", priceOf(p.id), () => buy(p.id))));
    const cloud = cloudState();
    const note = node("div", "ss-note", cloud.signedIn ? "☁ Your coins are saved to your Google Play Games account."
      : cloud.available ? "Sign in with Google Play Games first, so your coins are safe if you change phones or uninstall."
      : "Coins are kept on this phone only. Uninstalling the game removes them.");
    out.push(node("div", "shop-head", "COINS"), row, note);
    if (cloud.available && !cloud.signedIn) { const b = node("button", "shop-row", "☁ Sign in"); b.type = "button"; b.onclick = () => cloudSignIn().then(renderShop); out.push(b); }
  }
  if (billingEnabled()) {
    if (billingStatus() === "loading" && !price && !packs.length) out.push(node("div", "ss-note", "Loading prices from Google Play…"));
    if (billingStatus() === "error") out.push(node("div", "ss-note", "Google Play did not answer. Check your internet connection."));
    if (billingStatus() !== "loading") {
      const b = node("button", "link-btn", billingStatus() === "error" ? "Try again" : "Restore purchases"); b.type = "button";
      b.onclick = async () => { const ok = await refreshBilling(); toast(ok ? (noAds() ? "✓ No ads is active" : "No earlier purchase found") : "Google Play did not answer. Try again later."); };
      out.push(b);
    }
  }
  box.replaceChildren(...out);
}

// ── start-up ─────────────────────────────────────────────────────────────────
/** onCoins: redraw everything that shows coins.  onChange: a match setting changed. */
export function initMenu({ onCoins, onChange, openGoals }) {
  $("bnHome").addEventListener("click", () => showPage("play"));
  $("bnShop").addEventListener("click", () => showPage("shop"));
  $("bnLooks").addEventListener("click", () => showPage("looks"));
  $("coinPill").addEventListener("click", () => showPage("shop"));
  $("noAdsTile").addEventListener("click", () => showPage("shop"));
  $("shopClaimBtn").addEventListener("click", () => $("claimCoinsBtn").click());
  $("shopGoalsBtn").addEventListener("click", openGoals);
  $("chestBtn").addEventListener("click", () => openChest(onCoins));
  document.querySelectorAll("[data-looks]").forEach(b => b.addEventListener("click", () => showPage("looks", b.dataset.looks)));

  const sheet = $("setupSheet"), back = $("setupBackdrop");
  const open = on => { sheet.classList.toggle("active", on); back.classList.toggle("active", on); if (on) sheet.scrollTop = 0; else onChange(); };
  $("setupBtn").addEventListener("click", () => open(true));
  $("setupClose").addEventListener("click", () => open(false));
  $("setupDone").addEventListener("click", () => open(false));
  back.addEventListener("click", () => open(false));
  $("heroSeats").addEventListener("click", () => { if ($("gameModeSelect").value !== "saga") open(true); });
  $("heroBoard").addEventListener("click", () => $("gameModeSelect").value === "saga" ? $("allLevelsBtn").click() : open(true));
  sheet.addEventListener("click", onChange);           // chips and seat buttons
  sheet.addEventListener("input", onChange);           // names and colours
}
