// js/storage.js
const STORAGE_KEY = 'neon_chain_reaction_v1';

// ── XP RANKS ─────────────────────────────────────────────────────────────────
const RANKS = [
    { name: "Rookie",   xp: 0 },
    { name: "Soldier",  xp: 200 },
    { name: "Veteran",  xp: 500 },
    { name: "Pro",      xp: 1000 },
    { name: "Elite",    xp: 2000 },
    { name: "Master",   xp: 4000 },
    { name: "Legend",   xp: 7000 },
];

function getRankIndex(xp) {
    let r = 0;
    for (let i = 0; i < RANKS.length; i++) {
        if (xp >= RANKS[i].xp) r = i;
    }
    return r;
}

// Default State (Now includes settings for Theme)
const defaultData = {
    settings: {
        theme: 'default',
        xp: 0,
        coins: 0
    },
    stats: {
        matches: 0,
        wins: { easy: 0, greedy: 0, hard: 0 },
        losses: 0
    },
    achievements: [] // Array of unlocked achievement IDs
};

// Load Data
export function loadData() {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return defaultData;

    // Merge with defaultData to ensure new fields (like settings) exist 
    // even if the user has old data saved.
    const parsed = JSON.parse(raw);
    return { 
        ...defaultData, 
        ...parsed, 
        settings: { ...defaultData.settings, ...parsed.settings }
    };
}

// Save Data Helper
function saveData(data) {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
}

export function saveTheme(themeClass) {
    const data = loadData();
    data.settings.theme = themeClass;
    saveData(data);
}

export function getSavedTheme() {
    const data = loadData();
    return data.settings.theme;
}

// ── XP FUNCTIONS ──────────────────────────────────────────────────────────────
export function getXPInfo() {
    const data = loadData();
    const xp = data.settings.xp || 0;
    const rankIdx = getRankIndex(xp);
    const rankName = RANKS[rankIdx].name;
    const xpInRank = xp - RANKS[rankIdx].xp;
    const xpToNext = rankIdx < RANKS.length - 1 ? RANKS[rankIdx + 1].xp - RANKS[rankIdx].xp : null;
    const isMax = rankIdx === RANKS.length - 1;
    return { xp, rankName, rankIdx, xpInRank, xpToNext, isMax };
}

export function saveSkin(skin) {
    localStorage.setItem('neon_skin', skin || 'default');
}
export function getSavedSkin() {
    return localStorage.getItem('neon_skin') || 'default';
}
export function saveBlastSkin(skin) {
    localStorage.setItem('neon_blast_skin', skin || 'default');
}
export function getSavedBlastSkin() {
    return localStorage.getItem('neon_blast_skin') || 'default';
}

export function addXP(amount) {
    const data = loadData();
    const prevXP = data.settings.xp || 0;
    const prevRankIdx = getRankIndex(prevXP);
    data.settings.xp = prevXP + amount;
    saveData(data);
    const newRankIdx = getRankIndex(data.settings.xp);
    return {
        xp: data.settings.xp,
        rankName: RANKS[newRankIdx].name,
        prevRankName: RANKS[prevRankIdx].name,
        leveledUp: newRankIdx > prevRankIdx
    };
}
// ── COIN FUNCTIONS ────────────────────────────────────────────────────────────
export function getCoins() {
    const data = loadData();
    return data.settings.coins || 0;
}

// Coin book, for cloud save: { deviceId: { i: coins ever received, o: coins ever spent } }. Both numbers only
// go up, so two phones can be joined without losing coins and without giving spent coins back
// (balance = everything received - everything spent). settings.coins stays the number the game uses.
const LEDGER_KEY = 'neon_coin_ledger', DEVICE_KEY = 'neon_cloud_dev';
export function deviceId() {
    let d = localStorage.getItem(DEVICE_KEY);
    if (!d) { d = Math.random().toString(36).slice(2) + Date.now().toString(36); localStorage.setItem(DEVICE_KEY, d); }
    return d;
}
/** Books a change (call BEFORE the balance is saved). With no arguments: just makes sure the book exists. */
export function bookCoins(received = 0, spent = 0) {
    let l; try { l = JSON.parse(localStorage.getItem(LEDGER_KEY)); } catch { l = null; }
    if (!l || typeof l !== 'object') l = {};
    const id = deviceId();
    // Very first entry: the coins this save already had (versions before 1.2 kept no book).
    const mine = l[id] ||= { i: Object.keys(l).length ? 0 : getCoins(), o: 0 };
    mine.i += received; mine.o += spent;
    localStorage.setItem(LEDGER_KEY, JSON.stringify(l));
}

export function addCoins(amount) {
    bookCoins(amount, 0);
    const data = loadData();
    data.settings.coins = (data.settings.coins || 0) + amount;
    saveData(data);
    return data.settings.coins;
}

export function spendCoins(amount) {
    const data = loadData();
    const current = data.settings.coins || 0;
    if (current < amount) return false;
    bookCoins(0, amount);
    data.settings.coins = current - amount;
    saveData(data);
    return true;
}

export function canClaimDailyCoins() {
    const last = localStorage.getItem('neon_coin_claim');
    if (!last) return true;
    const d = new Date();
    const today = `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`;
    return last !== today;
}

export function claimDailyCoins() {
    if (!canClaimDailyCoins()) return 0;
    const CLAIM_AMOUNT = 25;
    const d = new Date();
    const today = `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`;
    localStorage.setItem('neon_coin_claim', today);
    addCoins(CLAIM_AMOUNT);
    return CLAIM_AMOUNT;
}
// ─────────────────────────────────────────────────────────────────────────────

// Update Stats after a game
export function recordGameEnd(winnerIndex, aiDifficulty) {
    const data = loadData();
    data.stats.matches++;
    
    if (winnerIndex === 0) { // Player (You) won
        if (aiDifficulty && data.stats.wins[aiDifficulty] !== undefined) {
            data.stats.wins[aiDifficulty]++;
        }
    } else {
        data.stats.losses++;
    }
    saveData(data);
    return data.stats;
}

// Check & Unlock Achievement
export function tryUnlockAchievement(id, title, desc) {
    const data = loadData();
    if (!data.achievements.includes(id)) {
        data.achievements.push(id);
        saveData(data);
        showAchievementToast(title, desc);
        return true;
    }
    return false;
}

// ── DAILY CHALLENGE ──────────────────────────────────────────────────────────
function getTodayKey() {
    const d = new Date();
    return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`;
}

export function isDailyCompleted() {
    const data = JSON.parse(localStorage.getItem('neon_daily') || '{}');
    return !!data[getTodayKey()];
}

const dayKey = back => { const d = new Date(); d.setDate(d.getDate() - back);
    return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`; };

// Daily record: data[YYYY-MM-DD] = stars (1-3; older saves hold `true`).
// Streak freeze: every 7th streak day earns one (max 2). Miss exactly one day and
// a freeze is spent automatically, so the streak carries on.
export function completeDailyChallenge(stars = 1) {
    const data = JSON.parse(localStorage.getItem('neon_daily') || '{}');
    const today = getTodayKey();
    if (data[today]) return { streak: data._streak || 1, usedFreeze: false, earnedFreeze: false, freezes: data._freezes || 0 };
    let usedFreeze = false, newStreak = 1;
    if (data._lastDay === dayKey(1)) newStreak = (data._streak || 0) + 1;
    else if (data._lastDay === dayKey(2) && (data._freezes || 0) > 0) {
        data._freezes -= 1; usedFreeze = true; newStreak = (data._streak || 0) + 1;
    }
    const earnedFreeze = newStreak % 7 === 0 && (data._freezes || 0) < 2;
    if (earnedFreeze) data._freezes = (data._freezes || 0) + 1;
    data[today] = Math.max(1, Math.min(3, stars | 0));
    data._streak = newStreak;
    data._lastDay = today;
    localStorage.setItem('neon_daily', JSON.stringify(data));
    return { streak: newStreak, usedFreeze, earnedFreeze, freezes: data._freezes || 0 };
}

export function getDailyStreak() {
    const data = JSON.parse(localStorage.getItem('neon_daily') || '{}');
    if (!data._lastDay) return 0;
    if (data._lastDay === getTodayKey() || data._lastDay === dayKey(1)) return data._streak || 0;
    if (data._lastDay === dayKey(2) && (data._freezes || 0) > 0) return data._streak || 0;   // a freeze will cover yesterday
    return 0;
}
export function getDailyFreezes() {
    return JSON.parse(localStorage.getItem('neon_daily') || '{}')._freezes || 0;
}
// Medal counts from every finished daily: 3★ gold, 2★ silver, 1★ (or an old save) bronze.
export function getDailyMedals() {
    const data = JSON.parse(localStorage.getItem('neon_daily') || '{}');
    const m = { gold: 0, silver: 0, bronze: 0 };
    for (const [k, v] of Object.entries(data)) {
        if (k[0] === '_') continue;
        if (v === 3) m.gold++; else if (v === 2) m.silver++; else m.bronze++;
    }
    return m;
}

// ── LEVEL STARS ──────────────────────────────────────────────────────────────
export function saveLevelStars(levelId, stars) {
    const data = JSON.parse(localStorage.getItem('neon_stars') || '{}');
    const prev = data[levelId] || 0;
    if (stars > prev) {
        data[levelId] = stars;
        localStorage.setItem('neon_stars', JSON.stringify(data));
    }
    return Math.max(prev, stars);
}

// ── Puzzle Mode stars (separate keyspace from saga) ──────────────────────────
export function savePuzzleStars(puzzleId, stars) {
    const data = JSON.parse(localStorage.getItem('neon_puzzle_stars') || '{}');
    const prev = data[puzzleId] || 0;
    if (stars > prev) {
        data[puzzleId] = stars;
        localStorage.setItem('neon_puzzle_stars', JSON.stringify(data));
    }
    return { best: Math.max(prev, stars), first: prev === 0 };
}
export function getAllPuzzleStars() {
    return JSON.parse(localStorage.getItem('neon_puzzle_stars') || '{}');
}

export function getLevelStars(levelId) {
    const data = JSON.parse(localStorage.getItem('neon_stars') || '{}');
    return data[levelId] || 0;
}

export function getAllLevelStars() {
    return JSON.parse(localStorage.getItem('neon_stars') || '{}');
}

// ── REPLAYS ───────────────────────────────────────────────────────────────────
const REPLAYS_KEY = 'neon_replays';
const MAX_REPLAYS = 20;

export function saveReplay(replay) {
    const replays = getReplays();
    replays.unshift(replay);
    if (replays.length > MAX_REPLAYS) replays.length = MAX_REPLAYS;
    localStorage.setItem(REPLAYS_KEY, JSON.stringify(replays));
}

export function getReplays() {
    return JSON.parse(localStorage.getItem(REPLAYS_KEY) || '[]');
}

export function deleteReplay(id) {
    const replays = getReplays().filter(r => r.id !== id);
    localStorage.setItem(REPLAYS_KEY, JSON.stringify(replays));
}

// ── UI: Achievement notification → routed through the on-board info panel ─────
function showAchievementToast(title, desc) {
    document.dispatchEvent(new CustomEvent("chainmarch:achievement", { detail: { title, desc } }));
}