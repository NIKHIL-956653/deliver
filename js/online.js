// js/online.js — 🧪 VIRTUAL PVP · TESTING PHASE 1
// ═══════════════════════════════════════════════════════════════════════════
// TEST-ONLY online rooms: create a room → share the 6-digit code → friends
// join from laptop or phone → live 2–4 player match. REMOVE BEFORE RELEASE
// (delete this file, the #vpvp* HTML block, and the online hooks in game.js).
//
// Transport:
//   • Supabase Realtime (free tier) when leaderboard-config.js is filled in —
//     works across the internet, laptops + phones.
//   • LocalTransport (BroadcastChannel) fallback when not configured —
//     works between tabs on ONE device, used for automated testing.
//
// Protocol (broadcast events on channel "ncr-room-<code>"):
//   hello/bye/ping  presence (local transport only; Supabase uses built-in presence)
//   start           host → everyone: { players[{name,color}], rows, cols }
//   move            player → everyone (incl. self): { seq, slot, x, y }
//   left            someone left mid-match → match ends for everyone
// Moves apply ONLY from the channel (self-delivery on), so every screen applies
// them in the same order. A seq gap = missed message → match ends with a note
// (phase 1 keeps it simple: no state resync).
// ═══════════════════════════════════════════════════════════════════════════

import { SUPABASE_URL, SUPABASE_ANON_KEY } from "./leaderboard-config.js";
import { track } from "./analytics.js";

const SLOT_COLORS = ["#ff4757", "#2ed573", "#3742fa", "#ffa502", "#800080", "#ecc668", "#00e5ff", "#ff5ec4"];
const MAX_PLAYERS = 8;
const MAX_NAME = 12;
const clientId = "c_" + Math.random().toString(36).slice(2, 10);

// Everything that arrives from the channel is another player's input. Names are
// plain text (never markup), colours must be one of ours, and the lobby is built
// with textContent so nothing a peer sends is ever parsed as HTML.
function cleanName(v) {
  return String(v ?? "").replace(/[\u0000-\u001f\u007f]/g, "").trim().slice(0, MAX_NAME) || "Player";
}
function cleanColor(v) { return SLOT_COLORS.includes(v) ? v : null; }
function cleanPeer(p) {
  return { id: String(p?.id ?? ""), name: cleanName(p?.name), color: cleanColor(p?.color), joinedAt: Number(p?.joinedAt) || 0 };
}

// localStorage.neon_vpvp_local = "1" forces same-device mode (used by automated tests).
const FORCE_LOCAL = (() => { try { return localStorage.getItem("neon_vpvp_local") === "1"; } catch { return false; } })();
const CONFIGURED = !FORCE_LOCAL && !!SUPABASE_URL && !SUPABASE_URL.includes("YOUR_PROJECT");

// ── Transports ───────────────────────────────────────────────────────────────
class LocalTransport {
  constructor(code) {
    this.bc = new BroadcastChannel("ncr-room-" + code);
    this.handlers = {};
    this.roster = new Map();           // clientId → { meta, joinedAt, lastSeen }
    this.rosterCb = null;
    this.bc.onmessage = ({ data }) => this._recv(data);
    this._hb = setInterval(() => {
      if (this.meta) this._emit("hello", { meta: this.meta, joinedAt: this.joinedAt });
      const now = Date.now();
      let changed = false;
      for (const [id, m] of this.roster) if (now - m.lastSeen > 7000) { this.roster.delete(id); changed = true; }
      if (changed) this._notifyRoster();
    }, 2000);
  }
  _emit(type, payload) {
    const msg = { type, payload, from: clientId };
    this.bc.postMessage(msg);
    queueMicrotask(() => this._recv(msg));         // self-delivery, like Supabase self:true
  }
  _recv(msg) {
    if (msg.type === "hello") {
      const known = this.roster.get(msg.from);
      const changed = !known || JSON.stringify(known.meta) !== JSON.stringify(msg.payload.meta);
      this.roster.set(msg.from, { meta: msg.payload.meta, joinedAt: msg.payload.joinedAt, lastSeen: Date.now() });
      if (changed) this._notifyRoster();                       // new peer OR colour/name change
      if (!known && this.meta) this._emit("hello", { meta: this.meta, joinedAt: this.joinedAt });
      return;
    }
    if (msg.type === "bye") { if (this.roster.delete(msg.from)) this._notifyRoster(); return; }
    this.handlers[msg.type]?.(msg.payload, msg.from);
  }
  _notifyRoster() {
    const list = [...this.roster.entries()]
      .map(([id, m]) => ({ id, ...m.meta, joinedAt: m.joinedAt }))
      .sort((a, b) => a.joinedAt - b.joinedAt);
    this.rosterCb?.(list);
  }
  async join(meta) {
    this.meta = meta; this.joinedAt = Date.now();
    this._emit("hello", { meta, joinedAt: this.joinedAt });
  }
  async setMeta(meta) {                       // colour pick — keeps joinedAt (join order)
    this.meta = meta;
    this._emit("hello", { meta, joinedAt: this.joinedAt });
  }
  send(type, payload) { this._emit(type, payload); }
  on(type, cb) { this.handlers[type] = cb; }
  onRoster(cb) { this.rosterCb = cb; }
  async leave() { this._emit("bye", {}); clearInterval(this._hb); this.bc.close(); }
}

class SupabaseTransport {
  constructor(code) { this.code = code; this.handlers = {}; this.rosterCb = null; }
  async _client() {
    if (!window.__ncrSupabase) {
      if (!window.supabase) {                     // lazy-load the local UMD bundle (208 KB)
        await new Promise((res, rej) => {
          const sc = document.createElement("script");
          sc.src = "js/lib/supabase.min.js";
          sc.onload = res;
          sc.onerror = () => rej(new Error("couldn't load network library"));
          document.head.appendChild(sc);
        });
      }
      window.__ncrSupabase = window.supabase.createClient(SUPABASE_URL, SUPABASE_ANON_KEY);
    }
    return window.__ncrSupabase;
  }
  async join(meta) {
    const sb = await this._client();
    this.channel = sb.channel("ncr-room-" + this.code, {
      config: { broadcast: { self: true }, presence: { key: clientId } },
    });
    this.channel.on("presence", { event: "sync" }, () => {
      const state = this.channel.presenceState();
      const list = Object.entries(state)
        .map(([id, metas]) => ({ id, ...metas[0] }))
        .sort((a, b) => a.joinedAt - b.joinedAt);
      this.rosterCb?.(list);
    });
    this.channel.on("broadcast", { event: "*" }, ({ event, payload }) => {
      this.handlers[event]?.(payload.data, payload.from);
    });
    await new Promise((res, rej) => {
      const to = setTimeout(() => rej(new Error("connection timed out")), 10000);
      this.channel.subscribe(async status => {
        if (status === "SUBSCRIBED") {
          clearTimeout(to);
          this.joinedAt = Date.now();
          await this.channel.track({ ...meta, joinedAt: this.joinedAt });
          res();
        } else if (status === "CHANNEL_ERROR" || status === "TIMED_OUT") {
          clearTimeout(to); rej(new Error(status));
        }
      });
    });
  }
  async setMeta(meta) {                       // re-track presence with the new colour
    await this.channel?.track({ ...meta, joinedAt: this.joinedAt });
  }
  send(type, payload) {
    this.channel?.send({ type: "broadcast", event: type, payload: { data: payload, from: clientId } });
  }
  on(type, cb) { this.handlers[type] = cb; }
  onRoster(cb) { this.rosterCb = cb; }
  async leave() { try { await this.channel?.untrack(); await this.channel?.unsubscribe(); } catch {} this.channel = null; }
}

// ── Room state ───────────────────────────────────────────────────────────────
let hooks = null;          // injected by game.js
let transport = null;
let roomCode = null;
let isHost = false;
let roster = [];           // [{id, name, joinedAt}]
let inMatch = false;
let mySlot = -1;
let sendSeq = 0, recvSeq = 0;
let myName = "";
let myColor = null;        // null until claimed; lobby assigns the first free one
let gridChoice = "6x6";
let matchIds = [];         // client ids locked in at match start
let matchRows = 0, matchCols = 0;
let curTurn = 0;           // whose turn the game says it is
let botSlots = new Set();  // slots whose player dropped — driven by the controller
let botThinking = false;

// Closing the tab / navigating away tells the room immediately.
window.addEventListener("pagehide", () => onlineLeave());

export function onlineActive() { return inMatch; }
export function onlineMySlot() { return mySlot; }

export function onlineSendMove(x, y) {
  transport?.send("move", { seq: ++sendSeq, slot: mySlot, x, y });
}

export function onlineLeave() {
  if (!transport) return;
  const t = transport;
  transport = null;
  if (inMatch) t.send("left", { name: myName });
  t.leave();
  inMatch = false; mySlot = -1; roomCode = null; isHost = false; roster = [];
  curTurn = 0; botSlots = new Set(); botThinking = false;
  sendSeq = 0; recvSeq = 0;
  hide(ui.modal);
}

// ── UI ───────────────────────────────────────────────────────────────────────
const ui = {};
const show = el => { if (el) el.style.display = ""; };
const hide = el => { if (el) el.style.display = "none"; };

export function initOnline(gameHooks) {
  hooks = gameHooks;
  ui.modal = document.getElementById("vpvpModal");
  ui.entry = document.getElementById("vpvpEntry");
  ui.lobby = document.getElementById("vpvpLobby");
  ui.name = document.getElementById("vpvpName");
  ui.code = document.getElementById("vpvpCode");
  ui.status = document.getElementById("vpvpStatus");
  ui.roomCode = document.getElementById("vpvpRoomCode");
  ui.players = document.getElementById("vpvpPlayers");
  ui.colors = document.getElementById("vpvpColors");
  ui.hostRow = document.getElementById("vpvpHostRow");
  ui.startBtn = document.getElementById("vpvpStartBtn");
  ui.waitNote = document.getElementById("vpvpWaitNote");
  ui.modeNote = document.getElementById("vpvpModeNote");

  ui.name.value = localStorage.getItem("neon_vpvp_name") || "";

  document.getElementById("vpvpBtn")?.addEventListener("click", () => {
    show(ui.modal); ui.modal.style.display = "flex";
    show(ui.entry); hide(ui.lobby); setStatus("");
    ui.modeNote.textContent = CONFIGURED
      ? "🌐 Online — share the code with friends anywhere"
      : "⚠️ LOCAL TEST MODE — no server configured yet, rooms only work between tabs on THIS device";
  });
  document.getElementById("vpvpCloseBtn")?.addEventListener("click", () => { onlineLeave(); hide(ui.modal); });
  document.getElementById("vpvpCreateBtn")?.addEventListener("click", () => enterRoom(null));
  document.getElementById("vpvpJoinBtn")?.addEventListener("click", () => {
    const code = ui.code.value.replace(/\D/g, "");
    if (code.length !== 6) { setStatus("Enter the 6-digit room code"); return; }
    enterRoom(code);
  });
  ui.startBtn?.addEventListener("click", hostStart);
  document.querySelectorAll("#vpvpHostRow .chip[data-vgrid]").forEach(ch =>
    ch.addEventListener("click", () => {
      gridChoice = ch.dataset.vgrid;
      document.querySelectorAll("#vpvpHostRow .chip[data-vgrid]").forEach(c => c.classList.toggle("selected", c === ch));
    }));
}

function setStatus(msg, color) {
  if (ui.status) { ui.status.textContent = msg; ui.status.style.color = color || "#8892a6"; }
}

async function enterRoom(code) {
  myName = cleanName(ui.name.value);
  localStorage.setItem("neon_vpvp_name", myName);
  isHost = !code;
  roomCode = code || String(Math.floor(100000 + Math.random() * 900000));
  setStatus(isHost ? "Creating room…" : "Joining room…");
  transport = CONFIGURED ? new SupabaseTransport(roomCode) : new LocalTransport(roomCode);
  wireTransport();
  try {
    await transport.join({ name: myName });
  } catch (e) {
    setStatus("Couldn't connect: " + e.message, "#ff4757");
    transport = null;
    return;
  }
  track("vpvp_room", { host: isHost, transport: CONFIGURED ? "supabase" : "local" });
  myColor = null;                              // claimed in renderLobby once we see the roster
  hide(ui.entry); show(ui.lobby);
  ui.roomCode.textContent = roomCode.slice(0, 3) + "-" + roomCode.slice(3);
  ui.hostRow.style.display = isHost ? "" : "none";
  ui.waitNote.style.display = isHost ? "none" : "";
  setStatus("");
  renderLobby();
}

function wireTransport() {
  transport.onRoster(list => {
    roster = list.slice(0, MAX_PLAYERS).map(cleanPeer);
    if (!inMatch) { renderLobby(); return; }
    syncBotSlots();          // mid-match disconnect → AI takes that seat
  });
  transport.on("start", (payload, from) => {
    // Everyone (host included, via self-delivery) starts from the same payload.
    // Only the host (first in join order) may send it, and the payload must be
    // shaped like one the host would build.
    if (inMatch || !from || from !== roster[0]?.id) return;
    if (!payload || !Array.isArray(payload.order) || payload.order[0] !== from) return;
    if (!gridOk(payload.rows) || !gridOk(payload.cols)) return;
    const order = payload.order.slice(0, MAX_PLAYERS).map(String);
    const slot = order.indexOf(clientId);
    if (slot === -1) { setStatus("Room is full — match started without you", "#ff4757"); return; }
    const players = (Array.isArray(payload.players) ? payload.players : []).slice(0, order.length).map((p, i) => ({
      name: cleanName(p?.name), color: cleanColor(p?.color) || SLOT_COLORS[i % SLOT_COLORS.length],
    }));
    if (players.length !== order.length) return;
    mySlot = slot;
    inMatch = true;
    matchIds = order;
    matchRows = payload.rows; matchCols = payload.cols;
    curTurn = 0; botSlots = new Set(); botThinking = false;
    sendSeq = 0; recvSeq = 0;
    hide(ui.modal);
    hooks.startMatch({ players, rows: matchRows, cols: matchCols, mySlot });
  });
  transport.on("move", (m, from) => {
    if (!inMatch) return;
    if (!m || ![m.seq, m.slot, m.x, m.y].every(Number.isInteger)) return;
    if (m.x < 0 || m.x >= matchCols || m.y < 0 || m.y >= matchRows) return;
    if (!moveAllowedFrom(from, m.slot)) return;      // a seat only its owner (or its bot driver) can move
    if (m.seq !== recvSeq + 1) {                     // missed a message → phase-1 bail-out
      endWithNote("⚠️ Connection hiccup — the boards went out of sync. Please make a new room.");
      return;
    }
    recvSeq = m.seq;
    if (m.slot !== mySlot) sendSeq = m.seq;          // keep everyone's next seq aligned
    hooks.applyRemoteMove(m.x, m.y, m.slot);
  });
  transport.on("left", () => { if (inMatch) syncBotSlots(); });
}

// ── AI TAKEOVER ──────────────────────────────────────────────────────────────
// A dropped player's seat keeps playing so the match doesn't die. Exactly ONE
// client computes those moves (the connected player with the lowest slot) and
// broadcasts them as normal moves, so every board stays identical.
function slotConnected(slot) {
  const id = matchIds[slot];
  return !!id && roster.some(p => p.id === id);
}
const gridOk = n => Number.isInteger(n) && n >= 3 && n <= 16;

// Who may move a seat: its owner, or — once the owner has dropped — the single
// connected client that drives bots. Sender ids are self-reported on an anonymous
// channel, so this stops a peer moving for a seat it never claimed; it does not
// stop a peer that impersonates another's client id (that needs server-side
// identity, see RELEASE-CHECKLIST.md).
function moveAllowedFrom(from, slot) {
  if (!from || slot < 0 || slot >= matchIds.length) return false;
  if (from === matchIds[slot]) return true;
  return !slotConnected(slot) && from === matchIds[controllerSlot()];
}
function controllerSlot() {
  for (let i = 0; i < matchIds.length; i++) if (slotConnected(i)) return i;
  return -1;
}

function syncBotSlots() {
  if (!inMatch) return;
  let announced = null;
  for (let i = 0; i < matchIds.length; i++) {
    if (!slotConnected(i) && !botSlots.has(i)) {
      botSlots.add(i);
      announced = hooks.playerName?.(i) || "A player";
      track("vpvp_takeover", { slot: i });
    }
  }
  if (announced) hooks.notify?.(`🤖 ${announced} dropped — AI is playing their orbs`);
  if (botSlots.size >= matchIds.length) { endWithNote("Everyone else left — match ended."); return; }
  driveBotIfNeeded();
}

export function onlineTurnChanged(cur) {
  if (!inMatch) return;
  curTurn = cur;
  driveBotIfNeeded();
}

function driveBotIfNeeded() {
  if (!inMatch || botThinking) return;
  if (!botSlots.has(curTurn)) return;              // a real player's turn
  if (controllerSlot() !== mySlot) return;         // someone else drives this move
  botThinking = true;
  const think = 500 + Math.random() * 400;         // human-ish pause
  setTimeout(async () => {
    botThinking = false;
    if (!inMatch || !botSlots.has(curTurn)) return;
    if (controllerSlot() !== mySlot) return;
    try {
      const mv = await hooks.computeAIMove(curTurn);
      if (mv && inMatch) transport?.send("move", { seq: ++sendSeq, slot: curTurn, x: mv.x, y: mv.y });
    } catch (e) { console.warn("bot move failed", e); }
  }, think);
}

function endWithNote(msg) {
  inMatch = false;
  hooks.endMatch(msg);
  onlineLeave();
}

// Colour taken by someone who joined before me? Then it isn't mine to claim.
function takenColors(exceptMe = true) {
  return roster.filter(p => !(exceptMe && p.id === clientId)).map(p => p.color).filter(Boolean);
}

function claimColor(c) {
  myColor = c;
  transport?.setMeta({ name: myName, color: myColor });
  renderLobby();
}

function renderLobby() {
  if (!ui.players) return;

  // First render (or my colour got taken by an earlier joiner) → take the first free one.
  const others = takenColors();
  if (!myColor || others.includes(myColor)) {
    const myIdx = Math.max(0, roster.findIndex(p => p.id === clientId));
    const mine = SLOT_COLORS[myIdx];                       // unique per join position
    const free = (!others.includes(mine) ? mine : SLOT_COLORS.find(c => !others.includes(c))) || SLOT_COLORS[0];
    if (free !== myColor) { myColor = free; transport?.setMeta({ name: myName, color: myColor }); }
  }

  ui.players.innerHTML = "";
  roster.forEach((p, i) => {
    const row = document.createElement("div");
    row.className = "vpvp-player";
    const dot = document.createElement("span");
    dot.className = "vpvp-dot";
    dot.style.background = p.color || SLOT_COLORS[i];
    const label = document.createElement("span");
    label.textContent = `${p.name}${p.id === clientId ? " (you)" : ""}${i === 0 ? " · host" : ""}`;
    row.append(dot, " ", label);
    ui.players.appendChild(row);
  });

  // Colour picker — everyone picks their own; taken ones are locked out.
  if (ui.colors) {
    ui.colors.innerHTML = "";
    SLOT_COLORS.forEach(c => {
      const taken = others.includes(c);
      const sw = document.createElement("button");
      sw.className = "vpvp-swatch" + (c === myColor ? " mine" : "") + (taken ? " taken" : "");
      sw.style.background = c;
      sw.disabled = taken;
      sw.title = taken ? "Taken" : "Play as this colour";
      if (!taken) sw.addEventListener("click", () => claimColor(c));
      ui.colors.appendChild(sw);
    });
  }

  if (ui.startBtn) ui.startBtn.disabled = roster.length < 2;
  if (isHost) setStatus(roster.length < 2 ? "Waiting for friends to join…" : `${roster.length} players ready`);
}

function hostStart() {
  if (roster.length < 2) return;
  const [c, r] = gridChoice.split("x").map(Number);
  const used = [];
  const players = roster.map((p, i) => {
    // Everyone's own pick wins; a clash (rare race) falls back to the first free colour.
    let col = p.color;
    if (!col || used.includes(col)) col = SLOT_COLORS.find(sc => !used.includes(sc)) || SLOT_COLORS[i];
    used.push(col);
    return { name: p.name, color: col };
  });
  transport.send("start", { order: roster.map(p => p.id), players, cols: c, rows: r });
}
