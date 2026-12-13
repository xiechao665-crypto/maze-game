// levels.js — how Lanternfall deepens: bigger mazes, thinner torchlight,
// more wisps, and a new palette for every depth of the descent.

export const THEMES = [
  {
    name: 'Mossgate',
    floorA: '#16241c', floorB: '#1b2d22', wall: '#3f6b4a', wallTop: '#5d9268',
    glow: '#ffd97a', accent: '#8fe3a8', fog: '#060b08',
  },
  {
    name: 'Emberdeep',
    floorA: '#261612', floorB: '#2f1b14', wall: '#7a3b26', wallTop: '#a85638',
    glow: '#ffb35c', accent: '#ffcf87', fog: '#0d0605',
  },
  {
    name: 'Frosthollow',
    floorA: '#101c2a', floorB: '#152636', wall: '#33597e', wallTop: '#4f7fae',
    glow: '#aee6ff', accent: '#7fd4ff', fog: '#050a12',
  },
  {
    name: 'Violet Dusk',
    floorA: '#1d1428', floorB: '#251a33', wall: '#56397e', wallTop: '#7a54ae',
    glow: '#e3b3ff', accent: '#c99aff', fog: '#0a0614',
  },
  {
    name: 'Gilded Dark',
    floorA: '#241c0e', floorB: '#2e2412', wall: '#7a5c26', wallTop: '#a8843a',
    glow: '#ffe9a3', accent: '#ffd97a', fog: '#0d0a04',
  },
];

// Level 1 is a gentle 11x11 with no key and no wisps; from there the maze
// grows, braids into loops, the torch shrinks and the wisps multiply.
export function levelConfig(level) {
  const size = Math.min(11 + (level - 1) * 2, 31);
  return {
    level,
    cols: size,
    rows: size,
    theme: THEMES[(level - 1) % THEMES.length],
    braid: Math.min(0.12 + level * 0.07, 0.65),
    needsKey: level >= 2,
    shards: 3,
    oilFlasks: level >= 3 ? 2 : 1,
    wisps: level < 3 ? 0 : Math.min(1 + Math.floor((level - 3) / 2), 4),
    torchCells: Math.max(4.6 - level * 0.18, 2.7),
    oilDrainPerSec: 0.55 + level * 0.09,
    hints: 3,
  };
}

export function parTimeSeconds(optimalMoves) {
  // A brisk walk is about 4.5 cells a second; par allows detours for loot.
  return Math.max(12, Math.round(optimalMoves / 3.4));
}

export function starsFor({ seconds, moves, optimalMoves, shards, shardTotal, par }) {
  let stars = 1;
  if (seconds <= par * 1.6 && moves <= optimalMoves * 2.1) stars = 2;
  if (seconds <= par && moves <= optimalMoves * 1.45 && shards >= Math.ceil(shardTotal / 2)) stars = 3;
  return stars;
}
