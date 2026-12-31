// js/billing.js — real-money purchases through Google Play. Play app only (NEON_BUILD.billing);
// on the website, in the tester app and on iPhone nothing is sold and nothing here does anything.
// Native side: android/.../BillingPlugin.java.
//
// The product IDs below must be created in Play Console (Monetize > Products > One-time products) with
// exactly these names. A product that does not exist there yet is simply not shown in the Shop.
//   no_ads      removes the ads BETWEEN games, for good. "Watch an ad" buttons stay: the player chooses those.
//   coins_*     coin packs, can be bought again and again.
//
// Safe order for coins: add them, remember the purchase token, then tell Google the pack is used ("consume").
// If the app dies in between, the next start finds the purchase again and the token stops a second payout.
import { addCoins } from "./storage.js";

export const NO_ADS = "no_ads";
export const COIN_PACKS = [
  { id: "coins_500", coins: 500 },
  { id: "coins_1500", coins: 1500 },
  { id: "coins_4000", coins: 4000 },
];
const K_NO_ADS = "neon_no_ads", K_TOKENS = "neon_iap_tokens";
const BUILD = window.NEON_BUILD || {};
const cap = window.Capacitor;
const plugin = (cap?.isNativePlatform?.() && BUILD.billing) ? cap.Plugins?.PlayBilling : null;

const prices = {};                                   // product id -> "₹149.00", from Google Play
let status = plugin ? "loading" : "off";             // off | loading | ready | error
let emit = () => {}, news = 0;                       // news: purchases heard so far

export const billingEnabled = () => !!plugin;
export const billingStatus = () => status;
export const priceOf = id => prices[id] || null;
/** Remembered on the phone, so it also holds offline; Google Play corrects it whenever it answers. */
export const noAds = () => !!plugin && localStorage.getItem(K_NO_ADS) === "1";

function tokens() { try { const t = JSON.parse(localStorage.getItem(K_TOKENS)); return Array.isArray(t) ? t : []; } catch { return []; } }
const warn = (where, e) => console.warn("[billing]", where, e?.code ?? "", e?.message || String(e));

// list = what Google Play says was bought. complete = it is the full list, not just the newest purchase.
function settle(list, complete, fresh = false) {
  let ownsNoAds = false;
  for (const p of list) {
    if (p.pending) { if (!complete && fresh) emit("pending"); continue; }      // cash / slow payment: nothing is given yet
    if (p.ids.includes(NO_ADS)) {
      ownsNoAds = true;
      if (!p.acknowledged) plugin.acknowledge({ token: p.token }).catch(e => warn("acknowledge", e));   // retried at the next start
      if (!noAds()) { localStorage.setItem(K_NO_ADS, "1"); emit("no_ads"); }
    }
    const coins = COIN_PACKS.filter(c => p.ids.includes(c.id)).reduce((n, c) => n + c.coins, 0) * (p.quantity || 1);
    if (coins > 0) {
      const seen = tokens();
      if (!seen.includes(p.token)) {
        addCoins(coins);
        localStorage.setItem(K_TOKENS, JSON.stringify([...seen, p.token].slice(-200)));
        emit("coins", coins);
      }
      plugin.consume({ token: p.token }).catch(e => warn("consume", e));   // retried at the next start
    }
  }
  if (complete && !ownsNoAds && noAds()) { localStorage.removeItem(K_NO_ADS); emit("change"); }   // refunded
}

/** Ask Google Play for prices and for everything this player owns. Also used by "Restore purchases". */
export async function refreshBilling() {
  if (!plugin) return false;
  if (status !== "ready") { status = "loading"; emit("change"); }
  try {
    const before = news, list = (await plugin.purchases()).purchases;
    settle(list, before === news);                   // something was bought meanwhile: this list may be older than that
    const { products } = await plugin.products({ ids: [NO_ADS, ...COIN_PACKS.map(c => c.id)] });
    for (const id of Object.keys(prices)) delete prices[id];
    for (const p of products) prices[p.id] = p.price;
    status = "ready";
  } catch (e) { warn("refresh", e); if (status !== "ready") status = "error"; emit("change"); return false; }
  emit("change");
  return true;
}

/** Opens Google's payment sheet. The result arrives through onEvent. */
export async function buy(id) {
  if (!plugin || !prices[id]) return;
  try { await plugin.buy({ id }); }
  catch (e) {
    warn("buy", e);
    if (String(e?.code) === "7") { await refreshBilling(); return; }   // already owned: pick it up
    emit("failed");
  }
}

/** onEvent(type, value): "coins" (n) | "no_ads" | "pending" | "failed" | "change" (redraw the Shop) */
export function initBilling(onEvent) {
  if (!plugin) return;
  emit = onEvent;
  plugin.addListener("purchases", ({ code, purchases }) => {
    news++;
    if (code === 0) { settle(purchases, false, true); emit("change"); }
    else if (code === 7) refreshBilling();
    else if (code !== 1) emit("failed");                              // 1 = the player closed the sheet
  });
  document.addEventListener("visibilitychange", () => { if (!document.hidden) refreshBilling(); });
  refreshBilling();
}
