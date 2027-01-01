# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Running Locally

No build step — this is a pure vanilla JS static site. Serve from the project root:

```bash
python -m http.server 8000
# or
npx serve .
```

Open `http://localhost:8000`.

## Testing

```bash
node tools/headless-check.js
```

Requires a local server running on port 8000. Uses Playwright headless browser to verify page load, board rendering, and theme application.

## Architecture

**Entry point:** `index.html` — contains all UI (menus, game board, modals, overlays). All JS is loaded as ES6 modules via `<script type="module" src="js/game.js">`.

**Module dependency tree:**
```
game.js  (main orchestrator — controls all game flow)
├── board.js              — cell capacity rules, SVG orb/bomb rendering, neighbor detection
├── player.js             — builds player name/color/AI-type config UI
├── ai.js                 — minimax AI + hint engine (spawned via ai.worker.js for off-thread)
├── fx.js                 — canvas particle system, shockwaves, screen shake/flash/glitch
├── storage.js            — localStorage: XP, ranks, achievements, skins, daily challenges, stats
├── levels.js             — SAGA_LEVELS array (10+ campaign levels with preset orbs + blocked cells)
├── sound.js              — Web Audio sound effects (click, explode, win); supports mute toggle
├── leaderboard.js        — Supabase REST leaderboard: submitScore, fetchLeaderboard
├── leaderboard-config.js — Supabase URL/key constants + LEADERBOARD_ENABLED flag
├── matrix.js             — Matrix theme canvas background (falling characters)
├── magma.js              — Magma theme canvas background (falling fire particles)
├── ambient.js            — shared animated backgrounds (meteor rain on the default Neon theme; rain, bubbles, petals, stars, aurora, nebula, royal, circuit)
├── movemark.js           — onboarding target, reduce-motion setting (no dots, "=" marks or threat markers; the glow of owned cells, brighter on that player's turn, and the soft gold last-played cell live in renderer.js / style.css)
├── unlocks.js            — what the player owns: themes, orb skins, blast skins, saga levels; coin prices; one-game free samples
├── unlocksheet.js        — bottom sheet for a locked item (try free / buy), level preview, toast()
├── saga.js               — which saga levels are open: chapters of 10, 20 of 30 stars opens the next; turns wide boards on tall phones
├── review.js             — Play In-App Review, only after a win (Android app only)
├── records.js            — Chain Score, grades (C to S+), personal records, survival best
├── goals.js              — daily objectives, weekly challenge, mastery ranks
├── boss.js               — Saga boss mechanics: regenerating core + shield layers, overlay markers
├── seasons.js            — seasonal packs: 5 shaped boards vs AI per season, progress
├── ghost.js              — ghost challenges: best run per saga level, NCG1 share codes
├── ads.js                — AdMob interstitials at breaks between games (Play app only; no-op elsewhere)
├── cloudsave.js          — optional Google Play Games sign-in + cloud save of progress (Play app only; no-op elsewhere)
├── menu.js               — main menu: tabs (Shop / Looks / Play), level card, reward chest (500 XP = 30 coins), Shop page
├── billing.js            — Google Play purchases: No ads + coin packs (Play app only; no-op elsewhere)
├── colorwheel.js         — colour wheel that replaces the system picker for every colour input
└── celebrate.js          — win celebrations: Solar Burst, then one of five at random (stars, confetti, fireworks, shockwave, ribbons)
```

**Core game rules:**
- Cell capacity = 2 (corners), 3 (edges), 4 (interior)
- When a cell exceeds capacity it explodes → orbs spread to adjacent cells → converts them to the current player's color → cascades
- Win: eliminate all opponent orbs
- Blocked cells (walls) stop chain propagation — critical to saga level design

**Key IDs the JS depends on** (don't rename these in HTML):
`gameModeSelect`, `themeSelect`, `gridSelect`, `playerCountSelect`, `aiSpeedSelect`, `sagaControls`, `standardControls`, `sagaPlayerCountSelect`, `sagaAiDifficultySelect`, `sagaAiDifficultyWrapper`, `playerSettingsContainer`, `startGameBtn`, `statsBtn`, `dailyChallengeBtn`, `streakDisplay`, `xpRankName`, `xpAmount`, `xpBarFill`

**Theme system:** Body gets a CSS class (`theme-cyberpunk`, `theme-magma`, etc.). The default theme has no class. Theme-specific canvases (matrix rain, magma lava) are started/stopped in `game.js` on theme change. Theme can be changed both from the main menu (`themeSelect`, hidden) and the in-game sidebar (`sidebarThemeSelect`).

**Saga mode:** Levels are defined in `js/levels.js` as `SAGA_LEVELS`. Each level object specifies grid size, blocked cells, preset orb placements, objectives, and star-rating conditions. When saga mode is active, `standardControls` is hidden and `sagaControls` is shown by `handleModeChange()` in `game.js`.

**AI:** Uses minimax with board evaluation (orb counting, critical-cell detection, strategic positioning). Runs in a Web Worker (`ai.worker.js`) to avoid blocking the UI thread.

**Persistence:** All state (XP, achievements, skins, settings, saga progress, daily streak) stored in `localStorage` via `storage.js`.

**Sound:** `sound.js` loads three audio files (`sounds/click.mp3`, `sounds/explode.mp3`, `sounds/win.mp3`) at volume 0.5. Call `playSound(name)` to play; `toggleMute()` to flip global mute. Each play clones the node so sounds can overlap.

**Leaderboard:** Optional Supabase-backed leaderboard. Set `SUPABASE_URL`, `SUPABASE_ANON_KEY`, and `LEADERBOARD_ENABLED = true` in `js/leaderboard-config.js` to activate. `submitScore()` POSTs to a `scores` table; `fetchLeaderboard()` fetches top 10. Normal mode sorts by score ascending (fewer moves = better); Time Attack sorts descending. When `LEADERBOARD_ENABLED` is `false` all calls are no-ops.

## Deployment

Netlify-ready via `netlify.toml` (publish root: `.`, 1-hour cache headers, security headers).

## Android app (Google Play)

Capacitor 9 wraps the same web files. `npm run build:web` copies them into `www/` (gitignored); `npx cap sync android` copies `www/` into the Android project. Package: `com.thretrix.chainreaction` (permanent).

- Flavors: `play` (Play Store: ads) and `friends` (tester app; Gradle forbids flavor names starting with "test") (`.tester` suffix, no ads, plus Settings > Game > TESTING: open all levels, add coins). Each flavor overrides `js/build-flags.js` from `android/app/src/<play|friends>/assets/public/js/`. The locks, prices and 3 hints per match are the same in every build, website included.
- Every build sets `hideTestLevels`, which drops the five "Test" saga levels (ids 901-905). Puzzle Mode and Blitz are switched off by `HALT_PUZZLE` / `HALT_BLITZ` in `js/game.js` (code kept). The Seasonal Pack and Chain Lab are off as well: their menu buttons were removed from `index.html` (code kept, `HALT_SEASONS` hides the season trophy).
- Ads: the `play` flavor sets `ads: true`. `js/ads.js` shows AdMob interstitials (`@capacitor-community/admob`) only between games, with a frequency cap and Google's consent form. IDs come from the `ADMOB_APP_ID` and `ADMOB_INTERSTITIAL_ID` Actions secrets or variables; without them the build uses Google's test IDs. The `friends` flavor has no ads. Rewarded ads (same file, `showRewarded`) give +3 hints or +50 coins when the player chooses to watch one (daily caps in `REWARD_CAPS`; unit from `ADMOB_REWARDED_ID`). If the app starts offline, `ads.js` retries (timer, `online` event, app back in front, ad button tap).
- Theme / skin trials: first game free, then one rewarded ad = one more game (`REWARD_CAPS.looks` per day). `ADMOB_REWARDED_LOOK_ID` is an optional ad unit of its own for these; without it the `ADMOB_REWARDED_ID` unit is used.
- Purchases: `js/billing.js` + `BillingPlugin.java` (Play Billing Library, one-time products), only when the `play` flavor sets `billing: true`. Product IDs, to be created in Play Console with exactly these names: `no_ads` (bought once; removes only the ads between games), `coins_500`, `coins_1500`, `coins_4000` (consumable). A product that is not active in Play Console is not shown. There is no server check of purchases.
- Coins: `settings.coins` is the balance; `neon_coin_ledger` books coins received and spent per device, so a cloud merge neither loses coins nor returns spent ones. Change coins only with `addCoins` / `spendCoins`.
- Cloud save: `js/cloudsave.js` talks to the local Capacitor plugin `PlayGamesPlugin.java` (Play Games Services v2 sign-in + Saved Games snapshot "progress"). It is active only when `game_services_project_id` in `android/app/src/main/res/values/strings.xml` holds the real Play Games project ID ("0" = off) and never in the `friends` flavor. Progress from another install is merged (best of both) in `mergeProgress`.
- `js/native.js` runs only inside the app: Android back button, hides the PWA install button.
- Builds run in GitHub Actions (`.github/workflows/android.yml`); signing uses the `ANDROID_KEYSTORE_BASE64`, `ANDROID_KEYSTORE_PASSWORD`, `ANDROID_KEY_ALIAS`, `ANDROID_KEY_PASSWORD` secrets. versionCode = workflow run number; versionName = `package.json` version.
- App icons/splash: source images in `assets/`, regenerate with `npx capacitor-assets generate --android`.

## iOS app (Apple App Store)

Same Capacitor web files, project in `ios/` (Swift Package Manager, bundle ID `com.thretrix.chainreaction`, iPhone only, portrait). There is no Mac: everything builds in `.github/workflows/ios.yml` on a GitHub macOS runner.

- Every run builds the app, opens it on a simulated iPhone (screenshot artifact) and makes an unsigned release archive. TestFlight upload runs only by hand (Run workflow, tick Upload) and needs the secrets `APPLE_TEAM_ID`, `ASC_KEY_ID`, `ASC_ISSUER_ID`, `ASC_KEY_P8`.
- Uses the website's `js/build-flags.js`: same rules and locks, no ads. The AdMob plugin is left out through `ios.includePlugins` in `capacitor.config.json`; iOS ads need their own AdMob app and unit IDs plus Apple's tracking declarations. Play Games cloud save is Android only.
- `@capacitor/ios` is pinned to the same version as `@capacitor/core` / `android`; update them together.
- App icon and splash: `npx capacitor-assets generate --ios` (it rewrites the splash as several copies; the repo keeps one).
