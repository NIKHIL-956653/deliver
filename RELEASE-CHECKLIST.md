# Release checklist

Things that are deliberately left in a testing state. Each must be resolved
before a public release. Items came out of the security audit of 2026-11-04.

## Entitlements

- [ ] **Premium defaults to ON.** `TESTING_DEFAULT_PREMIUM` in `js/premium.js`
      must be flipped to `false`. Until then every theme and skin is unlocked for
      everyone on the web build.
- [ ] **Entitlement is client-only.** `isPremium()` trusts a localStorage flag on
      the web. That is acceptable for cosmetics, but anything with real value
      (ads, streak shields) needs the Android shell's `window.NeonBilling` answer
      or a server check. Do not gate paid features on the web mock.

## Saga

- [ ] **Level lock is disabled.** `isLocked` is hard-coded to `false` in
      `showLevelSelect()` in `js/game.js` (marked `TODO: re-enable before
      release`). Restore `i > saved` so levels unlock in order.

## Virtual PvP (`js/online.js`)

- [ ] **Remove or harden before release.** The file header says "REMOVE BEFORE
      RELEASE". If it stays, note what the current protections do and do not do:
      - Peer names and colours are sanitised and rendered as text (fixed).
      - A `start` is accepted only from the host; a `move` only from the seat's
        owner or its bot driver (fixed).
      - Sender ids are **self-reported** on an anonymous Supabase Realtime
        channel. A peer that copies another player's client id from the presence
        roster can still impersonate them. Stopping that needs server-side
        identity: Supabase Auth (anonymous sign-in is enough) plus private
        channels with RLS on `realtime.messages`, or an Edge Function that
        validates and relays moves.
      - Room codes are 6 digits with no join limit; anyone can enumerate rooms.

## Leaderboard (`js/leaderboard-config.js`)

- [ ] **Verify RLS and policies on the live project** before setting
      `LEADERBOARD_ENABLED = true`. The audit could not inspect project
      `fozykvhmtdcygfziisre` (not in the connected Supabase account). Apply the
      column checks documented in the file and confirm `update`/`delete` are not
      granted to `anon`.
- [ ] **Rate-limit the anonymous insert.** RLS cannot do this. Enable Supabase
      API rate limits or front the insert with an Edge Function.

## Headers (`netlify.toml`)

- [ ] **Drop `'unsafe-inline'` from `script-src`.** The CSP allows inline scripts
      because `index.html` has four inline `<script>` blocks (including the
      `document.write` that loads PixiJS). Moving them into files under `js/`
      lets the policy block inline script entirely, which neutralises most XSS.
- [ ] **Drop `'unsafe-eval'` from `script-src`.** PixiJS 7 compiles shader glue
      with `new Function` and throws at init without it (the game then falls
      back to the DOM board with no visible error). Vendor the
      `@pixi/unsafe-eval` plugin next to `js/lib/pixi.min.js` and load it right
      after PixiJS; then the directive can go.
- [ ] Run `node tools/csp-check.js` after any header change; it fails if the
      GPU renderer does not come up or any directive is violated.

## Housekeeping

- [ ] `.claude/settings.local.json` is committed; it is tooling config, not a
      secret, but it is per-developer and belongs in `.gitignore`.
- [ ] `POSTHOG_KEY` in `js/analytics.js` is empty; if analytics go live, the
      events include the full user agent and referrer — review against the
      privacy policy.
