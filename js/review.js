// js/review.js — Google Play in-app review, asked at a happy moment only.
//
// Rules: Android app only · only right after the player WINS (never after a
// loss, an error or on launch) · not before their 3rd win · at most once every
// 60 days from our side (Play also limits how often the card really shows, and
// may show nothing — that's normal and we never tell the player either way).
// Uses @capacitor-community/in-app-review (Play In-App Review API).

const WINS = "neon_review_wins", LAST = "neon_review_last";
const MIN_WINS = 3, GAP_MS = 60 * 24 * 3600 * 1000;

export function reviewAfterWin(delayMs = 2500) {
  try {
    const cap = window.Capacitor;
    if (!cap?.isNativePlatform?.()) return;
    const plugin = cap.Plugins?.InAppReview;
    if (!plugin?.requestReview) return;
    const wins = (parseInt(localStorage.getItem(WINS), 10) || 0) + 1;
    localStorage.setItem(WINS, String(wins));
    if (wins < MIN_WINS) return;
    const last = parseInt(localStorage.getItem(LAST), 10) || 0;
    if (Date.now() - last < GAP_MS) return;
    localStorage.setItem(LAST, String(Date.now()));
    setTimeout(() => { plugin.requestReview().catch(() => {}); }, delayMs);
  } catch { /* never let a review prompt break a win screen */ }
}
