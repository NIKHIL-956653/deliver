// js/seasons.js — seasonal packs: five shaped boards against the AI, swapped every
// three months. Both sides start empty, so every board is fair. Progress is kept
// per season (and year); clearing all five pays a bonus and a trophy.
//
// Board art: '#' playable, '.' hole, 'X' obstacle (same cells as the board editor).

const A = (...rows) => rows;
const PACKS = {
  winter: { name: "Winter Pack", icon: "❄️", months: [11, 0, 1], boards: [
    ["Frost Diamond", A("..###..", ".#####.", "#######", "###X###", "#######", ".#####.", "..###..")],
    ["Pine",          A("...#...", "..###..", ".#####.", "..###..", ".#####.", "#######", "..###..", "..###..")],
    ["Ice Rink",      A("######", "#X##X#", "######", "######", "######", "######", "#X##X#", "######")],
    ["Twin Peaks",    A(".#...#.", "###.###", "#######", "#######", "##X#X##", "#######", "#######")],
    ["Blizzard",      A("########", "########", "##X..X##", "##....##", "##....##", "##X..X##", "########", "########")],
  ]},
  spring: { name: "Spring Pack", icon: "🌸", months: [2, 3, 4], boards: [
    ["Petal",       A("..###..", "..###..", "#######", "###X###", "#######", "..###..", "..###..")],
    ["Tulip",       A("#.#.#.#", "#######", "#######", ".#####.", "..###..", "...#...", "..###..", ".#####.")],
    ["Garden Rows", A("######", "#X#X##", "######", "##X#X#", "######", "#X#X##", "######", "######")],
    ["Butterfly",   A("##...##", "###.###", "#######", ".#####.", "#######", "###.###", "##...##")],
    ["Bloom",       A(".##..##.", "########", "########", ".##XX##.", ".##XX##.", "########", "########", ".##..##.")],
  ]},
  summer: { name: "Summer Pack", icon: "☀️", months: [5, 6, 7], boards: [
    ["Sun",      A(".#####.", "#######", "##.#.##", "#######", "##.#.##", "#######", ".#####.")],
    ["Wave",     A("###...", "######", "...###", "######", "###...", "######", "...###", "######")],
    ["Island",   A("..####..", ".######.", "########", "###XX###", "########", "########", ".######.", "..####..")],
    ["Pier",     A("#######", "#######", "...#...", "...#...", "#######", "#######", "...#...", "#######")],
    ["Heatwave", A("########", "#X####X#", "########", "###XX###", "###XX###", "########", "#X####X#", "########")],
  ]},
  autumn: { name: "Autumn Pack", icon: "🍂", months: [8, 9, 10], boards: [
    ["Leaf",       A("...###.", "..#####", ".######", "#######", "######.", "#####..", ".###...")],
    ["Harvest",    A("######", "######", "##..##", "##..##", "######", "######", "#X##X#", "######")],
    ["Acorn",      A("..###..", ".#####.", "#######", "#######", ".#####.", ".#####.", "..###..", "...#...")],
    ["Crossroads", A("###.###", "###.###", "#######", ".#####.", "#######", "###.###", "###.###")],
    ["Maze",       A("########", "#XXXX.##", "########", "##.XXXX#", "########", "#XXXX.##", "########", "########")],
  ]},
};
export const SEASON_AI = ["easy", "easy", "greedy", "greedy", "hard"];
export const SEASON_AI_LABEL = { easy: "Easy", greedy: "Normal", hard: "Hard" };
export const BOARD_COINS = 20, PACK_BONUS = 100;

const KEY = "neon_seasons";
const load = () => { try { return JSON.parse(localStorage.getItem(KEY)) || {}; } catch { return {}; } };

export function currentSeason(d = new Date()) {
  const m = d.getMonth();
  const key = Object.keys(PACKS).find(k => PACKS[k].months.includes(m));
  const p = PACKS[key];
  // Winter runs Dec–Feb: January and February belong to the winter that began last year.
  const year = key === "winter" && m < 2 ? d.getFullYear() - 1 : d.getFullYear();
  const lastMonth = p.months[2];
  const end = new Date(lastMonth < p.months[0] ? year + 1 : year, lastMonth + 1, 0);   // last day of the season
  const id = `${key}-${year}`;
  const done = load()[id] || [];
  return {
    id, key, name: p.name, icon: p.icon, end,
    daysLeft: Math.max(1, Math.ceil((end - d) / 86400000) + 1),
    boards: p.boards.map(([name, art], i) => ({
      i, name, ai: SEASON_AI[i], done: done.includes(i),
      layout: { id: `season_${id}_${i}`, name, cols: art[0].length, rows: art.length,
                cells: art.join("").replace(/#/g, "1").replace(/\./g, "0").replace(/X/g, "2") },
    })),
    cleared: done.length,
  };
}

/** Mark a board won. Returns { first, packDone } (first = first time this board was cleared). */
export function completeSeasonBoard(id, i) {
  const all = load();
  const done = all[id] || [];
  if (done.includes(i)) return { first: false, packDone: false };
  done.push(i);
  all[id] = done;
  localStorage.setItem(KEY, JSON.stringify(all));
  return { first: true, packDone: done.length >= 5 };
}
export const _packs = PACKS;   // tests
