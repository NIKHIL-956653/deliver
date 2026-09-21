/* js/notify.js — streak reminders
 *
 * One job: if the player has a daily streak running and hasn't played today,
 * remind them before midnight takes it away.
 *
 * Two very different runtimes, one API:
 *
 *   Android shell (Capacitor)  @capacitor/local-notifications is on
 *                              window.Capacitor.Plugins. Real notifications,
 *                              scheduled on the device, fire with the app shut.
 *                              This is the one that matters for Play.
 *
 *   Browser / PWA              There is no reliable way to schedule a
 *                              notification for a browser that isn't running —
 *                              declarative triggers never shipped, and web push
 *                              needs a server we don't have. So on the web we
 *                              only nudge at a moment we're actually alive:
 *                              when the player opens the game and their streak
 *                              is hours from expiring. Honest, and still useful.
 *
 * Nothing here asks for permission on load. Permission is requested from the
 * Settings toggle, on a tap — the only way that doesn't feel like a mugging.
 */

const PREF_KEY   = "neon_streak_reminder";   // "1" on, "0" off, unset = never asked
const LAST_SHOWN = "neon_streak_nudged";     // yyyy-mm-dd of the last web nudge
const NOTIF_ID   = 4821;                     // stable id so re-scheduling replaces

const REMIND_HOUR = 20;                      // 20:00 local — evening, before it's lost

/* ── runtime detection ────────────────────────────────────────────────────── */

function capPlugin() {
  const p = window.Capacitor?.Plugins?.LocalNotifications;
  return p && typeof p.schedule === "function" ? p : null;
}
function webNotifySupported() {
  return typeof Notification !== "undefined";
}
export function remindersSupported() { return !!capPlugin() || webNotifySupported(); }

/** True only when the player has explicitly turned reminders on. */
export function remindersEnabled() { return localStorage.getItem(PREF_KEY) === "1"; }

/* ── permission ───────────────────────────────────────────────────────────── */

async function askPermission() {
  const cap = capPlugin();
  if (cap) {
    try {
      const r = await cap.requestPermissions();
      return r?.display === "granted";
    } catch { return false; }
  }
  if (!webNotifySupported()) return false;
  if (Notification.permission === "granted") return true;
  if (Notification.permission === "denied") return false;
  try { return (await Notification.requestPermission()) === "granted"; }
  catch { return false; }
}

/**
 * Turn reminders on or off. Returns the state actually reached — asking for
 * `true` can still come back `false` if the player refuses the OS prompt.
 */
export async function setReminders(on) {
  if (!on) {
    localStorage.setItem(PREF_KEY, "0");
    await cancelScheduled();
    return false;
  }
  const ok = await askPermission();
  localStorage.setItem(PREF_KEY, ok ? "1" : "0");
  return ok;
}

/* ── scheduling (Android) ─────────────────────────────────────────────────── */

async function cancelScheduled() {
  const cap = capPlugin();
  if (!cap) return;
  try { await cap.cancel({ notifications: [{ id: NOTIF_ID }] }); } catch { /* nothing pending */ }
}

/** 20:00 today if that's still ahead of us, otherwise 20:00 tomorrow. */
function nextReminderAt() {
  const t = new Date();
  t.setHours(REMIND_HOUR, 0, 0, 0);
  if (t.getTime() <= Date.now() + 60_000) t.setDate(t.getDate() + 1);
  return t;
}

function bodyFor(streak) {
  if (streak >= 30) return `${streak} days. Don't let tonight be the one that breaks it.`;
  if (streak >= 7)  return `Your ${streak}-day streak ends at midnight. One game keeps it.`;
  if (streak >= 2)  return `${streak} days running. Today's challenge is still open.`;
  return "Today's challenge is still open — start a streak.";
}

/**
 * Re-arm the reminder from the current streak. Call after any daily-challenge
 * change and on startup. No-ops when reminders are off or the streak is zero.
 */
export async function refreshStreakReminder(streak, completedToday) {
  const cap = capPlugin();
  if (!cap) return;
  await cancelScheduled();
  if (!remindersEnabled()) return;
  if (completedToday) return;              // nothing to save today
  if (!streak) return;                     // no streak at risk yet
  try {
    await cap.schedule({
      notifications: [{
        id: NOTIF_ID,
        title: `🔥 ${streak}-day streak`,
        body: bodyFor(streak),
        schedule: { at: nextReminderAt(), allowWhileIdle: true },
        smallIcon: "ic_stat_icon",
      }],
    });
  } catch (e) {
    console.warn("[notify] schedule failed:", e?.message || e);
  }
}

/* ── web fallback: nudge while we're alive ────────────────────────────────── */

function todayKey() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

/**
 * Browser path. If the streak is live, today's challenge is unplayed and the
 * day is getting on, show one notification — at most once per day.
 * Returns true if something was shown.
 */
export function nudgeIfAtRisk(streak, completedToday) {
  if (capPlugin()) return false;                    // Android handles it properly
  if (!remindersEnabled() || !webNotifySupported()) return false;
  if (Notification.permission !== "granted") return false;
  if (completedToday || !streak) return false;
  if (new Date().getHours() < REMIND_HOUR - 4) return false;   // too early to nag
  if (localStorage.getItem(LAST_SHOWN) === todayKey()) return false;

  try {
    new Notification(`🔥 ${streak}-day streak`, {
      body: bodyFor(streak),
      icon: "./icons/icon-192.png",
      badge: "./icons/icon-192.png",
      tag: "neon-streak",
    });
    localStorage.setItem(LAST_SHOWN, todayKey());
    return true;
  } catch { return false; }
}
