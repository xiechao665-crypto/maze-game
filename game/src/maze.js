// maze.js — procedural maze generation and pathfinding for Lanternfall.
// Pure logic, no DOM: the same module is unit-tested under Node.
//
// A maze is a cols x rows grid of cells. Each cell records its four walls
// as a bitmask (N=1, E=2, S=4, W=8); a set bit means the wall stands.

import { makeRng, shuffle } from './rng.js';

export const DIR = {
  north: { dx: 0, dy: -1, bit: 1, opposite: 4, name: 'north' },
  east: { dx: 1, dy: 0, bit: 2, opposite: 8, name: 'east' },
  south: { dx: 0, dy: 1, bit: 4, opposite: 1, name: 'south' },
  west: { dx: -1, dy: 0, bit: 8, opposite: 2, name: 'west' },
};
export const DIRS = [DIR.north, DIR.east, DIR.south, DIR.west];

export function cellIndex(maze, x, y) {
  return y * maze.cols + x;
}

export function inBounds(maze, x, y) {
  return x >= 0 && y >= 0 && x < maze.cols && y < maze.rows;
}

export function canMove(maze, x, y, dir) {
  if (!inBounds(maze, x, y)) return false;
  if (maze.walls[cellIndex(maze, x, y)] & dir.bit) return false;
  return inBounds(maze, x + dir.dx, y + dir.dy);
}

export function openNeighbours(maze, x, y) {
  const out = [];
  for (const dir of DIRS) {
    if (canMove(maze, x, y, dir)) out.push({ x: x + dir.dx, y: y + dir.dy, dir });
  }
  return out;
}

export function degree(maze, x, y) {
  return openNeighbours(maze, x, y).length;
}

// Recursive-backtracker carving, then "braiding": knocking out a share of
// dead-end walls so deeper levels loop back on themselves and a wrong turn
// can be recovered instead of always ending in a cul-de-sac.
export function generateMaze({ cols, rows, seed, braid = 0 }) {
  const rng = makeRng(seed);
  const walls = new Uint8Array(cols * rows).fill(15);
  const visited = new Uint8Array(cols * rows);
  const maze = { cols, rows, walls, seed };
  const stack = [{ x: 0, y: 0 }];
  visited[0] = 1;
  while (stack.length > 0) {
    const cur = stack[stack.length - 1];
    const options = [];
    for (const dir of DIRS) {
      const nx = cur.x + dir.dx;
      const ny = cur.y + dir.dy;
      if (inBounds(maze, nx, ny) && !visited[cellIndex(maze, nx, ny)]) {
        options.push({ dir, nx, ny });
      }
    }
    if (options.length === 0) {
      stack.pop();
      continue;
    }
    const { dir, nx, ny } = options[Math.floor(rng() * options.length)];
    walls[cellIndex(maze, cur.x, cur.y)] &= ~dir.bit;
    walls[cellIndex(maze, nx, ny)] &= ~dir.opposite;
    visited[cellIndex(maze, nx, ny)] = 1;
    stack.push({ x: nx, y: ny });
  }
  if (braid > 0) braidMaze(maze, rng, braid);
  return maze;
}

function braidMaze(maze, rng, share) {
  const deadEnds = [];
  for (let y = 0; y < maze.rows; y++) {
    for (let x = 0; x < maze.cols; x++) {
      if (degree(maze, x, y) === 1) deadEnds.push({ x, y });
    }
  }
  for (const cell of shuffle(rng, deadEnds)) {
    if (rng() > share) continue;
    if (degree(maze, cell.x, cell.y) !== 1) continue;
    const knockable = DIRS.filter((dir) => {
      const nx = cell.x + dir.dx;
      const ny = cell.y + dir.dy;
      return inBounds(maze, nx, ny) && (maze.walls[cellIndex(maze, cell.x, cell.y)] & dir.bit);
    });
    if (knockable.length === 0) continue;
    const dir = knockable[Math.floor(rng() * knockable.length)];
    maze.walls[cellIndex(maze, cell.x, cell.y)] &= ~dir.bit;
    maze.walls[cellIndex(maze, cell.x + dir.dx, cell.y + dir.dy)] &= ~dir.opposite;
  }
}

// Breadth-first distances from one cell; -1 where unreachable.
export function distanceField(maze, from) {
  const dist = new Int32Array(maze.cols * maze.rows).fill(-1);
  const queue = [from];
  dist[cellIndex(maze, from.x, from.y)] = 0;
  for (let head = 0; head < queue.length; head++) {
    const cur = queue[head];
    const d = dist[cellIndex(maze, cur.x, cur.y)];
    for (const next of openNeighbours(maze, cur.x, cur.y)) {
      const i = cellIndex(maze, next.x, next.y);
      if (dist[i] === -1) {
        dist[i] = d + 1;
        queue.push(next);
      }
    }
  }
  return dist;
}

// Shortest path as a list of cells from `from` to `to`, inclusive.
export function findPath(maze, from, to) {
  if (from.x === to.x && from.y === to.y) return [{ x: from.x, y: from.y }];
  const prev = new Int32Array(maze.cols * maze.rows).fill(-2);
  const queue = [from];
  prev[cellIndex(maze, from.x, from.y)] = -1;
  for (let head = 0; head < queue.length; head++) {
    const cur = queue[head];
    for (const next of openNeighbours(maze, cur.x, cur.y)) {
      const i = cellIndex(maze, next.x, next.y);
      if (prev[i] !== -2) continue;
      prev[i] = cellIndex(maze, cur.x, cur.y);
      if (next.x === to.x && next.y === to.y) {
        const path = [];
        let at = i;
        while (at !== -1) {
          path.push({ x: at % maze.cols, y: Math.floor(at / maze.cols) });
          at = prev[at];
        }
        return path.reverse();
      }
      queue.push(next);
    }
  }
  return null;
}

export function farthestCell(maze, from) {
  const dist = distanceField(maze, from);
  let best = from;
  let bestD = -1;
  for (let y = 0; y < maze.rows; y++) {
    for (let x = 0; x < maze.cols; x++) {
      const d = dist[cellIndex(maze, x, y)];
      if (d > bestD) {
        bestD = d;
        best = { x, y };
      }
    }
  }
  return { cell: best, distance: bestD };
}

// Pick `count` spread-out cells (dead ends preferred) at least `minDist`
// steps from the start, avoiding cells already in `taken` ("x,y" keys).
export function scatterCells(maze, rng, { count, from, minDist, taken, preferDeadEnds = true }) {
  const dist = distanceField(maze, from);
  const candidates = [];
  for (let y = 0; y < maze.rows; y++) {
    for (let x = 0; x < maze.cols; x++) {
      const key = `${x},${y}`;
      if (taken.has(key)) continue;
      const d = dist[cellIndex(maze, x, y)];
      if (d < minDist) continue;
      const dead = degree(maze, x, y) === 1;
      candidates.push({ x, y, d, score: d + (preferDeadEnds && dead ? maze.cols : 0) + rng() * 6 });
    }
  }
  candidates.sort((a, b) => b.score - a.score);
  const chosen = [];
  for (const cand of candidates) {
    if (chosen.length >= count) break;
    const tooClose = chosen.some((c) => Math.abs(c.x - cand.x) + Math.abs(c.y - cand.y) < 4);
    if (tooClose && candidates.length > count * 3) continue;
    chosen.push({ x: cand.x, y: cand.y });
    taken.add(`${cand.x},${cand.y}`);
  }
  return chosen;
}
