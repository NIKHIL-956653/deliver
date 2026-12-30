/* js/clip.js — shareable chain clips
 *
 * Records the board while a chain resolves and, if the chain was big enough,
 * offers the player a short video of it to save or share.
 *
 * How it works: the GPU board is a real <canvas>, so captureStream() + the
 * browser's own MediaRecorder do the encoding on the GPU. No library, no frame
 * copying, no extra bundle weight.
 *
 * Deliberate limits
 *   • GPU renderer only. The DOM board is HTML elements and cannot be captured
 *     without html2canvas-per-frame, which would drop the framerate below the
 *     thing we are trying to film. With GPU off the feature simply stays quiet.
 *   • Recording starts on the move and stops when the chain settles, capped at
 *     MAX_MS so a runaway chain can't produce a 40 MB file.
 *   • Nothing is kept unless the player asks for it — the blob is dropped on the
 *     next move. The offer bar holds its own copy (currentClip) for its few
 *     seconds, so the AI's instant reply can't pull the clip out from under it.
 */

const MAX_MS      = 9000;   // hard cap on a single clip
const MIN_WAVES   = 4;      // below this the chain isn't worth sharing
const PREF_KEY    = "neon_clips_on";

let rec = null;             // active MediaRecorder
let chunks = [];            // footage of the active recording (each recording gets its own array)
let lastBlob = null;        // most recent finished clip
let lastWaves = 0;
let stopTimer = null;
let warned = false;

/* ── support & preference ─────────────────────────────────────────────────── */

function pickMime() {
  if (typeof MediaRecorder === "undefined") return null;
  // Order matters. H.264-in-mp4 first: that's the one every share target on a
  // phone accepts. Bare "video/mp4" goes LAST on purpose — some Chromium builds
  // accept it and then write VP9 inside an mp4 container, which carries an .mp4
  // name that half the apps in the share sheet refuse to open. Better an honest
  // .webm there, and bare mp4 stays as the tail case for Safari, which supports
  // nothing else and does give real H.264.
  const tries = [
    "video/mp4;codecs=avc1",
    "video/mp4;codecs=h264",
    "video/webm;codecs=vp9",
    "video/webm;codecs=vp8",
    "video/webm",
    "video/mp4",
  ];
  for (const m of tries) if (MediaRecorder.isTypeSupported(m)) return m;
  return null;
}

export function clipsSupported(canvas) {
  return !!(canvas && typeof canvas.captureStream === "function" && pickMime());
}

export function clipsEnabled() { return localStorage.getItem(PREF_KEY) === "1"; }   // off unless turned on: filming slows phones down
export function setClipsEnabled(on) { localStorage.setItem(PREF_KEY, on ? "1" : "0"); }

/* ── recording ────────────────────────────────────────────────────────────── */

/** Begin filming. Safe to call on every move — it no-ops when unsupported. */
export function startClip(canvas) {
  if (!clipsEnabled() || rec) return;
  if (!clipsSupported(canvas)) return;
  try {
    const stream = canvas.captureStream(30);
    rec = new MediaRecorder(stream, { mimeType: pickMime(), videoBitsPerSecond: 4_000_000 });
    const own = chunks = [];
    rec.ondataavailable = e => { if (e.data && e.data.size) own.push(e.data); };
    rec.start(250);                       // timeslice keeps memory flat
    stopTimer = setTimeout(() => stopClip(0), MAX_MS);
  } catch (e) {
    if (!warned) { console.warn("[clip] recorder unavailable:", e.message); warned = true; }
    rec = null;
  }
}

/**
 * Stop filming. `waves` is the chain length that just resolved; a clip is only
 * kept when it clears MIN_WAVES. Resolves with the Blob, or null.
 */
export function stopClip(waves) {
  clearTimeout(stopTimer); stopTimer = null;
  const r = rec; rec = null;
  const own = chunks; chunks = [];         // the next move may start filming before this one is packed
  const n = waves || 0;
  if (!r) return Promise.resolve(null);
  return new Promise(resolve => {
    r.onstop = () => {
      const keep = n >= MIN_WAVES && own.length > 0;
      lastBlob = keep ? new Blob(own, { type: r.mimeType || "video/webm" }) : null;
      lastWaves = n;
      resolve(lastBlob);
    };
    try { r.stop(); } catch { resolve(null); }
  });
}

export function hasClip() { return !!lastBlob; }
export function clipWaves() { return lastWaves; }
export function dropClip() { lastBlob = null; lastWaves = 0; }
/** The finished clip as a value the caller can keep: { blob, waves } or null. */
export function currentClip() { return lastBlob ? { blob: lastBlob, waves: lastWaves } : null; }

/* ── sharing ──────────────────────────────────────────────────────────────── */

function fileName(clip) {
  const ext = clip.blob.type.includes("mp4") ? "mp4" : "webm";
  return `neon-chain-x${clip.waves}.${ext}`;
}

/**
 * Hand the clip to the player: the native share sheet where it exists (phones),
 * otherwise a download. Returns "shared" | "saved" | "none".
 */
export async function shareClip(clip = currentClip()) {
  if (!clip || !clip.blob) return "none";
  const blob = clip.blob;
  const file = new File([blob], fileName(clip), { type: blob.type });
  const text = `×${clip.waves} chain in Chain Reaction Burst`;

  if (navigator.canShare && navigator.canShare({ files: [file] })) {
    try {
      await navigator.share({ files: [file], title: "Chain Reaction Burst", text });
      return "shared";
    } catch (e) {
      if (e && e.name === "AbortError") return "none";   // player closed the sheet
      // fall through to download
    }
  }
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url; a.download = fileName(clip);
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
  return "saved";
}
