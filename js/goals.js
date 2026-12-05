// js/goals.js — daily objectives, the weekly challenge and mastery ranks.
// Everything is on-device; game.js calls report() at the moments below and pays
// the coins this module says were earned.
//
// Daily: 3 of the 7 objectives are offered each day (picked by the date, the same
// for every player). 15 coins each, +20 for finishing all three.
// Weekly: one bigger goal per week (rotates through 4), 100 coins.
//
// report(event, value):
//   "play"        a match finished (win or lose)      "win"       beat the AI
//   "chain"       value = waves of your chain          "daily"     finished the daily
//   "stars"       value = stars earned on a saga level "puzzle"    solved a puzzle
//   "score"       value = Chain Score of a win         "survival"  value = rounds cleared

const KEY = "neon_goals";

export const DAILY_POOL = [
  { id: "win1",    text: "Win a match against the AI",        ev: "win",    need: 1 },
  { id: "play3",   text: "Play 3 matches",                    ev: "play",   need: 3 },
  { id: "chain5",  text: "Set off a ×5 chain or bigger",      ev: "chain",  need: 1, min: 5 },
  { id: "daily",   text: "Finish today's Daily Challenge",    ev: "daily",  need: 1 },
  { id: "star3",   text: "Earn 3 stars on a Saga level",      ev: "stars",  need: 1, min: 3 },
  { id: "puzzle",  text: "Clear a Survival round",            ev: "survival", need: 1 },   // id kept: Puzzle Mode is halted
  { id: "gradeA",  text: "Get grade A or better (1350+)",     ev: "score",  need: 1, min: 1350 },
];
export const WEEKLY_POOL = [
  { id: "w_win10",   text: "Win 10 matches against the AI",   ev: "win",   need: 10 },
  { id: "w_chain20", text: "Set off 20 chains of ×3 or more", ev: "chain", need: 20, min: 3 },
  { id: "w_stars12", text: "Earn 12 Saga stars",              ev: "stars", need: 12, sum: true },
  { id: "w_daily5",  text: "Finish 5 Daily Challenges",       ev: "daily", need: 5 },
];
export const DAILY_COINS = 15, DAILY_BONUS = 20, WEEKLY_COINS = 100;

const dayNum = (d = new Date()) => Math.floor(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) / 86400000);
const weekNum = (d = new Date()) => Math.floor((dayNum(d) + 3) / 7);       // weeks start on Monday
function hash(n) { let h = n | 0; h = Math.imul(h ^ (h >>> 16), 0x85ebca6b); h = Math.imul(h ^ (h >>> 13), 0xc2b2ae35); return (h ^ (h >>> 16)) >>> 0; }

function todaysIds(day) {
  const idx = DAILY_POOL.map((_, i) => i);
  let h = hash(day + 77);
  for (let i = idx.length - 1; i > 0; i--) { h = hash(h + i); const j = h % (i + 1); [idx[i], idx[j]] = [idx[j], idx[i]]; }
  return idx.slice(0, 3).map(i => DAILY_POOL[i].id);
}

function load() {
  let s; try { s = JSON.parse(localStorage.getItem(KEY)) || {}; } catch { s = {}; }
  const day = dayNum(), week = weekNum();
  if (s.day !== day) { s.day = day; s.daily = Object.fromEntries(todaysIds(day).map(id => [id, 0])); s.dailyBonus = false; }
  if (s.week !== week) { s.week = week; s.weeklyId = WEEKLY_POOL[hash(week) % WEEKLY_POOL.length].id; s.weekly = 0; }
  s.done = s.done || 0;                                   // lifetime goals finished (mastery)
  return s;
}
const save = s => localStorage.setItem(KEY, JSON.stringify(s));

/** Current goals for the UI. */
export function getGoals() {
  const s = load(); save(s);
  const daily = Object.entries(s.daily).map(([id, n]) => { const g = DAILY_POOL.find(x => x.id === id); return { ...g, have: Math.min(n, g.need), done: n >= g.need }; });
  const w = WEEKLY_POOL.find(x => x.id === s.weeklyId);
  const d = new Date(); const daysLeft = 7 - ((d.getDay() + 6) % 7);
  return { daily, weekly: { ...w, have: Math.min(s.weekly, w.need), done: s.weekly >= w.need, daysLeft }, allDaily: daily.every(g => g.done) };
}

/** Record progress. Returns [{ text, coins }] for goals finished by this event. */
export function report(ev, value = 1) {
  const s = load(), out = [];
  const gain = g => g.sum ? value : (g.min && value < g.min ? 0 : 1);
  for (const id of Object.keys(s.daily)) {
    const g = DAILY_POOL.find(x => x.id === id);
    if (!g || g.ev !== ev || s.daily[id] >= g.need) continue;
    s.daily[id] += gain(g);
    if (s.daily[id] >= g.need) { out.push({ text: g.text, coins: DAILY_COINS }); s.done++; }
  }
  if (!s.dailyBonus && Object.entries(s.daily).every(([id, n]) => n >= DAILY_POOL.find(x => x.id === id).need)) {
    s.dailyBonus = true; out.push({ text: "All 3 daily goals", coins: DAILY_BONUS });
  }
  const w = WEEKLY_POOL.find(x => x.id === s.weeklyId);
  if (w && w.ev === ev && s.weekly < w.need) {
    s.weekly += gain(w);
    if (s.weekly >= w.need) { out.push({ text: "Weekly: " + w.text, coins: WEEKLY_COINS }); s.done += 3; }
  }
  save(s);
  return out;
}

/* ── Mastery ──────────────────────────────────────────────────────────────────
   A skill track next to the XP rank: XP rewards time played, Mastery rewards
   what you have actually achieved. Points: 1 per Saga star, 2 per puzzle star,
   3 per daily medal (5 for gold), 2 per goal finished, 10 per survival-best round,
   best Chain Score / 100. */
export const MASTERY = [["Apprentice", 0], ["Adept", 40], ["Expert", 120], ["Master", 280], ["Grandmaster", 520], ["Legend", 900]];
export function masteryInfo() {
  const j = k => { try { return JSON.parse(localStorage.getItem(k)) || {}; } catch { return {}; } };
  const sum = o => Object.values(o).reduce((a, b) => a + (typeof b === "number" ? b : 0), 0);
  const daily = j("neon_daily"); let medals = 0;
  for (const [k, v] of Object.entries(daily)) if (k[0] !== "_") medals += v === 3 ? 5 : 3;
  const rec = j("neon_records"), goals = j(KEY);
  const points = sum(j("neon_stars")) + 2 * sum(j("neon_puzzle_stars")) + medals + 2 * (goals.done || 0)
               + 10 * (rec.survivalBest || 0) + Math.floor((rec.bestScore || 0) / 100);
  let i = 0; MASTERY.forEach(([, min], k) => { if (points >= min) i = k; });
  const next = MASTERY[i + 1];
  return { name: MASTERY[i][0], index: i, points, nextName: next?.[0] || null, toNext: next ? next[1] - points : 0,
           pct: next ? Math.round(((points - MASTERY[i][1]) / (next[1] - MASTERY[i][1])) * 100) : 100 };
}
