// render.js — all of Lanternfall's drawing: torch-lit corridors, the fog
// that remembers where you have been, wisps, loot, particles, minimap.

import { DIR, cellIndex } from './maze.js';

function speckle(x, y, salt) {
  let h = (x * 374761393 + y * 668265263 + salt * 974634211) >>> 0;
  h = (h ^ (h >> 13)) >>> 0;
  return ((h * 1274126177) >>> 0) / 4294967296;
}

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function drawFloors(ctx, state, cell) {
  const { maze, theme } = state;
  for (let y = 0; y < maze.rows; y++) {
    for (let x = 0; x < maze.cols; x++) {
      ctx.fillStyle = (x + y) % 2 === 0 ? theme.floorA : theme.floorB;
      ctx.fillRect(x * cell, y * cell, cell + 1, cell + 1);
      if (speckle(x, y, 3) > 0.72) {
        ctx.fillStyle = 'rgba(255,255,255,0.05)';
        const px = x * cell + cell * (0.2 + speckle(x, y, 5) * 0.6);
        const py = y * cell + cell * (0.2 + speckle(x, y, 7) * 0.6);
        ctx.beginPath();
        ctx.arc(px, py, Math.max(1.2, cell * 0.035), 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }
}

function wallSegment(ctx, x1, y1, x2, y2, cell, theme) {
  ctx.lineCap = 'round';
  ctx.strokeStyle = 'rgba(0,0,0,0.45)';
  ctx.lineWidth = cell * 0.24;
  ctx.beginPath();
  ctx.moveTo(x1, y1 + cell * 0.05);
  ctx.lineTo(x2, y2 + cell * 0.05);
  ctx.stroke();
  ctx.strokeStyle = theme.wall;
  ctx.lineWidth = cell * 0.2;
  ctx.beginPath();
  ctx.moveTo(x1, y1);
  ctx.lineTo(x2, y2);
  ctx.stroke();
  ctx.strokeStyle = theme.wallTop;
  ctx.lineWidth = cell * 0.07;
  ctx.beginPath();
  ctx.moveTo(x1, y1 - cell * 0.045);
  ctx.lineTo(x2, y2 - cell * 0.045);
  ctx.stroke();
}

function drawWalls(ctx, state, cell) {
  const { maze, theme } = state;
  for (let y = 0; y < maze.rows; y++) {
    for (let x = 0; x < maze.cols; x++) {
      const walls = maze.walls[cellIndex(maze, x, y)];
      const px = x * cell;
      const py = y * cell;
      if (walls & DIR.north.bit) wallSegment(ctx, px, py, px + cell, py, cell, theme);
      if (walls & DIR.west.bit) wallSegment(ctx, px, py, px, py + cell, cell, theme);
      if (x === maze.cols - 1 && (walls & DIR.east.bit)) {
        wallSegment(ctx, px + cell, py, px + cell, py + cell, cell, theme);
      }
      if (y === maze.rows - 1 && (walls & DIR.south.bit)) {
        wallSegment(ctx, px, py + cell, px + cell, py + cell, cell, theme);
      }
    }
  }
}

function drawTrailAndHint(ctx, state, cell, now) {
  for (const dot of state.trail) {
    ctx.fillStyle = `rgba(255,240,200,${0.13 * dot.a})`;
    ctx.beginPath();
    ctx.arc((dot.x + 0.5) * cell, (dot.y + 0.5) * cell, cell * 0.055, 0, Math.PI * 2);
    ctx.fill();
  }
  if (state.hintPath && now < state.hintUntil) {
    const fade = Math.min(1, (state.hintUntil - now) / 600);
    ctx.fillStyle = `rgba(255,217,122,${0.85 * fade})`;
    state.hintPath.forEach((p, i) => {
      const pulse = 0.1 + 0.035 * Math.sin(now / 180 - i * 0.7);
      ctx.beginPath();
      ctx.arc((p.x + 0.5) * cell, (p.y + 0.5) * cell, cell * pulse, 0, Math.PI * 2);
      ctx.fill();
    });
  }
}

function drawShard(ctx, x, y, cell, now) {
  const bob = Math.sin(now / 420 + x * 1.7 + y) * cell * 0.05;
  const cx = (x + 0.5) * cell;
  const cy = (y + 0.5) * cell + bob;
  const r = cell * 0.21;
  const glow = ctx.createRadialGradient(cx, cy, 0, cx, cy, cell * 0.55);
  glow.addColorStop(0, 'rgba(255,190,80,0.5)');
  glow.addColorStop(1, 'rgba(255,190,80,0)');
  ctx.fillStyle = glow;
  ctx.fillRect(cx - cell * 0.55, cy - cell * 0.55, cell * 1.1, cell * 1.1);
  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(Math.sin(now / 600 + x) * 0.25);
  ctx.fillStyle = '#ffc95e';
  ctx.beginPath();
  ctx.moveTo(0, -r);
  ctx.lineTo(r * 0.68, 0);
  ctx.lineTo(0, r);
  ctx.lineTo(-r * 0.68, 0);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = '#fff0c2';
  ctx.beginPath();
  ctx.moveTo(0, -r);
  ctx.lineTo(r * 0.68, 0);
  ctx.lineTo(0, 0);
  ctx.lineTo(-r * 0.68, 0);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

function drawFlask(ctx, x, y, cell, now) {
  const cx = (x + 0.5) * cell;
  const cy = (y + 0.55) * cell + Math.sin(now / 500 + x * 2) * cell * 0.03;
  const w = cell * 0.3;
  const h = cell * 0.42;
  ctx.fillStyle = '#2ec4b6';
  roundRect(ctx, cx - w / 2, cy - h / 2, w, h, w * 0.4);
  ctx.fill();
  ctx.fillStyle = '#b8fff4';
  roundRect(ctx, cx - w / 2 + 2, cy - h * 0.1, w - 4, h * 0.34, w * 0.3);
  ctx.fill();
  ctx.fillStyle = '#8a5a33';
  ctx.fillRect(cx - w * 0.18, cy - h / 2 - cell * 0.1, w * 0.36, cell * 0.12);
}

function drawKey(ctx, x, y, cell, now) {
  const cx = (x + 0.5) * cell;
  const cy = (y + 0.5) * cell + Math.sin(now / 380) * cell * 0.05;
  const glow = ctx.createRadialGradient(cx, cy, 0, cx, cy, cell * 0.6);
  glow.addColorStop(0, 'rgba(255,215,110,0.55)');
  glow.addColorStop(1, 'rgba(255,215,110,0)');
  ctx.fillStyle = glow;
  ctx.fillRect(cx - cell * 0.6, cy - cell * 0.6, cell * 1.2, cell * 1.2);
  ctx.strokeStyle = '#ffd166';
  ctx.lineWidth = Math.max(2.5, cell * 0.09);
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.arc(cx - cell * 0.16, cy, cell * 0.15, 0, Math.PI * 2);
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(cx - cell * 0.03, cy);
  ctx.lineTo(cx + cell * 0.3, cy);
  ctx.moveTo(cx + cell * 0.2, cy);
  ctx.lineTo(cx + cell * 0.2, cy + cell * 0.16);
  ctx.moveTo(cx + cell * 0.3, cy);
  ctx.lineTo(cx + cell * 0.3, cy + cell * 0.2);
  ctx.stroke();
}

function drawExit(ctx, state, cell, now) {
  const { exit, theme } = state;
  const cx = (exit.x + 0.5) * cell;
  const cy = (exit.y + 0.5) * cell;
  const pulse = 0.75 + 0.25 * Math.sin(now / 450);
  const glow = ctx.createRadialGradient(cx, cy, 0, cx, cy, cell * 1.15);
  glow.addColorStop(0, `rgba(255,225,150,${0.75 * pulse})`);
  glow.addColorStop(1, 'rgba(255,225,150,0)');
  ctx.fillStyle = glow;
  ctx.fillRect(cx - cell * 1.15, cy - cell * 1.15, cell * 2.3, cell * 2.3);
  // Stone arch with light spilling out.
  ctx.fillStyle = theme.wallTop;
  roundRect(ctx, cx - cell * 0.34, cy - cell * 0.42, cell * 0.68, cell * 0.84, cell * 0.3);
  ctx.fill();
  const door = ctx.createLinearGradient(cx, cy - cell * 0.4, cx, cy + cell * 0.42);
  door.addColorStop(0, '#fff6d8');
  door.addColorStop(1, '#ffb35c');
  ctx.fillStyle = door;
  roundRect(ctx, cx - cell * 0.24, cy - cell * 0.33, cell * 0.48, cell * 0.75, cell * 0.22);
  ctx.fill();
  ctx.fillStyle = 'rgba(120,70,20,0.85)';
  ctx.font = `700 ${Math.max(11, cell * 0.34)}px system-ui, sans-serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('EXIT', cx, cy - cell * 0.02);
  if (state.needsKey && !state.hasKey) {
    ctx.strokeStyle = 'rgba(40,32,24,0.9)';
    ctx.lineWidth = Math.max(2, cell * 0.07);
    ctx.beginPath();
    ctx.moveTo(cx - cell * 0.3, cy - cell * 0.24);
    ctx.lineTo(cx + cell * 0.3, cy + cell * 0.3);
    ctx.moveTo(cx + cell * 0.3, cy - cell * 0.24);
    ctx.lineTo(cx - cell * 0.3, cy + cell * 0.3);
    ctx.stroke();
    ctx.fillStyle = '#3a2f22';
    roundRect(ctx, cx - cell * 0.13, cy + cell * 0.02, cell * 0.26, cell * 0.24, cell * 0.05);
    ctx.fill();
    ctx.strokeStyle = '#3a2f22';
    ctx.beginPath();
    ctx.arc(cx, cy + cell * 0.02, cell * 0.1, Math.PI, 0);
    ctx.stroke();
  }
}

function drawWisp(ctx, wisp, cell, now) {
  const cx = (wisp.fx + 0.5) * cell;
  const cy = (wisp.fy + 0.5) * cell + Math.sin(now / 300 + wisp.phase) * cell * 0.06;
  const r = cell * 0.3;
  const glow = ctx.createRadialGradient(cx, cy, 0, cx, cy, cell * 0.8);
  glow.addColorStop(0, 'rgba(150,120,255,0.55)');
  glow.addColorStop(1, 'rgba(150,120,255,0)');
  ctx.fillStyle = glow;
  ctx.fillRect(cx - cell * 0.8, cy - cell * 0.8, cell * 1.6, cell * 1.6);
  ctx.fillStyle = '#9d8cff';
  ctx.beginPath();
  ctx.moveTo(cx, cy - r * 1.25);
  ctx.quadraticCurveTo(cx + r, cy - r * 0.2, cx + r * 0.72, cy + r * 0.85);
  ctx.quadraticCurveTo(cx + r * 0.3, cy + r * 0.45, cx, cy + r * 0.95);
  ctx.quadraticCurveTo(cx - r * 0.3, cy + r * 0.45, cx - r * 0.72, cy + r * 0.85);
  ctx.quadraticCurveTo(cx - r, cy - r * 0.2, cx, cy - r * 1.25);
  ctx.fill();
  ctx.fillStyle = '#1c1440';
  for (const side of [-1, 1]) {
    ctx.beginPath();
    ctx.arc(cx + side * r * 0.34, cy - r * 0.12, r * 0.13, 0, Math.PI * 2);
    ctx.fill();
  }
}

function drawKeeper(ctx, state, cell, now) {
  const p = state.player;
  const bob = p.moving ? Math.abs(Math.sin(now / 90)) * cell * 0.045 : Math.sin(now / 600) * cell * 0.02;
  const cx = (p.fx + 0.5) * cell;
  const cy = (p.fy + 0.5) * cell - bob;
  const r = cell * 0.31;
  ctx.fillStyle = 'rgba(0,0,0,0.35)';
  ctx.beginPath();
  ctx.ellipse(cx, cy + r * 1.05, r * 0.85, r * 0.3, 0, 0, Math.PI * 2);
  ctx.fill();
  // Cloak
  ctx.fillStyle = '#e4572e';
  ctx.beginPath();
  ctx.moveTo(cx, cy - r * 1.15);
  ctx.quadraticCurveTo(cx + r * 1.05, cy - r * 0.1, cx + r * 0.92, cy + r * 1.02);
  ctx.quadraticCurveTo(cx, cy + r * 0.72, cx - r * 0.92, cy + r * 1.02);
  ctx.quadraticCurveTo(cx - r * 1.05, cy - r * 0.1, cx, cy - r * 1.15);
  ctx.fill();
  ctx.fillStyle = '#c7431f';
  ctx.beginPath();
  ctx.arc(cx, cy - r * 0.52, r * 0.66, Math.PI, 0);
  ctx.quadraticCurveTo(cx + r * 0.66, cy + r * 0.1, cx, cy + r * 0.1);
  ctx.quadraticCurveTo(cx - r * 0.66, cy + r * 0.1, cx - r * 0.66, cy - r * 0.52);
  ctx.fill();
  // Face
  ctx.fillStyle = '#ffd9b3';
  ctx.beginPath();
  ctx.arc(cx + p.faceX * r * 0.14, cy - r * 0.42, r * 0.44, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#33231a';
  for (const side of [-1, 1]) {
    ctx.beginPath();
    ctx.arc(cx + p.faceX * r * 0.2 + side * r * 0.17, cy - r * 0.46, r * 0.07, 0, Math.PI * 2);
    ctx.fill();
  }
  // Lantern, held toward the facing direction.
  const lx = cx + (p.faceX || 0.7) * r * 1.15;
  const ly = cy + r * 0.28 + Math.sin(now / 240) * cell * 0.02;
  const flame = ctx.createRadialGradient(lx, ly, 0, lx, ly, cell * 0.5);
  flame.addColorStop(0, 'rgba(255,220,140,0.95)');
  flame.addColorStop(1, 'rgba(255,220,140,0)');
  ctx.fillStyle = flame;
  ctx.fillRect(lx - cell * 0.5, ly - cell * 0.5, cell, cell);
  ctx.strokeStyle = '#5a3a1a';
  ctx.lineWidth = Math.max(1.6, cell * 0.045);
  roundRect(ctx, lx - r * 0.3, ly - r * 0.38, r * 0.6, r * 0.76, r * 0.16);
  ctx.stroke();
  ctx.fillStyle = '#ffdf8e';
  ctx.beginPath();
  ctx.arc(lx, ly, r * 0.2, 0, Math.PI * 2);
  ctx.fill();
}

function drawFog(ctx, state, cell, size) {
  const { maze, theme, player, explored } = state;
  const torch = state.torchNow;
  for (let y = 0; y < maze.rows; y++) {
    for (let x = 0; x < maze.cols; x++) {
      const d = Math.hypot(x - player.fx, y - player.fy);
      let alpha;
      if (d < torch) alpha = Math.max(0, (d / torch - 0.5)) * 0.62;
      else if (explored[cellIndex(maze, x, y)]) alpha = Math.min(0.52, 0.3 + (d - torch) * 0.04);
      else alpha = 0.9;
      if (alpha <= 0.01) continue;
      ctx.fillStyle = hexWithAlpha(theme.fog, alpha);
      ctx.fillRect(x * cell - 0.5, y * cell - 0.5, cell + 1, cell + 1);
    }
  }
  // Warm torch halo over the keeper.
  const cx = (player.fx + 0.5) * cell;
  const cy = (player.fy + 0.5) * cell;
  const halo = ctx.createRadialGradient(cx, cy, 0, cx, cy, torch * cell);
  halo.addColorStop(0, 'rgba(255,205,110,0.20)');
  halo.addColorStop(0.7, 'rgba(255,180,90,0.06)');
  halo.addColorStop(1, 'rgba(255,180,90,0)');
  ctx.fillStyle = halo;
  ctx.fillRect(0, 0, size, size);
}

function hexWithAlpha(hex, alpha) {
  const n = parseInt(hex.slice(1), 16);
  return `rgba(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255},${alpha.toFixed(3)})`;
}

function drawParticles(ctx, state, cell) {
  for (const p of state.particles) {
    ctx.globalAlpha = Math.max(0, p.life / p.maxLife);
    ctx.fillStyle = p.color;
    ctx.beginPath();
    ctx.arc(p.x * cell, p.y * cell, p.size * cell, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
  ctx.textAlign = 'center';
  for (const f of state.floaters) {
    ctx.globalAlpha = Math.max(0, f.life / f.maxLife);
    ctx.fillStyle = f.color;
    ctx.font = `800 ${Math.max(13, cell * 0.42)}px system-ui, sans-serif`;
    ctx.fillText(f.text, f.x * cell, f.y * cell);
  }
  ctx.globalAlpha = 1;
}

export function drawScene(ctx, size, state, now) {
  const cell = size / state.maze.cols;
  ctx.save();
  if (state.shake > 0) {
    const mag = state.shake * cell * 0.12;
    ctx.translate((Math.random() - 0.5) * mag, (Math.random() - 0.5) * mag);
  }
  drawFloors(ctx, state, cell);
  drawTrailAndHint(ctx, state, cell, now);
  for (const shard of state.shards) if (!shard.taken) drawShard(ctx, shard.x, shard.y, cell, now);
  for (const flask of state.flasks) if (!flask.taken) drawFlask(ctx, flask.x, flask.y, cell, now);
  if (state.keyCell && !state.hasKey) drawKey(ctx, state.keyCell.x, state.keyCell.y, cell, now);
  drawExit(ctx, state, cell, now);
  drawWalls(ctx, state, cell);
  for (const wisp of state.wisps) drawWisp(ctx, wisp, cell, now);
  drawKeeper(ctx, state, cell, now);
  drawFog(ctx, state, cell, size);
  // The exit's beacon and the key's glint stay findable through the dark.
  drawExitBeacon(ctx, state, cell, now);
  if (state.keyCell && !state.hasKey && state.explored[cellIndex(state.maze, state.keyCell.x, state.keyCell.y)]) {
    drawKey(ctx, state.keyCell.x, state.keyCell.y, cell, now);
  }
  drawParticles(ctx, state, cell);
  ctx.restore();
  const vignette = ctx.createRadialGradient(size / 2, size / 2, size * 0.42, size / 2, size / 2, size * 0.78);
  vignette.addColorStop(0, 'rgba(0,0,0,0)');
  vignette.addColorStop(1, 'rgba(0,0,0,0.42)');
  ctx.fillStyle = vignette;
  ctx.fillRect(0, 0, size, size);
}

function drawExitBeacon(ctx, state, cell, now) {
  const { exit } = state;
  const cx = (exit.x + 0.5) * cell;
  const cy = (exit.y + 0.5) * cell;
  const pulse = 0.6 + 0.4 * Math.sin(now / 400);
  const beaconGlow = ctx.createRadialGradient(cx, cy, 0, cx, cy, cell * 1.5);
  beaconGlow.addColorStop(0, `rgba(255,225,150,${0.5 * pulse})`);
  beaconGlow.addColorStop(1, 'rgba(255,225,150,0)');
  ctx.fillStyle = beaconGlow;
  ctx.fillRect(cx - cell * 1.5, cy - cell * 1.5, cell * 3, cell * 3);
  ctx.fillStyle = `rgba(255,225,150,${0.2 * pulse})`;
  ctx.beginPath();
  ctx.moveTo(cx - cell * 0.16, cy);
  ctx.lineTo(cx + cell * 0.16, cy);
  ctx.lineTo(cx + cell * 0.42, cy - cell * 1.7);
  ctx.lineTo(cx - cell * 0.42, cy - cell * 1.7);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = '#ffe9a3';
  ctx.font = `800 ${Math.max(14, cell * 0.52)}px system-ui, sans-serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('★', cx, Math.max(cell * 0.3, cy - cell * 0.66));
}

export function drawMinimap(ctx, size, state, now) {
  const { maze, theme, explored } = state;
  const cell = size / maze.cols;
  ctx.fillStyle = '#0a0f14';
  ctx.fillRect(0, 0, size, size);
  for (let y = 0; y < maze.rows; y++) {
    for (let x = 0; x < maze.cols; x++) {
      if (!explored[cellIndex(maze, x, y)]) continue;
      ctx.fillStyle = (x + y) % 2 === 0 ? '#22384a' : '#1b2f40';
      ctx.fillRect(x * cell, y * cell, cell + 0.5, cell + 0.5);
    }
  }
  ctx.strokeStyle = theme.wallTop;
  ctx.lineWidth = Math.max(1, cell * 0.16);
  ctx.lineCap = 'round';
  ctx.beginPath();
  for (let y = 0; y < maze.rows; y++) {
    for (let x = 0; x < maze.cols; x++) {
      if (!explored[cellIndex(maze, x, y)]) continue;
      const walls = maze.walls[cellIndex(maze, x, y)];
      const px = x * cell;
      const py = y * cell;
      if (walls & DIR.north.bit) { ctx.moveTo(px, py); ctx.lineTo(px + cell, py); }
      if (walls & DIR.west.bit) { ctx.moveTo(px, py); ctx.lineTo(px, py + cell); }
      if (x === maze.cols - 1 && (walls & DIR.east.bit)) { ctx.moveTo(px + cell, py); ctx.lineTo(px + cell, py + cell); }
      if (y === maze.rows - 1 && (walls & DIR.south.bit)) { ctx.moveTo(px, py + cell); ctx.lineTo(px + cell, py + cell); }
    }
  }
  ctx.stroke();
  const dot = (x, y, color, r) => {
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.arc((x + 0.5) * cell, (y + 0.5) * cell, r, 0, Math.PI * 2);
    ctx.fill();
  };
  for (const shard of state.shards) {
    if (!shard.taken && explored[cellIndex(maze, shard.x, shard.y)]) dot(shard.x, shard.y, '#ffc95e', Math.max(1.6, cell * 0.18));
  }
  for (const flask of state.flasks) {
    if (!flask.taken && explored[cellIndex(maze, flask.x, flask.y)]) dot(flask.x, flask.y, '#2ec4b6', Math.max(1.6, cell * 0.18));
  }
  if (state.keyCell && !state.hasKey && explored[cellIndex(maze, state.keyCell.x, state.keyCell.y)]) {
    dot(state.keyCell.x, state.keyCell.y, '#ffd166', Math.max(2, cell * 0.24));
  }
  for (const wisp of state.wisps) {
    const wx = Math.round(wisp.fx);
    const wy = Math.round(wisp.fy);
    if (explored[cellIndex(maze, wx, wy)]) dot(wx, wy, '#b7a6ff', Math.max(2, cell * 0.22));
  }
  // Exit star is always marked: the way out is worth finding, not guessing.
  ctx.fillStyle = '#ffe9a3';
  ctx.font = `800 ${Math.max(11, cell * 0.95)}px system-ui, sans-serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('★', (state.exit.x + 0.5) * cell, (state.exit.y + 0.5) * cell);
  const pulse = 1 + 0.25 * Math.sin(now / 260);
  dot(state.player.fx, state.player.fy, '#ffffff', Math.max(2.4, cell * 0.26) * pulse);
  dot(state.player.fx, state.player.fy, '#e4572e', Math.max(1.6, cell * 0.17) * pulse);
}
