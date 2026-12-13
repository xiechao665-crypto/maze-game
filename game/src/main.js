// main.js — Lanternfall's game state and loop: descend level by level,
// fetch the brass key, keep the lantern fed, outrun the wisps, reach EXIT.

import { DIR, canMove, cellIndex, findPath, farthestCell, generateMaze, openNeighbours, scatterCells, distanceField } from './maze.js';
import { levelConfig, parTimeSeconds, starsFor } from './levels.js';
import { makeRng } from './rng.js';
import { drawScene, drawMinimap } from './render.js';
import { Input } from './input.js';
import { LanternAudio } from './audio.js';

const $ = (id) => document.getElementById(id);
const canvas = $('game');
const ctx = canvas.getContext('2d');
const minimap = $('minimap');
const mapCtx = minimap.getContext('2d');
const audio = new LanternAudio();

const params = new URLSearchParams(location.search);
const seedBase = params.get('seed') || String(Date.now() % 100000000);
const shotMode = params.get('shot');

let mode = 'start'; // start | playing | paused | won
let state = null;
let score = 0;
let scoreAtLevelStart = 0;
let toastTimer = 0;
let lastBumpAt = 0;
let lastLockedAt = 0;

function bestKey(level) { return `lanternfall-best-${level}`; }
function readBest(level) {
  try {
    const v = Number(localStorage.getItem(bestKey(level)));
    return Number.isFinite(v) && v > 0 ? v : null;
  } catch { return null; }
}
function writeBest(level, seconds) {
  try {
    const prev = readBest(level);
    if (!prev || seconds < prev) localStorage.setItem(bestKey(level), String(seconds));
  } catch { /* private mode: best times simply do not persist */ }
}

function formatTime(seconds) {
  const m = Math.floor(seconds / 60);
  const s = seconds - m * 60;
  return `${m}:${s.toFixed(1).padStart(4, '0')}`;
}

function toast(text, ms = 2400) {
  const el = $('toast');
  el.textContent = text;
  el.classList.remove('hidden');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.classList.add('hidden'), ms);
  $('status').textContent = text;
}

function buildLevel(level) {
  const cfg = levelConfig(level);
  const maze = generateMaze({
    cols: cfg.cols, rows: cfg.rows,
    seed: `${seedBase}-level-${level}`, braid: cfg.braid,
  });
  const rng = makeRng(`${seedBase}-loot-${level}`);
  const start = { x: 0, y: cfg.rows - 1 };
  const exit = farthestCell(maze, start).cell;
  const optimal = findPath(maze, start, exit);
  const taken = new Set([`${start.x},${start.y}`, `${exit.x},${exit.y}`]);
  const keyCell = cfg.needsKey
    ? scatterCells(maze, rng, { count: 1, from: start, minDist: Math.floor(cfg.cols * 0.55), taken })[0]
    : null;
  const shards = scatterCells(maze, rng, { count: cfg.shards, from: start, minDist: 4, taken })
    .map((c) => ({ ...c, taken: false }));
  const flasks = scatterCells(maze, rng, { count: cfg.oilFlasks, from: start, minDist: 5, taken })
    .map((c) => ({ ...c, taken: false }));
  const wispSpawns = scatterCells(maze, rng, {
    count: cfg.wisps, from: start, minDist: Math.floor(cfg.cols * 0.8), taken: new Set(taken),
  });
  const wisps = wispSpawns.map((c, i) => ({
    x: c.x, y: c.y, fx: c.x, fy: c.y, tx: c.x, ty: c.y,
    spawn: { ...c }, phase: i * 1.7, speed: Math.min(2.05 + level * 0.09, 3.1),
  }));
  state = {
    cfg, maze, theme: cfg.theme, level, start, exit, keyCell, shards, flasks, wisps,
    needsKey: cfg.needsKey, hasKey: false,
    player: { x: start.x, y: start.y, fx: start.x, fy: start.y, tx: null, ty: null, faceX: 1, faceY: 0, moving: false },
    explored: new Uint8Array(cfg.cols * cfg.rows),
    trail: [], history: [{ ...start }],
    queuedDir: null, autoPath: [],
    oil: 100, time: 0, moves: 0, started: false,
    hintsLeft: cfg.hints, hintPath: null, hintUntil: 0,
    particles: [], floaters: [], shake: 0, stunUntil: 0, invulnUntil: 0,
    optimalMoves: optimal.length - 1,
    par: parTimeSeconds(optimal.length - 1),
    torchNow: cfg.torchCells, frozen: false,
  };
  scoreAtLevelStart = score;
  revealAround(start.x, start.y);
  updateHud(true);
  return state;
}

function revealAround(cx, cy) {
  const radius = state.cfg.torchCells + 0.7;
  const r = Math.ceil(radius);
  for (let y = Math.max(0, cy - r); y <= Math.min(state.maze.rows - 1, cy + r); y++) {
    for (let x = Math.max(0, cx - r); x <= Math.min(state.maze.cols - 1, cx + r); x++) {
      if (Math.hypot(x - cx, y - cy) <= radius) {
        state.explored[cellIndex(state.maze, x, y)] = 1;
      }
    }
  }
}

function exploredPct() {
  let seen = 0;
  for (const v of state.explored) seen += v;
  return Math.round((seen / state.explored.length) * 100);
}

function burst(x, y, color, count = 16, speed = 2.4) {
  for (let i = 0; i < count; i++) {
    const angle = Math.random() * Math.PI * 2;
    const v = speed * (0.3 + Math.random() * 0.9);
    state.particles.push({
      x: x + 0.5, y: y + 0.5,
      vx: Math.cos(angle) * v, vy: Math.sin(angle) * v - 0.8,
      size: 0.03 + Math.random() * 0.05, color,
      life: 0.7 + Math.random() * 0.6, maxLife: 1.3,
    });
  }
}

function floater(x, y, text, color = '#ffe9a3') {
  state.floaters.push({ x: x + 0.5, y: y + 0.2, text, color, life: 1.25, maxLife: 1.25 });
}

function showOverlay(id) {
  for (const name of ['overlay-start', 'overlay-pause', 'overlay-win']) {
    $(name).classList.toggle('hidden', name !== id);
  }
}

function beginPlay() {
  audio.ensure();
  audio.click();
  mode = 'playing';
  showOverlay(null);
  toast(state.needsKey ? 'Find the brass key, then reach the EXIT ★' : 'Reach the EXIT ★ — follow the light', 3000);
}

function tryStep(dirName, { explicit = false } = {}) {
  const dir = DIR[dirName];
  const p = state.player;
  p.faceX = dir.dx;
  p.faceY = dir.dy;
  if (canMove(state.maze, p.x, p.y, dir)) {
    p.tx = p.x + dir.dx;
    p.ty = p.y + dir.dy;
    p.moving = true;
    state.started = true;
    return true;
  }
  if (explicit && performance.now() - lastBumpAt > 220) {
    lastBumpAt = performance.now();
    state.shake = Math.max(state.shake, 0.55);
    audio.bump();
    burst(p.x + dir.dx * 0.4, p.y + dir.dy * 0.4, '#cbb99a', 5, 1.1);
  }
  return false;
}

function onEnterCell(x, y) {
  state.moves++;
  state.history.push({ x, y });
  if (state.history.length > 400) state.history.shift();
  state.trail.push({ x, y, a: 1 });
  if (state.trail.length > 90) state.trail.shift();
  revealAround(x, y);
  audio.step();

  for (const shard of state.shards) {
    if (!shard.taken && shard.x === x && shard.y === y) {
      shard.taken = true;
      score += 150;
      floater(x, y, '+150 ◆', '#ffc95e');
      burst(x, y, '#ffc95e', 18);
      audio.shard();
      toast(`Sun shard ${state.shards.filter((s) => s.taken).length}/${state.shards.length} — the dark thins a little`);
    }
  }
  for (const flask of state.flasks) {
    if (!flask.taken && flask.x === x && flask.y === y) {
      flask.taken = true;
      state.oil = Math.min(100, state.oil + 45);
      floater(x, y, '+ oil', '#7df0e2');
      burst(x, y, '#2ec4b6', 14);
      audio.oil();
      toast('Lantern refilled — the light pushes back');
    }
  }
  if (state.keyCell && !state.hasKey && state.keyCell.x === x && state.keyCell.y === y) {
    state.hasKey = true;
    score += 100;
    floater(x, y, 'KEY! +100', '#ffd166');
    burst(x, y, '#ffd166', 24, 3);
    audio.key();
    toast('Brass key in hand — now the EXIT ★');
  }
  if (x === state.exit.x && y === state.exit.y) {
    if (state.needsKey && !state.hasKey) {
      if (performance.now() - lastLockedAt > 1600) {
        lastLockedAt = performance.now();
        audio.locked();
        state.shake = Math.max(state.shake, 0.7);
        toast('Chained shut. The brass key glints somewhere in the dark…', 3000);
      }
    } else {
      finishLevel();
    }
  }
}

function finishLevel() {
  mode = 'won';
  const shardsGot = state.shards.filter((s) => s.taken).length;
  const stars = starsFor({
    seconds: state.time, moves: state.moves, optimalMoves: state.optimalMoves,
    shards: shardsGot, shardTotal: state.shards.length, par: state.par,
  });
  const timeBonus = Math.max(0, Math.round((state.par * 1.6 - state.time) * 8));
  const bonus = 300 + state.level * 50 + timeBonus + Math.round(state.oil);
  score += bonus;
  writeBest(state.level, Math.round(state.time * 10) / 10);
  $('win-title').textContent = `Level ${state.level} cleared — ${state.theme.name} behind you`;
  $('win-stars').innerHTML = [1, 2, 3]
    .map((i) => (i <= stars ? '★' : '<span class="dim">★</span>')).join('');
  $('win-stats').innerHTML = [
    ['Time', formatTime(state.time)],
    ['Moves', `${state.moves} / ${state.optimalMoves} best`],
    ['Shards', `◆ ${shardsGot}/${state.shards.length}`],
    ['Bonus', `+${bonus}`],
  ].map(([label, value]) => `<div><label>${label}</label><strong>${value}</strong></div>`).join('');
  showOverlay('overlay-win');
  audio.win();
  for (let i = 0; i < 7; i++) {
    setTimeout(() => burst(
      Math.random() * state.maze.cols, Math.random() * state.maze.rows * 0.7,
      ['#ffd166', '#8fe3a8', '#7fd4ff', '#e3b3ff', '#ffb35c'][i % 5], 26, 3.4,
    ), i * 130);
  }
  updateHud(true);
}

function nextLevel() {
  audio.ensure();
  audio.click();
  buildLevel(state.level + 1);
  mode = 'playing';
  showOverlay(null);
  toast(`Level ${state.level} · ${state.theme.name}${state.needsKey ? ' — key, then EXIT ★' : ''}`, 3000);
}

function restartLevel() {
  if (mode === 'start') return;
  score = scoreAtLevelStart;
  const level = state.level;
  buildLevel(level);
  mode = 'playing';
  showOverlay(null);
  audio.click();
  toast('Back to the entrance. The maze remembers nothing.');
}

function useHint() {
  if (mode !== 'playing') return;
  if (state.hintsLeft <= 0) {
    toast('No hints left — trust the map (it fills as you go)');
    audio.locked();
    return;
  }
  const target = state.needsKey && !state.hasKey ? state.keyCell : state.exit;
  const path = findPath(state.maze, { x: state.player.x, y: state.player.y }, target);
  if (!path) return;
  state.hintsLeft--;
  state.oil = Math.max(0, state.oil - 4);
  state.hintPath = path;
  state.hintUntil = performance.now() + 3600;
  audio.hint();
  toast(state.needsKey && !state.hasKey ? 'The golden thread leads to the key' : 'The golden thread leads to the EXIT');
  updateHud(true);
}

function wispTouch(wisp, now) {
  state.oil = Math.max(0, state.oil - 18);
  state.shake = 1;
  state.stunUntil = now + 650;
  state.invulnUntil = now + 2200;
  audio.wisp();
  burst(state.player.x, state.player.y, '#b7a6ff', 22, 3);
  floater(state.player.x, state.player.y, '−18 oil!', '#c9b8ff');
  // Knocked back along your own chalk trail.
  const back = state.history[Math.max(0, state.history.length - 4)];
  state.player.x = back.x;
  state.player.y = back.y;
  state.player.fx = back.x;
  state.player.fy = back.y;
  state.player.tx = null;
  state.player.moving = false;
  state.autoPath = [];
  wisp.x = wisp.spawn.x;
  wisp.y = wisp.spawn.y;
  wisp.fx = wisp.spawn.x;
  wisp.fy = wisp.spawn.y;
  wisp.tx = wisp.spawn.x;
  wisp.ty = wisp.spawn.y;
  toast('A wisp stole your light — knocked back along your trail!');
}

function updateWisps(dt, now) {
  const p = state.player;
  const distToPlayer = distanceField(state.maze, { x: p.x, y: p.y });
  for (const wisp of state.wisps) {
    const dx = wisp.tx - wisp.fx;
    const dy = wisp.ty - wisp.fy;
    const dist = Math.hypot(dx, dy);
    if (dist < 0.02) {
      wisp.x = wisp.tx;
      wisp.y = wisp.ty;
      const neighbours = openNeighbours(state.maze, wisp.x, wisp.y);
      if (neighbours.length === 0) continue;
      const myDist = distToPlayer[cellIndex(state.maze, wisp.x, wisp.y)];
      let choice;
      if (myDist >= 0 && myDist <= 9 && Math.random() > 0.12) {
        // Hunt: step to the neighbour closest (by corridor) to the keeper.
        choice = neighbours.reduce((best, n) => {
          const d = distToPlayer[cellIndex(state.maze, n.x, n.y)];
          return d < best.d ? { n, d } : best;
        }, { n: neighbours[0], d: Infinity }).n;
      } else {
        choice = neighbours[Math.floor(Math.random() * neighbours.length)];
      }
      wisp.tx = choice.x;
      wisp.ty = choice.y;
    } else {
      const step = Math.min(dist, wisp.speed * dt);
      wisp.fx += (dx / dist) * step;
      wisp.fy += (dy / dist) * step;
    }
    if (now > state.invulnUntil && Math.hypot(wisp.fx - p.fx, wisp.fy - p.fy) < 0.52) {
      wispTouch(wisp, now);
    }
  }
}

function updatePlayer(dt, now) {
  const p = state.player;
  if (now < state.stunUntil) return;
  if (p.tx === null) {
    let stepped = false;
    if (state.autoPath.length > 0) {
      const next = state.autoPath[0];
      const dirName = Object.keys(DIR).find(
        (name) => p.x + DIR[name].dx === next.x && p.y + DIR[name].dy === next.y,
      );
      if (dirName && tryStep(dirName)) {
        state.autoPath.shift();
        stepped = true;
      } else {
        state.autoPath = [];
      }
    }
    if (!stepped) {
      const held = input.currentDirection() || state.queuedDir;
      if (held) tryStep(held);
      state.queuedDir = null;
    }
  }
  if (p.tx !== null) {
    const speed = 5.4; // cells per second: brisk, but readable
    const dx = p.tx - p.fx;
    const dy = p.ty - p.fy;
    const dist = Math.hypot(dx, dy);
    const step = speed * dt;
    if (step >= dist) {
      p.fx = p.tx;
      p.fy = p.ty;
      p.x = p.tx;
      p.y = p.ty;
      p.tx = null;
      p.ty = null;
      p.moving = false;
      if (mode === 'playing') onEnterCell(p.x, p.y);
    } else {
      p.fx += (dx / dist) * step;
      p.fy += (dy / dist) * step;
      p.moving = true;
    }
  }
}

function update(dt, now) {
  // Particles and floaters live in every mode (win confetti, start embers).
  for (const p of state.particles) {
    p.life -= dt;
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    p.vy += 2.2 * dt;
  }
  state.particles = state.particles.filter((p) => p.life > 0);
  for (const f of state.floaters) {
    f.life -= dt;
    f.y -= dt * 0.55;
  }
  state.floaters = state.floaters.filter((f) => f.life > 0);
  for (const dot of state.trail) dot.a = Math.max(0.25, dot.a - dt * 0.05);
  state.shake = Math.max(0, state.shake - dt * 3.2);
  if ((mode === 'start' || mode === 'won') && Math.random() < dt * 6) {
    state.particles.push({
      x: Math.random() * state.maze.cols, y: state.maze.rows - Math.random() * 2,
      vx: (Math.random() - 0.5) * 0.3, vy: -0.7 - Math.random() * 0.6,
      size: 0.025 + Math.random() * 0.04, color: '#ffb35c', life: 1.6, maxLife: 1.6,
    });
  }
  if (mode !== 'playing' || state.frozen) return;
  if (state.started) {
    state.time += dt;
    state.oil = Math.max(0, state.oil - state.cfg.oilDrainPerSec * dt);
    if (state.oil <= 0 && !state.oilWarned) {
      state.oilWarned = true;
      toast('The lantern gutters to embers — find a teal oil flask!', 3200);
    }
  }
  updatePlayer(dt, now);
  if (mode === 'playing') updateWisps(dt, now);
}

const hudCache = {};
function setText(id, value) {
  if (hudCache[id] !== value) {
    hudCache[id] = value;
    $(id).textContent = value;
  }
}
function updateHud(force = false) {
  if (force) for (const k of Object.keys(hudCache)) delete hudCache[k];
  setText('hud-score', String(score));
  setText('hud-level', `${state.level} · ${state.theme.name}`);
  setText('hud-time', formatTime(state.time));
  setText('hud-moves', String(state.moves));
  const best = readBest(state.level);
  setText('hud-best', best ? formatTime(best) : `par ${formatTime(state.par)}`);
  setText('hud-shards', `◆ ${state.shards.filter((s) => s.taken).length}/${state.shards.length}`);
  setText('hud-key', state.needsKey ? (state.hasKey ? 'in hand ✓' : 'find the key') : 'no key needed');
  setText('hud-hints', String(state.hintsLeft));
  setText('map-pct', `${exploredPct()}% explored`);
  const oilPct = Math.round(state.oil);
  setText('hud-oil-pct', `${oilPct}%`);
  const fill = $('oil-fill');
  fill.style.width = `${oilPct}%`;
  fill.classList.toggle('low', oilPct < 30);
}

const input = new Input({
  canvas,
  pad: $('pad'),
  onDirection(dir) {
    audio.ensure();
    if (mode !== 'playing' || state.frozen) return;
    state.autoPath = [];
    state.queuedDir = dir;
    if (state.player.tx === null && performance.now() >= state.stunUntil) {
      if (tryStep(dir, { explicit: true })) state.queuedDir = null;
    }
  },
  onCellClick(fx, fy) {
    audio.ensure();
    if (mode !== 'playing' || state.frozen) return;
    const target = {
      x: Math.min(state.maze.cols - 1, Math.max(0, Math.floor(fx * state.maze.cols))),
      y: Math.min(state.maze.rows - 1, Math.max(0, Math.floor(fy * state.maze.rows))),
    };
    const from = state.player.tx !== null
      ? { x: state.player.tx, y: state.player.ty }
      : { x: state.player.x, y: state.player.y };
    const path = findPath(state.maze, from, target);
    if (path && path.length > 1) {
      state.autoPath = path.slice(1);
      state.queuedDir = null;
      burst(target.x, target.y, '#ffe9a3', 8, 1.4);
      audio.click();
    }
  },
  onAction(action) {
    if (action === 'confirm') {
      if (mode === 'start') beginPlay();
      else if (mode === 'won') nextLevel();
      else if (mode === 'paused') togglePause();
    } else if (action === 'next' && mode === 'won') nextLevel();
    else if (action === 'hint') useHint();
    else if (action === 'restart') restartLevel();
    else if (action === 'pause') togglePause();
    else if (action === 'mute') {
      const muted = audio.toggleMute();
      $('btn-mute').textContent = muted ? 'Muted (M)' : 'Sound (M)';
      toast(muted ? 'Sound off' : 'Sound on');
    }
  },
});

function togglePause() {
  if (mode === 'playing') {
    mode = 'paused';
    showOverlay('overlay-pause');
  } else if (mode === 'paused') {
    mode = 'playing';
    showOverlay(null);
  }
}

$('btn-start').addEventListener('click', beginPlay);
$('btn-resume').addEventListener('click', togglePause);
$('btn-next').addEventListener('click', nextLevel);
$('btn-hint').addEventListener('click', useHint);
$('btn-restart').addEventListener('click', restartLevel);
$('btn-pause').addEventListener('click', togglePause);
$('btn-mute').addEventListener('click', () => input.onAction('mute'));

// ---- Screenshot staging: ?shot=play|start|fog|win&seed=7 renders a real,
// deterministic mid-run scene (same code paths as play, then frozen).
function simulateWalk(cells) {
  for (const cell of cells) {
    state.player.x = cell.x;
    state.player.y = cell.y;
    state.player.fx = cell.x;
    state.player.fy = cell.y;
    state.history.push({ ...cell });
    state.trail.push({ x: cell.x, y: cell.y, a: 0.9 });
    revealAround(cell.x, cell.y);
  }
  const last = cells[cells.length - 1];
  const prev = cells[cells.length - 2] || last;
  state.player.faceX = Math.sign(last.x - prev.x) || 1;
  state.player.faceY = Math.sign(last.y - prev.y);
  state.moves = cells.length - 1;
  state.started = true;
}

function routeViaKey() {
  if (!state.keyCell) return findPath(state.maze, state.start, state.exit);
  const toKey = findPath(state.maze, state.start, state.keyCell);
  const toExit = findPath(state.maze, state.keyCell, state.exit);
  return toKey.concat(toExit.slice(1));
}

function stageShot(name) {
  if (name === 'start') {
    buildLevel(1);
    state.torchNow = 99;
    state.frozen = true;
    mode = 'start';
    showOverlay('overlay-start');
    return;
  }
  if (name === 'play') {
    score = 1250;
    buildLevel(3);
    const route = routeViaKey();
    simulateWalk(route.slice(0, Math.floor(route.length * 0.8)));
    state.hasKey = true;
    state.shards[0].taken = true;
    state.shards[1].taken = true;
    state.oil = 82;
    state.time = state.par * 0.66;
    state.moves += 13;
    state.hintsLeft = 2;
    state.hintPath = findPath(state.maze, { x: state.player.x, y: state.player.y }, state.exit);
    state.hintUntil = performance.now() + 60000;
    placeWispNearPlayer(route);
    state.frozen = true;
    mode = 'playing';
    showOverlay(null);
    toast('Brass key in hand — now the EXIT ★', 60000);
    updateHud(true);
    return;
  }
  if (name === 'fog') {
    score = 3400;
    buildLevel(8);
    const route = routeViaKey();
    simulateWalk(route.slice(0, Math.floor(route.length * 0.4)));
    state.shards[0].taken = true;
    state.oil = 27;
    state.time = state.par * 0.9;
    state.moves += 21;
    placeWispNearPlayer(route);
    state.frozen = true;
    mode = 'playing';
    showOverlay(null);
    toast('The lantern gutters — find a teal oil flask!', 60000);
    updateHud(true);
    return;
  }
  if (name === 'win') {
    score = 2100;
    buildLevel(4);
    const route = routeViaKey();
    simulateWalk(route);
    state.hasKey = true;
    for (const shard of state.shards) shard.taken = true;
    state.oil = 58;
    state.time = state.par * 0.82;
    state.moves = state.optimalMoves + 11;
    state.frozen = true;
    finishLevel();
    updateHud(true);
  }
}

function placeWispNearPlayer(route) {
  if (state.wisps.length === 0) return;
  const ahead = route[Math.min(route.length - 1, state.history.length + 3)];
  const wisp = state.wisps[0];
  wisp.x = ahead.x;
  wisp.y = ahead.y;
  wisp.fx = ahead.x;
  wisp.fy = ahead.y;
  wisp.tx = ahead.x;
  wisp.ty = ahead.y;
  revealAround(ahead.x, ahead.y);
}

buildLevel(1);
if (shotMode) stageShot(shotMode);

let lastFrame = performance.now();
function frame(now) {
  const dt = Math.min(0.05, (now - lastFrame) / 1000);
  lastFrame = now;
  update(dt, now);
  if (!state.frozen || shotMode !== 'start') {
    const flicker = 1 + Math.sin(now / 90) * 0.02 + Math.sin(now / 37) * 0.012;
    state.torchNow = state.cfg.torchCells * (0.42 + 0.58 * (state.oil / 100)) * flicker;
  }
  drawScene(ctx, canvas.width, state, now);
  drawMinimap(mapCtx, minimap.width, state, now);
  if (mode === 'playing' && !state.frozen) updateHud();
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);

// A small handle for automated play-tests (and curious consoles).
window.__lanternfall = {
  get mode() { return mode; },
  get state() { return state; },
  get score() { return score; },
  beginPlay, nextLevel, restartLevel, useHint,
};
