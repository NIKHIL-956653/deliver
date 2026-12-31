// js/player.js — one card per player in the Match setup sheet: colour, name, Human / Easy AI / Hard AI.
const el = (t, c, attrs = {}) => {
    const n = document.createElement(t);
    if (c) n.className = c;
    for (const [k, v] of Object.entries(attrs)) n.setAttribute(k, v);
    return n;
};

// Eight seats. The first six are unchanged so existing saved players keep their
// colour; cyan and pink extend it.
export const defaultColors = ["#ff4757", "#1e90ff", "#2ed573", "#ecc668", "#FFA500", "#800080", "#00e5ff", "#ff5ec4"];
const SEAT_TYPES = [["human", "👤 Human"], ["easy", "🤖 Easy"], ["hard", "💀 Hard"]];

export function buildPlayerSettings(count, players, playerTypes, resetFunc, updateFunc) {
  const container = document.getElementById("playerSettingsContainer");
  container.replaceChildren();

  if (players.length !== count) {
      players.length = count;
      playerTypes.length = count;
      for (let i = 0; i < count; i++) {
          if (!players[i]) players[i] = { name: `Player ${i + 1}`, color: defaultColors[i] || "#ffffff" };
          if (!playerTypes[i]) playerTypes[i] = { type: "human", difficulty: null };
      }
      resetFunc();
  }

  for (let i = 0; i < count; i++) {
    const seat = el("div", "seat");
    seat.style.setProperty("--seat", players[i].color);

    const color = el("input", "seat-color", { type: "color", "aria-label": `Player ${i + 1} colour` });
    color.value = players[i].color;
    color.addEventListener("input", () => { players[i].color = color.value; seat.style.setProperty("--seat", color.value); updateFunc(); });

    const name = el("input", "seat-name", { type: "text", maxlength: "14", placeholder: `Player ${i + 1}`, "aria-label": `Player ${i + 1} name` });
    name.value = players[i].name;
    name.addEventListener("input", () => { players[i].name = name.value.trim() || `Player ${i + 1}`; updateFunc(); });

    const types = el("div", "seat-types");
    const now = () => playerTypes[i].type === "human" ? "human" : playerTypes[i].difficulty;
    const buttons = SEAT_TYPES.map(([val, label]) => {
      const b = el("button", "chip", { type: "button" });
      b.textContent = label;
      b.addEventListener("click", () => {
        playerTypes[i] = val === "human" ? { type: "human", difficulty: null } : { type: "ai", difficulty: val };
        paint(); updateFunc();
      });
      return b;
    });
    const paint = () => buttons.forEach((b, k) => b.classList.toggle("active", SEAT_TYPES[k][0] === now()));
    paint();
    types.append(...buttons);
    seat.append(color, name, types);
    container.appendChild(seat);
  }
}
