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

// Read a JSON value from localStorage. Damaged or wrong-shaped data must never
// stop the game from starting, so anything unreadable falls back to `fallback`.
export function readJSON(key, fallback) {
    try {
        const v = JSON.parse(localStorage.getItem(key));
        if (v === null || typeof v !== 'object') return fallback;
        if (Array.isArray(v) !== Array.isArray(fallback)) return fallback;
        return v;
    } catch {
        return fallback;
    }
}

const isObj = v => !!v && typeof v === 'object' && !Array.isArray(v);

// Load Data
export function loadData() {
    const raw = localStorage.getItem(STORAGE_KEY);
    let parsed = {};
    if (raw) {
        try { parsed = JSON.parse(raw); } catch { parsed = null; }
        if (!isObj(parsed)) {
            // Keep the unreadable save aside: the next write replaces the main key.
            try { localStorage.setItem(STORAGE_KEY + '_damaged', raw); } catch {}
            parsed = {};
        }
    }
    const stats = isObj(parsed.stats) ? parsed.stats : {};
    // Fresh objects every time: callers change the result before saving it.
    return {
        ...parsed,
        settings: { ...defaultData.settings, ...(isObj(parsed.settings) ? parsed.settings : {}) },
        stats: {
            ...defaultData.stats,
            ...stats,
            wins: { ...defaultData.stats.wins, ...(isObj(stats.wins) ? stats.wins : {}) }
        },
        achievements: Array.isArray(parsed.achievements) ? parsed.achievements : []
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

export function saveColorblindMode(enabled) {
    const data = loadData();
    data.settings.colorblind = !!enabled;
    saveData(data);
}

export function getColorblindMode() {
    const data = loadData();
    return !!data.settings.colorblind;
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

export function addCoins(amount) {
    const data = loadData();
    data.settings.coins = (data.settings.coins || 0) + amount;
    saveData(data);
    return data.settings.coins;
}

export function spendCoins(amount) {
    const data = loadData();
    const current = data.settings.coins || 0;
    if (current < amount) return false;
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
    const data = readJSON('neon_daily', {});
    return !!data[getTodayKey()];
}

const dayKey = back => { const d = new Date(); d.setDate(d.getDate() - back);
    return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`; };

// Daily record: data[YYYY-MM-DD] = stars (1-3; older saves hold `true`).
// Streak freeze: every 7th streak day earns one (max 2). Miss exactly one day and
// a freeze is spent automatically, so the streak carries on.
export function completeDailyChallenge(stars = 1) {
    const data = readJSON('neon_daily', {});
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
    const data = readJSON('neon_daily', {});
    if (!data._lastDay) return 0;
    if (data._lastDay === getTodayKey() || data._lastDay === dayKey(1)) return data._streak || 0;
    if (data._lastDay === dayKey(2) && (data._freezes || 0) > 0) return data._streak || 0;   // a freeze will cover yesterday
    return 0;
}
export function getDailyFreezes() {
    return readJSON('neon_daily', {})._freezes || 0;
}
// Medal counts from every finished daily: 3★ gold, 2★ silver, 1★ (or an old save) bronze.
export function getDailyMedals() {
    const data = readJSON('neon_daily', {});
    const m = { gold: 0, silver: 0, bronze: 0 };
    for (const [k, v] of Object.entries(data)) {
        if (k[0] === '_') continue;
        if (v === 3) m.gold++; else if (v === 2) m.silver++; else m.bronze++;
    }
    return m;
}

// ── LEVEL STARS ──────────────────────────────────────────────────────────────
export function saveLevelStars(levelId, stars) {
    const data = readJSON('neon_stars', {});
    const prev = data[levelId] || 0;
    if (stars > prev) {
        data[levelId] = stars;
        localStorage.setItem('neon_stars', JSON.stringify(data));
    }
    return Math.max(prev, stars);
}

// ── Puzzle Mode stars (separate keyspace from saga) ──────────────────────────
export function savePuzzleStars(puzzleId, stars) {
    const data = readJSON('neon_puzzle_stars', {});
    const prev = data[puzzleId] || 0;
    if (stars > prev) {
        data[puzzleId] = stars;
        localStorage.setItem('neon_puzzle_stars', JSON.stringify(data));
    }
    return { best: Math.max(prev, stars), first: prev === 0 };
}
export function getAllPuzzleStars() {
    return readJSON('neon_puzzle_stars', {});
}

export function getLevelStars(levelId) {
    const data = readJSON('neon_stars', {});
    return data[levelId] || 0;
}

export function getAllLevelStars() {
    return readJSON('neon_stars', {});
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
    return readJSON(REPLAYS_KEY, []);
}

export function deleteReplay(id) {
    const replays = getReplays().filter(r => r.id !== id);
    localStorage.setItem(REPLAYS_KEY, JSON.stringify(replays));
}

// ── UI: Achievement notification → routed through the on-board info panel ─────
function showAchievementToast(title, desc) {
    document.dispatchEvent(new CustomEvent("chainmarch:achievement", { detail: { title, desc } }));
}