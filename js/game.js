/* js/game.js - Final Release (Fast Physics + Fixed Walls) */

import { playSound, toggleMute, isSoundMuted } from "./sound.js";
import { capacity, neighbors, drawCell } from "./board.js";
import { buildPlayerSettings } from "./player.js";
import { makeAIMove, getProfessionalHint, rankMoves, chooseBySkill } from "./ai.js";
import { spawnParticles, spawnShockwave, spawnVoidCollapse, spawnPulse, spawnRipple, spawnVoidImplosion, spawnMegaBlast, triggerShake, triggerFlash, triggerGlitch, triggerHeat, setBackgroundPulse,
         spawnArc, spawnElemental, spawnHearts } from "./fx.js";
import { recordGameEnd, tryUnlockAchievement, loadData, saveTheme, getSavedTheme,
         isDailyCompleted, completeDailyChallenge, getDailyStreak, getDailyFreezes, getDailyMedals,
         saveLevelStars, getLevelStars, getAllLevelStars,
         savePuzzleStars, getAllPuzzleStars,
         addXP, getXPInfo, saveSkin, getSavedSkin,
         saveBlastSkin, getSavedBlastSkin,
         getCoins, addCoins, spendCoins,
         canClaimDailyCoins, claimDailyCoins,
         saveColorblindMode, getColorblindMode,
         saveReplay, getReplays, deleteReplay, readJSON } from "./storage.js";
import { SAGA_LEVELS, TEST_LEVEL_COUNT } from "./levels.js";
import { initColorWheel } from "./colorwheel.js";
import { initAds, adBreak, adsEnabled, adsPrivacyOptionsRequired, showAdPrivacyOptions, showRewarded, rewardsLeft } from "./ads.js";
import { PUZZLES } from "./puzzles.js";
import { haptic, hapticsEnabled, setHaptics, hapticsSupported } from "./haptics.js";
import { track, reportError, timer as trackTimer } from "./analytics.js";
import { shareResult } from "./sharecard.js";
import { initBoardEditor, seats as boardSeats } from "./boardeditor.js";
import { GPUBoard } from "./renderer.js";
import { reviewAfterWin } from "./review.js";
import { getGoals, report as reportGoal, masteryInfo } from "./goals.js";
import { celebrate, stopCelebration } from "./celebrate.js";
import { ENEMY as BOSS_ENEMY, applyBoss, hasBoss, regenCores, destroyCapturedCores, drawBossMarks, clearBossMarks } from "./boss.js";
import { currentSeason, completeSeasonBoard, SEASON_AI_LABEL, BOARD_COINS, PACK_BONUS } from "./seasons.js";
import { getGhost, saveGhost, encodeGhost, decodeGhost } from "./ghost.js";
import { chainScore, gradeFor, submitWin, getRecords, scoreLineHTML, submitSurvival } from "./records.js";
import { markAiMove, clearAiMark, markThreats, markTarget, clearMoveMarks, clearThreatMarks, reduceMotion, setReduceMotion, applyReduceMotion } from "./movemark.js";
import { startClip, stopClip, hasClip, dropClip, shareClip, currentClip,
         clipsSupported, clipsEnabled, setClipsEnabled } from "./clip.js";
import { remindersSupported, remindersEnabled, setReminders,
         refreshStreakReminder, nudgeIfAtRisk } from "./notify.js";
// 🧪 VIRTUAL PVP · TESTING PHASE 1 — remove this import (and all online* hooks) at release
import { initOnline, onlineActive, onlineMySlot, onlineSendMove, onlineLeave, onlineTurnChanged } from "./online.js";
window.neonTrack = track;
import { isPremium, onEntitlementChange, refreshEntitlement, purchasePremium, restorePurchases,
         getOfferings, isMockBilling, setMockPremium, getOwnedSkins, addOwnedSkin,
         canUseTheme, canUseOrbSkin, canUseBlastSkin, PREMIUM_BENEFITS, COIN_SKINS } from "./premium.js";
import { submitScore, fetchLeaderboard, LEADERBOARD_ENABLED } from "./leaderboard.js";
import { initMatrix, drawMatrix, stopMatrix, triggerMatrixFlash, matrixSettings, setMatrixGlow } from "./matrix.js";
import { initMagma, drawMagma, stopMagma, magmaSettings as lavaRainSettings } from "./magma.js";
import { startAmbient, stopAmbient, triggerLightning } from "./ambient.js";
import { ORB_SKIN_DEFS } from "./orbskins.js";
import { initCloudSave, cloudSignIn, cloudSaveNow, cloudState } from "./cloudsave.js";

const $ = s => document.querySelector(s);
const boardEl = $("#board");
const statusText = $("#statusText");
const turnBadge = $("#turnBadge");
const gridSelect = $("#gridSelect");
const undoBtn = $("#undoBtn");
const soundBtn = $("#soundBtn");
const playerCountSelect = $("#playerCountSelect");
const modeSelect = document.getElementById("gameModeSelect");
const timerContainer = document.getElementById("timerContainer");
const timeLeftSpan = document.getElementById("timeLeft");
const territoryMeter = document.getElementById("territoryMeter");
const gameModal = document.getElementById("gameModal");
const modalTitle = document.getElementById("modalTitle");
const modalBody = document.getElementById("modalBody");
const modalReplayBtn = document.getElementById("modalReplayBtn");
const modalMenuBtn = document.getElementById("modalMenuBtn");
const modalSkipBtn = document.getElementById("modalSkipBtn");

let rows = 9, cols = 9, players = [], playerTypes = [];
let current = 0, board = [], playing = true, firstMove = [], history = [];
let scores = [], movesMade = 0, mode = "normal", timer = null;
let timeLimit = 120, timeLeft = timeLimit;
// Play build starts each match with 3 hints; website + tester builds keep 1000 for testing.
const START_HINTS = (window.NEON_BUILD || {}).lockLevels ? 3 : 1000;
let aiTimeout = null, hintsRemaining = START_HINTS, lastMove = null;
let aiWorker = null, aiMoveId = 0;
let aiCrashes = 0;           // AI thread crashes this session: 2 fresh threads, then main-thread AI
let sagaCurrentLevel = 0;
let sagaConsecutiveFails = 0;
let isDailyMode = false;
let hintsUsed = 0;
let playerMoves = 0;         // human (player 0) moves this game — used for saga stars
let resolving = false;       // true while a chain reaction is animating (blocks input/undo/timer)
// Bumped whenever a match starts or is abandoned. A chain that is still animating
// when the player leaves checks this after every await and stops — otherwise its
// tail used to run advanceTurn() inside the NEXT match (the AI moved first).
let matchGen = 0;
// No reply from the AI thread in this long = it's dead. Scaled by board size so a
// slow phone thinking hard on 12×12 isn't mistaken for a dead thread
// (7×7 ≈ 8s, 9×9 ≈ 11s, 12×12 ≈ 15s — real thinks measured at 0.1–1.8s on desktop).
const aiWatchdogMs = () => Math.round(5000 + rows * cols * 70);
let aiWatchdog = 0;
let hintJob = null;          // 💡 search running in its own worker (see useHint)
function newMatchGen() { stopCelebration(); matchGen++; matchBestChain = 0; clearMoveMarks(); document.getElementById("aiMoveLog")?.classList.remove("show"); resolving = false; clearTimeout(aiWatchdog); cancelHint(); gpu?.clearFlights?.(); }
let replayCurrentId = null;  // id of the replay being watched (for Restart)
let turnsSinceHint = 0;      // adaptive: how long since the player last asked for help
let lastNudgeTurn = -99;     // adaptive: avoid nagging every turn
let mercyDebug = false;      // set true in console (window.mercyDebug = true) to log AI skill
let gameCount = parseInt(localStorage.getItem("gameCount") || "0", 10);

// ── REPLAY STATE ──────────────────────────────────────────────────────────────
let replayRecord = null;   // records current game for saving
let isReplaying = false;   // true when watching a replay
let replayMoves = [];      // moves being replayed
let replayIndex = 0;
let replayPaused = false;
let replaySpeedMs = 800;
let replayTimer = null;
// ─────────────────────────────────────────────────────────────────────────────

// Set by js/build-flags.js (web) or the Android flavor's copy of it (play / tester).
const BUILD = window.NEON_BUILD || {};
const RANKS_HIDDEN = true;   // online ranks not ready — tab and "Submit Score" stay hidden until they are
let localMagmaSettings = { lavaActive: true, heatActive: true };

function init() {
  initMatrix();
  initMagma();

  $("#startGameBtn")?.addEventListener("click", startGame);
  document.getElementById("resumeBtn")?.addEventListener("click", resumeMatch);
  document.getElementById("discardResumeBtn")?.addEventListener("click", () => { track("match_discard"); clearSavedMatch(); });
  document.addEventListener("pointerdown", e => { if (e.target.closest(".mode-card, .chip, .bn, .tile, .btn, .modal-btn, .daily-cta, .ss-tab")) haptic("tap"); }, { passive: true });
  $("#backBtn")?.addEventListener("click", backToMenu);
  undoBtn?.addEventListener("click", undoMove);

  if (soundBtn) soundBtn.textContent = isSoundMuted() ? "🔇" : "🔊";
  soundBtn?.addEventListener("click", () => {
    soundBtn.textContent = toggleMute() ? "🔇" : "🔊";
  });

  $("#hintBtn")?.addEventListener("click", useHint);
  $("#watchAdBtn")?.addEventListener("click", watchHintAd);
  document.querySelectorAll(".ad-coins-btn").forEach(b => b.addEventListener("click", watchCoinAd));
  $("#closeAdBtn")?.addEventListener("click", () => {
    document.getElementById("adModal").style.display = "none";
  });

  document.getElementById("closeLevelSelectBtn")?.addEventListener("click", () => {
    document.getElementById("levelSelectModal").style.display = "none";
    backToMenu();
  });

  playerCountSelect?.addEventListener("change", () => {
    const n = parseInt(playerCountSelect.value, 10);
    setupPlayers(n);
    recommendGrid(n);
  });

  modeSelect?.addEventListener("change", handleModeChange);

  modalReplayBtn?.addEventListener("click", () => {
    closeModal();
    resetGame();
  });

  modalMenuBtn?.addEventListener("click", () => {
    closeModal();
    backToMenu();
  });

  document.getElementById("lcNext")?.addEventListener("click", () => {
    hideLevelComplete();
    sagaCurrentLevel = Math.min(sagaCurrentLevel + 1, SAGA_LEVELS.length - 1);
    adBreak(() => resetGame());
  });
  document.getElementById("lcRetry")?.addEventListener("click", () => { hideLevelComplete(); adBreak(() => resetGame()); });
  document.getElementById("lcMenu")?.addEventListener("click", () => { hideLevelComplete(); backToMenu(); });

  document.getElementById("modalNextBtn")?.addEventListener("click", () => {
    sagaCurrentLevel = Math.min(sagaCurrentLevel + 1, SAGA_LEVELS.length - 1);
    closeModal();
    adBreak(() => resetGame());
  });

  modalSkipBtn?.addEventListener("click", () => {
    closeModal();
    showInterstitialAd(() => skipSagaLevel());
  });

  document.getElementById("sagaSkipBtn")?.addEventListener("click", () => {
    showInterstitialAd(() => skipSagaLevel());
  });

  document.getElementById("dailyChallengeBtn")?.addEventListener("click", startDailyChallenge);
  document.getElementById("puzzleBtn")?.addEventListener("click", () => {
    renderPuzzleSelect();
    document.getElementById("puzzleSelectModal").style.display = "flex";
  });
  document.getElementById("closePuzzleSelectBtn")?.addEventListener("click", () => {
    document.getElementById("puzzleSelectModal").style.display = "none";
  });
  document.getElementById("puzzleRetryBtn")?.addEventListener("click", () => startPuzzle(currentPuzzleIdx, true));
  document.getElementById("pzRetry")?.addEventListener("click", () => startPuzzle(currentPuzzleIdx, true));
  document.getElementById("pzNext")?.addEventListener("click", () => startPuzzle(currentPuzzleIdx + 1));
  document.getElementById("pzMenu")?.addEventListener("click", backToMenu);

  updateDailyUI();
  updateXPBar();
  updateMenuHints();
  updateCoinDisplay();

  // ── AI WEB WORKER ─────────────────────────────────────────────────────────
  aiWorker = spawnAIWorker();
  // ─────────────────────────────────────────────────────────────────────────

  // Stats + achievements
  document.getElementById("statsBtn")?.addEventListener("click", openStatsModal);
  document.getElementById("achievementsBtn")?.addEventListener("click", openAchievementModal);
  document.getElementById("claimCoinsBtn")?.addEventListener("click", () => {
    const earned = claimDailyCoins();
    if (earned > 0) updateCoinDisplay();
  });
  document.getElementById("closeStatsBtn")?.addEventListener("click", () => {
    document.getElementById("statsModal").style.display = "none";
  });
  document.getElementById("statsToAchievementsBtn")?.addEventListener("click", () => {
    document.getElementById("statsModal").style.display = "none";
    openAchievementModal();
  });
  document.getElementById("closeAchievementBtn")?.addEventListener("click", () => {
    document.getElementById("achievementModal").style.display = "none";
  });

  // Also open achievements from menu footer via a shortcut on the stats modal
  // Orb skin: load saved + render selector
  const savedSkin = getSavedSkin();
  const skinExists = SKINS.some(s => s.id === savedSkin);        // retired skins fall back cleanly
  if (savedSkin && savedSkin !== "default" && skinExists && canUseOrbSkin(savedSkin)) document.body.classList.add(savedSkin);
  else if (savedSkin && savedSkin !== "default") saveSkin("default");
  if (!canUseBlastSkin(getSavedBlastSkin())) saveBlastSkin("default");
  renderSkinSelector();
  renderBlastSkinSelector();
  initPremiumUI();

  window.addEventListener("resize", refitBoard);

  document.getElementById("sagaPlayerCountSelect")?.addEventListener("change", e => {
    const wrapper = document.getElementById("sagaAiDifficultyWrapper");
    if (wrapper) wrapper.style.display = e.target.value === "ai" ? "" : "none";
  });

  // ORB SIZE — persisted, applies to both renderers, repaints immediately.
  const ORB_KEY = "neon_orb_scale";
  function applyOrbScale(mult, save) {
    document.documentElement.style.setProperty("--orb-scale", mult);
    if (save) localStorage.setItem(ORB_KEY, mult);
    document.querySelectorAll("#orbSizePills .size-pill").forEach(b =>
      b.classList.toggle("active", b.dataset.mult === String(mult)));
    if (gpu) gpu.refreshAll();          // GPU sprites need a repaint; CSS reflows itself
  }
  applyOrbScale(localStorage.getItem(ORB_KEY) || "1.0", false);
  document.querySelectorAll("#orbSizePills .size-pill").forEach(btn => {
    btn.addEventListener("click", () => applyOrbScale(btn.dataset.mult, true));
  });

  const themeSelect = $("#themeSelect");
  const sidebarThemeSelect = document.getElementById("sidebarThemeSelect");
  const savedTheme = getSavedTheme();

  if (savedTheme) {
    const known = savedTheme === "default" || THEME_IDS.includes(savedTheme);   // retired theme → Neon
    const t = known && canUseTheme(savedTheme) ? savedTheme : "default";
    if (!known) saveTheme("default");
    applyTheme(t);
    if (themeSelect) themeSelect.value = t;
    if (sidebarThemeSelect) sidebarThemeSelect.value = t;
  }

  themeSelect?.addEventListener("change", e => {
    if (!tryTheme(e.target.value)) { e.target.value = currentThemeId(); return; }
    if (sidebarThemeSelect) sidebarThemeSelect.value = e.target.value;
  });

  sidebarThemeSelect?.addEventListener("change", e => {
    if (!tryTheme(e.target.value)) { e.target.value = currentThemeId(); return; }
    if (themeSelect) themeSelect.value = e.target.value;
    openSidebar(); // refresh sidebar controls to match new theme
  });

  // --- SIDEBAR ---
  $("#sidebarToggle")?.addEventListener("click", openSidebar);
  $("#closeSidebar")?.addEventListener("click", () => {
    document.getElementById("systemSidebar").classList.remove("active");
  });

  // Matrix controls
  document.getElementById("toggleRain")?.addEventListener("click", e => {
    matrixSettings.rainOn = !matrixSettings.rainOn;
    e.currentTarget.classList.toggle("active", matrixSettings.rainOn);
    e.currentTarget.textContent = matrixSettings.rainOn ? "RAIN: ON" : "RAIN: OFF";
    matrixSettings.rainOn ? drawMatrix() : stopMatrix();
  });
  const MATRIX_MODE_KEY = "neon_matrix_mode", MATRIX_MODES = ["kanji", "binary", "mixed"];
  const applyMatrixMode = m => {
    matrixSettings.mode = MATRIX_MODES.includes(m) ? m : "kanji";
    matrixSettings.japaneseOn = matrixSettings.mode !== "binary";
    localStorage.setItem(MATRIX_MODE_KEY, matrixSettings.mode);
    const b = document.getElementById("toggleSymbols");
    if (b) b.textContent = "MODE: " + matrixSettings.mode.toUpperCase();
  };
  applyMatrixMode(localStorage.getItem(MATRIX_MODE_KEY) || "kanji");
  document.getElementById("toggleSymbols")?.addEventListener("click", () => {
    applyMatrixMode(MATRIX_MODES[(MATRIX_MODES.indexOf(matrixSettings.mode) + 1) % MATRIX_MODES.length]);
    track("matrix_mode", { mode: matrixSettings.mode });
  });
  const RAIN_GLOW_KEY = "neon_rain_glow";
  const rgEl = document.getElementById("rainGlow"), rgVal = document.getElementById("rainGlowVal");
  const applyRainGlow = v => { setMatrixGlow(v); if (rgEl) rgEl.value = v; if (rgVal) rgVal.textContent = v + "%"; };
  applyRainGlow(parseInt(localStorage.getItem(RAIN_GLOW_KEY) ?? "40", 10) || 40);
  rgEl?.addEventListener("input", () => { localStorage.setItem(RAIN_GLOW_KEY, rgEl.value); applyRainGlow(parseInt(rgEl.value, 10)); });
  document.getElementById("toggleFlash")?.addEventListener("click", e => {
    matrixSettings.flashOn = !matrixSettings.flashOn;
    e.currentTarget.classList.toggle("active", matrixSettings.flashOn);
    e.currentTarget.textContent = matrixSettings.flashOn ? "FLASH: ON" : "FLASH: OFF";
  });


  // Magma controls
  document.getElementById("toggleLava")?.addEventListener("click", e => {
    localMagmaSettings.lavaActive = !localMagmaSettings.lavaActive;
    e.currentTarget.classList.toggle("active", localMagmaSettings.lavaActive);
    e.currentTarget.textContent = localMagmaSettings.lavaActive ? "LAVA: ON" : "LAVA: OFF";
    if (localMagmaSettings.lavaActive) {
      document.body.classList.add("lava-active");
      lavaRainSettings.rainOn = true;
      drawMagma();
    } else {
      document.body.classList.remove("lava-active");
      stopMagma();
    }
  });
  document.getElementById("toggleHeat")?.addEventListener("click", e => {
    localMagmaSettings.heatActive = !localMagmaSettings.heatActive;
    e.currentTarget.classList.toggle("active", localMagmaSettings.heatActive);
    e.currentTarget.textContent = localMagmaSettings.heatActive ? "HEAT: ON" : "HEAT: OFF";
  });

  initGPU();
  const rKey = "neon_renderer";
  document.querySelectorAll(".chips[data-for=rendererMode] .chip").forEach(ch => {
    ch.classList.toggle("active", (localStorage.getItem(rKey) || "gpu") === ch.dataset.value);
    ch.addEventListener("click", () => {
      if ((localStorage.getItem(rKey) || "gpu") === ch.dataset.value) return;
      localStorage.setItem(rKey, ch.dataset.value);
      track("renderer_switch", { to: ch.dataset.value });
      location.reload();                       // clean swap; an unfinished match resumes from autosave
    });
  });
  if (!GPUBoard.available()) document.getElementById("rendererSection")?.remove();

  handleModeChange();

  // ── LEADERBOARD ────────────────────────────────────────────────────────────
  document.getElementById("leaderboardBtn")?.addEventListener("click", openLeaderboardModal);
  document.getElementById("closeLeaderboardBtn")?.addEventListener("click", () => {
    document.getElementById("leaderboardModal").style.display = "none";
  });
  document.getElementById("lbModeTab")?.addEventListener("change", openLeaderboardModal);
  document.getElementById("lbGridFilter")?.addEventListener("change", openLeaderboardModal);
  document.getElementById("lbRefreshBtn")?.addEventListener("click", openLeaderboardModal);
  // Show/hide leaderboard submit button in win modal based on config
  const lbModalBtn = document.getElementById("modalLeaderboardBtn");
  if (lbModalBtn && !LEADERBOARD_ENABLED) lbModalBtn.style.display = "none";
  // ─────────────────────────────────────────────────────────────────────────

  // ── REPLAY CONTROLS ────────────────────────────────────────────────────────
  document.getElementById("replaysBtn")?.addEventListener("click", openReplaysModal);
  document.getElementById("closeReplaysBtn")?.addEventListener("click", () => {
    document.getElementById("replaysModal").style.display = "none";
  });
  document.getElementById("replayPlayBtn")?.addEventListener("click", () => {
    replayPaused = !replayPaused;
    updateReplayUI();
    if (!replayPaused) replayStep();
  });
  document.getElementById("replayStepBtn")?.addEventListener("click", () => {
    if (!isReplaying || replayIndex >= replayMoves.length) return;
    replayPaused = true;
    clearTimeout(replayTimer);
    const { x, y } = replayMoves[replayIndex++];
    updateReplayUI();
    makeMove(x, y);
  });
  document.getElementById("replayRestartBtn")?.addEventListener("click", () => {
    const replays = getReplays();
    const current_replay = replays.find(r => r.id === replayCurrentId);
    if (current_replay) {
      clearTimeout(replayTimer);
      startReplayPlayback(current_replay);
    }
  });
  document.getElementById("replayExitBtn")?.addEventListener("click", stopReplay);
  document.querySelectorAll(".replay-speed-btn").forEach(btn => {
    btn.addEventListener("click", () => {
      document.querySelectorAll(".replay-speed-btn").forEach(b => b.classList.remove("active"));
      btn.classList.add("active");
      replaySpeedMs = parseInt(btn.dataset.ms, 10);
    });
  });
  // ─────────────────────────────────────────────────────────────────────────

  // ── COLORBLIND MODE ────────────────────────────────────────────────────────
  const cbToggle = document.getElementById("colorblindToggle");
  if (getColorblindMode()) {
    document.body.classList.add("colorblind-mode");
    if (cbToggle) cbToggle.textContent = "COLORBLIND: ON";
    if (cbToggle) cbToggle.classList.add("active");
  }
  cbToggle?.addEventListener("click", () => {
    const on = document.body.classList.toggle("colorblind-mode");
    cbToggle.textContent = on ? "COLORBLIND: ON" : "COLORBLIND: OFF";
    cbToggle.classList.toggle("active", on);
    saveColorblindMode(on);
    paintAll(); // re-render orbs with/without patterns
  });
  // ─────────────────────────────────────────────────────────────────────────
}

// ── PREMIUM ───────────────────────────────────────────────────────────────────
// Every theme the game knows. Adding one = a body class here, CSS, a swatch in
// index.html, and (optionally) an ambient canvas in applyTheme().
// Dec 2026: Cyber, Minimal, Flatline, Clockwork, Wood, Metal, CRT Arcade and
// Blueprint were retired (Nikhil's pick). A saved retired theme falls back to Neon.
const THEME_IDS = [
  "theme-matrix", "theme-magma", "theme-electric", "theme-ice", "theme-void",
  "theme-ocean", "theme-synthwave", "theme-sakura", "theme-amoled",
  "theme-aurora", "theme-nebula", "theme-royal", "theme-circuit",   // added 2026-12
];
function currentThemeId() {
  return THEME_IDS.find(c => document.body.classList.contains(c)) || "default";
}
// Apply a theme if allowed, else show the paywall. Returns true when applied.
function tryTheme(t) {
  if (!canUseTheme(t)) { openPaywall("theme", t); return false; }
  applyTheme(t);
  saveTheme(t);
  return true;
}

function paintPremiumLocks() {
  const prem = isPremium();
  document.querySelectorAll(".theme-sw").forEach(s => s.classList.toggle("locked", !canUseTheme(s.dataset.theme)));
  document.body.classList.toggle("is-premium", prem);
  const badge = document.getElementById("premiumBadge");
  if (badge) { badge.textContent = prem ? "★ PREMIUM" : "★ Go Premium"; badge.classList.toggle("on", prem); }
  const devT = document.getElementById("devPremiumToggle");
  if (devT) { devT.textContent = prem ? "PREMIUM (TEST): ON" : "PREMIUM (TEST): OFF"; devT.classList.toggle("active", prem); }
}

function initPremiumUI() {
  // Dev toggle only where there is no real billing (web / localhost)
  const devWrap = document.getElementById("devPremiumWrap");
  if (devWrap) devWrap.style.display = isMockBilling() && !BUILD.noAds ? "" : "none";
  if (BUILD.noAds) { const b = document.getElementById("premiumBadge"); if (b) b.style.display = "none"; }
  // Pre-release: hide what isn't finished. Ranks (online leaderboard) everywhere;
  // the test-only online rooms inside the Android app.
  const lb = document.getElementById("leaderboardBtn"); if (lb && RANKS_HIDDEN) lb.style.display = "none";
  if (BUILD.noAds) { const v = document.getElementById("vpvpBtn"); if (v) v.style.display = "none"; }
  document.getElementById("devPremiumToggle")?.addEventListener("click", () => setMockPremium(!isPremium()));
  // Board style: wireframe (default, theme shows through) or tiles
  const bsKey = "neon_board_style";
  const applyBoardStyle = s => { document.body.classList.toggle("board-wire", s !== "tiles"); localStorage.setItem(bsKey, s); document.querySelectorAll(".chips[data-for=boardStyle] .chip").forEach(ch => ch.classList.toggle("active", ch.dataset.value === s)); gpu?.applyTheme(); refitBoard(); };
  applyBoardStyle(localStorage.getItem(bsKey) || "tiles");   // default: the original tile board; "wire" is the optional lines look
  document.querySelectorAll(".chips[data-for=gfxTier] .chip").forEach(ch => ch.addEventListener("click", () => { localStorage.setItem(GFX_KEY, ch.dataset.value); applyGfx(); perfTourAdvance(); }));
  const bsEl = document.getElementById("blastSpeed"), bsVal = document.getElementById("blastSpeedVal");
  if (bsEl) {
    bsEl.value = blastSpeed(); bsVal.textContent = blastSpeed() + "%";
    bsEl.addEventListener("input", () => { localStorage.setItem(BLAST_KEY, bsEl.value); bsVal.textContent = bsEl.value + "%"; syncBlastTime(); runSpeedPreview(); });
    bsEl.addEventListener("change", () => track("blast_speed", { value: bsEl.value }));
  }
  const cgEl = document.getElementById("cellGap"), cgVal = document.getElementById("cellGapVal");
  applyCellGap(cellGap());
  if (cgEl) {
    cgEl.value = cellGap(); cgVal.textContent = cellGap() + "px";
    cgEl.addEventListener("input", () => { localStorage.setItem(GAP_KEY, cgEl.value); cgVal.textContent = cgEl.value + "px"; applyCellGap(parseInt(cgEl.value, 10)); });
  }
  document.getElementById("sidebarToggle")?.addEventListener("click", () => setTimeout(perfTourOnSettingsOpen, 350));
  document.getElementById("menuSettingsBtn")?.addEventListener("click", () => setTimeout(perfTourOnSettingsOpen, 350));
  document.getElementById("closeSidebar")?.addEventListener("click", perfTourEnd);
  document.getElementById("themeSwatches")?.addEventListener("click", () => setTimeout(perfTourEnd, 400));
  document.getElementById("perfNoteClose")?.addEventListener("click", dismissPerfNote);
  document.getElementById("perfNoteOpen")?.addEventListener("click", () => { dismissPerfNote(); document.getElementById("sidebarToggle")?.click(); });
  applyGfx();
  document.querySelectorAll(".chips[data-for=boardStyle] .chip").forEach(ch => ch.addEventListener("click", () => applyBoardStyle(ch.dataset.value)));
  // Phones: default to the tall 6×9 board (fills a portrait screen, ~45% bigger cells than 9×9)
  if (IS_TOUCH && !localStorage.getItem("neon_grid_touched") && gridSelect) { gridSelect.value = "6x9"; gridSelect.dispatchEvent(new Event("change")); }
  gridSelect?.addEventListener("change", () => localStorage.setItem("neon_grid_touched", "1"));
  document.getElementById("goalsBtn")?.addEventListener("click", openGoalsModal);
  document.getElementById("survivalBtn")?.addEventListener("click", () => startSurvival(1));
  document.getElementById("labBtn")?.addEventListener("click", startLab);
  document.getElementById("seasonBtn")?.addEventListener("click", openSeasonModal);
  updateSeasonButton();
  updateGoalsButton();
  // Reduce motion: still last-move marker, no screen shake / flash / board pulse.
  applyReduceMotion();
  const atb = document.getElementById("aiThinkingToggle");
  if (atb) {
    const paintAT = () => { const on = showAiThinking(); atb.textContent = on ? "SHOW AI THREATS: ON" : "SHOW AI THREATS: OFF"; atb.classList.toggle("active", on); };
    atb.addEventListener("click", () => { localStorage.setItem(AI_THINK_KEY, showAiThinking() ? "0" : "1"); paintAT(); });
    paintAT();
  }
  const rmb = document.getElementById("reduceMotionToggle");
  if (rmb) {
    const paintRM = () => { rmb.textContent = reduceMotion() ? "REDUCE MOTION: ON" : "REDUCE MOTION: OFF"; rmb.classList.toggle("active", reduceMotion()); };
    rmb.addEventListener("click", () => { setReduceMotion(!reduceMotion()); paintRM(); });
    paintRM();
  }
  const hb = document.getElementById("hapticsToggle");
  if (hb) {
    const paintH = () => { hb.textContent = hapticsEnabled() ? "HAPTICS: ON" : "HAPTICS: OFF"; hb.classList.toggle("active", hapticsEnabled()); };
    if (!hapticsSupported()) hb.closest(".ss-section").style.display = "none";
    hb.addEventListener("click", () => { setHaptics(!hapticsEnabled()); paintH(); });
    paintH();
  }
  // Streak reminder — permission is only ever asked on this tap, never on load.
  const rb = document.getElementById("streakRemindToggle");
  if (rb) {
    const paintR = () => {
      const on = remindersEnabled();
      rb.textContent = on ? "REMINDER: ON" : "REMINDER: OFF";
      rb.classList.toggle("active", on);
    };
    if (!remindersSupported()) rb.closest(".ss-section").style.display = "none";
    rb.addEventListener("click", async () => {
      rb.disabled = true;
      const want = !remindersEnabled();
      const got = await setReminders(want);
      rb.disabled = false;
      paintR();
      if (want && !got) postInfoMsg("Notifications are blocked for this app", "#ff8800", 3000);
      else if (got) { postInfoMsg("Reminder on", "#00ffcc", 1800); syncStreakReminder(); }
    });
    paintR();
  }
  // Chain clips — hidden entirely where the browser can't record the canvas.
  const cb = document.getElementById("clipToggle");
  if (cb) {
    const paintC = () => {
      const on = clipsEnabled();
      cb.textContent = on ? "CHAIN CLIPS: ON" : "CHAIN CLIPS: OFF";
      cb.classList.toggle("active", on);
    };
    if (!clipsSupported(document.createElement("canvas")))
      document.getElementById("clipSection").style.display = "none";
    cb.addEventListener("click", () => { setClipsEnabled(!clipsEnabled()); paintC(); });
    paintC();
  }
  document.getElementById("premiumBadge")?.addEventListener("click", () => { if (!isPremium()) openPaywall("menu"); });
  document.getElementById("paywallClose")?.addEventListener("click", closePaywall);
  document.getElementById("paywallBackdrop")?.addEventListener("click", closePaywall);
  document.getElementById("paywallRestore")?.addEventListener("click", async () => {
    const r = await restorePurchases();
    postInfoMsg(r?.ok ? "✓ Premium restored" : "No purchase found", r?.ok ? "#00ffcc" : "#ff8800", 2500);
    if (r?.ok) closePaywall();
  });
  document.getElementById("paywallBuy")?.addEventListener("click", async () => {
    const plan = document.querySelector(".pw-plan.active")?.dataset.plan || "monthly";
    const btn = document.getElementById("paywallBuy");
    btn.disabled = true; btn.textContent = "…";
    const r = await purchasePremium(plan);
    track(r?.ok ? "purchase_success" : "purchase_fail", { plan, reason: _paywallPending?.reason });
    btn.disabled = false; btn.textContent = "Start Premium";
    if (r?.ok) { closePaywall(); postInfoMsg("★ Welcome to Premium!", "#ffd700", 3000); }
  });
  document.querySelectorAll(".pw-plan").forEach(p => p.addEventListener("click", () => {
    document.querySelectorAll(".pw-plan").forEach(x => x.classList.toggle("active", x === p));
  }));
  const list = document.getElementById("paywallBenefits");
  if (list) list.innerHTML = PREMIUM_BENEFITS.map(b => `<li><span>${b.icon}</span>${b.text}</li>`).join("");

  onEntitlementChange(prem => {
    paintPremiumLocks();
    renderSkinSelector();
    renderBlastSkinSelector();
    if (!prem) {                                  // subscription lapsed → back to free defaults
      if (!canUseTheme(currentThemeId())) tryTheme("default");
      if (!canUseOrbSkin(getSavedSkin())) applySkin("default");
      if (!canUseBlastSkin(getSavedBlastSkin())) applyBlastSkin("default");
    }
  });
  paintPremiumLocks();
  refreshEntitlement();                           // async: native shell answers here on Android
  document.addEventListener("visibilitychange", () => { if (!document.hidden) refreshEntitlement(); });
}

let _paywallPending = null;
async function openPaywall(reason = "menu", itemId = "") {
  _paywallPending = { reason, itemId };
  track("paywall_open", { reason, item: itemId });
  const sheet = document.getElementById("paywallSheet");
  if (!sheet) return;
  const title = document.getElementById("paywallTitle");
  if (title) title.textContent = reason === "theme" ? "Unlock every theme" : reason === "skin" ? "Unlock every skin" : "Go Premium";
  const offers = await getOfferings();
  const wrap = document.getElementById("paywallPlans");
  if (wrap) wrap.innerHTML = offers.map((o, i) => `
    <button type="button" class="pw-plan${i === offers.length - 1 ? " active" : ""}" data-plan="${o.id}">
      <span class="pw-plan-title">${o.title}</span><span class="pw-plan-price">${o.price}</span>${o.badge ? `<span class="pw-badge">${o.badge}</span>` : ""}
    </button>`).join("");
  wrap?.querySelectorAll(".pw-plan").forEach(p => p.addEventListener("click", () => {
    wrap.querySelectorAll(".pw-plan").forEach(x => x.classList.toggle("active", x === p));
  }));
  sheet.classList.add("active");
  document.getElementById("paywallBackdrop")?.classList.add("active");
}
function closePaywall() {
  document.getElementById("paywallSheet")?.classList.remove("active");
  document.getElementById("paywallBackdrop")?.classList.remove("active");
  _paywallPending = null;
}

function openSidebar() {
  document.getElementById("systemSidebar").classList.add("active");
  document.getElementById("matrixSidebarControls").style.display = "none";
  document.getElementById("magmaSidebarControls").style.display = "none";

  if (document.body.classList.contains("theme-matrix"))
    document.getElementById("matrixSidebarControls").style.display = "block";
  else if (document.body.classList.contains("theme-magma"))
    document.getElementById("magmaSidebarControls").style.display = "block";

  // Sync sidebar theme dropdown with current theme
  const current = currentThemeId();
  const sidebarThemeSelect = document.getElementById("sidebarThemeSelect");
  if (sidebarThemeSelect) sidebarThemeSelect.value = current;
}

function applyTheme(t) {
  track("theme_apply", { theme: t });
  setTimeout(() => gpu?.applyTheme(), 0);
  document.body.classList.remove(...THEME_IDS, "scanlines-active", "lava-active", "bg-meteors");

  stopMatrix();
  stopMagma();
  stopAmbient();

  if (t === "theme-matrix") {
    document.body.classList.add("theme-matrix");
    matrixSettings.rainOn = true; drawMatrix();
  } else if (t === "theme-magma") {
    document.body.classList.add("theme-magma");
    if (localMagmaSettings.lavaActive) {
      document.body.classList.add("lava-active");
      lavaRainSettings.rainOn = true;
      drawMagma();
    }
  } else if (t === "theme-electric") {                 // Storm: rain + lightning on big waves
    document.body.classList.add(t);
    startAmbient("rain");
  } else if (t === "theme-ocean") {
    document.body.classList.add(t);
    startAmbient("bubbles");
  } else if (t === "theme-sakura") {
    document.body.classList.add(t);
    startAmbient("petals");
  } else if (t === "theme-synthwave") {
    document.body.classList.add(t);
    startAmbient("stars");
  } else if (["theme-aurora", "theme-nebula", "theme-royal", "theme-circuit"].includes(t)) {
    document.body.classList.add(t);
    startAmbient(t.slice(6));
  } else if (THEME_IDS.includes(t)) {
    document.body.classList.add(t);
  } else {
    document.body.classList.add("bg-meteors");
    startAmbient("meteors");                           // Neon (default): meteor rain so the background is not empty
  }
}

let levelTimer = null;
function startGame() {
  gameCount++;
  track("game_start_click", { mode, grid: gridSelect?.value, players: players.length, ai: playerTypes.some(p => p?.type === "ai") });
  localStorage.setItem("gameCount", gameCount.toString());

  document.getElementById("mainMenu").style.display = "none";
  document.getElementById("gameView")?.classList.add("active");

  if (mode === "saga") {
    showLevelSelect();
    return;
  }

  seasonRun = null;
  useMenuRoster();
  if (!playerTypes || playerTypes.length === 0) {
    const count = parseInt(playerCountSelect.value, 10) || 2;
    setupPlayers(count);
  }

  startAfterAdBreak();
}

function backToMenu() {
  newMatchGen();
  if (onboarding) { finishOnboarding(true); document.getElementById("onboardCard")?.style.setProperty("display", "none"); }
  customLayout = null;
  onlineLeave();                                 // 🧪 vpvp: no-op unless in a room
  if (mode === "online") mode = "normal";
  if (mode === "survival") {
    mode = document.getElementById("gameModeSelect")?.value || "normal";
    document.getElementById("sagaObjective")?.classList.remove("active");
    useMenuRoster();
  }
  updateGoalsButton();
  updateSeasonButton();
  clearBossMarks();
  friendGhost = null; activeGhost = null;
  if (seasonRun) { seasonRun = null; useMenuRoster(); }
  if (mode === "lab") {
    mode = document.getElementById("gameModeSelect")?.value || "normal";
    document.getElementById("labBar")?.style.setProperty("display", "none");
    const hb = document.getElementById("hintBtn"); if (hb) hb.style.display = "";
    document.getElementById("sagaObjective")?.classList.remove("active");
    useMenuRoster();
  }
  if (mode === "puzzle") {
    mode = document.getElementById("gameModeSelect")?.value || "normal";
    document.getElementById("puzzleHud").style.display = "none";
    document.getElementById("puzzleModal").style.display = "none";
    const hb = document.getElementById("hintBtn"); if (hb) hb.style.display = "";
    document.getElementById("sagaObjective")?.classList.remove("active");
  }
  if (undoBtn) undoBtn.style.display = "";
  hideLevelComplete();
  playing = false;
  isDailyMode = false;
  clearTimeout(aiTimeout);
  stopTimer();
  closeModal();
  updateDailyUI();
  updateXPBar();
  updateMenuHints();
  updateCoinDisplay();
  document.getElementById("gameView")?.classList.remove("active");
  document.getElementById("mainMenu").style.display = "flex";
  boardEl.innerHTML = "";
}

// The menu's roster (names, colours, human/AI) lives in these two arrays. Saga,
// puzzles, replays and online rooms swap in rosters of their own; every match
// started from the menu switches back, so a saga "You vs Enemy" can't leak into
// Quick Match (it did: after any saga level, Quick Match silently became vs AI).
let menuPlayers = null, menuTypes = null;
function useMenuRoster() {
  if (menuPlayers) { players = menuPlayers; playerTypes = menuTypes; }
}
function setupPlayers(count) {
  useMenuRoster();
  buildPlayerSettings(count, players, playerTypes, () => {}, () => {}, current);
  menuPlayers = players; menuTypes = playerTypes;
  applyCrowdRules();
}

// With five or more seats, colour alone stops being readable — every orb wears
// its owner's shape from here on, whatever the accessibility setting says.
function applyCrowdRules() {
  document.body.classList.toggle("many-players", players.length >= 5);
  if (gpu) gpu.refreshAll();
}

// Each player needs room to breathe; nine cells a head is the floor. Returns the
// smallest listed grid that fits, or null when the current one is already fine.
// Smart default: a board size that suits the player count, until the player
// picks a size themselves (then their choice always wins).
let gridBeforeFit = null;
function setGridValue(v) {
  gridSelect.value = v;
  document.querySelectorAll('.chips[data-for="gridSelect"] .chip')
    .forEach(ch => ch.classList.toggle("active", ch.dataset.value === v));
}
function recommendGrid(n) {
  if (!gridSelect) return;
  // 3+ players: the board is shaped to fill the screen. Any size can still be picked after.
  if (n >= 3) { if (gridSelect.value !== "fit") { gridBeforeFit = gridSelect.value; setGridValue("fit"); } return; }
  if (gridSelect.value === "fit") { setGridValue(gridBeforeFit || (IS_TOUCH ? "6x9" : "9x9")); return; }
  if (localStorage.getItem("neon_grid_touched")) return;
  setGridValue(IS_TOUCH ? "6x9" : "9x9");
}

// "Fit screen": columns by player count, rows from the shape of the screen, so
// the board uses all the room under the top bar (taller boards on phones).
let fitDims = "";
function fitGrid(n) {
  const W = window.innerWidth - 12, H = window.innerHeight - 150;
  const narrow = n <= 3 ? 6 : n === 4 ? 7 : n <= 6 ? 8 : 9;
  const portrait = H >= W;
  const short = portrait ? W : H, long = portrait ? H : W;
  const cell = Math.min(88, (short * 0.94) / narrow);
  let other = Math.floor((long * 0.97) / cell);
  other = Math.max(narrow, Math.min(narrow * 2, other));
  while (narrow * other < n * 9) other++;
  return portrait ? [narrow, other] : [other, narrow];
}

function gridForPlayers(n) {
  const need = n * 9;
  const opts = [[6,6],[6,9],[9,9],[8,12],[12,12]];
  if (cols * rows >= need) return null;
  for (const [c, r] of opts) if (c * r >= need) return `${c}x${r}`;
  return "12x12";
}

// ── DAILY CHALLENGE ─────────────────────────────────────────────────────────
// One level per calendar day (local time), same for everyone on that date.
// The old formula only ever produced 6 levels (24, 49, 74, ...), repeating every
// 6 days. Now: hash of the day number (murmur3 finalizer), skipping the first 5
// "Test" showcase levels.
function getDailyLevelIndex(d = new Date()) {
  let h = Math.floor(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) / 86400000) | 0;
  h = Math.imul(h ^ (h >>> 16), 0x85ebca6b);
  h = Math.imul(h ^ (h >>> 13), 0xc2b2ae35);
  h = (h ^ (h >>> 16)) >>> 0;
  const first = Math.min(TEST_LEVEL_COUNT, SAGA_LEVELS.length - 1);
  return first + (h % (SAGA_LEVELS.length - first));
}

function updateDailyUI() {
  const streak = getDailyStreak();
  const completed = isDailyCompleted();
  const streakEl = document.getElementById("streakDisplay");
  const btn = document.getElementById("dailyChallengeBtn");
  if (streakEl) {
    const fz = getDailyFreezes(), md = getDailyMedals();
    const medals = [md.gold && `🥇${md.gold}`, md.silver && `🥈${md.silver}`, md.bronze && `🥉${md.bronze}`].filter(Boolean).join(" ");
    const bits = [streak > 0 && `🔥 ${streak} day streak!`, fz > 0 && `🧊 ${fz} freeze${fz > 1 ? "s" : ""}`, medals].filter(Boolean);
    streakEl.textContent = bits.join("  ·  ");
    streakEl.style.display = bits.length ? "" : "none";
  }
  if (btn) {
    btn.disabled = completed;
    btn.textContent = completed ? "✓ Done — Come back tomorrow!" : "⚡ Daily Challenge";
  }
}

function startDailyChallenge() {
  if (isDailyCompleted()) return;
  track("daily_start", { streak: getDailyStreak() });
  isDailyMode = true;
  mode = "saga";
  if (modeSelect) modeSelect.value = mode;
  document.querySelectorAll(".mode-card").forEach(c => c.classList.toggle("selected", c.dataset.mode === mode));
  sagaCurrentLevel = getDailyLevelIndex();
  sagaConsecutiveFails = 0;
  document.getElementById("mainMenu").style.display = "none";
  document.getElementById("gameView").classList.add("active");
  resetGame();
}

// ── INFO PANEL — unified on-board message box ────────────────────────────────
const _ipQueue = [];
let _ipBusy = false;

function postInfoMsg(text, color, duration = 2500) {
  _ipQueue.push({ text, color, duration });
  if (!_ipBusy) _drainInfoPanel();
}

function _drainInfoPanel() {
  if (!_ipQueue.length) { _ipBusy = false; return; }
  _ipBusy = true;
  const { text, color, duration } = _ipQueue.shift();
  const el = document.getElementById("infoPanelMsg");
  if (!el) { _ipBusy = false; return; }

  el.classList.remove("show");
  el.style.setProperty("--ip-color", color);
  el.textContent = text;

  requestAnimationFrame(() => requestAnimationFrame(() => el.classList.add("show")));

  setTimeout(() => {
    el.classList.remove("show");
    setTimeout(_drainInfoPanel, 200);
  }, duration);
}

// Achievement events from storage.js
document.addEventListener("chainmarch:achievement", e => {
  const { title, desc } = e.detail;
  postInfoMsg(`🏆 ${title}\n${desc}`, "#ffd700", 3500);
});

// ── LIVE ×N COUNTER — punches bigger with every wave ─────────────────────────
let _waveHideT = 0;
function showWaveCounter(n, color) {
  const el = document.getElementById("waveCounter");
  if (!el) return;
  clearTimeout(_waveHideT);
  el.textContent = `×${n}`;
  el.style.color = color;
  el.style.setProperty("--punch", String(1 + Math.min(1.2, n * 0.09)));
  el.classList.remove("punch");
  void el.offsetWidth;                                 // restart the punch animation
  el.classList.add("show", "punch");
}
function hideWaveCounter(ms) {
  clearTimeout(_waveHideT);
  _waveHideT = setTimeout(() => document.getElementById("waveCounter")?.classList.remove("show"), ms);
}

// ── CHAIN REACTION COUNTER ────────────────────────────────────────────────────
function showChainBadge(waveCount) {
  if (current !== 0) return;

  const tierColors = ["#00ffcc","#ff8800","#cc44ff","#ff2266","#ffd700","#ffffff"];
  const tierIdx    = waveCount >= 25 ? 5 : waveCount >= 20 ? 4 : waveCount >= 15 ? 3
                   : waveCount >= 10 ? 2 : waveCount >= 5  ? 1 : 0;

  if (waveCount > (getCounters().maxCombo || 0)) setCounter('maxCombo', waveCount);
  // A big chain earns every combo trophy up to its size (a first ×13 used to
  // unlock only "Nuclear!"); XP is still paid once, for the top tier reached.
  if (waveCount >= 3)  unlockAchievement("combo_3",  "First Chain",    "Triggered your first 3+ wave chain");
  if (waveCount >= 5)  unlockAchievement("combo_5",  "Chain Reaction!","Triggered a 5+ wave combo");
  if (waveCount >= 10) unlockAchievement("combo_10", "Nuclear!",       "Triggered a 10+ wave chain reaction");
  if (waveCount >= 15) unlockAchievement("combo_15", "Supernova",      "Triggered a 15+ wave chain reaction");
  if (waveCount >= 20) unlockAchievement("combo_20", "Annihilator",    "Triggered a 20+ wave chain reaction");
  if (waveCount >= 20)      grantXP(100);
  else if (waveCount >= 15) grantXP(75);
  else if (waveCount >= 10) grantXP(50);
  else if (waveCount >= 5)  grantXP(20);
  else if (waveCount >= 3)  grantXP(10);

  if (waveCount >= 10) postInfoMsg(`⚡ ×${waveCount} chain`, tierColors[tierIdx], 2000);   // the live counter shows the rest
}

// ── XP & RANK ────────────────────────────────────────────────────────────────
function grantXP(amount) {
  const result = addXP(amount);
  updateXPBar();
  if (result.leveledUp) {
    showRankUpToast(result.rankName);
    renderSkinSelector(); // refresh locked/unlocked state
    const rankAch = {
      'Soldier': ['rank_soldier', 'Promoted',       'Reached Soldier rank'],
      'Veteran': ['rank_veteran', 'Battle-Hardened','Reached Veteran rank'],
      'Pro':     ['rank_pro',     'Going Pro',       'Reached Pro rank'],
      'Elite':   ['rank_elite',   'Elite Status',    'Reached Elite rank'],
      'Master':  ['rank_master',  'Master Class',    'Reached Master rank'],
      'Legend':  ['rank_legend',  'Legendary!',      'Reached Legend rank'],
    };
    const a = rankAch[result.rankName];
    if (a) unlockAchievement(a[0], a[1], a[2]);
  }
  // XP milestone achievements
  const xp = result.xp;
  if (xp >= 5000) unlockAchievement('xp_5000', 'XP Legend',     'Earned 5000 total XP');
  if (xp >= 2000) unlockAchievement('xp_2000', 'XP Tycoon',     'Earned 2000 total XP');
  if (xp >= 1000) unlockAchievement('xp_1000', 'XP Enthusiast', 'Earned 1000 total XP');
  if (xp >= 500)  unlockAchievement('xp_500',  'XP Grinder',    'Earned 500 total XP');
}

function showRankUpToast(rankName) {
  // Routed through #infoPanel like achievement toasts (old container is display:none)
  postInfoMsg(`⬆️ Rank Up! You are now: ${rankName}`, "#00ffcc", 4000);
}

function updateXPBar() {
  const info = getXPInfo();
  const rankEl = document.getElementById("xpRankName");
  const amtEl  = document.getElementById("xpAmount");
  const fillEl = document.getElementById("xpBarFill");
  if (!rankEl) return;
  rankEl.textContent = info.rankName;
  if (info.isMax) {
    if (amtEl)  amtEl.textContent  = `${info.xp} XP • MAX`;
    if (fillEl) fillEl.style.width = "100%";
  } else {
    if (amtEl)  amtEl.textContent  = `${info.xpInRank} / ${info.xpToNext} XP`;
    if (fillEl) fillEl.style.width = `${Math.min(100, (info.xpInRank / info.xpToNext) * 100)}%`;
  }
}

function updateCoinDisplay() {
  syncAdCoinButtons();
  const el = document.getElementById("coinDisplay");
  if (el) el.textContent = `${getCoins()}`;

  const claimBtn = document.getElementById("claimCoinsBtn");
  if (!claimBtn) return;
  if (canClaimDailyCoins()) {
    claimBtn.textContent = "🎁 Claim +25";
    claimBtn.disabled = false;
    claimBtn.classList.remove("claimed");
  } else {
    claimBtn.textContent = "✓ Claimed";
    claimBtn.disabled = true;
    claimBtn.classList.add("claimed");
  }
}

// ── ACHIEVEMENT COUNTERS ──────────────────────────────────────────────────────
function getCounters() {
  return readJSON('neon_ach_counters', {});
}
function incCounter(key) {
  const c = getCounters();
  c[key] = (c[key] || 0) + 1;
  localStorage.setItem('neon_ach_counters', JSON.stringify(c));
  return c[key];
}
function setCounter(key, value) {
  const c = getCounters();
  c[key] = value;
  localStorage.setItem('neon_ach_counters', JSON.stringify(c));
}
function getDailyCompletionCount() {
  const data = readJSON('neon_daily', {});
  return Object.keys(data).filter(k => !k.startsWith('_')).length;
}

// Wrapper: unlock achievement AND award coins
function unlockAchievement(id, title, desc) {
  const wasNew = tryUnlockAchievement(id, title, desc);
  if (wasNew) {
    track("achievement_unlock", { id });
    const ach = ALL_ACHIEVEMENTS.find(a => a.id === id);
    if (ach && ach.coins) {
      addCoins(ach.coins);
      updateCoinDisplay();
    }
  }
  return wasNew;
}

// ── NEXT ACHIEVEMENT HINT ─────────────────────────────────────────────────────
function getNextClosestAchievement() {
  const unlockedIds = loadData().achievements;
  const locked = ALL_ACHIEVEMENTS.filter(a => !unlockedIds.includes(a.id));
  if (locked.length === 0) return null;

  const stats  = loadData().stats;
  const totalWins  = Object.values(stats.wins).reduce((a, b) => a + b, 0);
  const totalGames = stats.matches;
  const xp         = getXPInfo().xp;
  const streak     = getDailyStreak();
  const counters   = getCounters();
  const sagaProgress = parseInt(localStorage.getItem("sagaProgress") || "0", 10);

  const map = {
    'win_5':        [totalWins, 5],   'win_10':  [totalWins, 10],
    'win_25':       [totalWins, 25],  'win_50':  [totalWins, 50],
    'win_100':      [totalWins, 100],
    'speed_win_3':  [counters.speedWins || 0, 3],
    'speed_win_10': [counters.speedWins || 0, 10],
    'saga_5':       [sagaProgress, 5],  'saga_10': [sagaProgress, 10],
    'saga_15':      [sagaProgress, 15], 'saga_20': [sagaProgress, 20],
    'saga_all':     [sagaProgress, SAGA_LEVELS.length],
    'streak_3':     [streak, 3],  'streak_7':  [streak, 7],
    'streak_14':    [streak, 14], 'streak_30': [streak, 30],
    'xp_500':       [xp, 500],  'xp_1000': [xp, 1000],
    'xp_2000':      [xp, 2000], 'xp_5000': [xp, 5000],
    'games_10':     [totalGames, 10],
    'games_50':     [totalGames, 50],
    'games_100':    [totalGames, 100],
    'hard_wins_5':  [counters.hardWins || 0, 5],
    'hard_wins_10': [counters.hardWins || 0, 10],
  };

  let best = null, bestPct = -1;
  for (const a of locked) {
    const p = map[a.id];
    if (p) {
      const pct = Math.min(p[0] / p[1], 0.9999);
      if (pct > bestPct) { bestPct = pct; best = { ...a, current: p[0], target: p[1] }; }
    }
  }
  return best || { ...locked[0], current: 0, target: 1 };
}

// ── MENU CARD SUBTITLES + SMART CTA ──────────────────────────────────────────
function updateMenuCards() {
  const saved = parseInt(localStorage.getItem("sagaProgress") || "0", 10);
  const stars = Object.values(getAllLevelStars()).reduce((a, b) => a + b, 0);
  const sagaSub = document.getElementById("mcSubSaga");
  if (sagaSub) sagaSub.textContent = saved > 0
    ? `Level ${Math.min(saved + 1, SAGA_LEVELS.length)} / ${SAGA_LEVELS.length}${stars ? ` · ⭐ ${stars}` : ""}`
    : `${SAGA_LEVELS.length} levels`;
  const normalSub = document.getElementById("mcSubNormal");
  const wins = Object.values(loadData().stats.wins).reduce((a, b) => a + b, 0);
  if (normalSub) normalSub.textContent = wins > 0 ? `${wins} AI win${wins === 1 ? "" : "s"}` : "vs AI or friends";
  const timeSub = document.getElementById("mcSubTime");
  const sw = getCounters().speedWins || 0;
  if (timeSub) timeSub.textContent = sw > 0 ? `${sw} blitz win${sw === 1 ? "" : "s"}` : "120s blitz";
  const st = document.getElementById("msStreak"); if (st) st.textContent = getDailyStreak();
  const mw = document.getElementById("msWins");   if (mw) mw.textContent = wins;
  const ms = document.getElementById("msStars");  if (ms) ms.textContent = stars;
  const av = document.getElementById("pcAvatar");
  if (av) { const col = document.getElementById("sagaPlayerColor")?.value || players[0]?.color; if (col) { av.style.background = col; av.style.boxShadow = `0 0 12px ${col}`; } }
  const start = document.getElementById("startGameBtn");
  if (start) start.textContent = mode === "saga"
    ? (saved > 0 && saved < SAGA_LEVELS.length ? `▶ CONTINUE · LEVEL ${saved + 1}` : "▶ PLAY SAGA")
    : mode === "timeAttack" ? "▶ START TIME ATTACK" : "▶ START GAME";
}

function updateMenuHints() {
  updateMenuCards();
  updateResumeCard();
  // Win streak display
  const ws = getCounters().winStreak || 0;
  const wsEl = document.getElementById('winStreakMenu');
  if (wsEl) {
    wsEl.style.display = ws >= 2 ? 'block' : 'none';
    if (ws >= 2) wsEl.textContent = `🔥 ${ws} Win Streak!`;
  }

  // Next closest achievement
  const next = getNextClosestAchievement();
  const hintEl = document.getElementById('nextAchHint');
  if (!hintEl) return;
  if (!next) { hintEl.innerHTML = ''; return; }

  const hasProgress = next.target > 1;
  const pct = hasProgress ? Math.round((next.current / next.target) * 100) : 0;
  const progressText = hasProgress ? `${next.current} / ${next.target}` : '';

  hintEl.innerHTML = `
    <div class="nah-label">Next Achievement</div>
    <div class="nah-row">
      <span class="nah-icon">${next.icon}</span>
      <span class="nah-title">${next.title}</span>
      ${progressText ? `<span class="nah-progress">${progressText}</span>` : ''}
    </div>
    ${hasProgress ? `<div class="nah-bar"><div class="nah-bar-fill" style="width:${pct}%"></div></div>` : ''}
  `;
}

// ── ACHIEVEMENTS DATA ─────────────────────────────────────────────────────
// Modes that are switched off for now. Their code stays; flip to false to bring one back.
const HALT_PUZZLE = true;   // Puzzle Mode: to be redesigned
const HALT_BLITZ = true;    // Blitz / Time Attack (120 s)
const HALT_SEASONS = true;  // Seasonal Pack (Winter Pack etc.): menu button removed from index.html
// Chain Lab is off too: its menu button (#labBtn) was removed from index.html, startLab() is unreachable.
document.body.classList.toggle("halt-puzzle", HALT_PUZZLE);
document.body.classList.toggle("halt-blitz", HALT_BLITZ);
initColorWheel();
initAds().then(() => {                              // Play app only; no-op elsewhere
  syncAdCoinButtons();
  const sec = document.getElementById("adPrivacySection");
  if (sec && adsPrivacyOptionsRequired()) sec.style.display = "";
});
document.getElementById("adPrivacyBtn")?.addEventListener("click", () => showAdPrivacyOptions());
// Cloud save (Play app only): optional Google Play Games sign-in; buttons stay hidden elsewhere.
function renderCloud(st) {
  const g = id => document.getElementById(id);
  const menuBtn = g("cloudSignInBtn"), status = g("cloudStatus"), sec = g("cloudSection"), btn = g("cloudBtn"), note = g("cloudNote");
  if (!menuBtn || !sec) return;
  sec.style.display = st.available ? "" : "none";
  menuBtn.style.display = st.available && !st.signedIn ? "" : "none";
  status.style.display = st.available && st.signedIn ? "" : "none";
  if (!st.available) return;
  if (st.signedIn) {
    status.textContent = "☁ Progress saved" + (st.name ? " · " + st.name : "");
    btn.textContent = "SAVE NOW";
    note.textContent = "Signed in" + (st.name ? " as " + st.name : "") + ". Progress saves by itself to your Google account. To sign out or delete the saved data, use the Play Games app.";
  } else {
    btn.textContent = "SIGN IN TO SAVE PROGRESS";
    note.textContent = "Optional. Sign in with Google Play Games to keep your levels, stars, coins and trophies when you change or reset your phone.";
  }
}
initCloudSave(renderCloud);
document.getElementById("cloudSignInBtn")?.addEventListener("click", () => cloudSignIn());
document.getElementById("cloudBtn")?.addEventListener("click", () => cloudState().signedIn ? cloudSaveNow() : cloudSignIn());
const ALL_ACHIEVEMENTS = [
  // ── VICTORIES ────────────────────────────────────────────────────────────
  { id: "first_win",    icon: "🏆", title: "First Victory!",       desc: "Win your very first game",                     coins: 10  },
  { id: "win_5",        icon: "🥊", title: "5 Wins",               desc: "Win 5 games against AI",                       coins: 25  },
  { id: "win_10",       icon: "🔥", title: "10 Wins",              desc: "Win 10 games against AI",                      coins: 50  },
  { id: "win_25",       icon: "💪", title: "Unstoppable",          desc: "Win 25 games against AI",                      coins: 100 },
  { id: "win_50",       icon: "🛡️", title: "Half Century",        desc: "Win 50 games against AI",                      coins: 200 },
  { id: "win_100",      icon: "👑", title: "Centurion",            desc: "Win 100 games against AI",                     coins: 200 },
  // ── TIME ATTACK ────────────────────────────────────────────────────────
  { id: "speed_win",    icon: "⚡", title: "Speed Demon!",         desc: "Win a Time Attack match",                      coins: 25  },
  { id: "speed_win_3",  icon: "🚀", title: "Speed Freak",          desc: "Win 3 Time Attack matches",                    coins: 50  },
  { id: "speed_win_10", icon: "🏎️", title: "Time Master",         desc: "Win 10 Time Attack matches",                   coins: 100 },
  // ── SAGA PROGRESS ──────────────────────────────────────────────────────
  { id: "saga_start",   icon: "⚔️", title: "Chain Beginner",       desc: "Complete your first saga level",               coins: 10  },
  { id: "saga_5",       icon: "🌟", title: "Rising Star",          desc: "Complete saga level 5",                        coins: 25  },
  { id: "saga_10",      icon: "🎯", title: "Halfway There",        desc: "Complete saga level 10",                       coins: 50  },
  { id: "saga_15",      icon: "💎", title: "Chain Master",         desc: "Complete saga level 15",                       coins: 100 },
  { id: "saga_20",      icon: "🌊", title: "Almost There",         desc: "Complete saga level 20",                       coins: 200 },
  { id: "saga_all",     icon: "👑", title: "The Legend",           desc: `Complete all ${SAGA_LEVELS.length} saga levels!`,                 coins: 200 },
  // ── SAGA SKILL ─────────────────────────────────────────────────────────
  { id: "three_stars",     icon: "⭐", title: "Perfectionist",     desc: "Earn 3 stars on a saga level",                 coins: 10  },
  { id: "no_hints",        icon: "🧠", title: "Pure Skill",        desc: "Beat a saga level without using hints",        coins: 10  },
  { id: "three_stars_5",   icon: "🌠", title: "Star Chaser",       desc: "Earn 3 stars on 5 saga levels",                coins: 50  },
  { id: "saga_all_stars",  icon: "💫", title: "Grand Perfectionist", desc: "Earn 3 stars on ALL saga levels",            coins: 200 },
  // ── COMBO CHAINS ───────────────────────────────────────────────────────
  { id: "night_owl",  icon: "🦉", title: "Night Owl",            desc: "Win a match between midnight and 4 AM",        coins: 25, secret: true },
  { id: "core_breaker", icon: "💠", title: "Core Breaker",       desc: "Destroy a boss core in Saga",                  coins: 25 },
  { id: "season_champ", icon: "🍂", title: "Season Champion",    desc: "Clear all five boards of a seasonal pack",     coins: 50 },
  { id: "blitz",      icon: "🏁", title: "Blitz",                desc: "Beat the AI in 8 of your moves or fewer",      coins: 50, secret: true },
  { id: "first_spark", icon: "✨", title: "First Spark",          desc: "Set off your very first chain",                coins: 5   },
  { id: "combo_3",   icon: "🔗", title: "First Chain",            desc: "Trigger a 3+ wave chain reaction",              coins: 10  },
  { id: "combo_5",   icon: "💥", title: "Chain Reaction!",        desc: "Trigger a 5+ wave combo",                      coins: 25  },
  { id: "combo_10",  icon: "☢️", title: "Nuclear!",               desc: "Trigger a 10+ wave chain reaction",            coins: 50  },
  { id: "combo_15",  icon: "🌋", title: "Supernova",              desc: "Trigger a 15+ wave chain reaction",            coins: 100 },
  { id: "combo_20",  icon: "🔱", title: "Annihilator",            desc: "Trigger a 20+ wave chain reaction",            coins: 200 },
  // ── DAILY CHALLENGES ──────────────────────────────────────────────────
  { id: "first_daily",  icon: "📅", title: "Daily Challenger",    desc: "Complete your first daily challenge",           coins: 10  },
  { id: "daily_5",      icon: "📊", title: "Daily Regular",       desc: "Complete 5 daily challenges",                   coins: 50  },
  { id: "streak_3",     icon: "🔥", title: "On a Roll!",          desc: "3-day daily challenge streak",                  coins: 25  },
  { id: "streak_7",     icon: "💫", title: "Dedicated",           desc: "7-day daily challenge streak",                  coins: 50  },
  { id: "streak_14",    icon: "📆", title: "Fortnight",           desc: "Maintain a 14-day daily challenge streak",      coins: 100 },
  { id: "streak_30",    icon: "🗓️", title: "Monthly Master",     desc: "Maintain a 30-day daily challenge streak",      coins: 200 },
  // ── RANK MILESTONES ────────────────────────────────────────────────────
  { id: "rank_soldier", icon: "🎖️", title: "Promoted",           desc: "Reach Soldier rank",                            coins: 25  },
  { id: "rank_veteran", icon: "🎗️", title: "Battle-Hardened",    desc: "Reach Veteran rank",                            coins: 50  },
  { id: "rank_pro",     icon: "🏅", title: "Going Pro",           desc: "Reach Pro rank",                                coins: 50  },
  { id: "rank_elite",   icon: "🥇", title: "Elite Status",        desc: "Reach Elite rank",                              coins: 100 },
  { id: "rank_master",  icon: "🔰", title: "Master Class",        desc: "Reach Master rank",                             coins: 200 },
  { id: "rank_legend",  icon: "🌌", title: "Legendary!",          desc: "Reach Legend rank",                             coins: 200 },
  // ── XP MILESTONES ────────────────────────────────────────────────────────
  { id: "xp_500",   icon: "📈", title: "XP Grinder",             desc: "Earn 500 total XP",                             coins: 25  },
  { id: "xp_1000",  icon: "💸", title: "XP Enthusiast",          desc: "Earn 1000 total XP",                            coins: 50  },
  { id: "xp_2000",  icon: "💰", title: "XP Tycoon",              desc: "Earn 2000 total XP",                            coins: 100 },
  { id: "xp_5000",  icon: "💎", title: "XP Legend",              desc: "Earn 5000 total XP",                            coins: 200 },
  // ── GAMES PLAYED ─────────────────────────────────────────────────────────
  { id: "games_10",   icon: "🕹️", title: "Getting Started",      desc: "Play 10 games",                                 coins: 10  },
  { id: "games_50",   icon: "🎮", title: "Regular Player",        desc: "Play 50 games",                                 coins: 25  },
  { id: "games_100",  icon: "🏟️", title: "Marathon Gamer",       desc: "Play 100 games",                                coins: 50  },
  // ── AI DIFFICULTY ──────────────────────────────────────────────────────
  { id: "beat_easy",    icon: "🤖", title: "Bot Slayer",          desc: "Beat Easy AI",                                  coins: 10  },
  // "Normal Crusher" (beat_normal) removed: the game only offers Easy and Hard AI, so it could never be earned.
  { id: "beat_hard",    icon: "💀", title: "Master Slayer",       desc: "Beat Hard (Master 💀) AI",                      coins: 50  },
  { id: "hard_wins_5",  icon: "🔥", title: "Hard Crusher",        desc: "Beat Hard AI 5 times",                          coins: 100 },
  { id: "hard_wins_10", icon: "💣", title: "Hard Destroyer",      desc: "Beat Hard AI 10 times",                         coins: 200 },
  // ── BOARD SPECIAL ──────────────────────────────────────────────────────
  { id: "big_board",   icon: "🗺️", title: "Big Brain",           desc: "Win a game on a 9×9 grid",                     coins: 100 },
  { id: "max_players", icon: "🎭", title: "Battle Royale",        desc: "Play with 6 players",                           coins: 100 },
].filter(a => !(HALT_BLITZ && a.id.startsWith("speed_win")) && !(HALT_SEASONS && a.id === "season_champ"));

// ── STATS MODAL ───────────────────────────────────────────────────────────────
function recordsHTML() {
  const r = getRecords(), md = getDailyMedals();
  const fewest = Object.entries(r.fewest || {}).map(([g, n]) => `${g.replace("x", "×")}: ${n}`).join(" · ");
  const row = (l, v) => `<div class="rec-row"><span>${l}</span><b>${v}</b></div>`;
  return `<div class="rec-box"><div class="rec-title">PERSONAL RECORDS</div>
    ${row("Best Chain Score", r.bestScore ? `${r.bestScore} (${r.bestGrade})` : "—")}
    ${row("Biggest chain", r.bestChain ? `×${r.bestChain}` : "—")}
    ${row("Fewest moves to win", fewest || "—")}
    ${row("Daily medals", `🥇 ${md.gold} · 🥈 ${md.silver} · 🥉 ${md.bronze}`)}
    ${row("Streak freezes", `🧊 ${getDailyFreezes()}`)}
    ${row("Survival best", r.survivalBest ? `${r.survivalBest} round${r.survivalBest === 1 ? "" : "s"}` : "—")}
    ${row("Mastery", (m => `${m.name} · ${m.points} pts`)(masteryInfo()))}</div>`;
}

function openStatsModal() {
  const data = loadData();
  const xpInfo = getXPInfo();
  const streak = getDailyStreak();
  const totalWins = Object.values(data.stats.wins).reduce((a, b) => a + b, 0);
  const starsData = readJSON('neon_stars', {});
  const totalStars = Object.values(starsData).reduce((a, b) => a + b, 0);
  const perfLevels = Object.values(starsData).filter(s => s === 3).length;
  const achCount = data.achievements.length;

  document.getElementById("statsBody").innerHTML = `
    <div class="stats-grid">
      <div class="stat-item">
        <div class="stat-value">${xpInfo.rankName}</div>
        <div class="stat-label">Rank</div>
      </div>
      <div class="stat-item">
        <div class="stat-value">${xpInfo.xp}</div>
        <div class="stat-label">Total XP</div>
      </div>
      <div class="stat-item">
        <div class="stat-value">${data.stats.matches}</div>
        <div class="stat-label">Games Played</div>
      </div>
      <div class="stat-item">
        <div class="stat-value">${totalWins}</div>
        <div class="stat-label">AI Wins</div>
      </div>
      <div class="stat-item">
        <div class="stat-value">${streak > 0 ? `🔥 ${streak}` : "—"}</div>
        <div class="stat-label">Daily Streak</div>
      </div>
      <div class="stat-item">
        <div class="stat-value">${totalStars} ⭐</div>
        <div class="stat-label">Stars Earned</div>
      </div>
      <div class="stat-item">
        <div class="stat-value">${perfLevels}</div>
        <div class="stat-label">Perfect (3★)</div>
      </div>
      <div class="stat-item">
        <div class="stat-value">${achCount} / ${ALL_ACHIEVEMENTS.length}</div>
        <div class="stat-label">Achievements</div>
      </div>
    </div>
    ${recordsHTML()}
  `;
  document.getElementById("statsModal").style.display = "flex";
}

// ── ACHIEVEMENT GALLERY ───────────────────────────────────────────────────────
function getAchProgress(id) {
  const stats   = loadData().stats;
  const counters = getCounters();
  const xp      = getXPInfo().xp;
  const totalWins = Object.values(stats.wins).reduce((a, b) => a + b, 0);
  const dailyCount = getDailyCompletionCount();
  const streak  = getDailyStreak();
  const map = {
    first_win:    [totalWins, 1],
    win_5:        [totalWins, 5],
    win_10:       [totalWins, 10],
    win_25:       [totalWins, 25],
    win_50:       [totalWins, 50],
    win_100:      [totalWins, 100],
    speed_win:    [counters.speedWins || 0, 1],
    speed_win_3:  [counters.speedWins || 0, 3],
    speed_win_10: [counters.speedWins || 0, 10],
    combo_3:      [counters.maxCombo || 0, 3],
    combo_5:      [counters.maxCombo || 0, 5],
    combo_10:     [counters.maxCombo || 0, 10],
    combo_15:     [counters.maxCombo || 0, 15],
    combo_20:     [counters.maxCombo || 0, 20],
    first_daily:  [dailyCount, 1],
    daily_5:      [dailyCount, 5],
    streak_3:     [streak, 3],
    streak_7:     [streak, 7],
    streak_14:    [streak, 14],
    streak_30:    [streak, 30],
    xp_500:       [xp, 500],
    xp_1000:      [xp, 1000],
    xp_2000:      [xp, 2000],
    xp_5000:      [xp, 5000],
    games_10:     [stats.matches, 10],
    games_50:     [stats.matches, 50],
    games_100:    [stats.matches, 100],
    beat_easy:    [stats.wins.easy || 0, 1],
    beat_normal:  [stats.wins.greedy || 0, 1],
    beat_hard:    [stats.wins.hard || 0, 1],
    hard_wins_5:  [stats.wins.hard || 0, 5],
    hard_wins_10: [stats.wins.hard || 0, 10],
  };
  return map[id] || null;
}

function openAchievementModal() {
  const unlocked = loadData().achievements;
  const count = unlocked.length;
  const total = ALL_ACHIEVEMENTS.length;

  const titleEl = document.querySelector("#achievementModal .modal-title");
  if (titleEl) titleEl.textContent = `🏆 Achievements — ${count} / ${total}`;

  const grid = document.getElementById("achievementGrid");
  grid.innerHTML = "";

  // Gradual reveal: in each trophy family (win_5, win_10, … / combo_3, combo_5, …)
  // only the NEXT locked one shows its name and goal; the ones after it stay "???".
  // Secret trophies stay "???" until earned.
  const family = id => id.replace(/_\d+$/, "");
  const nextInFamily = new Set();
  const seenFamily = new Set();
  for (const a of ALL_ACHIEVEMENTS) {
    if (unlocked.includes(a.id) || a.secret) continue;
    const f = family(a.id);
    if (!seenFamily.has(f)) { seenFamily.add(f); nextInFamily.add(a.id); }
  }

  ALL_ACHIEVEMENTS.forEach(a => {
    const isUnlocked = unlocked.includes(a.id);
    const revealed = isUnlocked || nextInFamily.has(a.id);
    const progress = getAchProgress(a.id);
    let progressHTML = '';
    if (progress) {
      const [cur, tgt] = progress;
      const pct = Math.min(100, Math.round((cur / tgt) * 100));
      progressHTML = `
        <div class="ach-progress-wrap">
          <div class="ach-progress-bar"><div class="ach-progress-fill" style="width:${pct}%"></div></div>
          <div class="ach-progress-label">${Math.min(cur, tgt)} / ${tgt}</div>
        </div>`;
    }
    const card = document.createElement("div");
    card.className = `ach-card ${isUnlocked ? "unlocked" : "locked"}`;
    card.innerHTML = `
      <div class="ach-icon">${isUnlocked ? a.icon : "🔒"}</div>
      <div class="ach-title">${revealed ? a.title : "???"}</div>
      <div class="ach-desc">${revealed ? a.desc : a.secret ? "Secret trophy" : "Earn the one before it to reveal"}</div>
      ${revealed ? progressHTML : ""}
      <div class="ach-coin-reward">🪙 ${a.coins}</div>
    `;
    grid.appendChild(card);
  });

  // Summary footer
  const footer = document.getElementById("achievementGridFooter");
  if (footer) {
    footer.textContent = `${count} of ${total} achievements unlocked • 🪙 ${getCoins()} coins`;
  }

  document.getElementById("achievementModal").style.display = "flex";
}

// ── ORB SKINS ─────────────────────────────────────────────────────────────────
// Definitions live in orbskins.js next to the artwork. The GPU renderer draws
// them; the body class stays for the DOM fallback's CSS tints.
const SKINS = ORB_SKIN_DEFS;

function applySkin(skinId) {
  if (!canUseOrbSkin(skinId)) { if (!COIN_SKINS) openPaywall("skin", skinId); return; }
  document.body.classList.remove(...SKINS.map(s => s.id).filter(id => id !== "default"));
  if (skinId && skinId !== "default") document.body.classList.add(skinId);
  saveSkin(skinId);
  gpu?.setOrbSkin(skinId);
  track("orb_skin", { skin: skinId });
  renderSkinSelector(); // refresh active state
}

function renderSkinSelector() {
  const container = document.getElementById("skinSelector");
  if (!container) return;
  const currentSkin = getSavedSkin();
  const coins = getCoins();
  const prem = isPremium() && !COIN_SKINS;          // Play build: skins are bought with coins
  container.innerHTML = "";
  SKINS.forEach(s => {
    const owned = s.coinPrice === 0 || prem || getOwnedSkins().includes(s.id);
    const canAfford = coins >= s.coinPrice;
    const isActive = s.id === currentSkin;
    const btn = document.createElement("button");
    btn.type = "button";
    if (isActive) {
      btn.className = "skin-btn active";
      btn.innerHTML = `<span class="skin-preview">${s.preview}</span>${s.label}<br><span class="skin-tag on">Equipped</span>`;
    } else if (owned) {
      btn.className = "skin-btn";
      btn.innerHTML = `<span class="skin-preview">${s.preview}</span>${s.label}${prem && s.coinPrice && !BUILD.noAds ? '<br><span class="skin-tag">★ Premium</span>' : ""}`;
      btn.addEventListener("click", () => applySkin(s.id));
    } else if (canAfford) {
      btn.className = "skin-btn coin-buy";
      btn.innerHTML = `<span class="skin-preview">${s.preview}</span>${s.label}<br><span class="skin-buy-price">🪙 ${s.coinPrice} · Buy</span>`;
      btn.addEventListener("click", () => {
        if (spendCoins(s.coinPrice)) { addOwnedSkin(s.id); applySkin(s.id); updateCoinDisplay(); }
      });
    } else {
      btn.className = "skin-btn locked";
      btn.innerHTML = `<span class="skin-preview">${s.preview}</span>${s.label}<br><span class="skin-tag">🪙 ${s.coinPrice}${COIN_SKINS ? "" : " or ★"}</span>`;
      btn.addEventListener("click", () => {
        if (!COIN_SKINS) { openPaywall("skin", s.id); return; }
        postInfoMsg(`🪙 ${s.coinPrice - coins} more coins needed for ${s.label}`, "#ffd700", 2600);
      });
    }
    container.appendChild(btn);
  });
}

// ── BLAST SKINS ───────────────────────────────────────────────────────────────
const BLAST_SKINS = [
  { id: "default",        label: "Classic",    preview: "✨" },
  { id: "shockwave",      label: "Shockwave",  preview: "💥" },
  { id: "void",           label: "Void",       preview: "🌀" },
  { id: "pulse",          label: "Pulse",      preview: "💓" },
  { id: "ripple",         label: "Ripple",     preview: "〰️" },
  { id: "void-implosion", label: "Implosion",  preview: "🕳️" },
  { id: "elemental",      label: "Elemental",  preview: "🌋" },   // takes the active theme's element
  { id: "hearts",         label: "Hearts",     preview: "💗" },   // Valentine's pack
];

function applyBlastSkin(skinId) {
  if (!canUseBlastSkin(skinId)) { openPaywall("skin", skinId); return; }
  saveBlastSkin(skinId);
  renderBlastSkinSelector();
}

function renderBlastSkinSelector() {
  const container = document.getElementById("blastSkinSelector");
  if (!container) return;
  const current = getSavedBlastSkin();
  container.innerHTML = "";
  BLAST_SKINS.forEach(s => {
    const btn = document.createElement("button");
    btn.type = "button";
    const locked = !canUseBlastSkin(s.id);
    btn.className = `skin-btn${s.id === current ? " active" : ""}${locked ? " locked" : ""}`;
    btn.innerHTML = `<span class="skin-preview">${s.preview}</span>${s.label}${locked ? '<br><span class="skin-tag">★ Premium</span>' : ""}`;
    btn.addEventListener("click", () => applyBlastSkin(s.id));
    container.appendChild(btn);
  });
}

function spawnBlast(x, y, color) {
  const skin = getSavedBlastSkin();
  // Default sparks render inside the GPU board (no second full-screen canvas).
  // The designed skins still use fx.js — they are distinct effects, not sparks.
  if (gpu && (!skin || skin === "default")) { gpu.burst(x, y, color); return; }
  if (skin === "shockwave")      spawnShockwave(x, y, color);
  else if (skin === "void")      spawnVoidCollapse(x, y, color);
  else if (skin === "pulse")     spawnPulse(x, y, color);
  else if (skin === "ripple")    spawnRipple(x, y, color);
  else if (skin === "void-implosion") spawnVoidImplosion(x, y, color);
  else if (skin === "elemental") spawnElemental(x, y, currentThemeId(), color);
  else if (skin === "hearts")    spawnHearts(x, y, color);
  else                           spawnParticles(x, y, color);
}

// ── RESPONSIVE CELL SIZE ──────────────────────────────────────────────────────
// Fits the whole board inside the space left under the header/HUD, on ANY screen
// (phones, tablets, foldables, desktop). Cells stay square and never overflow.
let _fitRaf = 0;
function setCellSize(c, r) {
  const container = boardEl?.parentElement;
  if (!container || !c || !r) return;
  const cs = getComputedStyle(container);
  const bs = getComputedStyle(boardEl);
  const px = v => parseFloat(v) || 0;
  const gap = gpu ? cellGap() : (px(bs.columnGap || bs.gap) || 4);
  const rect = container.getBoundingClientRect();
  const availW = rect.width  - px(cs.paddingLeft) - px(cs.paddingRight)
               - px(bs.paddingLeft) - px(bs.paddingRight) - px(bs.borderLeftWidth) - px(bs.borderRightWidth);
  const availH = rect.height - px(cs.paddingTop) - px(cs.paddingBottom)
               - px(bs.paddingTop) - px(bs.paddingBottom) - px(bs.borderTopWidth) - px(bs.borderBottomWidth);
  // Leave room for the theme (reference: Critical Mass keeps ~10% margins and big sky above/below)
  const wire = document.body.classList.contains("board-wire");
  const shortSide = Math.min(window.innerWidth, window.innerHeight);
  // Fit-screen boards and 3+ player matches use nearly all the room.
  const fill = (fitDims === `${c}x${r}` && (mode === "normal" || mode === "timeAttack")) || (players.length >= 3 && mode === "normal");
  document.body.classList.toggle("board-fill", fill);
  const maxW = fill ? availW * 0.98 : shortSide < 720 ? availW * 0.9 : Math.min(availW * 0.9, shortSide * 0.68);
  const maxH = fill ? availH * 0.97 : shortSide < 720 ? availH * 0.82 : Math.min(availH * 0.9, shortSide * 0.68);
  let size = Math.floor(Math.min((maxW - gap * (c - 1)) / c, (maxH - gap * (r - 1)) / r));
  if (!isFinite(size) || size <= 0) size = 40;          // not laid out yet — fallback, refit follows
  size = Math.max(18, Math.min(wire ? 96 : 88, size));
  lastCellSize = size;
  document.documentElement.style.setProperty('--cell-w', size + 'px');
  document.documentElement.style.setProperty('--cell-h', size + 'px');
  if (gpu && gpu.rows && (gpu.size !== size || gpu.gap !== gap)) gpu.resize(size);
}
function refitBoard() {
  cancelAnimationFrame(_fitRaf);
  _fitRaf = requestAnimationFrame(() => {
    if (document.getElementById("gameView")?.classList.contains("active") && cols && rows) setCellSize(cols, rows);
    requestAnimationFrame(syncBossMarks);
  });
}
// Re-fit whenever the board's container changes size (rotation, fold/unfold, split-screen, keyboard)
if (typeof ResizeObserver !== "undefined" && boardEl?.parentElement) {
  new ResizeObserver(refitBoard).observe(boardEl.parentElement);
}
window.addEventListener("orientationchange", () => setTimeout(refitBoard, 150));

// ── SAGA LEVEL INTRO ──────────────────────────────────────────────────────────
function showLevelIntro(level, levelIndex) {
  const overlay = document.getElementById('levelIntroOverlay');
  if (!overlay) return;
  document.getElementById('introLevelNum').textContent = levelIndex + 1;
  document.getElementById('introLevelName').textContent = level.name;
  const core = board.flat().find(c => c.core);
  document.getElementById('introLevelDesc').textContent = level.description
    + (core ? ` The enemy core (◆) grows an orb every enemy turn: capture that cell to destroy it.`
        + (core.shield > 0 ? ` Its shield absorbs your first ${core.shield > 1 ? core.shield + " blasts" : "blast"}.` : "") : "");
  document.getElementById('introIcon').textContent = level.isBoss ? '💀' : '⚡';
  if (level.isBoss) overlay.classList.add('boss-intro');
  else overlay.classList.remove('boss-intro');
  overlay.style.display = 'flex';
  document.getElementById('introStartBtn').onclick = () => {
    overlay.style.display = 'none';
  };
}

// Local testing only (http://localhost): end a match instantly to exercise the win/lose screens.
if (location.hostname === "localhost") window.__ncrDebug = {
  wipe(owner) {                                   // remove every orb of `owner`, then run the normal win check
    for (const r of board) for (const c of r) if (c.owner === owner) { c.owner = -1; c.count = 0; }
    firstMove = firstMove.map(() => true);
    updateScores(); paintAll(); checkWin();
  },
  get board() { return board; },
  box(x, y) { return cellBox(x, y); },
  repaint() { updateScores(); paintAll(); },
  celebrate(name, c) { return celebrate(c || "#00ffcc", name); },
  theme(t) { applyTheme(t); },
  skin(id) { applySkin(id); },
};

// ── GOALS (daily objectives + weekly challenge) ──────────────────────────────
// goal("win") etc. at the moments goals.js lists; finished goals pay coins here.
function goal(ev, value = 1) {
  if (isReplaying || onboarding) return;
  for (const g of reportGoal(ev, value)) {
    addCoins(g.coins); updateCoinDisplay();
    postInfoMsg(`🎯 ${g.text}  +${g.coins} 🪙`, "#ffd700", 3200);
    track("goal_done", { goal: g.text, coins: g.coins });
  }
  updateGoalsButton();
}
function updateGoalsButton() {
  const b = document.getElementById("goalsBtn");
  if (!b) return;
  const g = getGoals();
  const d = g.daily.filter(x => x.done).length;
  b.innerHTML = `🎯 Goals <span class="goals-tag">${d}/3 today · week ${g.weekly.have}/${g.weekly.need}</span>`;
}
function openGoalsModal() {
  let m = document.getElementById("goalsModal");
  if (!m) {
    m = document.createElement("div");
    m.id = "goalsModal"; m.className = "modal-overlay";
    m.innerHTML = `<div class="modal-content"><h2 class="modal-title">🎯 Goals</h2><div id="goalsBody" class="modal-body"></div>
      <div class="modal-actions"><button id="closeGoalsBtn" class="modal-btn primary" type="button">Close</button></div></div>`;
    document.body.appendChild(m);
    m.querySelector("#closeGoalsBtn").onclick = () => { m.style.display = "none"; };
  }
  const g = getGoals(), ms = masteryInfo();
  const row = (x, coins) => `<div class="goal-row${x.done ? " done" : ""}"><span class="goal-check">${x.done ? "✅" : "⬜"}</span>
    <span class="goal-text">${x.text}</span><span class="goal-prog">${x.have}/${x.need}</span><span class="goal-coin">🪙 ${coins}</span></div>`;
  document.getElementById("goalsBody").innerHTML = `
    <div class="rec-title">TODAY (new goals every day)</div>
    ${g.daily.map(x => row(x, 15)).join("")}
    <div class="goal-note">${g.allDaily ? "All done. +20 🪙 bonus paid." : "Finish all 3 for a +20 🪙 bonus."}</div>
    <div class="rec-title" style="margin-top:12px">THIS WEEK (${g.weekly.daysLeft} day${g.weekly.daysLeft > 1 ? "s" : ""} left)</div>
    ${row(g.weekly, 100)}
    <div class="rec-title" style="margin-top:12px">MASTERY</div>
    <div class="goal-row"><span class="goal-text"><b>${ms.name}</b> · ${ms.points} points</span>
      <span class="goal-prog">${ms.nextName ? `${ms.toNext} to ${ms.nextName}` : "Top rank"}</span></div>
    <div class="ach-progress-bar"><div class="ach-progress-fill" style="width:${ms.pct}%"></div></div>
    <div class="goal-note">Coins only buy cosmetics (orb skins). They never buy hints, skips or wins.</div>`;
  track("goals_open", {});
  m.style.display = "flex";
}

// ── BOSS MARKERS / GHOSTS ────────────────────────────────────────────────────
let friendGhost = null;          // { level, moves, score } from a pasted code, used once
let activeGhost = null;          // the ghost this saga level is racing
let lastWinScore = 0;
function syncBossMarks() {
  if (!board.length || !document.getElementById("gameView")?.classList.contains("active") || !hasBoss(board)) { clearBossMarks(); return; }
  drawBossMarks(board, cellBox);
}
window.addEventListener("resize", () => setTimeout(syncBossMarks, 200));
function sagaTitle() {
  const level = SAGA_LEVELS[sagaCurrentLevel];
  const g = activeGhost ? ` · 👻 ${playerMoves}/${activeGhost.moves}` : "";
  return `⚡ LEVEL ${sagaCurrentLevel + 1}: ${level?.name || ""}${g}`;
}
async function shareGhost(g) {
  if (!g) return;
  const code = encodeGhost(g.level, g.moves, g.score);
  const text = `Chain Reaction Burst · I cleared level ${g.level} in ${g.moves} moves. Beat my ghost: ${code}\n(Saga, level list, paste the code)`;
  track("ghost_share", { level: g.level, moves: g.moves });
  try {
    if (navigator.share) { await navigator.share({ text }); return; }
    await navigator.clipboard.writeText(text);
    postInfoMsg("Ghost code copied. Send it to a friend.", "#00ffcc", 2400);
  } catch { /* share sheet closed */ }
}

// ── CHAIN LAB ────────────────────────────────────────────────────────────────
// A sandbox: no opponent, no win or loss. Place orbs of either colour, prime the
// whole board with one tap, and set chains off to see how they travel. Nothing
// here counts for XP, goals, records or trophies.
let labBest = 0, labLast = 0;
function labTitle() { return `🧪 CHAIN LAB · last ×${labLast} · best ×${labBest}`; }
function syncLabBar() {
  const bar = document.getElementById("labBar");
  if (!bar) return;
  bar.querySelectorAll("[data-side]").forEach(b => b.classList.toggle("on", +b.dataset.side === current));
  const so = document.getElementById("sagaObjective");
  if (so) so.textContent = labTitle();
  updateStatus();
}
function labAfterMove() {
  labLast = lastChainWaves;
  if (labLast > labBest) { labBest = labLast; if (labBest >= 5) track("lab_best", { waves: labBest }); }
  syncLabBar();
}
function labFill(kind) {
  if (resolving || mode !== "lab") return;
  history = [];
  for (let y = 0; y < rows; y++) for (let x = 0; x < cols; x++) {
    const c = board[y][x];
    if (kind === "clear") { c.owner = -1; c.count = 0; }
    // Top half only, one short of bursting: a single tap sets all of it off and it
    // pours into the empty half, where it settles. (A fully primed board never settles.)
    else if (c.owner === -1 && y < rows / 2) { c.owner = current; c.count = capacity(x, y, rows, cols, board) - 1; }
  }
  lastMove = null;
  if (kind === "clear") { labLast = 0; }
  updateScores(); paintAll(); syncLabBar();
}
function startLab() {
  newMatchGen(); closeModal(); hideLevelComplete();
  mode = "lab"; isDailyMode = false; customLayout = null; seasonRun = null;
  track("lab_open", {});
  document.getElementById("mainMenu").style.display = "none";
  document.getElementById("gameView")?.classList.add("active");
  document.getElementById("sagaSkipBtn")?.style.setProperty("display", "none");
  if (timerContainer) timerContainer.style.display = "none";
  const hb = document.getElementById("hintBtn"); if (hb) hb.style.display = "none";
  rows = 8; cols = 6;
  players = [{ name: "Cyan", color: "#00ffcc" }, { name: "Red", color: "#ff4757" }];
  playerTypes = [{ type: "human", difficulty: null }, { type: "human", difficulty: null }];
  applyCrowdRules();
  scores = [0, 0]; firstMove = [true, true]; current = 0;
  playing = true; resolving = false; movesMade = 0; playerMoves = 0;
  history = []; lastMove = null; replayRecord = null; labLast = 0;
  board = Array.from({ length: rows }, () => Array.from({ length: cols }, () => ({ owner: -1, count: 0, isBlocked: false })));
  let bar = document.getElementById("labBar");
  if (!bar) {
    bar = document.createElement("div"); bar.id = "labBar"; bar.className = "lab-bar";
    bar.innerHTML = `<button type="button" data-side="0" class="lab-side"><i style="background:#00ffcc"></i>Cyan</button>
      <button type="button" data-side="1" class="lab-side"><i style="background:#ff4757"></i>Red</button>
      <button type="button" id="labPrime" class="lab-act">⚡ Prime</button>
      <button type="button" id="labClear" class="lab-act">🗑 Clear</button>`;
    document.getElementById("gameView").appendChild(bar);
    bar.querySelectorAll("[data-side]").forEach(b => b.onclick = () => { if (!resolving) { current = +b.dataset.side; syncLabBar(); } });
    bar.querySelector("#labPrime").onclick = () => labFill("prime");
    bar.querySelector("#labClear").onclick = () => labFill("clear");
  }
  bar.style.display = "flex";
  const so = document.getElementById("sagaObjective");
  if (so) { so.textContent = labTitle(); so.classList.add("active"); }
  setCellSize(cols, rows);
  buildBoardDOM();
  updateScores(); paintAll(); refitBoard(); syncLabBar();
  postInfoMsg("Pick a colour, place orbs, set off chains. ⚡ Prime loads the top half.", "#00ffcc", 4200);
}

// ── SEASONAL PACK ────────────────────────────────────────────────────────────
// Five shaped boards against the AI, changed every three months (see seasons.js).
let seasonRun = null;            // { id, i, name, icon } while a season board is being played
function updateSeasonButton() {
  const b = document.getElementById("seasonBtn");
  if (!b) return;
  const s = currentSeason();
  b.innerHTML = `${s.icon} ${s.name} <span class="goals-tag">${s.cleared}/5 · ${s.daysLeft} day${s.daysLeft > 1 ? "s" : ""} left</span>`;
}
function openSeasonModal() {
  let m = document.getElementById("seasonModal");
  if (!m) {
    m = document.createElement("div");
    m.id = "seasonModal"; m.className = "modal-overlay";
    m.innerHTML = `<div class="modal-content"><h2 class="modal-title" id="seasonTitle"></h2><div id="seasonBody" class="modal-body"></div>
      <div class="modal-actions"><button id="closeSeasonBtn" class="modal-btn primary" type="button">Close</button></div></div>`;
    document.body.appendChild(m);
    m.querySelector("#closeSeasonBtn").onclick = () => { m.style.display = "none"; };
  }
  const s = currentSeason();
  m.querySelector("#seasonTitle").textContent = `${s.icon} ${s.name}`;
  const body = m.querySelector("#seasonBody");
  body.innerHTML = `<div class="goal-note">Five special boards, you against the AI. New pack in ${s.daysLeft} day${s.daysLeft > 1 ? "s" : ""}.</div>`
    + s.boards.map(b => `<button type="button" class="season-row${b.done ? " done" : ""}" data-i="${b.i}">
        <span class="goal-check">${b.done ? "✅" : "▶"}</span><span class="goal-text">${b.i + 1}. ${b.name}</span>
        <span class="goal-prog">${SEASON_AI_LABEL[b.ai]} AI</span><span class="goal-coin">${b.done ? "" : "🪙 " + BOARD_COINS}</span></button>`).join("")
    + `<div class="goal-note">${s.cleared >= 5 ? "Pack cleared. Bonus paid." : `Clear all five for a +${PACK_BONUS} 🪙 bonus and the Season Champion trophy.`}</div>`;
  body.querySelectorAll(".season-row").forEach(r => r.onclick = () => { m.style.display = "none"; startSeasonBoard(s, +r.dataset.i); });
  track("season_open", { season: s.id, cleared: s.cleared });
  m.style.display = "flex";
}
function startSeasonBoard(s, i) {
  const b = s.boards[i];
  customLayout = b.layout;
  mode = "normal"; isDailyMode = false;
  cols = b.layout.cols; rows = b.layout.rows;
  seasonRun = { id: s.id, i, name: s.name, icon: s.icon };
  players = [{ name: "You", color: "#00ffcc" }, { name: "Enemy", color: "#ff4757" }];
  playerTypes = [{ type: "human", difficulty: null }, { type: "ai", difficulty: b.ai }];
  track("season_board_start", { season: s.id, board: i + 1 });
  document.getElementById("mainMenu").style.display = "none";
  document.getElementById("gameView")?.classList.add("active");
  if (timerContainer) timerContainer.style.display = "none";
  resetGame();
  postInfoMsg(`${s.icon} ${b.name} · ${SEASON_AI_LABEL[b.ai]} AI`, "#00ffcc", 2200);
}

// ── SURVIVAL MODE ────────────────────────────────────────────────────────────
// You against the AI, round after round on a 6×6 board, until you lose. Every
// round the enemy starts with one more orb already on the board (max 6), and
// from round 3 it is the Hard AI. Score = rounds cleared; best is kept.
let survivalRound = 0;
function startSurvival(round = 1) {
  newMatchGen(); closeModal(); hideLevelComplete();
  localStorage.removeItem(SAVE_KEY);
  mode = "survival"; isDailyMode = false; customLayout = null;
  survivalRound = round;
  if (round === 1) track("survival_start", {});
  document.getElementById("mainMenu").style.display = "none";
  document.getElementById("gameView")?.classList.add("active");
  document.getElementById("sagaSkipBtn")?.style.setProperty("display", "none");
  if (timerContainer) timerContainer.style.display = "none";
  rows = 6; cols = 6;
  players = [{ name: "You", color: "#00ffcc" }, { name: "Enemy", color: "#ff4757" }];
  playerTypes = [{ type: "human", difficulty: null }, { type: "ai", difficulty: round >= 3 ? "hard" : "easy" }];
  applyCrowdRules();
  scores = [0, 0]; firstMove = [false, false]; current = 0;
  playing = true; resolving = false; movesMade = 0; playerMoves = 0;
  history = []; lastMove = null; replayRecord = null;
  levelTimer = trackTimer();
  board = Array.from({ length: rows }, () => Array.from({ length: cols }, () => ({ owner: -1, count: 0, isBlocked: false })));
  // enemy head start: round-1 single orbs (max 6), spread out, never on your side's corner
  const spots = [[5,5],[5,0],[0,5],[3,3],[5,2],[2,5]];
  for (let i = 0; i < Math.min(round - 1, spots.length); i++) { const [x, y] = spots[i]; board[y][x] = { owner: 1, count: 1, isBlocked: false }; }
  if (round > 1) firstMove[1] = true;
  const sagaObj = document.getElementById("sagaObjective");
  if (sagaObj) { sagaObj.textContent = `🛡 SURVIVAL · ROUND ${round}${round >= 3 ? " · HARD" : ""}`; sagaObj.classList.add("active"); }
  setCellSize(cols, rows);
  buildBoardDOM();
  hintsRemaining = START_HINTS; updateHintCount();
  updateStatus(); updateScores(); paintAll(); refitBoard();
  processTurn();
}
function endSurvivalRound(won) {
  playing = false;
  const cleared = won ? survivalRound : survivalRound - 1;
  if (won) {
    grantXP(30);
    goal("play"); goal("win"); goal("survival", cleared);
    playSound("win"); haptic("win");
    postInfoMsg(`🛡 Round ${survivalRound} cleared!`, "#00ffcc", 1500);
    const gen = matchGen;
    setTimeout(() => { if (gen === matchGen && mode === "survival") startSurvival(survivalRound + 1); }, 1700);
    return;
  }
  goal("play");
  const { best, isNew } = submitSurvival(cleared);       // the run is over: now it counts
  track("survival_end", { rounds: cleared, best });
  if (isNew && cleared > 0) { addCoins(10 + cleared * 5); updateCoinDisplay(); }
  haptic("lose");
  setupShareButton(false);
  modalTitle.textContent = "Survival over";
  modalBody.innerHTML = `You cleared <b>${cleared}</b> round${cleared === 1 ? "" : "s"}.<br>Best: ${best} round${best === 1 ? "" : "s"}`
    + (isNew && cleared > 0 ? `<div class="cs-rec">🏅 New best! +${10 + cleared * 5} 🪙</div>` : "");
  if (modalReplayBtn) modalReplayBtn.textContent = "Try Again";
  gameModal.style.display = "flex";
}

// Modules that don't import analytics (boardeditor.js) report events this way.
window.addEventListener("ncr:track", e => track(e.detail?.name, e.detail?.props || {}));

// ── FIRST-RUN ONBOARDING ─────────────────────────────────────────────────────
// Instead of three text cards, a brand-new player's first tap sets off a big
// chain: a 5×5 board with one of their orbs one short of bursting, wrapped in
// an enemy cluster that is all one short too (the "Test 1" layout: ~10 bursts,
// enemy wiped). Then one card explains the rule they just watched and sends
// them into a normal match. No stats, XP or win screen — it's a demo.
let onboarding = false;
function startOnboarding() {
  onboarding = true;
  mode = mode || "normal";
  rows = 5; cols = 5;
  players = [{ name: "You", color: "#00ffcc" }, { name: "Enemy", color: "#ff4757" }];
  playerTypes = [{ type: "human" }, { type: "static" }];
  scores = [0, 0]; firstMove = [true, true]; current = 0;
  playing = true; resolving = false; movesMade = 0; playerMoves = 0;
  history = []; lastMove = null; replayRecord = null;
  board = Array.from({ length: rows }, () => Array.from({ length: cols }, () => ({ owner: -1, count: 0, isBlocked: false })));
  board[0][0] = { owner: 0, count: 1, isBlocked: false };
  for (const [x, y, n] of [[1,0,2],[2,0,2],[0,1,2],[1,1,3],[2,1,3],[3,1,3],[0,2,2],[1,2,3],[2,2,3]])
    board[y][x] = { owner: 1, count: n, isBlocked: false };
  stopTimer();
  if (timerContainer) timerContainer.style.display = "none";
  if (undoBtn) undoBtn.style.display = "none";
  const hb = document.getElementById("hintBtn"); if (hb) hb.style.display = "none";
  const sagaObj = document.getElementById("sagaObjective");
  if (sagaObj) { sagaObj.textContent = "👆 Tap the glowing corner"; sagaObj.classList.add("active"); }
  setCellSize(cols, rows);
  buildBoardDOM();
  updateScores(); paintAll(); refitBoard();
  if (turnBadge) turnBadge.style.background = players[0].color;
  statusText.textContent = "Your orb is one away from bursting…";
  track("onboarding_start", {});
  setTimeout(() => { if (onboarding && playing) markTarget(cellBox(0, 0)); }, 350);
}
function finishOnboarding(skipped = false) {
  onboarding = false;
  localStorage.setItem("neon_tutorial_done", "1");
  clearMoveMarks();
  document.getElementById("sagaObjective")?.classList.remove("active");
  if (undoBtn) undoBtn.style.display = "";
  const hb = document.getElementById("hintBtn"); if (hb) hb.style.display = "";
  if (timerContainer) timerContainer.style.display = mode === "timeAttack" ? "inline-block" : "none";
  track("onboarding_done", { skipped });
}
function showOnboardingCard() {
  playing = false;
  let card = document.getElementById("onboardCard");
  if (!card) {
    card = document.createElement("div");
    card.id = "onboardCard";
    card.className = "tutorial-overlay";
    card.innerHTML = `<div class="tutorial-card">
      <div class="tut-step active">
        <div class="tut-icon">💥</div>
        <div class="tut-title">That's a chain reaction!</div>
        <div class="tut-desc">A cell bursts when it's full: <b>corners 2</b>, <b>edges 3</b>, <b>middle 4</b>. Each burst throws orbs into the next cells and turns them your colour.<br><br>Wipe out every enemy orb to win.</div>
      </div>
      <div class="tut-nav"><button id="onboardPlayBtn" class="tut-btn primary" type="button">Play a real match ▶</button></div>
    </div>`;
    document.body.appendChild(card);
  }
  card.style.display = "flex";
  document.getElementById("onboardPlayBtn").onclick = () => {
    card.style.display = "none";
    finishOnboarding();
    useMenuRoster();
    resetGame();
  };
}

// ── TUTORIAL ──────────────────────────────────────────────────────────────────
let tutStep = 0;

function showTutorial() {
  if (localStorage.getItem('neon_tutorial_done')) return;
  tutStep = 0;
  const overlay = document.getElementById('tutorialOverlay');
  if (!overlay) return;
  overlay.style.display = 'flex';
  updateTutStep();
  const nb = document.getElementById('tutNextBtn'); if (nb) nb.onclick = advanceTutorial;
  const sb = document.getElementById('tutSkipBtn'); if (sb) sb.onclick = closeTutorial;
}

function updateTutStep() {
  document.querySelectorAll('.tut-step').forEach((el, i) => el.classList.toggle('active', i === tutStep));
  document.querySelectorAll('.tut-dot').forEach((el, i) => el.classList.toggle('active', i === tutStep));
  const nextBtn = document.getElementById('tutNextBtn');
  if (nextBtn) nextBtn.textContent = tutStep === 2 ? "Let's Play! 🚀" : "Next ▶";
}

function advanceTutorial() {
  if (tutStep < 2) { tutStep++; updateTutStep(); } else { closeTutorial(); }
}

function closeTutorial() {
  localStorage.setItem('neon_tutorial_done', '1');
  const overlay = document.getElementById('tutorialOverlay');
  if (overlay) overlay.style.display = 'none';
}

function handleModeChange() {
  mode = modeSelect.value;
  updateMenuCards();
  document.getElementById("sagaPlayerColor")?.addEventListener("input", updateMenuCards, { once: true });
  if (timerContainer)
    timerContainer.style.display = mode === "timeAttack" ? "inline-block" : "none";

  const standardControls = document.getElementById("standardControls");
  const sagaControls = document.getElementById("sagaControls");

  if (mode === "saga") {
    if (standardControls) standardControls.style.display = "none";
    if (sagaControls) sagaControls.style.display = "flex";
    const pct = document.getElementById("playerConfigToggle"); if (pct) pct.style.display = "none";
  } else {
    if (standardControls) standardControls.style.display = "flex";
    if (sagaControls) sagaControls.style.display = "none";
    const pct = document.getElementById("playerConfigToggle"); if (pct) pct.style.display = "";
    setupPlayers(parseInt(playerCountSelect?.value, 10) || 2);
  }
}

function resetGame() {
  if (mode === "survival") { startSurvival(1); return; }
  if (mode === "lab") { startLab(); return; }
  newMatchGen();
  closeModal();
  // First quick match ever: a 30-second "make a huge chain" demo first.
  if (!localStorage.getItem("neon_tutorial_done") && (mode === "normal" || mode === "timeAttack") && !customLayout) {
    startOnboarding();
    return;
  }
  localStorage.removeItem(SAVE_KEY);

  // Hide saga objective when not in saga mode
  const sagaObj = document.getElementById("sagaObjective");
  if (sagaObj && mode !== "saga") sagaObj.classList.remove("active");

  // Show/hide in-game skip button
  const sagaSkipBtn = document.getElementById("sagaSkipBtn");
  if (sagaSkipBtn) sagaSkipBtn.style.display = canSkipLevel() ? "block" : "none";

  if (mode === "saga") {
    const level = SAGA_LEVELS[sagaCurrentLevel];
    if (!level) { backToMenu(); return; }
    initSagaLevel(level);
    return;
  }

  const fit = mode !== "online" && !customLayout && gridSelect.value === "fit";
  let [c, r] = (mode === "online" || customLayout) ? [cols, rows] : fit ? fitGrid(players.length) : gridSelect.value.split("x").map(Number);
  fitDims = fit ? `${c}x${r}` : "";
  if (!customLayout && mode !== "online" && !fit) {
    cols = c; rows = r;
    const bigger = gridForPlayers(players.length);          // 8 players on 6×6 isn't a game
    if (bigger) {
      [c, r] = bigger.split("x").map(Number);
      if (gridSelect) gridSelect.value = bigger;
      document.querySelectorAll('.chips[data-for="gridSelect"] .chip')
        .forEach(ch => ch.classList.toggle("active", ch.dataset.value === bigger));
      postInfoMsg(`Board widened to ${c}×${r} for ${players.length} players`, "#ffa502", 2600);
    }
  }
  cols = c;
  rows = r;
  applyCrowdRules();
  levelTimer = trackTimer();
  track("match_start", { mode, grid: gridSelect.value, players: players.length, ai_diff: playerTypes.find(p => p?.type === "ai")?.difficulty || null });
  setCellSize(cols, rows);
  current = 0;
  playing = true;

  firstMove = players.map(() => false);
  history = [];
  movesMade = 0;
  playerMoves = 0;

  // Start fresh replay recording
  if (!isReplaying) {
    const gridLabel = `${cols}×${rows}`;
    replayRecord = {
      id: Date.now(),
      date: new Date().toISOString(),
      mode,
      rows, cols, gridLabel,
      players: players.map(p => ({ name: p.name, color: p.color })),
      moves: [],
      winner: -1,
      winnerName: ''
    };
  }

  board = Array.from({ length: rows }, () =>
    Array.from({ length: cols }, () => ({
      owner: -1,
      count: 0,
      isBlocked: false
    }))
  );
  applyCustomLayout();

  buildBoardDOM();

  lastMove = null;
  hintsRemaining = START_HINTS;
  updateHintCount();
  updateStatus();
  updateScores();
  paintAll();
  refitBoard();
  showTutorial();
  if (mode === "timeAttack") {
    timeLeft = timeLimit;
    if (timeLeftSpan) timeLeftSpan.textContent = timeLeft;
    startTimer();
  }
  processTurn();
}

function initSagaLevel(level) {
  rows = level.rows;
  cols = level.cols;
  levelTimer = trackTimer();
  track("level_start", { level: sagaCurrentLevel + 1, level_id: level.id, boss: !!level.isBoss, daily: isDailyMode, fails: sagaConsecutiveFails });
  setCellSize(cols, rows);
  current = 0;
  playing = true;
  movesMade = 0;
  playerMoves = 0;
  history = [];
  lastMove = null;
  hintsRemaining = START_HINTS;
  hintsUsed = 0;
  turnsSinceHint = 0;
  lastNudgeTurn = -99;

  const aiDiff = document.getElementById("sagaAiDifficultySelect")?.value || "hard";
  const sagaMode = document.getElementById("sagaPlayerCountSelect")?.value || "ai";
  const playerCount = sagaMode === "3" ? 3 : 2;

  const playerColor = document.getElementById("sagaPlayerColor")?.value || "#00ffcc";

  if (sagaMode === "2") {
    players = [
      { name: "Player 1", color: playerColor },
      { name: "Player 2", color: "#ff4757" }
    ];
    playerTypes = [{ type: "human" }, { type: "human" }];
  } else if (sagaMode === "3") {
    players = [
      { name: "Player 1", color: playerColor },
      { name: "Player 2", color: "#ff4757" },
      { name: "Player 3", color: "#ffd700" }
    ];
    playerTypes = [{ type: "human" }, { type: "human" }, { type: "human" }];
  } else {
    players = [
      { name: "You", color: playerColor },
      { name: "Enemy", color: "#ff4757" }
    ];
    playerTypes = [{ type: "human" }, { type: "ai", difficulty: aiDiff }];
  }
  scores = Array(playerCount).fill(0);
  firstMove = Array(playerCount).fill(false);

  board = Array.from({ length: rows }, () =>
    Array.from({ length: cols }, () => ({
      owner: -1, count: 0, isBlocked: false
    }))
  );

  for (const [bx, by] of level.blockedCells) {
    if (board[by]?.[bx] !== undefined) board[by][bx].isBlocked = true;
  }

  for (const orb of level.presetOrbs) {
    board[orb.y][orb.x].owner = orb.player;
    board[orb.y][orb.x].count = orb.count;
    firstMove[orb.player] = true; // mark as already placed (for elimination check)
  }
  if (applyBoss(board, level, sagaCurrentLevel)) track("boss_start", { level: sagaCurrentLevel + 1 });
  // Ghost to race: a friend's code for this level, else your own best run (never in the Daily).
  activeGhost = isDailyMode ? null
    : friendGhost && friendGhost.level === sagaCurrentLevel + 1 ? { moves: friendGhost.moves, score: friendGhost.score, friend: true }
    : getGhost(level.id);

  buildBoardDOM();

  updateHintCount();
  updateScores();
  updateStatus();
  paintAll();
  refitBoard();

  const sagaObj = document.getElementById("sagaObjective");
  if (sagaObj) {
    sagaObj.textContent = sagaTitle();
    sagaObj.classList.add("active");
  }

  showLevelIntro(level, sagaCurrentLevel);
}

function handleMove(x, y) {
  if (isReplaying) return;                       // replays are watch-only
  if (!playerTypes[current]) return;
  if (!playing || resolving || playerTypes[current].type === "ai") return;
  if (board[y][x].isBlocked) return;
  if (board[y][x].owner !== -1 && board[y][x].owner !== current) return;
  if (board[y][x].shield > 0 && current !== BOSS_ENEMY) { postInfoMsg("🛡 Shielded: blast it from a cell next to it", "#7fd8ff", 1800); return; }
  if (onboarding && (x !== 0 || y !== 0)) { markTarget(cellBox(0, 0)); return; }
  clearThreatMarks(); clearAiMark();
  if (onlineActive()) {                          // 🧪 vpvp: taps go to the room, moves apply from the channel
    if (current !== onlineMySlot()) return;
    onlineSendMove(x, y);
    return;
  }
  makeMove(x, y);
}

function clearHintSpotlight() {
  clearTimeout(window.__hintTimer);
  gpu?.clearHint();
  if (gpu) { highlightLastMove(); }
  boardEl.classList.remove("hint-dim");
  for (const el of boardEl.querySelectorAll(".hint-active")) { el.classList.remove("hint-active"); el.title = ""; }
}

// Viewport box [cx, cy, size] of a cell, on either renderer (for movemark.js).
function cellBox(x, y) {
  if (gpu) { const [cx, cy] = gpu.cellCenter(x, y); return [cx, cy, gpu.size]; }
  const el = boardEl.children[y * cols + x];
  if (!el) return null;
  const r = el.getBoundingClientRect();
  return [r.left + r.width / 2, r.top + r.height / 2, Math.min(r.width, r.height)];
}
// After an AI move: its cells one orb from bursting that touch one of yours.
function aiThreatBoxes(owner) {
  const out = [];
  for (let y = 0; y < rows; y++) for (let x = 0; x < cols; x++) {
    const c = board[y][x];
    if (c.owner !== owner || c.isBlocked) continue;
    if (c.count !== capacity(x, y, rows, cols, board) - 1) continue;
    const touchesHuman = neighbors(x, y, rows, cols, board).some(([nx, ny]) => {
      const n = board[ny]?.[nx]; return n && n.owner >= 0 && n.owner !== owner && playerTypes[n.owner]?.type !== "ai";
    });
    if (touchesHuman) out.push(cellBox(x, y));
  }
  return out.filter(Boolean);
}

// AI move log: one line under the top bar ("🤖 Enemy played row 3, col 4"),
// also read out by screen readers (aria-live).
function logAiMove(who, x, y) {
  const el = document.getElementById("aiMoveLog");
  if (!el) return;
  const name = players[who]?.name || "AI";
  el.textContent = `🤖 ${name} played row ${y + 1}, col ${x + 1}`;
  el.style.color = players[who]?.color || "";
  el.classList.add("show");
}
const AI_THINK_KEY = "neon_ai_thinking";
function showAiThinking() { return localStorage.getItem(AI_THINK_KEY) === "1"; }

async function makeMove(x, y) {
  cancelHint();
  clearHintSpotlight();
  playSound("click");
  lastMove = { x, y };

  history.push(JSON.stringify({
      board: board.map(r => r.map(c => ({...c}))),
      current,
      scores: [...scores],
      movesMade, playerMoves,
      firstMove: [...firstMove],
      lastMove
  }));

  // Record move for replay (skip during replay playback)
  if (replayRecord && !isReplaying) replayRecord.moves.push({ x, y });

  board[y][x].owner = current;
  board[y][x].count += 1;
  movesMade++;
  if (current === 0 && playerTypes[0]?.type !== "ai") playerMoves++;

  paintCell(x, y);
  firstMove[current] = true;
  const byAI = playerTypes[current]?.type === "ai" && !isReplaying;
  const mover = current;
  if (byAI) { markAiMove(() => cellBox(x, y), players[mover]?.color); logAiMove(mover, x, y); }

  // Film the board from the moment the orb lands. stopClip() throws the footage
  // away unless the chain turns out to be worth keeping.
  dropClip();
  if (gpu && current === 0 && !isReplaying) startClip(gpu.app.view);

  const gen = matchGen;
  resolving = true;
  try { await resolveReactions(); } finally { if (gen === matchGen) resolving = false; }
  if (gen !== matchGen) { await stopClip(0); return; }   // player left mid-chain: that match is gone
  await stopClip(lastChainWaves);
  if (gen !== matchGen) return;
  if (!byAI && mover === mySeat() && lastChainWaves > matchBestChain) {
    matchBestChain = lastChainWaves;
    if (replayRecord && !isReplaying) replayRecord.best = { move: replayRecord.moves.length - 1, waves: lastChainWaves };
  }
  if (hasClip() && !onboarding && mode !== "lab") offerChainClip();

  updateScores();
  if (destroyCapturedCores(board)) {
    postInfoMsg("💥 CORE DESTROYED", "#ffd700", 2200); haptic("mega");
    track("boss_core_destroyed", { level: sagaCurrentLevel + 1, moves: playerMoves });
    unlockAchievement("core_breaker", "Core Breaker", "Destroyed a boss core in Saga");
    syncBossMarks();
  }
  if (mode === "lab") { labAfterMove(); return; }
  if (onboarding) { clearMoveMarks(); track("onboarding_chain", { waves: lastChainWaves }); setTimeout(showOnboardingCard, 700); return; }
  if (byAI && playing) markThreats(aiThreatBoxes(mover), showAiThinking());

  if (mode === "puzzle") {
    puzzleMovesLeft--;
    updatePuzzleHUD();
    saveMatch();                                  // no-op guard below keeps puzzles out of resume
    if (playing) checkPuzzleEnd();                // current stays 0 — the charges never move
    return;
  }

  if (playing && !checkWin()) advanceTurn();
}

// ── PUZZLE MODE ──────────────────────────────────────────────────────────────
// The enemy never moves: their orbs are static charges. N placements to leave
// them with zero orbs. Every shipped puzzle is solver-verified (see puzzles.js).
let currentPuzzleIdx = -1;
let puzzleMovesLeft = 0;
let puzzleRetries = 0;

function puzzleEnemyOrbs() {
  let n = 0;
  for (const r of board) for (const c of r) if (c.owner === 1) n += c.count;
  return n;
}

function startPuzzle(i, isRetry = false) {
  const pz = PUZZLES[i];
  if (!pz) return;
  closeModal();
  document.getElementById("puzzleSelectModal").style.display = "none";
  document.getElementById("puzzleModal").style.display = "none";
  currentPuzzleIdx = i;
  puzzleRetries = isRetry ? puzzleRetries + 1 : 0;
  mode = "puzzle";
  isDailyMode = false;
  customLayout = null;
  track("puzzle_start", { puzzle: pz.id, retry: puzzleRetries });

  document.getElementById("mainMenu").style.display = "none";
  document.getElementById("gameView")?.classList.add("active");
  document.getElementById("sagaSkipBtn")?.style.setProperty("display", "none");
  if (undoBtn) undoBtn.style.display = "none";        // puzzles are commit-and-retry
  const hb = document.getElementById("hintBtn");
  if (hb) hb.style.display = "none";                  // the game never prints answers

  rows = pz.rows; cols = pz.cols;
  players = [{ name: "You", color: "#00ffcc" }, { name: "Charges", color: "#ff4757" }];
  playerTypes = [{ type: "human" }, { type: "static" }];
  newMatchGen();
  scores = [0, 0];
  firstMove = [true, true];
  current = 0;
  playing = true; resolving = false;
  movesMade = 0; playerMoves = 0;
  history = []; lastMove = null; replayRecord = null;
  puzzleMovesLeft = pz.moves;
  levelTimer = trackTimer();

  board = Array.from({ length: rows }, () =>
    Array.from({ length: cols }, () => ({ owner: -1, count: 0, isBlocked: false })));
  for (const [bx, by] of pz.blockedCells)
    if (board[by]?.[bx] !== undefined) board[by][bx].isBlocked = true;
  for (const o of pz.presetOrbs) { board[o.y][o.x].owner = o.player; board[o.y][o.x].count = o.count; }

  const sagaObj = document.getElementById("sagaObjective");
  if (sagaObj) { sagaObj.textContent = `🧩 PUZZLE ${i + 1}: ${pz.name}`; sagaObj.classList.add("active"); }
  document.getElementById("puzzleHud").style.display = "flex";
  setCellSize(cols, rows);
  buildBoardDOM();
  updatePuzzleHUD();
  updateScores(); paintAll(); refitBoard();
  if (turnBadge) turnBadge.style.background = players[0].color;
  statusText.textContent = "Clear every red charge";
}

function updatePuzzleHUD() {
  const el = document.getElementById("puzzleMovesLeft");
  if (!el) return;
  el.textContent = puzzleMovesLeft;
  el.classList.toggle("last-move-warn", puzzleMovesLeft === 1);
}

function endPuzzle(won) {
  playing = false;
  const pz = PUZZLES[currentPuzzleIdx];
  const modal = document.getElementById("puzzleModal");
  const title = document.getElementById("pzTitle");
  const starsEl = document.getElementById("pzStars");
  const body = document.getElementById("pzBody");
  const nextBtn = document.getElementById("pzNext");
  track(won ? "puzzle_win" : "puzzle_fail", { puzzle: pz.id, retries: puzzleRetries, movesLeft: puzzleMovesLeft });

  if (won) {
    const stars = puzzleRetries === 0 ? 3 : puzzleRetries <= 2 ? 2 : 1;
    const r = savePuzzleStars(pz.id, stars);
    grantXP(40 + (stars === 3 ? 20 : 0));
    if (r.first) { addCoins(15); updateCoinDisplay(); }
    goal("puzzle");
    title.textContent = "SOLVED!";
    starsEl.textContent = "⭐".repeat(stars) + "☆".repeat(3 - stars);
    body.textContent = puzzleRetries === 0 ? "First try. Flawless."
                     : `Cracked it after ${puzzleRetries} ${puzzleRetries === 1 ? "retry" : "retries"}.`;
    nextBtn.style.display = currentPuzzleIdx < PUZZLES.length - 1 ? "" : "none";
  } else {
    title.textContent = "OUT OF MOVES";
    starsEl.textContent = "";
    body.textContent = (puzzleRetries >= 1 && pz.hint) ? `Hint: ${pz.hint}` : "Their charges survived. Study the board and go again.";
    nextBtn.style.display = "none";
  }
  setTimeout(() => { modal.style.display = "flex"; }, won ? 650 : 350);
}

function checkPuzzleEnd() {
  if (puzzleEnemyOrbs() === 0) { endPuzzle(true); return true; }
  if (puzzleMovesLeft <= 0) { endPuzzle(false); return true; }
  statusText.textContent = puzzleMovesLeft === 1 ? "Last orb — make it count" : "Clear every red charge";
  return false;
}

function renderPuzzleSelect() {
  const grid = document.getElementById("puzzleSelectGrid");
  if (!grid) return;
  const allStars = getAllPuzzleStars();
  grid.innerHTML = "";
  PUZZLES.forEach((pz, i) => {
    const btn = document.createElement("button");
    const st = allStars[pz.id] || 0;
    btn.className = "level-card" + (st ? " completed" : " current");
    btn.innerHTML = `
      <span class="level-icon">${st ? "✓" : "🧩"}</span>
      <span class="level-num">PUZZLE ${i + 1}</span>
      <span class="level-name">${pz.name}</span>
      <span class="pz-moves-tag">${pz.moves} move${pz.moves > 1 ? "s" : ""}</span>
      ${st ? `<span class="level-stars">${"⭐".repeat(st)}${"☆".repeat(3 - st)}</span>` : ""}
    `;
    btn.addEventListener("click", () => startPuzzle(i));
    grid.appendChild(btn);
  });
  const done = PUZZLES.filter(p => allStars[p.id]).length;
  const sub = document.getElementById("puzzleSelectSub");
  if (sub) sub.textContent = `${done} / ${PUZZLES.length} solved · the red charges never move — you do`;
}

// ── STREAK REMINDERS ─────────────────────────────────────────────────────────
// One place that knows the current streak, so the Android schedule and the web
// nudge never disagree with what the HUD is showing.
function syncStreakReminder() {
  try {
    const streak = getDailyStreak();
    const done = isDailyCompleted();
    refreshStreakReminder(streak, done);
    nudgeIfAtRisk(streak, done);
  } catch (e) { console.warn("[notify]", e?.message || e); }
}

// ── CHAIN CLIPS ──────────────────────────────────────────────────────────────
// How many waves the last chain ran for, so makeMove knows whether the footage
// it just recorded is worth offering.
let lastChainWaves = 0;
let matchBestChain = 0;      // your biggest chain this match (Chain Score + replay highlight)

/**
 * A chain big enough to film just finished. Slide up a bar offering the clip;
 * it leaves on its own if the player ignores it, and never blocks the next move.
 */
function offerChainClip() {
  // The bar keeps its own copy of the clip. The AI (or the next player) moves
  // right after a chain, and that move starts a fresh recording — which used to
  // wipe the clip before the player could reach "Save / Share".
  const clip = currentClip();
  if (!clip) return;
  document.getElementById("clipBar")?.remove();
  const bar = document.createElement("div");
  bar.id = "clipBar";
  bar.className = "clip-bar";
  bar.innerHTML =
    `<span class="clip-txt">⚡ ×${clip.waves} chain — keep the clip?</span>` +
    `<button type="button" class="clip-go">Save / Share</button>` +
    `<button type="button" class="clip-no" aria-label="Dismiss">✕</button>`;
  document.body.appendChild(bar);
  requestAnimationFrame(() => bar.classList.add("show"));

  const close = () => { bar.classList.remove("show"); setTimeout(() => bar.remove(), 300); };
  const timeout = setTimeout(close, 9000);

  bar.querySelector(".clip-no").onclick = () => {
    clearTimeout(timeout);
    if (currentClip()?.blob === clip.blob) dropClip();   // never a newer clip
    close();
  };
  bar.querySelector(".clip-go").onclick = async () => {
    clearTimeout(timeout);
    const btn = bar.querySelector(".clip-go");
    btn.disabled = true; btn.textContent = "Preparing…";
    const how = await shareClip(clip);
    track("chain_clip", { waves: clip.waves, how });
    close();
    if (how === "saved") postInfoMsg("Clip saved to your downloads", "#00ffcc", 2600);
    else if (how === "shared") postInfoMsg("Clip shared", "#00ffcc", 2000);
  };
}

// ── RENDERER (GPU sprites via PixiJS, DOM as automatic fallback) ─────────────
let gpu = null;
let lastCellSize = 48;
function gpuWanted() { return localStorage.getItem("neon_renderer") !== "classic"; }
function initGPU() {
  if (gpu || !gpuWanted() || !GPUBoard.available()) return;
  try {
    gpu = new GPUBoard(boardEl.parentElement, (x, y) => {
      if (canPlayCell(x, y)) { haptic("place"); handleMove(x, y); }
      else if (playing && !resolving && playerTypes[current]?.type !== "ai") haptic("error");
    });
    document.body.classList.add("gpu-on");
    gpu.setOrbSkin(getSavedSkin());
    window.__gpu = gpu;                    // debug handle (console + automated tests)
    track("renderer", { mode: "gpu" });
  } catch (e) {
    reportError(e, { where: "gpu-init" });
    gpu = null;
    document.body.classList.remove("gpu-on");
  }
}
// One call for every cell repaint — GPU sprite update or DOM drawCell.
function paintCell(x, y, withPulse = false) {
  if (gpu) {
    const d = board[y][x];
    const cap = capacity(x, y, rows, cols, board);
    gpu.updateCell(x, y, { ...d, critical: d.count > 0 && d.count === cap - 1 }, players[d.owner]?.color);
  } else {
    drawCell(x, y, board, boardEl, cols, players, current, withPulse);
  }
}

// ── GRAPHICS QUALITY (PUBG-style: Auto / Low / Medium / Ultra) ────────────────
// Tier drives: CSS effects (body.gfx-*), particle counts + canvas resolution
// (fx.js reads window.__gfxTier), blast wave pacing, and theme canvas backgrounds.
const GFX_KEY = "neon_gfx";
function gfxSetting() { return localStorage.getItem(GFX_KEY) || "auto"; }
function resolveGfxTier() {
  const s = gfxSetting();
  if (s !== "auto") return s;
  if (!IS_TOUCH) return "high";
  const mem = navigator.deviceMemory || 4;          // GB (Chrome/Android reports it)
  const cores = navigator.hardwareConcurrency || 4;
  if (mem <= 3 || cores <= 4) return "low";
  if (mem <= 6) return "med";
  return "high";
}
function applyGfx() {
  const t = resolveGfxTier();
  window.__gfxTier = t;
  document.body.classList.remove("gfx-low", "gfx-med", "gfx-high");
  document.body.classList.add("gfx-" + t);
  document.querySelectorAll(".chips[data-for=gfxTier] .chip").forEach(ch => ch.classList.toggle("active", ch.dataset.value === gfxSetting()));
  window.dispatchEvent(new Event("gfxchange"));    // fx.js re-sizes its canvas
  applyTheme(currentThemeId());                    // low: theme canvases stop; high: restart
  track("gfx_tier", { setting: gfxSetting(), resolved: t });
}
// ── BLAST SPEED ───────────────────────────────────────────────────────────────
// Settings slider 0–100%. 100% = the tuned wave delays below; 0% = 8x slower so
// every hop of a chain is watchable. Purely visual: the result of a chain never
// changes, and in online rooms each player sees their own speed.
const BLAST_KEY = "neon_blast_speed";
function blastSpeed() {
  const v = parseInt(localStorage.getItem(BLAST_KEY) ?? "100", 10);
  return Number.isFinite(v) ? Math.min(100, Math.max(0, v)) : 100;
}
function blastFactor() { return 1 + ((100 - blastSpeed()) / 100) * 7; }   // 100% = 1x, 0% = 8x slower

// The slider used to stretch only the pause BETWEEN waves; the blasts themselves
// still snapped at full speed. Now one timescale is shared with renderer.js
// (pops, sparks, comets) and fx.js (rings, particles, stagger delays), so 10%
// really is a chain in slow motion. Mega chains dip it further for their finale.
let slowMoBoost = 1;
function syncBlastTime() { window.__blastTime = slowMoBoost / blastFactor(); }
let _megaT = 0;
// Big chains get a short board zoom. They used to ALSO drop to 0.3x speed for
// 1.5 s, which made every chain of 13+ blasts go fast → slow → fast (waves went
// 117 ms → 400 ms → 117 ms apart). Players read that as lag, so the pace now
// stays steady and only the zoom remains.
function megaSlowMo(ms) {
  boardEl?.parentElement?.classList.add("megazoom");
  clearTimeout(_megaT);
  _megaT = setTimeout(() => { boardEl?.parentElement?.classList.remove("megazoom"); }, ms);
}
syncBlastTime();

// Sample chain: three cells blow up one after another at the slider's speed,
// using the player's actual blast skin, so the number on the slider is a feeling.
let _pvT = [];
function runSpeedPreview() {
  const box = document.getElementById("speedPreview");
  if (!box) return;
  _pvT.forEach(clearTimeout); _pvT = [];
  box.classList.add("show");
  document.getElementById("speedPreviewPct").textContent = blastSpeed() + "%";
  const cells = [...box.querySelectorAll(".spv-cell")];
  cells.forEach(c => c.classList.remove("boom"));
  const hop = Math.max(170, Math.round(flightMs(0) * blastFactor() / slowMoBoost) + 60);
  const dur = Math.round(260 * blastFactor());
  const colors = ["#ff4455", "#00ffcc", "#ffd700"];
  cells.forEach((c, i) => {
    c.style.setProperty("--boom-dur", dur + "ms");
    _pvT.push(setTimeout(() => {
      c.classList.add("boom");
      const r = c.getBoundingClientRect();
      previewBlast(r.left + r.width / 2, r.top + r.height / 2, colors[i]);
      playSound("explode");
    }, 260 + i * hop));
  });
  _pvT.push(setTimeout(() => box.classList.remove("show"), 260 + 2 * hop + dur + 1500));
}
// Like spawnBlast, but the default skin draws on the full-screen fx canvas —
// the GPU board's own sparks would land inside the board, not in the popup.
function previewBlast(x, y, color) {
  const skin = getSavedBlastSkin();
  if (skin === "shockwave")           spawnShockwave(x, y, color);
  else if (skin === "void")           spawnVoidCollapse(x, y, color);
  else if (skin === "pulse")          spawnPulse(x, y, color);
  else if (skin === "ripple")         spawnRipple(x, y, color);
  else if (skin === "void-implosion") spawnVoidImplosion(x, y, color);
  else if (skin === "elemental")      spawnElemental(x, y, currentThemeId(), color);
  else if (skin === "hearts")         spawnHearts(x, y, color);
  else                                spawnParticles(x, y, color);
}

// ── BOARD GAP ─────────────────────────────────────────────────────────────────
// Settings slider 0–12 px between cells (default 4). One CSS variable drives the
// DOM board; the GPU renderer reads the same variable when it lays cells out.
const GAP_KEY = "neon_cell_gap";
function cellGap() {
  const v = parseInt(localStorage.getItem(GAP_KEY) ?? "4", 10);
  return Number.isFinite(v) ? Math.min(12, Math.max(0, v)) : 4;
}
function applyCellGap(px) {
  document.documentElement.style.setProperty("--cell-gap", px + "px");
  if (gpu && gpu.rows) gpu.resize(lastCellSize);     // re-lay cells with the new gap
  refitBoard();                                      // cell size may change to keep the board on screen
}
// How long an orb takes to fly to the next cell, in ms at 100% blast speed. The
// renderer's ticker scales it by the live timescale (Settings slider + mega-chain
// dip), so this is the chain's rhythm: one wave per landing. Long chains speed up
// in steps so a 100-wave chain still ends in a few seconds — but nothing jumps.
let waveSeq = 0;
function flightMs(wave) {
  const base = window.__gfxTier === "low" ? 115 : 130;
  // Very long chains still speed up so they end in a few seconds, but as a smooth
  // ramp (no sudden steps): wave 25 ≈ 0.75x, 60 ≈ 0.55x, 100 ≈ 0.42x, floor 0.3x.
  const k = Math.max(0.3, 1 / (1 + Math.max(0, wave - 10) / 45));
  return Math.max(34, Math.round(base * k));
}
// ── PERFORMANCE ADVISOR ───────────────────────────────────────────────────────
// If a chain visibly stutters on this device, gently guide the player (once):
// cute note → the ⚙️ gear glows → in Settings, Graphics pulses (step 1), then
// Themes pulses (step 2). Nothing is ever forced off.
const PERF_NOTE_KEY = "neon_perf_note_done";
let tourStep = 0;   // 0 = off, 1 = highlight Graphics, 2 = highlight Themes
function maybePerfAdvisor(badWaves, totalWaves) {
  if (localStorage.getItem(PERF_NOTE_KEY)) return;
  if (badWaves < 3 || totalWaves < 4) return;                    // needs real, repeated stutter
  localStorage.setItem(PERF_NOTE_KEY, "1");
  track("perf_note_shown", { badWaves, totalWaves, tier: window.__gfxTier });
  const note = document.getElementById("perfNote");
  if (note) { note.style.display = "flex"; requestAnimationFrame(() => note.classList.add("show")); }
  document.getElementById("sidebarToggle")?.classList.add("attention");
  document.getElementById("menuSettingsBtn")?.classList.add("attention");
  tourStep = 1;
}
function dismissPerfNote() {
  const note = document.getElementById("perfNote");
  if (note) { note.classList.remove("show"); setTimeout(() => { note.style.display = "none"; }, 300); }
}
function perfTourOnSettingsOpen() {
  if (!tourStep) return;
  dismissPerfNote();
  document.getElementById("sidebarToggle")?.classList.remove("attention");
  document.getElementById("menuSettingsBtn")?.classList.remove("attention");
  document.querySelector('.ss-tab[data-tab="game"]')?.click();
  document.getElementById("gfxSection")?.classList.add("bulge");
  track("perf_tour_step", { step: 1 });
}
function perfTourAdvance() {                                     // called when a Graphics chip is tapped
  if (tourStep !== 1) return;
  tourStep = 2;
  document.getElementById("gfxSection")?.classList.remove("bulge");
  document.querySelector('.ss-tab[data-tab="look"]')?.click();
  document.getElementById("themeSection")?.classList.add("bulge");
  track("perf_tour_step", { step: 2 });
}
function perfTourEnd() {
  if (!tourStep) return;
  tourStep = 0;
  document.getElementById("gfxSection")?.classList.remove("bulge");
  document.getElementById("themeSection")?.classList.remove("bulge");
}

function gfxBurstCap() {
  return window.__gfxTier === "low" ? 2 : window.__gfxTier === "high" ? 10 : 4;
}

// ── AUTOSAVE / RESUME ─────────────────────────────────────────────────────────
// Every completed move snapshots the match so an app kill (phone call, low
// memory, back button) never loses a game. The menu offers "Resume".
const SAVE_KEY = "neon_match_v1";
function saveMatch() {
  if (!playing || isReplaying || !board.length || mode === "online" || mode === "puzzle" || mode === "survival" || mode === "lab" || seasonRun) return;
  try {
    localStorage.setItem(SAVE_KEY, JSON.stringify({
      v: 1, savedAt: Date.now(),
      mode, sagaCurrentLevel, isDailyMode, gridValue: gridSelect?.value,
      rows, cols, players, playerTypes, board, current, movesMade, playerMoves, firstMove, scores,
      timeLeft, hintsUsed, hintsRemaining, lastMove, sagaConsecutiveFails,
    }));
  } catch (e) { reportError(e, { where: "saveMatch" }); }
}
function clearSavedMatch() { localStorage.removeItem(SAVE_KEY); updateResumeCard(); }
function getSavedMatch() {
  try { const s = JSON.parse(localStorage.getItem(SAVE_KEY) || "null"); return s && s.v === 1 && s.board?.length ? s : null; } catch { return null; }
}
function buildBoardDOM() {
  if (gpu) {
    boardEl.style.display = "none";
    boardEl.innerHTML = "";
    gpu.setPlayers(players);
    gpu.build(rows, cols, lastCellSize);
    return;
  }
  boardEl.style.display = "";
  boardEl.innerHTML = "";
  boardEl.style.gridTemplateColumns = `repeat(${cols}, var(--cell-w))`;
  for (let y = 0; y < rows; y++)
    for (let x = 0; x < cols; x++) {
      const cell = document.createElement("button");
      cell.className = "cell";
      bindCell(cell, x, y);
      boardEl.appendChild(cell);
    }
}
function updateResumeCard() {
  const card = document.getElementById("resumeCard");
  if (!card) return;
  const s = getSavedMatch();
  if (!s) { card.style.display = "none"; return; }
  const what = s.mode === "saga" ? `Saga · Level ${s.sagaCurrentLevel + 1}` : s.mode === "timeAttack" ? `Time Attack · ${s.timeLeft}s left` : `Quick Match · ${s.cols}×${s.rows}`;
  const ago = Math.max(1, Math.round((Date.now() - s.savedAt) / 60000));
  document.getElementById("resumeTitle").textContent = what;
  document.getElementById("resumeMeta").textContent = `${s.movesMade} moves · ${ago < 60 ? ago + " min" : Math.round(ago / 60) + " h"} ago`;
  card.style.display = "";
}
function resumeMatch() {
  const s = getSavedMatch();
  if (!s) return;
  track("match_resume", { mode: s.mode, moves: s.movesMade });
  closeModal(); hideLevelComplete();
  mode = s.mode;
  if (modeSelect) { modeSelect.value = mode; }
  document.querySelectorAll(".mode-card").forEach(c => c.classList.toggle("selected", c.dataset.mode === mode));
  sagaCurrentLevel = s.sagaCurrentLevel; isDailyMode = !!s.isDailyMode; sagaConsecutiveFails = s.sagaConsecutiveFails || 0;
  if (s.gridValue && gridSelect) gridSelect.value = s.gridValue;
  fitDims = s.gridValue === "fit" ? `${s.cols}x${s.rows}` : "";
  rows = s.rows; cols = s.cols;
  players = s.players; playerTypes = s.playerTypes;
  board = s.board; current = s.current; movesMade = s.movesMade; playerMoves = s.playerMoves || 0;
  firstMove = s.firstMove; scores = s.scores; timeLeft = s.timeLeft; hintsUsed = s.hintsUsed || 0; hintsRemaining = s.hintsRemaining ?? hintsRemaining;
  lastMove = s.lastMove || null; history = []; replayRecord = null; playing = true; newMatchGen();
  seasonRun = null; friendGhost = null;
  activeGhost = mode === "saga" && !isDailyMode ? getGhost(SAGA_LEVELS[sagaCurrentLevel]?.id) : null;

  document.getElementById("mainMenu").style.display = "none";
  document.getElementById("gameView")?.classList.add("active");
  const sagaObj = document.getElementById("sagaObjective");
  if (sagaObj) { if (mode === "saga") { sagaObj.textContent = sagaTitle(); sagaObj.classList.add("active"); } else sagaObj.classList.remove("active"); }
  const skip = document.getElementById("sagaSkipBtn"); if (skip) skip.style.display = canSkipLevel() ? "block" : "none";
  if (timerContainer) timerContainer.style.display = mode === "timeAttack" ? "inline-block" : "none";
  buildBoardDOM();
  setCellSize(cols, rows);
  updateHintCount(); updateStatus(); updateScores(); paintAll(); highlightLastMove(); refitBoard();
  if (mode === "timeAttack") { if (timeLeftSpan) timeLeftSpan.textContent = timeLeft; startTimer(); }
  postInfoMsg("▶ Match resumed", "#00ffcc", 1800);
  processTurn();
}

// ── CELL INPUT ────────────────────────────────────────────────────────────────
// Instant feedback: the cell squeezes on pointerdown (no waiting for click), and
// on touch the move fires on pointerdown itself — the board never scrolls
// (touch-action: none) so there is nothing to wait for. Mouse keeps click.
function bindCell(cell, x, y) {
  let firedByTouch = false;
  cell.addEventListener("pointerdown", e => {
    cell.classList.add("press");
    if (e.pointerType === "touch" || e.pointerType === "pen") {
      firedByTouch = true;
      if (canPlayCell(x, y)) { haptic("place"); handleMove(x, y); }
      else haptic("error");
    }
  }, { passive: true });
  const release = () => cell.classList.remove("press");
  cell.addEventListener("pointerup", release, { passive: true });
  cell.addEventListener("pointercancel", release, { passive: true });
  cell.addEventListener("pointerleave", release, { passive: true });
  cell.addEventListener("click", () => {
    if (firedByTouch) { firedByTouch = false; return; }   // touch already handled it
    handleMove(x, y);
  });
}
function canPlayCell(x, y) {
  if (isReplaying) return false;                 // replays are watch-only
  if (onlineActive() && current !== onlineMySlot()) return false;   // 🧪 vpvp: not your turn
  if (!playerTypes[current] || !playing || resolving || playerTypes[current].type === "ai") return false;
  const c = board[y]?.[x];
  return !!c && !c.isBlocked && (c.owner === -1 || c.owner === current) && !(c.shield > 0 && current !== BOSS_ENEMY);
}

/* ⭐ FAST PHYSICS SYSTEM (mobile-tuned)
 * Per wave: measure cell centres ONCE before touching the DOM (no layout thrash),
 * mutate the board model, then redraw each dirty cell ONCE, play ONE explode sound,
 * and spawn at most a handful of particle bursts. */
const IS_TOUCH = matchMedia("(hover: none)").matches || /Android|iPhone|iPad|iPod/i.test(navigator.userAgent);
async function resolveReactions() {
  const gen = matchGen;
  const q = [];

  const findExplosions = () => {
    q.length = 0;
    for (let y = 0; y < rows; y++)
      for (let x = 0; x < cols; x++)
        if (board[y][x].count >= capacity(x, y, rows, cols, board))
          q.push([x, y]);
  };

  findExplosions();
  if (!q.length) return;

  const sleep = ms => new Promise(r => requestAnimationFrame(() => setTimeout(r, ms)));
  let loops = 0;
  let waveCount = 0;
  let totalBlast = 0;
  let badWaves = 0;
  const color = players[current].color;
  const MAX_BURSTS = gfxBurstCap();

  let prevBursts = [];                       // last wave's burst points → lightning arcs
  let megaFired = false;
  const storm = document.body.classList.contains("theme-electric");
  const lowGfx = window.__gfxTier === "low";

  // Cell centres don't move during a chain — measure lazily, once per cell.
  const centres = new Map();
  const centreOf = (x, y) => {
    if (gpu) return gpu.cellCenter(x, y);
    const k = y * cols + x;
    let c = centres.get(k);
    if (!c) {
      const r = boardEl.children[k].getBoundingClientRect();
      c = [r.left + r.width / 2, r.top + r.height / 2];
      centres.set(k, c);
    }
    return c;
  };

  // Cap at 400 iterations — 400 × 8ms worst case = 3.2s max
  while (q.length && loops++ < (mode === "lab" ? 120 : 400)) {
    waveCount++;
    updateScores();

    // Early exit: if only one player has orbs the game is decided — skip the rest of the animation
    if (mode !== "lab" && aliveIndices().length <= 1) break;

    if (document.body.classList.contains("theme-matrix")) triggerMatrixFlash();
    if (localMagmaSettings.heatActive && !IS_TOUCH) triggerHeat();

    const wave = [...new Set(q.map(([x, y]) => `${x},${y}`))]
      .map(s => s.split(",").map(Number))
      .filter(([x, y]) => board[y][x].count >= capacity(x, y, rows, cols, board));

    totalBlast += wave.length;
    q.length = 0;
    if (!wave.length) { findExplosions(); continue; }
    if (storm && (wave.length >= 3 || waveCount % 5 === 0)) triggerLightning();
    if (!megaFired && totalBlast >= 13 && !isReplaying) { megaFired = true; megaSlowMo(1500); }

    // 1) READ phase — measure before any DOM write
    const showFX = wave.length <= 10 || waveCount % 3 === 0;
    const step = Math.max(1, Math.ceil(wave.length / MAX_BURSTS));
    const bursts = showFX ? wave.filter((_, i) => i % step === 0).map(([x, y]) => centreOf(x, y)) : [];

    // 2) MODEL phase — apply every explosion in the wave
    const dirty = new Set();
    const receivers = new Set();
    let shieldHit = false;
    const launched = [];                        // [x, y, targets, orbs left behind]
    for (const [x, y] of wave) {
      const cap = capacity(x, y, rows, cols, board);
      const cell = board[y][x];
      const shielded = [];
      const targets = neighbors(x, y, rows, cols, board).filter(([nx, ny]) => {
        const t = board[ny][nx];
        if (!(t.shield > 0) || current === BOSS_ENEMY) return true;
        t.shield -= 1; shielded.push([nx, ny]); shieldHit = true;   // absorbed: strips one layer
        return false;
      });
      // Orbs sent into a wall are absorbed (classic rule). They still fly — into
      // the wall, where they fizzle — so the count of orbs leaving always matches
      // the capacity the player sees. Holes (custom boards) get nothing.
      const walls = [[x - 1, y], [x + 1, y], [x, y - 1], [x, y + 1]]
        .filter(([nx, ny]) => nx >= 0 && ny >= 0 && nx < cols && ny < rows && board[ny][nx].isBlocked && !board[ny][nx].hidden)
        .concat(shielded);
      launched.push([x, y, targets, Math.max(0, cell.count - cap), walls]);
      cell.count -= cap;
      if (cell.count === 0) cell.owner = -1;
      dirty.add(y * cols + x);
      for (const [nx, ny] of targets) {
        board[ny][nx].owner = current;
        board[ny][nx].count += 1;
        dirty.add(ny * cols + nx);
        receivers.add(ny * cols + nx);
      }
    }

    // 3) LAUNCH phase — the orbs leave. On the GPU board each exploder shows only
    // what stays behind (usually nothing) and its orbs fly to the neighbours; the
    // neighbours keep their old look until the orbs land (step 5). The DOM board
    // has no fliers and repaints everything at once, as it always did.
    const waveId = ++waveSeq;
    const T = flightMs(loops);
    if (gpu) {
      for (const [x, y, targets, left, walls] of launched) {
        const cap = capacity(x, y, rows, cols, board);
        gpu.updateCell(x, y, { owner: left > 0 ? current : -1, count: left, isBlocked: false, critical: left > 0 && left === cap - 1 }, color);
        gpu.pop(x, y);
        gpu.launch(waveId, x, y, targets, color, T, walls);
      }
    } else {
      for (const k of dirty) paintCell(k % cols, Math.floor(k / cols));
      for (const [x, y] of wave) boardEl.children[y * cols + x]?.classList.add("pop");
    }
    if (shieldHit) { syncBossMarks(); postInfoMsg("🛡 Shield hit", "#7fd8ff", 900); haptic("explode", 0.6); }
    for (const [bx, by] of bursts) spawnBlast(bx, by, color);
    // Lightning arcs: link up to three of this wave's blasts to the nearest blast of the last wave
    if (!lowGfx && waveCount >= 2 && prevBursts.length && bursts.length) {
      for (const [bx, by] of bursts.slice(0, 3)) {
        let best = prevBursts[0], bd = Infinity;
        for (const pb of prevBursts) { const d = (pb[0] - bx) ** 2 + (pb[1] - by) ** 2; if (d < bd) { bd = d; best = pb; } }
        if (bd < 260 * 260) spawnArc(best[0], best[1], bx, by, color);
      }
    }
    if (bursts.length) prevBursts = bursts;
    if (waveCount >= 2) showWaveCounter(waveCount, color);
    playSound("explode");                       // throttled inside sound.js
    haptic("explode", Math.min(1, wave.length / 6));

    findExplosions();

    // 4) WAIT for the orbs to land. The GPU board resolves this from its ticker
    // (frame-aligned, and it honours slow motion because the flight itself is
    // scaled); the DOM board waits the same time on a timer.
    const expected = T * blastFactor() / slowMoBoost;
    const _t0 = performance.now();
    // Safety net: never wait on the renderer forever (a lost landing used to freeze the match).
    if (gpu) await Promise.race([gpu.waitLanding(waveId), sleep(Math.max(2000, Math.round(expected * 4)))]);
    else await sleep(Math.round(expected));
    if (gen !== matchGen) return;               // match abandoned mid-chain — touch nothing
    if (performance.now() - _t0 > expected + 120) badWaves++;   // this wave visibly stuttered

    // 5) LAND — now the board shows the result of the wave
    if (gpu) {
      for (const k of dirty) paintCell(k % cols, Math.floor(k / cols));
      if (!lowGfx) for (const k of receivers) { gpu.squash(k % cols, Math.floor(k / cols)); gpu.landSpark(k % cols, Math.floor(k / cols), color, 2); }
      gpu.finishWave(waveId);                   // painted first, then the parked fliers vanish: no empty frame
    } else {
      for (const [x, y] of wave) boardEl.children[y * cols + x]?.classList.remove("pop");
    }
  }

  maybePerfAdvisor(badWaves, waveCount);
  hideWaveCounter(waveCount >= 8 ? 1400 : 700);
  lastChainWaves = waveCount;               // makeMove uses this to judge the clip
  if (waveCount >= 1 && current === 0 && playerTypes[0]?.type !== "ai" && !isReplaying)
    unlockAchievement("first_spark", "First Spark", "Set off your very first chain");
  if (mode !== "lab" && current === 0 && playerTypes[0]?.type !== "ai" && waveCount >= 3) goal("chain", waveCount);
  // Time Attack OVERDRIVE: your chains of ×3 or more put seconds back on the clock.
  if (mode === "timeAttack" && playing && waveCount >= 3 && playerTypes[current]?.type !== "ai" && !isReplaying) {
    const add = Math.min(10, waveCount);
    timeLeft += add;
    if (timeLeftSpan) timeLeftSpan.textContent = timeLeft;
    postInfoMsg(`⚡ OVERDRIVE  +${add}s`, "#ffd700", 1600);
    track("overdrive", { waves: waveCount, add });
  }
  if (waveCount >= 3) showChainBadge(waveCount);
  if (totalBlast >= 13) {
    const br = (gpu ? gpu.app.view : boardEl).getBoundingClientRect();
    spawnMegaBlast(br.left + br.width / 2, br.top + br.height / 2, color);
    haptic("mega");
  } else if (waveCount >= 5) haptic("chain");
}

function updateScores() {
  scores = players.map(() => 0);
  let total = 0;

  for (let y = 0; y < rows; y++)
    for (let x = 0; x < cols; x++)
      if (board[y][x].owner !== -1) {
        scores[board[y][x].owner] += board[y][x].count;
        total += board[y][x].count;
      }

  if (territoryMeter && total > 0) {
    // Reuse one bar per player (creating/destroying nodes every wave is wasteful)
    if (territoryMeter.children.length !== players.length) {
      territoryMeter.innerHTML = "";
      players.forEach(p => {
        const b = document.createElement("div");
        b.className = "meter-bar";
        b.style.backgroundColor = p.color;
        territoryMeter.appendChild(b);
      });
    }
    players.forEach((p, i) => {
      const b = territoryMeter.children[i];
      b.style.width = (scores[i] / total) * 100 + "%";
      b.style.backgroundColor = p.color;
    });
  }
}

function updateStatus() {
  const color = players[current]?.color || "#00ffcc";
  setBackgroundPulse(color);

  if (mode === "saga") {
    statusText.textContent = current === 0 ? "Your turn"
      : playerTypes[current]?.type === "ai" ? "Enemy thinking..."
      : `${players[current]?.name || "Player " + (current + 1)}'s turn`;   // 1v1 / 3P: another human
    turnBadge.style.background = color;
    const sagaObj = document.getElementById("sagaObjective");
    if (sagaObj?.classList.contains("active")) {
      sagaObj.textContent = sagaTitle();
    }
    return;
  }
  if (players[current]) {
    statusText.textContent = players[current].name === "You" ? "Your turn" : `${players[current].name}'s turn`;
    turnBadge.style.background = color;
  }
}

// A player is alive if they have orbs, or haven't placed their first orb yet
// (preset saga orbs count as placed, so a wiped-out enemy is dead from move 1).
function aliveIndices() {
  // Saga: every level gives preset orbs to player 1 and the enemy, so only orbs
  // count. (A 3rd human with no orbs who had not moved yet used to count as
  // alive, so wiping out the enemy did not win the level.)
  if (mode === "saga") return players.map((_, i) => i).filter(i => scores[i] > 0);
  return players.map((_, i) => i).filter(i => scores[i] > 0 || !firstMove[i]);
}

function checkWin() {
  if (mode === "lab") return false;
  if (mode === "saga") {
    const alive = aliveIndices();
    if (alive.length === 1) {
      playing = false;
      if (alive[0] === 0) {
        const saved = parseInt(localStorage.getItem("sagaProgress") || "0", 10);
        // The Daily Challenge is any level of the saga: winning it must not mark
        // every level below it as completed.
        if (!isDailyMode && sagaCurrentLevel + 1 > saved)
          localStorage.setItem("sagaProgress", (sagaCurrentLevel + 1).toString());
        showSagaWin();
      } else {
        showSagaFail();
      }
      return true;
    }
    return false;
  }

  const alive = aliveIndices();

  if (alive.length === 1 && mode === "survival") { endSurvivalRound(alive[0] === 0); return true; }

  if (alive.length === 1) {
    playing = false;
    stopTimer();

    // Find AI opponent difficulty
    const aiPlayer = playerTypes && playerTypes.find((pt, i) => i !== 0 && pt && pt.type === 'ai');
    const aiDiff = aiPlayer?.difficulty || null;

    // Record game end and get updated stats
    let seasonLine = "";
    const stats = recordGameEnd(alive[0], aiDiff);
    const totalGames = stats.matches;
    goal("play");
    if (alive[0] === 0 && aiPlayer) goal("win");

    // Games played milestones (win or lose)
    if (totalGames >= 100) unlockAchievement("games_100", "Marathon Gamer", "Played 100 games");
    else if (totalGames >= 50) unlockAchievement("games_50", "Regular Player", "Played 50 games");
    else if (totalGames >= 10) unlockAchievement("games_10", "Getting Started", "Played 10 games");

    if (alive[0] === 0) {
      // Core win achievements
      unlockAchievement("first_win", "First Victory!", "Won your very first game");

      // Win count milestones
      const totalWins = Object.values(stats.wins).reduce((a, b) => a + b, 0);
      if (totalWins >= 100) unlockAchievement("win_100", "Centurion", "Won 100 games against AI");
      else if (totalWins >= 50) unlockAchievement("win_50", "Half Century", "Won 50 games against AI");
      else if (totalWins >= 25) unlockAchievement("win_25", "Unstoppable", "Won 25 games against AI");
      else if (totalWins >= 10) unlockAchievement("win_10", "10 Wins", "Won 10 games against AI");
      else if (totalWins >= 5)  unlockAchievement("win_5", "5 Wins", "Won 5 games against AI");

      // AI difficulty achievements
      if (aiDiff === 'easy')
        unlockAchievement("beat_easy", "Bot Slayer", "Beat Easy AI");
      else if (aiDiff === 'greedy')
        unlockAchievement("beat_normal", "Normal Crusher", "Beat Normal AI");
      else if (aiDiff === 'hard') {
        unlockAchievement("beat_hard", "Master Slayer", "Beat Hard (Master 💀) AI");
        const hardWins = incCounter('hardWins');
        if (hardWins >= 10) unlockAchievement("hard_wins_10", "Hard Destroyer", "Beat Hard AI 10 times");
        else if (hardWins >= 5) unlockAchievement("hard_wins_5", "Hard Crusher", "Beat Hard AI 5 times");
      }

      // Time attack achievements
      if (mode === "timeAttack") {
        unlockAchievement("speed_win", "Speed Demon!", "Won a Time Attack match");
        const speedWins = incCounter('speedWins');
        if (speedWins >= 10) unlockAchievement("speed_win_10", "Time Master", "Won 10 Time Attack matches");
        else if (speedWins >= 3) unlockAchievement("speed_win_3", "Speed Freak", "Won 3 Time Attack matches");
      }

      // Secret trophies
      if (new Date().getHours() < 4) unlockAchievement("night_owl", "Night Owl", "Won a match between midnight and 4 AM");
      if (playerMoves > 0 && playerMoves <= 8) unlockAchievement("blitz", "Blitz", "Beat the AI in 8 of your moves or fewer");

      // Board special achievements
      if (rows >= 9 && cols >= 9)
        unlockAchievement("big_board", "Big Brain", "Won a game on a 9×9 grid");
      if (players.length >= 6)
        unlockAchievement("max_players", "Battle Royale", "Played with 6 players");

      // Win streak tracking
      const currentStreak = incCounter('winStreak');
      const bestStreak = getCounters().bestWinStreak || 0;
      if (currentStreak > bestStreak) setCounter('bestWinStreak', currentStreak);

      grantXP(50);
      if (seasonRun) {
        const r = completeSeasonBoard(seasonRun.id, seasonRun.i);
        if (r.first) {
          const coins = BOARD_COINS + (r.packDone ? PACK_BONUS : 0);
          addCoins(coins); updateCoinDisplay();
          seasonLine = `<div class="cs-rec">${seasonRun.icon} ${seasonRun.name}: board ${seasonRun.i + 1} of 5 cleared · +${coins} 🪙</div>`;
          if (r.packDone) unlockAchievement("season_champ", "Season Champion", "Cleared all five boards of a seasonal pack");
          track("season_board_win", { season: seasonRun.id, board: seasonRun.i + 1, pack_done: r.packDone });
        }
      }
    } else {
      // Reset win streak on loss
      setCounter('winStreak', 0);
    }

    const winnerName = players[alive[0]].name;

    // Save replay
    if (replayRecord && !isReplaying) {
      replayRecord.winner = alive[0];
      replayRecord.winnerName = winnerName;
      saveReplay(replayRecord);
      replayRecord = null;
    }

    // Show leaderboard submit button if player won vs AI
    lastWinnerIdx = alive[0];
    const playerWon = alive[0] === mySeat();
    const hasAI = playerTypes.some((pt, i) => i !== 0 && pt?.type === 'ai');
    if (playerWon && hasAI && LEADERBOARD_ENABLED && !RANKS_HIDDEN) {
      const submitBtn = document.getElementById("modalLeaderboardBtn");
      if (submitBtn) {
        const aiDiff = playerTypes.find((pt, i) => i !== 0 && pt?.type === 'ai')?.difficulty || null;
        const gridVal = `${cols}x${rows}`;
        submitBtn.style.display = "inline-flex";
        submitBtn.onclick = () => promptAndSubmitScore(players[0].name, movesMade, mode, gridVal, aiDiff);
      }
    }

    statusText.textContent = `${winnerName} wins`;        // was left on "CALCULATING..."
    if (!playerWon && hasAI) showGameOver("Defeat", `${winnerName} has taken the system. Try again!`, true, false);
    else showGameOver("Victory!", `${winnerName === "You" ? "You have" : winnerName + " has"} secured the system!` + seasonLine, true, playerWon);
    return true;
  }
  return false;
}

function advanceTurn() {
  let loops = 0;
  do {
    current = (current + 1) % players.length;
    loops++;
  } while (firstMove[current] && scores[current] === 0 && loops < players.length);

  // Boss core: grows one orb at the start of every enemy turn.
  if (mode === "saga" && current === BOSS_ENEMY && !isReplaying) {
    const grown = regenCores(board, (x, y) => capacity(x, y, rows, cols, board));
    if (grown.length) { for (const [x, y] of grown) paintCell(x, y); updateScores(); }
  }

  updateStatus();
  refreshTurnVisuals();
  saveMatch();                                  // snapshot AFTER the turn has passed

  if (isReplaying) {
    replayStep();
    return;
  }
  if (onlineActive()) { onlineTurnChanged(current); return; }   // 🧪 vpvp
  if (current === 0) { turnsSinceHint++; maybeNudgeHint(); }
  if (playing) processTurn();
}

// Cheap per-turn visuals: no cell re-render (that was 144 innerHTML rebuilds on 12×12).
// Colour sweep across the board in the new player's colour + badge pop; on desktop,
// pulse the current player's cells by toggling a class only.
function refreshTurnVisuals() {
  const color = players[current]?.color || "#47f2ff";
  if (gpu) {
    gpu.setPulseOwner(current);
  } else {
    for (const el of boardEl.querySelectorAll(".last-move")) el.classList.remove("last-move");
    if (!IS_TOUCH) {
      for (let y = 0; y < rows; y++)
        for (let x = 0; x < cols; x++)
          boardEl.children[y * cols + x]?.classList.toggle("pulse", board[y][x].owner === current);
  }
  }
  highlightLastMove();
  const sweepEl = (gpu || document.body.classList.contains("board-wire")) ? boardEl.parentElement : boardEl;
  sweepEl.style.setProperty("--sweep", color);
  sweepEl.classList.remove("turn-sweep");
  void sweepEl.offsetWidth;                      // restart the animation
  sweepEl.classList.add("turn-sweep");
  if (turnBadge) {
    turnBadge.classList.remove("pop");
    void turnBadge.offsetWidth;
    turnBadge.classList.add("pop");
  }
}

// ── ADAPTIVE AI (saga only) ───────────────────────────────────────────────────
// A hidden "mercy" score (0–100) rises while the player struggles and falls while
// they dominate. It is converted to an AI skill in [0.15, 1]: at 1 the AI always
// plays its best move; below that it makes *plausible* slips (2nd/3rd best move,
// see chooseBySkill in ai.js) — never obviously random blunders.
function computeMercy() {
  if (mode !== "saga") return 0;
  let m = 0;
  m += Math.min(50, hintsUsed * 12);               // asked for help → soften
  m += Math.min(30, sagaConsecutiveFails * 15);    // lost this level before → soften
  m += Math.min(45, Math.max(0, playerMoves - 25) * 1.5);  // long level → AI tires out
  const total = scores.reduce((a, b) => a + b, 0);
  if (total > 0 && movesMade >= players.length) {
    const share = scores[0] / total;               // player's orb share
    if (share < 0.2) m += 25;
    else if (share < 0.35) m += 15;
    else if (share > 0.6 && playerMoves < 25) m -= 20;   // only EARLY cruising plays sharp
  }
  const level = SAGA_LEVELS[sagaCurrentLevel];
  if (level?.isBoss) m -= 15;                      // bosses stay meaner
  // Heavy help-seeking is a quit signal — boss/situation penalties can't cancel it.
  if (hintsUsed >= 12) m = Math.max(m, 100);
  else if (hintsUsed >= 6) m = Math.max(m, 80);
  else if (hintsUsed >= 3) m = Math.max(m, 55);
  return Math.max(0, Math.min(100, m));
}

function currentAISkill() {
  const mercy = computeMercy();
  const skill = 1 - (mercy / 100) * 0.85;          // 100 mercy → 0.15 skill
  if (mercyDebug || window.mercyDebug) console.log(`[adaptive] mercy=${mercy} skill=${skill.toFixed(2)} hints=${hintsUsed} fails=${sagaConsecutiveFails}`);
  return skill;
}

// Nudge the player toward the hint button when they're behind and haven't used one in a while.
function maybeNudgeHint() {
  if (mode !== "saga" || current !== 0 || !playing) return;
  const total = scores.reduce((a, b) => a + b, 0);
  if (total === 0 || movesMade < players.length * 2) return;
  const share = scores[0] / total;
  if (share >= 0.4) return;
  if (turnsSinceHint < 3 || movesMade - lastNudgeTurn < 6) return;
  lastNudgeTurn = movesMade;
  const btn = document.getElementById("hintBtn");
  if (btn) {
    btn.classList.add("hint-nudge");
    setTimeout(() => btn.classList.remove("hint-nudge"), 4000);
  }
  postInfoMsg(share < 0.25 ? "⚠️ Enemy is closing in — tap 💡 for a hint" : "💡 Losing ground? A hint can turn it around", "#88aaff", 3000);
}

function processTurn() {
  if (!playerTypes[current]) return;
  if (!playing || playerTypes[current].type !== "ai") return;

  clearTimeout(aiTimeout);

  statusText.textContent = "CALCULATING...";
  
  const aiDelay = parseInt(document.getElementById("aiSpeedSelect")?.value || "300", 10);
  aiTimeout = setTimeout(() => {
    const diff = playerTypes[current].difficulty || "hard";

    // Adaptive difficulty (saga): skill < 1 makes the AI slip on purpose, subtly
    const skill = mode === "saga" ? currentAISkill() : 1;

    if (aiWorker) {
      // Off-thread: worker computes move on a separate CPU core, UI stays smooth
      const id = ++aiMoveId;
      aiWorker.postMessage({ board, current, difficulty: diff, rows, cols, playerCount: players.length, skill, id });
      // Watchdog: a phone can kill the worker thread without any error event.
      // If no answer arrives, replace the thread and make a quick move instead
      // of leaving the player staring at "CALCULATING..." forever.
      clearTimeout(aiWatchdog);
      aiWatchdog = setTimeout(() => {
        if (id !== aiMoveId || !playing || playerTypes[current]?.type !== "ai") return;
        reportError(new Error("AI worker silent"), { where: "ai-watchdog", rows, cols });
        try { aiWorker?.terminate(); } catch {}
        aiWorker = spawnAIWorker();              // fresh thread for the turns after this one
        aiMoveId++;                              // a late reply from the dead thread is now stale
        aiRescueMove("watchdog");
      }, aiWatchdogMs());
    } else {
      // Fallback: main-thread AI (no Worker support, or the AI thread kept crashing)
      let move = null;
      try { move = makeAIMove(board, current, diff, rows, cols, players.length, skill); }
      catch (e) { reportError(e, { where: "ai-main-thread" }); }
      if (move) makeMove(move.x, move.y);
      else aiRescueMove("main-thread-empty");
    }
  }, aiDelay);
}

// ── AI SAFETY NET ─────────────────────────────────────────────────────────────
function spawnAIWorker() {
  let w;
  try { w = new Worker("./js/ai.worker.js", { type: "module" }); }
  catch (e) { console.warn("Web Workers not supported, using main thread AI:", e); return null; }
  w.onmessage = ({ data }) => {
    const { move, id, error } = data;
    if (id !== aiMoveId) return;                 // stale (player left / undid mid-think)
    clearTimeout(aiWatchdog);
    if (error) reportError(new Error(error), { where: "ai-worker", rows, cols });
    if (!playing || playerTypes[current]?.type !== "ai") return;
    if (move) makeMove(move.x, move.y);
    else aiRescueMove(error ? "worker-bug" : "empty-reply");   // never wait on an answer that isn't coming
  };
  w.onerror = (err) => {
    err?.preventDefault?.();
    clearTimeout(aiWatchdog);
    try { w.terminate(); } catch {}
    if (aiWorker !== w) return;                  // an old thread that was already replaced
    reportError(new Error("AI worker crashed: " + (err?.message || "unknown")), { where: "ai-worker-crash", rows, cols });
    // A fresh thread keeps the screen smooth; only after repeated crashes
    // does the AI think on the main thread.
    aiWorker = ++aiCrashes <= 2 ? spawnAIWorker() : null;
    if (playing && !resolving && playerTypes[current]?.type === "ai") processTurn();
  };
  return w;
}
// Last line of defence: the AI ALWAYS moves or passes. A 1-ply search is instant
// on any board; if even that fails, any legal cell will do; if there is none,
// the turn passes. The game can never wait on the AI again.
function aiRescueMove(reason) {
  if (!playing || resolving || playerTypes[current]?.type !== "ai") return;
  track("ai_rescue", { reason, rows, cols });
  let move = null;
  try { move = chooseBySkill(rankMoves(board, current, 1, rows, cols, players.length), 1); }
  catch (e) { reportError(e, { where: "ai-rescue" }); }
  for (let y = 0; y < rows && !move; y++)
    for (let x = 0; x < cols && !move; x++) {
      const c = board[y][x];
      if (!c.isBlocked && (c.owner === -1 || c.owner === current)) move = { x, y };
    }
  if (move) makeMove(move.x, move.y);
  else if (!checkWin()) advanceTurn();
}

function paintAll(withPulse = false) {
  for (let y = 0; y < rows; y++)
    for (let x = 0; x < cols; x++)
      paintCell(x, y, withPulse);
  highlightLastMove();
  syncBossMarks();
}

function highlightLastMove() {
  if (gpu) { gpu.lastMove(lastMove ? lastMove.x : -1, lastMove ? lastMove.y : 0); return; }
  if (!lastMove) return;
  const idx = lastMove.y * cols + lastMove.x;
  boardEl.children[idx]?.classList.add("last-move");
}

// 💡 The hint search is as heavy as the AI's own (about a second on a laptop for
// 12×12, several seconds on a phone). On the main thread it froze the whole
// screen, so it runs in a short-lived worker of its own while the button pulses.
// A move, an undo or leaving the match cancels it; a hint is only spent when one
// is actually shown.
const boardSig = () => board.map(r => r.map(c => c.owner + ":" + c.count).join(",")).join(";");

function setHintBusy(on) {
  const btn = document.getElementById("hintBtn");
  if (!btn) return;
  btn.classList.toggle("hint-busy", on);
  if (on) btn.setAttribute("aria-busy", "true"); else btn.removeAttribute("aria-busy");
}

function cancelHint() {
  if (!hintJob) return;
  clearTimeout(hintJob.timer);
  try { hintJob.w.terminate(); } catch {}
  hintJob = null;
  setHintBusy(false);
}

function useHint() {
  if (!playing || resolving || hintJob || isReplaying) return;
  if (playerTypes[current]?.type !== "human") return;          // never during the AI's turn
  if (hintsRemaining <= 0) {
    syncAdModal();
    document.getElementById("adModal").style.display = "flex";
    return;
  }
  const job = { gen: matchGen, player: current, sig: boardSig(), timer: 0, w: null };
  const stillValid = () => job.gen === matchGen && playing && !resolving && current === job.player && boardSig() === job.sig;
  const onMainThread = () => {                                  // no worker here: the old, blocking way
    const best = getProfessionalHint(board, current, rows, cols, players.length);
    if (best) showHint(best);
  };
  try { job.w = new Worker("./js/ai.worker.js", { type: "module" }); }
  catch { onMainThread(); return; }
  hintJob = job;
  setHintBusy(true);
  job.w.onmessage = ({ data }) => {
    if (hintJob !== job) return;
    cancelHint();
    if (data.error) reportError(new Error(data.error), { where: "hint-worker", rows, cols });
    if (data.hint && stillValid()) showHint(data.hint);
  };
  job.w.onerror = (err) => {
    err?.preventDefault?.();
    if (hintJob !== job) return;
    cancelHint();
    if (stillValid()) onMainThread();
  };
  job.timer = setTimeout(() => {
    if (hintJob !== job) return;
    cancelHint();
    track("hint_timeout", { rows, cols });
    postInfoMsg("💡 Hint timed out — none used", "#88aaff", 2500);
  }, aiWatchdogMs());
  job.w.postMessage({ kind: "hint", board, current, rows, cols, playerCount: players.length, id: 1 });
}

function showHint(best) {
  hintsRemaining--;
  hintsUsed++;
  turnsSinceHint = 0;
  track("hint_used", { mode, level: mode === "saga" ? sagaCurrentLevel + 1 : null, hints_used: hintsUsed, moves: movesMade, mercy: computeMercy() });
  document.getElementById("hintBtn")?.classList.remove("hint-nudge");
  updateHintCount();

  const reason = getHintReason(best);
  // Spotlight: dim the whole board except the suggested cell (a border alone
  // is impossible to find on a 12×12 full of glowing orbs)
  if (gpu) {
    gpu.hint(best.x, best.y);
  } else {
    const cellEl = boardEl.children[best.y * cols + best.x];
    boardEl.classList.add("hint-dim");
    cellEl.classList.add("hint-active");
    cellEl.title = reason;
  }
  clearTimeout(window.__hintTimer);
  window.__hintTimer = setTimeout(clearHintSpotlight, 5000);

  postInfoMsg(`💡 Hint\nThis move ${reason}`, "#88aaff", 4000);
}

// ── REWARDED ADS (Play app) ──────────────────────────────────────────────────
// Hints: out of hints -> "Watch ad: +3 hints". Coins: "📺 +50" in the menu and in
// Settings above the orb skins. Daily caps live in js/ads.js (REWARD_CAPS).
const AD_COINS = 50;
let rewardBusy = false;
function syncAdModal() {
  const w = document.getElementById("watchAdBtn");
  if (!w || !adsEnabled()) return;
  const left = rewardsLeft("hints");
  w.textContent = left > 0 ? "📺 Watch ad: +3 hints" : "No more hint ads today";
  w.disabled = left <= 0;
}
async function watchHintAd() {
  if (!adsEnabled()) { playFakeAd(); return; }             // website / tester app: as before
  if (rewardBusy || rewardsLeft("hints") <= 0) return;
  rewardBusy = true;
  const r = await showRewarded("hints");
  rewardBusy = false;
  if (r === "rewarded") { playFakeAd(); postInfoMsg("💡 +3 hints", "#ffd700", 2000); return; }
  document.getElementById("adModal").style.display = "none";
  if (r === "unavailable") {                               // offline or no ad: never leave the player stuck
    hintsRemaining += 1; updateHintCount();
    postInfoMsg("No ad available right now.\nHere is 1 free hint.", "#88aaff", 2800);
  }
}
function syncAdCoinButtons() {
  const on = adsEnabled(), left = on ? rewardsLeft("coins") : 0;
  document.querySelectorAll(".ad-coins-btn").forEach(b => {
    b.style.display = on ? "" : "none";
    b.disabled = left <= 0;
    b.textContent = left > 0 ? (b.dataset.long ? `📺 Watch ad: +${AD_COINS} 🪙 (${left} left today)` : `📺 +${AD_COINS}`) : (b.dataset.long ? "No more coin ads today" : "📺 Done");
  });
}
async function watchCoinAd() {
  if (!adsEnabled() || rewardBusy || rewardsLeft("coins") <= 0) return;
  rewardBusy = true;
  const r = await showRewarded("coins");
  rewardBusy = false;
  if (r === "rewarded") {
    addCoins(AD_COINS); track("rewarded_ad_complete", { placement: "coins" });
    updateCoinDisplay(); renderSkinSelector();
    postInfoMsg(`🪙 +${AD_COINS} coins`, "#ffd700", 2200);
  } else if (r === "unavailable") postInfoMsg("No ad available right now. Try again in a minute.", "#88aaff", 2600);
  syncAdCoinButtons();
}

function playFakeAd() {
  track("rewarded_ad_complete", { placement: "hints" });
  hintsRemaining += 3;
  updateHintCount();
  document.getElementById("adModal").style.display = "none";
}

function undoMove() {
  if (!history.length || !playing || resolving || isReplaying || mode === "online") return;
  clearMoveMarks();

  // Cancel any AI move that is being computed / scheduled for the current position
  clearTimeout(aiTimeout);
  aiMoveId++;
  cancelHint();

  const restore = snap => {
    const prev = JSON.parse(snap);
    board = prev.board;
    current = prev.current;
    scores = prev.scores;
    movesMade = prev.movesMade ?? Math.max(0, movesMade - 1);
    playerMoves = prev.playerMoves ?? playerMoves;
    if (prev.firstMove) firstMove = prev.firstMove;
    lastMove = prev.lastMove ?? null;
    if (replayRecord && !isReplaying && replayRecord.moves.length) replayRecord.moves.pop();
  };

  restore(history.pop());
  // Against the AI, one undo should hand the turn back to the human: rewind the AI's ply too
  let guard = 0;
  while (history.length && playerTypes[current]?.type === "ai" && guard++ < players.length) restore(history.pop());

  paintAll();
  updateStatus();
  updateScores();
  if (mode === "lab") syncLabBar();
  saveMatch();                                   // so closing the app keeps the undo
  // If (in a multi-AI lobby) it is still an AI's turn, let it think again
  if (playerTypes[current]?.type === "ai") processTurn();
}

function startTimer() {
  stopTimer();
  timer = setInterval(() => {
    if (!playing) { stopTimer(); return; }
    if (resolving || playerTypes[current]?.type === "ai") return;   // clock only runs on a human's turn
    timeLeft--;
    if (timeLeftSpan) timeLeftSpan.textContent = timeLeft;
    if (timeLeft <= 0) {
      stopTimer();
      playing = false;
      const bestIdx = scores.indexOf(Math.max(...scores));
      lastWinnerIdx = bestIdx;
      const aiPlayer = playerTypes && playerTypes.find((pt, i) => i !== 0 && pt && pt.type === 'ai');
      recordGameEnd(bestIdx, aiPlayer?.difficulty || null);
      if (bestIdx === 0) {
        unlockAchievement("first_win", "First Victory!", "Won your very first game");
        unlockAchievement("speed_win", "Speed Demon!", "Won a Time Attack match");
        const speedWins = incCounter('speedWins');
        if (speedWins >= 10) unlockAchievement("speed_win_10", "Time Master", "Won 10 Time Attack matches");
        else if (speedWins >= 3) unlockAchievement("speed_win_3", "Speed Freak", "Won 3 Time Attack matches");
        const currentStreak = incCounter('winStreak');
        if (currentStreak > (getCounters().bestWinStreak || 0)) setCounter('bestWinStreak', currentStreak);
        grantXP(50);
      } else {
        setCounter('winStreak', 0);
      }
      const winnerName = players[bestIdx]?.name || "Unknown";
      if (replayRecord && !isReplaying) {
        replayRecord.winner = bestIdx;
        replayRecord.winnerName = winnerName;
        saveReplay(replayRecord);
        replayRecord = null;
      }
      goal("play"); if (bestIdx === 0 && aiPlayer) goal("win");
      track("time_attack_timeout", { winner: bestIdx });
      showGameOver("Time's Up!", `${winnerName} wins with the most orbs!`, true, bestIdx === mySeat());
    }
  }, 1000);
}

function updateHintCount() {
  const span = document.getElementById("hintCount");
  if (span) span.textContent = hintsRemaining;
}

function getHintReason(move) {
  const { x, y } = move;
  const cap = capacity(x, y, rows, cols, board);
  const cell = board[y][x];

  if (cell.count + 1 >= cap) return "triggers a chain reaction!";
  if (cap === 2) return "secures a corner — very hard to lose!";

  const nbrs = neighbors(x, y, rows, cols, board);
  const enemyCrits = nbrs.filter(([nx, ny]) => {
    const nb = board[ny][nx];
    return nb.owner !== -1 && nb.owner !== current && nb.count >= capacity(nx, ny, rows, cols, board) - 1;
  });
  if (enemyCrits.length > 0) return "blocks an enemy chain reaction!";

  const enemyNbrs = nbrs.filter(([nx, ny]) =>
    board[ny][nx].owner !== -1 && board[ny][nx].owner !== current
  );
  if (enemyNbrs.length > 0) return "puts pressure on enemy territory!";

  if (cap === 3) return "controls a strong edge position!";
  return "best strategic position available!";
}

function stopTimer() {
    if (timer) { clearInterval(timer); timer = null; }
}

function closeModal() {
  gameModal.style.display = "none";
  const nextBtn = document.getElementById("modalNextBtn");
  if (nextBtn) nextBtn.style.display = "none";
  if (modalReplayBtn) modalReplayBtn.textContent = "Play Again";
}

function showAchievementReveal(callback) {
  const unlockedIds = loadData().achievements;
  const unlocked = ALL_ACHIEVEMENTS.filter(a => unlockedIds.includes(a.id));
  const total = ALL_ACHIEVEMENTS.length;

  if (unlocked.length === 0) {
    callback();
    return;
  }

  const overlay = document.createElement('div');
  overlay.className = 'ach-reveal-overlay';
  overlay.innerHTML = `
    <div class="ach-reveal-container">
      <div class="ach-reveal-title">Your Achievements — ${unlocked.length} / ${total}</div>
      <div class="ach-reveal-list" id="achRevealList"></div>
      <button class="ach-reveal-continue" id="achRevealContinue" style="display:none">Continue</button>
    </div>
  `;
  document.body.appendChild(overlay);

  const list = overlay.querySelector('#achRevealList');
  const continueBtn = overlay.querySelector('#achRevealContinue');

  let index = 0;
  function showNext() {
    if (index >= unlocked.length) {
      continueBtn.style.display = 'block';
      continueBtn.onclick = () => {
        overlay.remove();
        callback();
      };
      return;
    }
    const a = unlocked[index];
    const card = document.createElement('div');
    card.className = 'ach-reveal-card';
    card.innerHTML = `
      <div class="ach-icon">${a.icon}</div>
      <div class="ach-text">
        <div class="ach-title">${a.title}</div>
        <div class="ach-desc">${a.desc}</div>
      </div>
      <div class="ach-badge">✓</div>
    `;
    list.appendChild(card);
    list.scrollTop = list.scrollHeight;
    requestAnimationFrame(() => requestAnimationFrame(() => card.classList.add('show')));
    index++;
    setTimeout(showNext, 450);
  }

  setTimeout(showNext, 400);
}

// Chain Score for a finished win: saves records, pays record coins, returns the HTML line.
function scoreThisWin(stars = 0) {
  const hardAI = playerTypes.some(pt => pt?.type === "ai" && pt.difficulty === "hard");
  const score = chainScore({ bestChain: matchBestChain, moves: playerMoves, hardAI, stars });
  lastWinScore = score;
  const { beat, coins } = submitWin({ score, bestChain: matchBestChain, moves: playerMoves, grid: mode === "saga" ? null : `${cols}x${rows}` });
  if (coins) { addCoins(coins); updateCoinDisplay(); }
  track("chain_score", { score, grade: gradeFor(score), best_chain: matchBestChain, moves: playerMoves, mode, records: beat.join(",") });
  goal("score", score);
  if (beat.length) track("record_new", { records: beat.join(","), coins });
  return scoreLineHTML(score, beat) + (coins ? `<div class="cs-rec">+${coins} 🪙 record reward</div>` : "");
}

function showGameOver(t, m, w, playerWon = false) {
  if (modalReplayBtn) modalReplayBtn.style.display = mode === "online" ? "none" : "";
  setupShareButton(playerWon);
  track(playerWon ? "match_win" : "match_lose", { mode, grid: `${cols}x${rows}`, moves: movesMade, seconds: levelTimer ? Math.round(levelTimer() / 1000) : null, players: players.length });
  clearSavedMatch();
  playSound("win");
  haptic(playerWon ? "win" : "lose");
  const hasAI = playerTypes && playerTypes.some(pt => pt && pt.type === "ai");
  // Win celebration (one of five, at random) in the winner's colour. None when the AI beat you.
  const winColor = players[lastWinnerIdx]?.color;
  if (hasAI && playerWon) {
    m += scoreThisWin(0);
    reviewAfterWin(3500);
    showAchievementReveal(() => {
      modalTitle.textContent = t;
      modalBody.innerHTML = m;
      gameModal.style.display = "flex";
      celebrate(winColor);                       // after the trophy list, with the Victory card
    });
  } else {
    if (playerWon || !hasAI) celebrate(winColor);
    modalTitle.textContent = t;
    modalBody.innerHTML = m;
    gameModal.style.display = "flex";
  }
}

function showSagaWin() {
  clearSavedMatch();
  playSound("win");
  haptic("win");
  celebrate(players[0]?.color);

  const level = SAGA_LEVELS[sagaCurrentLevel];

  // Calculate stars based on moves
  // Stars count only YOUR moves (the AI's moves used to count against you).
  // A level can override with `par` (moves for 3★); 2★ is up to 1.6× par.
  const playable = level.rows * level.cols - level.blockedCells.length;
  const par = level.par || Math.max(6, Math.round(playable * 0.3));
  const stars = playerMoves <= par ? 3
              : playerMoves <= Math.round(par * 1.6) ? 2 : 1;
  const prevBest = getLevelStars(level.id);
  const newBest = saveLevelStars(level.id, stars);
  const starsRow = "⭐".repeat(stars) + "☆".repeat(3 - stars);
  const improved = newBest > prevBest && prevBest > 0 ? " 🆕 New best!" : "";

  // Achievements
  unlockAchievement("saga_start", "Chain Beginner", "Completed your first saga level");
  if (sagaCurrentLevel >= 4)
    unlockAchievement("saga_5", "Rising Star", "Completed saga level 5");
  if (sagaCurrentLevel >= 9)
    unlockAchievement("saga_10", "Halfway There", "Completed saga level 10");
  if (sagaCurrentLevel >= 14)
    unlockAchievement("saga_15", "Chain Master", "Completed saga level 15");
  if (sagaCurrentLevel >= 19)
    unlockAchievement("saga_20", "Almost There", "Completed saga level 20");
  if (sagaCurrentLevel === SAGA_LEVELS.length - 1)
    unlockAchievement("saga_all", "The Legend", `Completed all ${SAGA_LEVELS.length} saga levels!`);
  if (stars === 3) {
    unlockAchievement("three_stars", "Perfectionist", "Earned 3 stars on a saga level");
    const allStarsData = getAllLevelStars();
    const threeStarCount = Object.values(allStarsData).filter(s => s === 3).length;
    if (threeStarCount >= 5)
      unlockAchievement("three_stars_5", "Star Chaser", "Earned 3 stars on 5 saga levels");
    if (threeStarCount >= SAGA_LEVELS.length)
      unlockAchievement("saga_all_stars", "Grand Perfectionist", "Earned 3 stars on ALL saga levels");
  }
  if (hintsUsed === 0)
    unlockAchievement("no_hints", "Pure Skill", "Won a saga level without using any hints");

  goal("stars", stars);
  // XP: base + star bonus
  grantXP(75 + (stars === 3 ? 50 : stars === 2 ? 25 : 0));

  const xpGain = 75 + (stars === 3 ? 50 : stars === 2 ? 25 : 0);
  let dailyLine = "";
  let dailyShare = null;
  const o_daily = isDailyMode;

  // Daily challenge completion
  if (isDailyMode) {
    const dres = completeDailyChallenge(stars);
    const streak = dres.streak;
    grantXP(100);
    syncStreakReminder();          // streak just moved — re-arm tonight's reminder
    const totalDailies = getDailyCompletionCount();
    unlockAchievement("first_daily", "Daily Challenger", "Completed your first daily challenge");
    if (totalDailies >= 5)
      unlockAchievement("daily_5", "Daily Regular", "Completed 5 daily challenges");
    if (streak >= 3)
      unlockAchievement("streak_3", "On a Roll!", "3-day daily challenge streak");
    if (streak >= 7)
      unlockAchievement("streak_7", "Dedicated", "7-day daily challenge streak");
    if (streak >= 14)
      unlockAchievement("streak_14", "Fortnight", "14-day daily challenge streak");
    if (streak >= 30)
      unlockAchievement("streak_30", "Monthly Master", "30-day daily challenge streak");
    const medal = stars === 3 ? "🥇 Gold" : stars === 2 ? "🥈 Silver" : "🥉 Bronze";
    dailyLine = `${medal} medal · 🔥 ${streak} day streak! +100 XP`
      + (dres.usedFreeze ? "<br>🧊 Streak freeze used: yesterday is covered" : "")
      + (dres.earnedFreeze ? "<br>🧊 You earned a streak freeze" : "");
    dailyShare = { stars, moves: playerMoves, streak, medal };
    goal("daily");
    track("daily_complete", { stars, streak, moves: playerMoves, used_freeze: dres.usedFreeze });
    isDailyMode = false;
    updateDailyUI();
  }

  track("level_win", { level: sagaCurrentLevel + 1, stars, moves: playerMoves, par, hints: hintsUsed, fails_before: sagaConsecutiveFails, seconds: levelTimer ? Math.round(levelTimer() / 1000) : null, daily: !!o_daily });
  sagaConsecutiveFails = 0;
  let scoreHTML = scoreThisWin(stars), ghostShare = null;
  if (!o_daily) {
    const g = activeGhost, d = g ? g.moves - playerMoves : 0;
    const isBest = playerMoves > 0 && saveGhost(level.id, { moves: playerMoves, score: lastWinScore });
    if (g) {
      const who = g.friend ? "your friend's ghost" : "your ghost";
      let line = d > 0 ? `👻 You beat ${who} by ${d} move${d > 1 ? "s" : ""}!` : d === 0 ? `👻 Level with ${who}: ${g.moves} move${g.moves > 1 ? "s" : ""} each` : `👻 ${g.friend ? "Your friend's ghost" : "Your ghost"} is still ${-d} move${d < -1 ? "s" : ""} ahead (${g.moves})`;
      if (d > 0 && !g.friend) { addCoins(10); updateCoinDisplay(); line += " +10 🪙"; }
      scoreHTML += `<div class="cs-rec ghost-line">${line}</div>`;
      track("ghost_result", { level: sagaCurrentLevel + 1, diff: d, friend: !!g.friend });
    }
    const best = getGhost(level.id);
    if (best) ghostShare = { level: sagaCurrentLevel + 1, moves: best.moves, score: best.score, isBest };
  }
  friendGhost = null;
  showLevelComplete({
    levelNum: sagaCurrentLevel + 1,
    name: level.name,
    stars, par, moves: playerMoves, improved: newBest > prevBest && prevBest > 0,
    xpGain, dailyLine, dailyShare, ghostShare,
    scoreHTML,
    hasNext: sagaCurrentLevel < SAGA_LEVELS.length - 1,
  });
}

// Daily result as text, Wordle-style: no spoilers, easy to paste anywhere.
async function shareDailyResult(d) {
  if (!d) return;
  const day = new Date().toLocaleDateString(undefined, { day: "numeric", month: "short" });
  const text = `Chain Reaction Burst · Daily ${day}\n${d.medal} ${"⭐".repeat(d.stars)} · ${d.moves} moves · 🔥 ${d.streak}-day streak`;
  track("daily_share", { stars: d.stars, streak: d.streak });
  try {
    if (navigator.share) { await navigator.share({ text }); return; }
    await navigator.clipboard.writeText(text);
    postInfoMsg("Result copied. Paste it anywhere.", "#00ffcc", 2200);
  } catch { /* share sheet closed */ }
}

// ── LEVEL COMPLETE SEQUENCE ───────────────────────────────────────────────────
// stars fly in one by one → XP counts up → buttons slide in. Skippable by tapping.
function showLevelComplete(o) {
  reviewAfterWin(4000);
  const ov = document.getElementById("levelCompleteOverlay");
  if (!ov) { gameModal.style.display = "flex"; return; }
  const $$ = id => document.getElementById(id);
  $$("lcLevel").textContent = `LEVEL ${o.levelNum}`;
  $$("lcName").textContent = o.name;
  $$("lcMoves").textContent = `${o.moves} move${o.moves === 1 ? "" : "s"} · par ${o.par}${o.improved ? " · 🆕 new best" : ""}`;
  $$("lcXP").textContent = "+0 XP";
  $$("lcDaily").innerHTML = o.dailyLine || "";
  $$("lcDaily").style.display = o.dailyLine ? "" : "none";
  if ($$("lcScore")) $$("lcScore").innerHTML = o.scoreHTML || "";
  const shareBtn = $$("lcShare");
  if (shareBtn) {
    shareBtn.style.display = o.dailyShare || o.ghostShare ? "" : "none";
    shareBtn.textContent = o.dailyShare ? "📤 Share" : "👻 Challenge";
    shareBtn.onclick = e => { e.stopPropagation(); o.dailyShare ? shareDailyResult(o.dailyShare) : shareGhost(o.ghostShare); };
  }
  // 3-star cleanup nudge: finished with fewer than 3 stars → say exactly what 3★ needs.
  const nudge = $$("lcNudge");
  if (nudge) {
    const show = o.stars < 3 && !o.dailyShare;
    nudge.style.display = show ? "" : "none";
    if (show) { nudge.textContent = `⭐ 3 stars needs ${o.par} moves or fewer. You used ${o.moves}. Tap Retry to clean it up.`; track("three_star_nudge", { level: o.levelNum, stars: o.stars }); }
  }
  $$("lcNext").style.display = o.hasNext ? "" : "none";
  const starEls = [...ov.querySelectorAll(".lc-star")];
  starEls.forEach(s => s.classList.remove("on", "in"));
  ov.classList.remove("show-actions");
  ov.style.display = "flex";
  requestAnimationFrame(() => ov.classList.add("visible"));

  let t = 500, done = false;
  const timers = [];
  const later = (fn, ms) => timers.push(setTimeout(fn, ms));
  for (let i = 0; i < 3; i++) {
    const el = starEls[i], lit = i < o.stars;
    later(() => {
      el.classList.add("in");
      if (lit) { el.classList.add("on"); playSound("click"); haptic("star"); }
    }, t);
    t += lit ? 380 : 220;
  }
  // XP count-up
  later(() => {
    const start = performance.now(), dur = 700;
    const tick = now => {
      const k = Math.min(1, (now - start) / dur);
      const v = Math.round(o.xpGain * (1 - Math.pow(1 - k, 3)));
      $$("lcXP").textContent = `+${v} XP`;
      if (k < 1 && !done) requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  }, t);
  t += 800;
  later(() => ov.classList.add("show-actions"), t);

  const finish = () => {                       // tap anywhere → skip straight to the end state
    if (done) return;
    done = true;
    timers.forEach(clearTimeout);
    starEls.forEach((el, i) => { el.classList.add("in"); if (i < o.stars) el.classList.add("on"); });
    $$("lcXP").textContent = `+${o.xpGain} XP`;
    ov.classList.add("show-actions");
  };
  ov.onclick = e => { if (!e.target.closest("button")) finish(); };
  later(() => { done = true; }, t + 50);
}
function hideLevelComplete() {
  const ov = document.getElementById("levelCompleteOverlay");
  if (!ov) return;
  ov.classList.remove("visible", "show-actions");
  ov.style.display = "none";
}

function showSagaFail() {
  sagaConsecutiveFails++;
  clearSavedMatch();
  track("level_fail", { level: sagaCurrentLevel + 1, moves: playerMoves, hints: hintsUsed, fails: sagaConsecutiveFails, seconds: levelTimer ? Math.round(levelTimer() / 1000) : null, mercy: computeMercy() });
  haptic("lose");
  modalTitle.textContent = "Defeated!";
  modalBody.innerHTML = `The enemy eliminated all your orbs!<br>Try again?`;
  if (modalReplayBtn) modalReplayBtn.textContent = "Try Again";
  const isLastLevel = sagaCurrentLevel >= SAGA_LEVELS.length - 1;
  if (modalSkipBtn)
    modalSkipBtn.style.display = canSkipLevel() && !isLastLevel ? "block" : "none";
  gameModal.style.display = "flex";
}

// Skip is a help for stuck players: only after losing this level twice in a
// row, never in the Daily Challenge. (It used to show from the first move, and
// with ads off in the app every tap skipped a level for free.)
function canSkipLevel() { return mode === "saga" && !isDailyMode && sagaConsecutiveFails >= 2; }

function skipSagaLevel() {
  if (!canSkipLevel()) return;
  track("level_skip", { level: sagaCurrentLevel + 1, fails: sagaConsecutiveFails });
  sagaConsecutiveFails = 0;
  const saved = parseInt(localStorage.getItem("sagaProgress") || "0", 10);
  if (sagaCurrentLevel + 1 > saved)
    localStorage.setItem("sagaProgress", (sagaCurrentLevel + 1).toString());
  sagaCurrentLevel = Math.min(sagaCurrentLevel + 1, SAGA_LEVELS.length - 1);
  resetGame();
}

function showLevelSelect() {
  const modal = document.getElementById("levelSelectModal");
  const grid = document.getElementById("levelSelectGrid");
  if (!modal || !grid) return;

  const saved = parseInt(localStorage.getItem("sagaProgress") || "0", 10);

  const allStars = getAllLevelStars();

  grid.innerHTML = "";
  SAGA_LEVELS.forEach((level, i) => {
    const btn = document.createElement("button");
    btn.className = "level-card";

    // Completed = actually won (it has stars). A level below your progress that you
    // never played, or skipped, stays open with a ▶ instead of a ✓.
    const isCompleted = (allStars[level.id] || 0) > 0;
    const isCurrent   = i === saved && !isCompleted;
    const isLocked    = BUILD.lockLevels ? i > saved : false;   // Play build locks; web + tester builds open every level

    if (isCompleted)    btn.classList.add("completed");
    else if (isCurrent) btn.classList.add("current");
    else if (i > saved) btn.classList.add("locked");

    btn.disabled = isLocked;
    if (level.isBoss) btn.classList.add("boss");

    const icon = isLocked ? "🔒" : isCompleted ? "✓" : level.isBoss ? "💀" : "▶";
    const s = allStars[level.id] || 0;
    const starsHtml = s > 0
      ? `<span class="level-stars">${"⭐".repeat(s)}${"☆".repeat(3 - s)}</span>`
      : "";
    const bossTag = level.isBoss ? `<span class="boss-tag">💀 BOSS</span>` : "";
    btn.innerHTML = `
      <span class="level-icon">${icon}</span>
      <span class="level-num">LEVEL ${i + 1}</span>
      <span class="level-name">${level.name}</span>
      ${bossTag}
      ${starsHtml}
    `;

    if (!isLocked) btn.addEventListener("click", () => pickSagaLevel(i));
    grid.appendChild(btn);
  });

  // 3-star cleanup: one tap to the first finished level that still has 1 or 2 stars.
  let nudge = document.getElementById("lsNudge");
  if (!nudge) { nudge = document.createElement("div"); nudge.id = "lsNudge"; nudge.className = "ls-nudge"; grid.parentElement.insertBefore(nudge, grid); }
  const todo = SAGA_LEVELS.map((l, i) => [i, allStars[l.id] || 0]).filter(([i, st]) => st > 0 && st < 3 && !(BUILD.lockLevels && i > saved));
  nudge.style.display = todo.length ? "flex" : "none";
  if (todo.length) {
    nudge.innerHTML = `<span>⭐ ${todo.length} level${todo.length > 1 ? "s" : ""} not at 3 stars yet</span><button type="button" class="modal-btn secondary">Clean up: Level ${todo[0][0] + 1} ▶</button>`;
    nudge.querySelector("button").onclick = () => { track("three_star_cleanup", { level: todo[0][0] + 1, left: todo.length }); pickSagaLevel(todo[0][0]); };
  }

  // Ghost challenge: paste a friend's code to race their run on the same level.
  let gh = document.getElementById("lsGhost");
  if (!gh) {
    gh = document.createElement("div"); gh.id = "lsGhost"; gh.className = "ls-ghost";
    gh.innerHTML = `<input id="ghostCodeInput" class="vpvp-input" maxlength="24" placeholder="👻 Friend's ghost code" autocomplete="off" autocapitalize="off" spellcheck="false" />
      <button id="ghostCodeBtn" type="button" class="modal-btn secondary">Race</button><div id="ghostCodeMsg" class="ls-ghost-msg"></div>`;
    grid.parentElement.insertBefore(gh, grid);
    gh.querySelector("#ghostCodeBtn").onclick = () => {
      const r = decodeGhost(gh.querySelector("#ghostCodeInput").value, SAGA_LEVELS.length);
      const msg = gh.querySelector("#ghostCodeMsg");
      const progress = parseInt(localStorage.getItem("sagaProgress") || "0", 10);
      if (!r.ok) { msg.textContent = r.error; return; }
      if (BUILD.lockLevels && r.level - 1 > progress) { msg.textContent = `That ghost is on level ${r.level}. Reach that level first.`; return; }
      msg.textContent = ""; gh.querySelector("#ghostCodeInput").value = "";
      friendGhost = r;
      track("ghost_code_import", { level: r.level, moves: r.moves });
      pickSagaLevel(r.level - 1);
    };
  }

  modal.style.display = "flex";
}

function pickSagaLevel(index) {
  document.getElementById("levelSelectModal").style.display = "none";
  sagaCurrentLevel = index;
  sagaConsecutiveFails = 0;

  startAfterAdBreak();
}

// A new game is about to start. App: maybe a real interstitial (js/ads.js decides).
// Website: the placeholder ad screen every 4th game, as before.
function startAfterAdBreak() {
  if (adsEnabled()) { adBreak(() => resetGame()); return; }
  if (gameCount % 4 === 0) { showInterstitialAd(() => resetGame()); return; }
  resetGame();
}

function showInterstitialAd(callback) {
  if (BUILD.noAds) { callback(); return; }       // app build: no ads yet, skip straight through
  const modal = document.getElementById("interstitialModal");
  const btn = document.getElementById("interstitialPlayBtn");
  const bar = document.getElementById("interstitialBar");
  if (!modal) { callback(); return; }

  modal.style.display = "flex";
  btn.disabled = true;
  bar.style.transition = "none";
  bar.style.width = "0%";

  requestAnimationFrame(() => {
    requestAnimationFrame(() => {
      bar.style.transition = "width 5s linear";
      bar.style.width = "100%";
    });
  });

  setTimeout(() => { btn.disabled = false; }, 5000);

  btn.onclick = () => {
    modal.style.display = "none";
    callback();
  };
}

// ── LEADERBOARD ───────────────────────────────────────────────────────────────

async function promptAndSubmitScore(defaultName, score, gameMode, grid, aiDifficulty) {
  const btn = document.getElementById("modalLeaderboardBtn");
  const name = prompt("Enter your name for the leaderboard:", defaultName || "Player");
  if (!name) return;
  if (btn) { btn.textContent = "Submitting..."; btn.disabled = true; }
  const result = await submitScore({ playerName: name.slice(0, 20), score, mode: gameMode, grid, aiDifficulty });
  if (btn) {
    btn.textContent = result.ok ? "✅ Submitted!" : "❌ Failed";
    btn.disabled = true;
  }
}

async function openLeaderboardModal() {
  const modal = document.getElementById("leaderboardModal");
  const body = document.getElementById("leaderboardBody");
  const modeTab = document.getElementById("lbModeTab");
  const gridFilter = document.getElementById("lbGridFilter");
  if (!modal || !body) return;

  const gameMode = modeTab?.value || "normal";
  const grid = gridFilter?.value || "9x9";

  modal.style.display = "flex";
  if (!LEADERBOARD_ENABLED) {                    // online ranks are switched off for now
    body.innerHTML = '<p style="color:#888;text-align:center;padding:20px;">🌐 Online ranks are coming soon.</p>';
    return;
  }
  body.innerHTML = '<p style="color:#666;text-align:center;padding:20px;">Loading...</p>';

  const rows_data = await fetchLeaderboard({ mode: gameMode, grid });
  body.innerHTML = "";

  if (rows_data === null) {
    body.innerHTML = '<p style="color:#888;text-align:center;padding:20px;">Could not load ranks. Check your internet and tap ↻.</p>';
    return;
  }
  if (!rows_data.length) {
    body.innerHTML = '<p style="color:#666;text-align:center;padding:20px;">No scores yet. Be the first!</p>';
    return;
  }

  const table = document.createElement("table");
  table.style.cssText = "width:100%;border-collapse:collapse;font-size:0.85rem;";
  table.innerHTML = `<thead><tr style="color:#00ffcc;border-bottom:1px solid #333;">
    <th style="padding:6px 4px;text-align:left;">#</th>
    <th style="padding:6px 4px;text-align:left;">Name</th>
    <th style="padding:6px 4px;text-align:right;">${gameMode === 'timeAttack' ? 'Time Left' : 'Moves'}</th>
    <th style="padding:6px 4px;text-align:right;">Diff</th>
  </tr></thead>`;
  const tbody = document.createElement("tbody");
  rows_data.forEach((row, i) => {
    const tr = document.createElement("tr");
    tr.style.borderBottom = "1px solid #1a1a1a";
    const score = gameMode === 'timeAttack' ? (row.score / 1000).toFixed(1) + "s" : row.score;
    // Names come from other players: set them as text, never as HTML.
    const cells = [[i + 1, "color:#666;"], [row.player_name, ""], [score, "text-align:right;color:#00ffcc;"], [row.ai_difficulty || "-", "text-align:right;color:#888;"]];
    for (const [text, css] of cells) {
      const td = document.createElement("td");
      td.style.cssText = "padding:6px 4px;" + css;
      td.textContent = text;
      tr.appendChild(td);
    }
    tbody.appendChild(tr);
  });
  table.appendChild(tbody);
  body.appendChild(table);
}

// ─────────────────────────────────────────────────────────────────────────────

// ── REPLAY PLAYBACK ───────────────────────────────────────────────────────────

function replayStep() {
  if (!isReplaying || replayPaused) return;
  if (replayIndex >= replayMoves.length) {
    // Replay finished — show controls as done
    updateReplayUI();
    return;
  }
  clearTimeout(replayTimer);
  replayTimer = setTimeout(() => {
    if (!isReplaying || replayPaused) return;
    const isHighlight = replayHighlight !== null && replayIndex === replayHighlight;
    if (isHighlight) {                              // the big one: slow motion, then pause on the result
      slowMoBoost = 0.35; syncBlastTime();
      postInfoMsg(`🌟 Biggest chain ×${replayHighlightWaves}`, "#ffd700", 2600);
    }
    const { x, y } = replayMoves[replayIndex++];
    updateReplayUI();
    const done = makeMove(x, y);
    if (isHighlight) done.then(() => {
      slowMoBoost = 1; syncBlastTime();
      replayHighlight = null; replaySpeedMs = 800;
      replayPaused = true; clearTimeout(replayTimer);
      updateReplayUI();
    });
  }, replaySpeedMs);
}

function updateReplayUI() {
  const counter = document.getElementById("replayCounter");
  const playBtn = document.getElementById("replayPlayBtn");
  if (counter) counter.textContent = `${replayIndex} / ${replayMoves.length}`;
  if (playBtn) playBtn.textContent = replayPaused ? "▶" : "⏸";
}

// highlight = jump (fast-forward) to the move with the biggest chain and show it in slow motion.
let replayHighlight = null, replayHighlightWaves = 0;
function startReplayPlayback(replayData, highlight = false) {
  newMatchGen();
  isReplaying = true;
  replayMoves = replayData.moves;
  replayCurrentId = replayData.id;
  replayIndex = 0;
  replayPaused = false;
  replaySpeedMs = 800;
  replayHighlight = null; slowMoBoost = 1;
  if (highlight && replayData.best && replayData.best.move >= 0) {
    replayHighlight = replayData.best.move; replayHighlightWaves = replayData.best.waves;
    replaySpeedMs = 60; slowMoBoost = 4;           // fast-forward up to the highlight
  }
  syncBlastTime();
  track("replay_watch", { highlight: replayHighlight !== null, moves: replayData.moves.length });

  // Override players + grid from replay data
  players = replayData.players.map(p => ({ name: p.name, color: p.color }));
  playerTypes = replayData.players.map(() => ({ type: 'human' })); // all human so AI doesn't fire
  mode = replayData.mode || "normal";

  const [c, r] = [replayData.cols, replayData.rows];
  cols = c; rows = r;

  // Switch to game view
  document.getElementById("mainMenu").style.display = "none";
  document.getElementById("gameView").classList.add("active");
  document.getElementById("replayControls").style.display = "flex";
  document.querySelector(".game-header").style.display = "none";

  // Re-init board without processing AI turn
  setCellSize(cols, rows);
  current = 0;
  playing = true;
  firstMove = players.map(() => false);
  history = [];
  movesMade = 0;
  playerMoves = 0;
  replayRecord = null;

  board = Array.from({ length: rows }, () =>
    Array.from({ length: cols }, () => ({ owner: -1, count: 0, isBlocked: false }))
  );
  buildBoardDOM();          // GPU or DOM — input blocked by isReplaying guards

  updateStatus();
  updateScores();
  paintAll();
  refitBoard();
  updateReplayUI();
  replayStep();
}

function stopReplay() {
  clearTimeout(replayTimer);
  replayHighlight = null; slowMoBoost = 1; syncBlastTime();
  isReplaying = false;
  replayPaused = false;
  replayMoves = [];
  replayIndex = 0;
  document.getElementById("replayControls").style.display = "none";
  document.querySelector(".game-header").style.display = "";
  backToMenu();
}

function openReplaysModal() {
  const modal = document.getElementById("replaysModal");
  const list = document.getElementById("replaysList");
  if (!modal || !list) return;
  const replays = getReplays();
  list.innerHTML = "";

  if (replays.length === 0) {
    list.innerHTML = '<p style="color:#666; text-align:center; padding:20px;">No replays saved yet.<br>Play a game to record one!</p>';
  } else {
    replays.forEach(r => {
      const d = new Date(r.date);
      const dateStr = d.toLocaleDateString() + " " + d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
      const row = document.createElement("div");
      row.className = "replay-row";
      row.innerHTML = `
        <div class="replay-info">
          <span class="replay-winner" style="color:${r.players[r.winner]?.color || '#00ffcc'}">${r.winnerName || '?'} won</span>
          <span class="replay-meta">${r.mode} · ${r.gridLabel} · ${r.moves.length} moves</span>
          <span class="replay-date">${dateStr}</span>
        </div>
        <div class="replay-actions">
          ${r.best && r.best.waves >= 3 ? `<button class="replay-best-btn modal-btn secondary">🌟 ×${r.best.waves}</button>` : ""}
          <button class="replay-play-btn modal-btn primary">▶ Play</button>
          <button class="replay-del-btn modal-btn secondary">🗑</button>
        </div>`;
      row.querySelector(".replay-play-btn").addEventListener("click", () => {
        modal.style.display = "none";
        startReplayPlayback(r);
      });
      row.querySelector(".replay-best-btn")?.addEventListener("click", () => {
        modal.style.display = "none";
        startReplayPlayback(r, true);
      });
      row.querySelector(".replay-del-btn").addEventListener("click", () => {
        deleteReplay(r.id);
        row.remove();
        if (list.children.length === 0)
          list.innerHTML = '<p style="color:#666; text-align:center; padding:20px;">No replays saved yet.</p>';
      });
      list.appendChild(row);
    });
  }
  modal.style.display = "flex";
}

let customLayout = null;                  // active custom board design, if any
function applyCustomLayout() {
  if (!customLayout) return;
  const { cols: lc, cells } = customLayout;
  for (let y = 0; y < rows; y++)
    for (let x = 0; x < cols; x++) {
      const v = cells[y * lc + x] | 0;
      const cell = board[y][x];
      if (v === 0) { cell.isBlocked = true; cell.hidden = true; }        // hole
      else if (v === 2) { cell.isBlocked = true; cell.hidden = false; }  // obstacle
    }
}

let lastWinnerIdx = 0;                    // filled in when a match ends (share card)
function mySeat() { return onlineActive() ? onlineMySlot() : 0; }

// ── CUSTOM BOARD ──────────────────────────────────────────────────────────────
function startCustomBoard(layout) {
  seasonRun = null;
  customLayout = layout;
  mode = "normal";
  isDailyMode = false;
  cols = layout.cols; rows = layout.rows;
  // seat as many players as the menu asks for, capped by what the design can hold
  const want = parseInt(playerCountSelect?.value, 10) || 2;
  const max = Math.max(2, boardSeats(layout));
  useMenuRoster();
  if (!playerTypes || playerTypes.length === 0) setupPlayers(Math.min(want, max));
  else if (players.length > max) setupPlayers(max);
  track("custom_board_play", { cols: layout.cols, rows: layout.rows, players: players.length });
  document.getElementById("mainMenu").style.display = "none";
  document.getElementById("gameView")?.classList.add("active");
  if (timerContainer) timerContainer.style.display = "none";
  resetGame();
  postInfoMsg(`🎨 ${layout.name}`, "#00ffcc", 2000);
}
initBoardEditor({ onPlay: startCustomBoard });

// ── SHARE CARD ────────────────────────────────────────────────────────────────
// Offered after any win: a 1080×1080 victory image straight to the share sheet.
function setupShareButton(playerWon) {
  const btn = document.getElementById("modalShareBtn");
  if (!btn) return;
  if (!playerWon) { btn.style.display = "none"; return; }
  btn.style.display = "";
  btn.textContent = "📤 Share";
  btn.disabled = false;
  btn.onclick = async () => {
    btn.disabled = true; btn.textContent = "…";
    const res = await shareResult({
      winnerName: players[lastWinnerIdx]?.name || "Player",
      winnerColor: players[lastWinnerIdx]?.color || "#00ffcc",
      players: players.map(p => ({ name: p.name, color: p.color })),
      mode, grid: `${cols}×${rows}`, moves: movesMade,
      online: mode === "online",
    });
    track("share_card", { result: res, mode });
    btn.disabled = false;
    btn.textContent = res === "shared" ? "✓ Shared" : res === "downloaded" ? "✓ Image saved" : "📤 Share";
    if (res === "downloaded") postInfoMsg("Image saved — caption copied, paste it with the picture", "#00ffcc", 3400);
    if (res === "failed") postInfoMsg("Couldn't create the image on this device", "#ff4757", 2600);
  };
}

// ── 🧪 VIRTUAL PVP · TESTING PHASE 1 (remove at release) ─────────────────────
function startOnlineMatch({ players: ps, rows: r, cols: c, mySlot }) {
  closeModal(); hideLevelComplete();
  mode = "online";
  isDailyMode = false;
  players = ps.map(p => ({ name: p.name, color: p.color }));
  playerTypes = ps.map(() => ({ type: "human" }));
  cols = c; rows = r;
  document.getElementById("mainMenu").style.display = "none";
  document.getElementById("gameView")?.classList.add("active");
  if (timerContainer) timerContainer.style.display = "none";
  if (undoBtn) undoBtn.style.display = "none";   // undo would desync the room
  resetGame();
  postInfoMsg(`🧪 Virtual PvP — you are ${ps[mySlot]?.name || "?"}`, ps[mySlot]?.color || "#00ffcc", 2600);
  onlineTurnChanged(0);
}

initOnline({
  startMatch: startOnlineMatch,
  playerName: slot => players[slot]?.name || "A player",
  notify: msg => postInfoMsg(msg, "#ffa502", 3000),
  computeAIMove: async slot => {
    if (!playing || !board.length) return null;
    return makeAIMove(board, slot, "greedy", rows, cols, players.length, 1);
  },
  applyRemoteMove: (x, y, slot) => {
    if (!playing || resolving) return;
    if (slot !== current) return;                // safety: boards must agree on whose turn it is
    makeMove(x, y);
  },
  endMatch: msg => {
    playing = false;
    stopTimer();
    if (modalReplayBtn) modalReplayBtn.style.display = "none";
    modalTitle.textContent = "Match ended";
    modalBody.textContent = msg;
    gameModal.style.display = "flex";
  },
});

// ─────────────────────────────────────────────────────────────────────────────

init();
syncStreakReminder();              // arm Android reminder / nudge a web streak at risk