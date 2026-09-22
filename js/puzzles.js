// js/puzzles.js — PUZZLE MODE boards
//
// The enemy never moves: their orbs are static charges. You get `moves`
// placements (empty or own cells) to leave them with ZERO orbs — chains stop at
// walls, orbs thrown into walls are absorbed, and any enemy cell your cascade
// touches converts to you. Their near-critical stacks explode like yours do.
//
// EVERY puzzle here is machine-verified against the real engine rules:
// solvable in exactly `moves`, NOT solvable in fewer, with at most a handful
// of distinct solutions. Do not hand-edit a board without re-verifying —
// the mining/solver harness lives outside the repo (puzzle-mine.mjs).

export const PUZZLES = [

    // ── PUZZLE 1 — 1 move ──
    {
        id: 1,
        name: "First Spark",
        moves: 1,
        rows: 4, cols: 4,
        blockedCells: [],
        presetOrbs: [
            { x: 0, y: 0, player: 0, count: 1 },
            { x: 1, y: 0, player: 1, count: 2 },
            { x: 1, y: 1, player: 1, count: 3 },
            { x: 0, y: 1, player: 1, count: 2 }
        ],
        hint: "Your corner only needs one more orb.",
    },

    // ── PUZZLE 2 — 1 move ──
    {
        id: 2,
        name: "Domino Pair",
        moves: 1,
        rows: 4, cols: 5,
        blockedCells: [],
        presetOrbs: [
            { x: 0, y: 0, player: 0, count: 1 },
            { x: 1, y: 0, player: 1, count: 2 },
            { x: 2, y: 0, player: 1, count: 2 },
            { x: 3, y: 0, player: 1, count: 2 },
            { x: 4, y: 0, player: 1, count: 1 }
        ],
        hint: "The top row is a lit fuse — light the near end.",
    },

    // ── PUZZLE 3 — 1 move ──
    {
        id: 3,
        name: "Corner Tax",
        moves: 1,
        rows: 4, cols: 6,
        blockedCells: [],
        presetOrbs: [
            { x: 5, y: 0, player: 0, count: 1 },
            { x: 4, y: 0, player: 1, count: 2 },
            { x: 4, y: 1, player: 1, count: 3 },
            { x: 5, y: 1, player: 1, count: 2 },
            { x: 3, y: 0, player: 1, count: 2 },
            { x: 3, y: 1, player: 1, count: 3 },
            { x: 2, y: 0, player: 1, count: 2 },
            { x: 2, y: 1, player: 1, count: 3 },
            { x: 1, y: 0, player: 1, count: 2 },
            { x: 1, y: 1, player: 1, count: 3 },
            { x: 0, y: 0, player: 1, count: 1 },
            { x: 0, y: 1, player: 1, count: 2 }
        ],
        hint: "Corners are cheap. Theirs is loaded — yours is loaded better.",
    },

    // ── PUZZLE 4 — 1 move ──
    {
        id: 4,
        name: "Absorbed",
        moves: 1,
        rows: 4, cols: 5,
        blockedCells: [[2,1]],
        presetOrbs: [
            { x: 2, y: 0, player: 0, count: 2 },
            { x: 1, y: 0, player: 1, count: 2 },
            { x: 3, y: 0, player: 1, count: 2 },
            { x: 1, y: 1, player: 1, count: 2 },
            { x: 3, y: 1, player: 1, count: 2 }
        ],
        hint: "The wall under you eats one orb — the sides still get theirs.",
    },

    // ── PUZZLE 5 — 1 move ──
    {
        id: 5,
        name: "Their Own Bomb",
        moves: 1,
        rows: 5, cols: 5,
        blockedCells: [],
        presetOrbs: [
            { x: 1, y: 0, player: 0, count: 2 },
            { x: 0, y: 0, player: 1, count: 1 },
            { x: 2, y: 0, player: 1, count: 2 },
            { x: 2, y: 1, player: 1, count: 3 },
            { x: 3, y: 0, player: 1, count: 2 },
            { x: 3, y: 1, player: 1, count: 3 },
            { x: 4, y: 0, player: 1, count: 1 }
        ],
        hint: "Their stacks are one orb from bursting. Yours is the match.",
    },

    // ── PUZZLE 6 — 1 move ──
    {
        id: 6,
        name: "Around the Corner",
        moves: 1,
        rows: 5, cols: 5,
        blockedCells: [[1,1],[2,1],[3,1]],
        presetOrbs: [
            { x: 0, y: 0, player: 0, count: 1 },
            { x: 0, y: 1, player: 1, count: 2 },
            { x: 0, y: 2, player: 1, count: 2 },
            { x: 1, y: 2, player: 1, count: 3 },
            { x: 2, y: 2, player: 1, count: 3 },
            { x: 3, y: 2, player: 1, count: 3 },
            { x: 4, y: 2, player: 1, count: 2 },
            { x: 4, y: 3, player: 1, count: 2 },
            { x: 4, y: 4, player: 1, count: 1 }
        ],
        hint: "One spark at the top — the fuse runs all the way around the wall.",
    },

    // ── PUZZLE 7 — 1 move ──
    {
        id: 7,
        name: "Damp Powder",
        moves: 1,
        rows: 5, cols: 5,
        blockedCells: [],
        presetOrbs: [
            { x: 4, y: 0, player: 0, count: 1 },
            { x: 3, y: 0, player: 1, count: 2 },
            { x: 3, y: 1, player: 1, count: 3 },
            { x: 4, y: 1, player: 1, count: 2 },
            { x: 2, y: 0, player: 1, count: 2 },
            { x: 2, y: 1, player: 1, count: 3 },
            { x: 1, y: 1, player: 1, count: 3 },
            { x: 1, y: 0, player: 1, count: 2 },
            { x: 0, y: 0, player: 1, count: 1 },
            { x: 0, y: 1, player: 1, count: 2 }
        ],
        hint: "Everything they own touches everything else they own. One push.",
    },

    // ── PUZZLE 8 — 1 move ──
    {
        id: 8,
        name: "Overkill",
        moves: 1,
        rows: 5, cols: 6,
        blockedCells: [],
        presetOrbs: [
            { x: 2, y: 2, player: 0, count: 3 },
            { x: 3, y: 2, player: 0, count: 3 },
            { x: 2, y: 1, player: 1, count: 3 },
            { x: 3, y: 1, player: 1, count: 3 },
            { x: 2, y: 3, player: 1, count: 3 },
            { x: 3, y: 3, player: 1, count: 3 },
            { x: 1, y: 2, player: 1, count: 3 },
            { x: 4, y: 2, player: 1, count: 3 },
            { x: 1, y: 1, player: 1, count: 3 },
            { x: 4, y: 1, player: 1, count: 3 },
            { x: 1, y: 3, player: 1, count: 3 },
            { x: 4, y: 3, player: 1, count: 3 },
            { x: 2, y: 0, player: 1, count: 2 },
            { x: 3, y: 0, player: 1, count: 2 },
            { x: 2, y: 4, player: 1, count: 2 },
            { x: 3, y: 4, player: 1, count: 2 }
        ],
        hint: "Everything is one orb from the end of the world. Enjoy.",
    },

    // ── PUZZLE 9 — 2 moves ──
    {
        id: 9,
        name: "Twin Camps",
        moves: 2,
        rows: 4, cols: 6,
        blockedCells: [],
        presetOrbs: [
            { x: 0, y: 0, player: 0, count: 1 },
            { x: 5, y: 3, player: 0, count: 1 },
            { x: 1, y: 0, player: 1, count: 2 },
            { x: 0, y: 1, player: 1, count: 2 },
            { x: 1, y: 1, player: 1, count: 3 },
            { x: 4, y: 3, player: 1, count: 2 },
            { x: 5, y: 2, player: 1, count: 2 },
            { x: 4, y: 2, player: 1, count: 3 }
        ],
        hint: "Two camps, two corners of yours. Neither blast reaches the other.",
    },

    // ── PUZZLE 10 — 2 moves ──
    {
        id: 10,
        name: "Far Shore",
        moves: 2,
        rows: 5, cols: 7,
        blockedCells: [[3,0],[3,1],[3,3],[3,4]],
        presetOrbs: [
            { x: 0, y: 0, player: 0, count: 1 },
            { x: 6, y: 4, player: 0, count: 1 },
            { x: 1, y: 0, player: 1, count: 2 },
            { x: 0, y: 1, player: 1, count: 2 },
            { x: 1, y: 1, player: 1, count: 3 },
            { x: 5, y: 4, player: 1, count: 2 },
            { x: 6, y: 3, player: 1, count: 2 },
            { x: 5, y: 3, player: 1, count: 3 }
        ],
        hint: "The channel at (3,2) is open — but nothing you blast there survives the crossing.",
    },

    // ── PUZZLE 11 — 2 moves ──
    {
        id: 11,
        name: "Powder Keg Row",
        moves: 2,
        rows: 5, cols: 7,
        blockedCells: [[3,2],[3,3],[3,4]],
        presetOrbs: [
            { x: 0, y: 4, player: 0, count: 1 },
            { x: 6, y: 4, player: 0, count: 1 },
            { x: 0, y: 3, player: 1, count: 2 },
            { x: 1, y: 4, player: 1, count: 2 },
            { x: 1, y: 3, player: 1, count: 3 },
            { x: 0, y: 2, player: 1, count: 2 },
            { x: 6, y: 3, player: 1, count: 2 },
            { x: 5, y: 4, player: 1, count: 2 },
            { x: 5, y: 3, player: 1, count: 3 },
            { x: 6, y: 2, player: 1, count: 2 }
        ],
        hint: "Two kegs, one wall between them. Light both ends.",
    },

    // ── PUZZLE 12 — 2 moves ──
    {
        id: 12,
        name: "Echo Chamber",
        moves: 2,
        rows: 5, cols: 6,
        blockedCells: [[2,1],[3,1],[2,3],[3,3]],
        presetOrbs: [
            { x: 0, y: 2, player: 0, count: 2 },
            { x: 5, y: 2, player: 0, count: 2 },
            { x: 1, y: 2, player: 1, count: 3 },
            { x: 1, y: 1, player: 1, count: 2 },
            { x: 1, y: 3, player: 1, count: 2 },
            { x: 0, y: 1, player: 1, count: 2 },
            { x: 0, y: 3, player: 1, count: 2 },
            { x: 4, y: 2, player: 1, count: 3 },
            { x: 4, y: 1, player: 1, count: 2 },
            { x: 4, y: 3, player: 1, count: 2 },
            { x: 5, y: 1, player: 1, count: 2 },
            { x: 5, y: 3, player: 1, count: 2 }
        ],
        hint: "Two alcoves, mirrored. Your two stones already sit at their doors.",
    },

    // ── PUZZLE 13 — 2 moves ──
    {
        id: 13,
        name: "Split Decision",
        moves: 2,
        rows: 6, cols: 6,
        blockedCells: [[0,2],[1,2],[2,2],[3,2],[4,2]],
        presetOrbs: [
            { x: 0, y: 0, player: 0, count: 1 },
            { x: 0, y: 5, player: 0, count: 1 },
            { x: 1, y: 0, player: 1, count: 2 },
            { x: 0, y: 1, player: 1, count: 2 },
            { x: 1, y: 1, player: 1, count: 3 },
            { x: 2, y: 1, player: 1, count: 3 },
            { x: 2, y: 0, player: 1, count: 2 },
            { x: 1, y: 5, player: 1, count: 2 },
            { x: 0, y: 4, player: 1, count: 2 },
            { x: 1, y: 4, player: 1, count: 3 },
            { x: 2, y: 5, player: 1, count: 2 }
        ],
        hint: "The wall's one door is on the right — but you never need it.",
    },

    // ── PUZZLE 14 — 2 moves ──
    {
        id: 14,
        name: "Double Tap",
        moves: 2,
        rows: 4, cols: 7,
        blockedCells: [[3,0],[3,1],[3,2],[3,3]],
        presetOrbs: [
            { x: 1, y: 3, player: 0, count: 2 },
            { x: 5, y: 3, player: 0, count: 2 },
            { x: 0, y: 3, player: 1, count: 1 },
            { x: 0, y: 2, player: 1, count: 2 },
            { x: 1, y: 2, player: 1, count: 3 },
            { x: 2, y: 3, player: 1, count: 2 },
            { x: 6, y: 3, player: 1, count: 1 },
            { x: 6, y: 2, player: 1, count: 2 },
            { x: 5, y: 2, player: 1, count: 3 },
            { x: 4, y: 3, player: 1, count: 2 }
        ],
        hint: "Mirrored keeps. The wall means no blast does double duty.",
    },

    // ── PUZZLE 15 — 2 moves ──
    {
        id: 15,
        name: "Night Shift",
        moves: 2,
        rows: 5, cols: 6,
        blockedCells: [[3,1]],
        presetOrbs: [
            { x: 0, y: 4, player: 0, count: 1 },
            { x: 4, y: 1, player: 0, count: 3 },
            { x: 0, y: 3, player: 1, count: 2 },
            { x: 1, y: 4, player: 1, count: 2 },
            { x: 1, y: 3, player: 1, count: 3 },
            { x: 0, y: 2, player: 1, count: 2 },
            { x: 2, y: 4, player: 1, count: 2 },
            { x: 5, y: 0, player: 1, count: 1 },
            { x: 4, y: 0, player: 1, count: 2 },
            { x: 5, y: 1, player: 1, count: 2 }
        ],
        hint: "The big sweep at your door — and one small camp working the night shift upstairs.",
    },

    // ── PUZZLE 16 — 2 moves ──
    {
        id: 16,
        name: "Long Fuse, Short Fuse",
        moves: 2,
        rows: 6, cols: 5,
        blockedCells: [[1,2],[2,2],[3,2],[4,2]],
        presetOrbs: [
            { x: 0, y: 5, player: 0, count: 1 },
            { x: 0, y: 3, player: 1, count: 1 },
            { x: 0, y: 4, player: 1, count: 2 },
            { x: 1, y: 4, player: 1, count: 3 },
            { x: 1, y: 5, player: 1, count: 2 },
            { x: 0, y: 1, player: 1, count: 2 },
            { x: 0, y: 2, player: 1, count: 2 },
            { x: 0, y: 0, player: 1, count: 1 },
            { x: 1, y: 1, player: 1, count: 3 },
            { x: 1, y: 0, player: 1, count: 2 },
            { x: 2, y: 1, player: 1, count: 3 },
            { x: 2, y: 0, player: 1, count: 2 }
        ],
        hint: "The bottom fight loads the stair cell — climb it with your second orb.",
    },

    // ── PUZZLE 17 — 2 moves ──
    {
        id: 17,
        name: "The Relay",
        moves: 2,
        rows: 5, cols: 6,
        blockedCells: [[2,2],[3,2],[4,2],[5,2]],
        presetOrbs: [
            { x: 0, y: 4, player: 0, count: 1 },
            { x: 0, y: 3, player: 0, count: 2 },
            { x: 0, y: 1, player: 1, count: 2 },
            { x: 1, y: 1, player: 1, count: 3 },
            { x: 1, y: 0, player: 1, count: 2 },
            { x: 2, y: 1, player: 1, count: 3 },
            { x: 2, y: 0, player: 1, count: 2 },
            { x: 3, y: 1, player: 1, count: 3 },
            { x: 3, y: 0, player: 1, count: 2 },
            { x: 4, y: 1, player: 1, count: 3 },
            { x: 4, y: 0, player: 1, count: 2 },
            { x: 5, y: 1, player: 1, count: 2 },
            { x: 5, y: 0, player: 1, count: 1 }
        ],
        hint: "Fire the left column upward, then feed the cell your blast loaded.",
    },

    // ── PUZZLE 18 — 2 moves · beats the AI ──
    {
        id: 18,
        name: "Load the Cannon",
        moves: 2,
        rows: 5, cols: 5,
        blockedCells: [],
        presetOrbs: [
            { x: 2, y: 2, player: 0, count: 2 },
            { x: 1, y: 1, player: 1, count: 2 },
            { x: 2, y: 1, player: 1, count: 3 },
            { x: 3, y: 1, player: 1, count: 2 },
            { x: 1, y: 2, player: 1, count: 3 },
            { x: 3, y: 2, player: 1, count: 3 },
            { x: 1, y: 3, player: 1, count: 2 },
            { x: 2, y: 3, player: 1, count: 3 },
            { x: 3, y: 3, player: 1, count: 2 }
        ],
        hint: "Your centre gun takes two orbs to fire — and it hits everything.",
    },

    // ── PUZZLE 19 — 2 moves · beats the AI ──
    {
        id: 19,
        name: "Sacrifice Play",
        moves: 2,
        rows: 5, cols: 5,
        blockedCells: [[2,1],[2,3]],
        presetOrbs: [
            { x: 0, y: 2, player: 0, count: 2 },
            { x: 4, y: 2, player: 0, count: 2 },
            { x: 0, y: 1, player: 1, count: 2 },
            { x: 1, y: 1, player: 1, count: 3 },
            { x: 1, y: 2, player: 1, count: 3 },
            { x: 0, y: 3, player: 1, count: 2 },
            { x: 1, y: 3, player: 1, count: 3 },
            { x: 4, y: 1, player: 1, count: 2 },
            { x: 3, y: 1, player: 1, count: 3 },
            { x: 3, y: 2, player: 1, count: 3 },
            { x: 4, y: 3, player: 1, count: 2 },
            { x: 3, y: 3, player: 1, count: 3 }
        ],
        hint: "Left keep, right keep. One orb each and both fall.",
    },

    // ── PUZZLE 20 — 3 moves ──
    {
        id: 20,
        name: "Triple Threat",
        moves: 3,
        rows: 6, cols: 6,
        blockedCells: [[2,2],[3,2],[2,3],[3,3]],
        presetOrbs: [
            { x: 0, y: 0, player: 0, count: 1 },
            { x: 4, y: 1, player: 0, count: 3 },
            { x: 5, y: 5, player: 0, count: 1 },
            { x: 1, y: 0, player: 1, count: 2 },
            { x: 1, y: 1, player: 1, count: 3 },
            { x: 0, y: 1, player: 1, count: 2 },
            { x: 4, y: 0, player: 1, count: 2 },
            { x: 5, y: 0, player: 1, count: 1 },
            { x: 5, y: 1, player: 1, count: 2 },
            { x: 4, y: 5, player: 1, count: 2 },
            { x: 5, y: 4, player: 1, count: 2 },
            { x: 4, y: 4, player: 1, count: 3 }
        ],
        hint: "Three camps around the pillar. You start in reach of all three.",
    },

    // ── PUZZLE 21 — 3 moves ──
    {
        id: 21,
        name: "Clockwork",
        moves: 3,
        rows: 6, cols: 6,
        blockedCells: [[2,2],[3,2],[2,3],[3,3]],
        presetOrbs: [
            { x: 0, y: 0, player: 0, count: 1 },
            { x: 5, y: 0, player: 0, count: 1 },
            { x: 5, y: 5, player: 0, count: 1 },
            { x: 1, y: 0, player: 1, count: 2 },
            { x: 0, y: 1, player: 1, count: 2 },
            { x: 1, y: 1, player: 1, count: 3 },
            { x: 4, y: 0, player: 1, count: 2 },
            { x: 5, y: 1, player: 1, count: 2 },
            { x: 4, y: 1, player: 1, count: 3 },
            { x: 4, y: 5, player: 1, count: 2 },
            { x: 5, y: 4, player: 1, count: 2 },
            { x: 4, y: 4, player: 1, count: 3 }
        ],
        hint: "Three camps around the hub. Run the dial clockwise.",
    },

    // ── PUZZLE 22 — 3 moves ──
    {
        id: 22,
        name: "Staircase",
        moves: 3,
        rows: 6, cols: 6,
        blockedCells: [[1,1],[2,2],[3,3],[4,4]],
        presetOrbs: [
            { x: 0, y: 0, player: 0, count: 1 },
            { x: 5, y: 5, player: 0, count: 1 },
            { x: 5, y: 0, player: 0, count: 1 },
            { x: 0, y: 1, player: 1, count: 2 },
            { x: 1, y: 0, player: 1, count: 2 },
            { x: 4, y: 5, player: 1, count: 2 },
            { x: 5, y: 4, player: 1, count: 2 },
            { x: 4, y: 0, player: 1, count: 2 },
            { x: 5, y: 1, player: 1, count: 2 },
            { x: 4, y: 1, player: 1, count: 3 }
        ],
        hint: "Three landings on the stair. Sweep them top, bottom, and corner.",
    },

    // ── PUZZLE 23 — 3 moves ──
    {
        id: 23,
        name: "Triptych",
        moves: 3,
        rows: 5, cols: 7,
        blockedCells: [[2,0],[2,1],[2,2],[2,3],[2,4],[4,0],[4,1],[4,2],[4,3],[4,4]],
        presetOrbs: [
            { x: 0, y: 4, player: 0, count: 1 },
            { x: 3, y: 4, player: 0, count: 2 },
            { x: 6, y: 4, player: 0, count: 1 },
            { x: 0, y: 3, player: 1, count: 2 },
            { x: 1, y: 4, player: 1, count: 2 },
            { x: 1, y: 3, player: 1, count: 3 },
            { x: 0, y: 2, player: 1, count: 2 },
            { x: 3, y: 3, player: 1, count: 3 },
            { x: 3, y: 2, player: 1, count: 3 },
            { x: 3, y: 1, player: 1, count: 3 },
            { x: 3, y: 0, player: 1, count: 2 },
            { x: 6, y: 3, player: 1, count: 2 },
            { x: 5, y: 4, player: 1, count: 2 },
            { x: 5, y: 3, player: 1, count: 3 },
            { x: 6, y: 2, player: 1, count: 2 }
        ],
        hint: "Three sealed lanes. The middle one is a single long fuse.",
    },

    // ── PUZZLE 24 — 3 moves ──
    {
        id: 24,
        name: "Bucket Brigade",
        moves: 3,
        rows: 6, cols: 5,
        blockedCells: [[0,2],[1,2],[3,2],[4,2],[0,4],[1,4],[3,4],[4,4]],
        presetOrbs: [
            { x: 2, y: 5, player: 0, count: 2 },
            { x: 2, y: 4, player: 0, count: 2 },
            { x: 2, y: 0, player: 0, count: 2 },
            { x: 2, y: 3, player: 1, count: 3 },
            { x: 1, y: 3, player: 1, count: 3 },
            { x: 3, y: 3, player: 1, count: 3 },
            { x: 0, y: 3, player: 1, count: 2 },
            { x: 4, y: 3, player: 1, count: 2 },
            { x: 2, y: 1, player: 1, count: 3 },
            { x: 1, y: 1, player: 1, count: 3 },
            { x: 3, y: 1, player: 1, count: 3 },
            { x: 1, y: 0, player: 1, count: 2 },
            { x: 3, y: 0, player: 1, count: 2 }
        ],
        hint: "Two floors, one chimney. Refill the middle and push again.",
    },

    // ── PUZZLE 25 — 3 moves · beats the AI ──
    {
        id: 25,
        name: "Three-Step Fuse",
        moves: 3,
        rows: 5, cols: 6,
        blockedCells: [[1,2],[2,2],[3,2],[4,2],[5,2]],
        presetOrbs: [
            { x: 5, y: 4, player: 0, count: 1 },
            { x: 4, y: 4, player: 0, count: 1 },
            { x: 0, y: 1, player: 1, count: 2 },
            { x: 1, y: 1, player: 1, count: 3 },
            { x: 1, y: 0, player: 1, count: 2 },
            { x: 2, y: 1, player: 1, count: 3 },
            { x: 2, y: 0, player: 1, count: 2 },
            { x: 3, y: 1, player: 1, count: 3 },
            { x: 0, y: 0, player: 1, count: 1 }
        ],
        hint: "The same cell, three times. Patience is the weapon.",
    },

    // ── PUZZLE 26 — 3 moves ──
    {
        id: 26,
        name: "Grand Finale",
        moves: 3,
        rows: 6, cols: 7,
        blockedCells: [[2,2],[4,2]],
        presetOrbs: [
            { x: 0, y: 5, player: 0, count: 1 },
            { x: 6, y: 5, player: 0, count: 1 },
            { x: 3, y: 2, player: 0, count: 3 },
            { x: 0, y: 4, player: 1, count: 2 },
            { x: 1, y: 5, player: 1, count: 2 },
            { x: 1, y: 4, player: 1, count: 3 },
            { x: 6, y: 4, player: 1, count: 2 },
            { x: 5, y: 5, player: 1, count: 2 },
            { x: 5, y: 4, player: 1, count: 3 },
            { x: 3, y: 1, player: 1, count: 3 },
            { x: 3, y: 0, player: 1, count: 2 },
            { x: 2, y: 1, player: 1, count: 3 },
            { x: 4, y: 1, player: 1, count: 3 },
            { x: 2, y: 0, player: 1, count: 2 },
            { x: 4, y: 0, player: 1, count: 2 }
        ],
        hint: "Two wings at your feet, a citadel at the top — your keystone sits below its gate.",
    },

    // ── PUZZLE 27 — 4 moves ──
    {
        id: 27,
        name: "The Masterpiece",
        moves: 4,
        rows: 6, cols: 7,
        blockedCells: [[3,1],[3,2],[3,4]],
        presetOrbs: [
            { x: 0, y: 0, player: 0, count: 1 },
            { x: 6, y: 0, player: 0, count: 1 },
            { x: 0, y: 5, player: 0, count: 1 },
            { x: 6, y: 5, player: 0, count: 1 },
            { x: 1, y: 0, player: 1, count: 2 },
            { x: 0, y: 1, player: 1, count: 2 },
            { x: 1, y: 1, player: 1, count: 3 },
            { x: 5, y: 0, player: 1, count: 2 },
            { x: 6, y: 1, player: 1, count: 2 },
            { x: 5, y: 1, player: 1, count: 3 },
            { x: 1, y: 5, player: 1, count: 2 },
            { x: 0, y: 4, player: 1, count: 2 },
            { x: 1, y: 4, player: 1, count: 3 },
            { x: 5, y: 5, player: 1, count: 2 },
            { x: 6, y: 4, player: 1, count: 2 },
            { x: 5, y: 4, player: 1, count: 3 }
        ],
        hint: "Four corners, four camps, four orbs. A clean sweep.",
    },
];
