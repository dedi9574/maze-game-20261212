// All drawing for Lantern Deep: the maze board, the lantern light, the
// filling map, the heads-up panels and the title / end overlays.
// The canvas is 1280x480: controls and counters on the left, the maze in
// the middle, the map that fills as you explore on the right.

export const VIEW = { w: 1280, h: 480 };
const BOARD = { x: 292, y: 16, w: 696, h: 448 };
const LEFT = { x: 16, y: 16, w: 260, h: 448 };
const RIGHT = { x: 1004, y: 16, w: 260, h: 448 };

const INK = '#f3e9d2';
const DIM = '#9fb0d8';
const GOLD = '#ffc94d';
const TEAL = '#3fd9c0';

export function mazeGeometry(maze) {
  const cell = Math.min(BOARD.w / maze.cols, BOARD.h / maze.rows);
  const w = cell * maze.cols;
  const h = cell * maze.rows;
  return { cell, ox: BOARD.x + (BOARD.w - w) / 2, oy: BOARD.y + (BOARD.h - h) / 2, w, h };
}

export function formatTime(seconds) {
  const s = Math.max(0, Math.ceil(seconds));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}

function panel(ctx, r, title) {
  ctx.fillStyle = '#131c38';
  ctx.strokeStyle = '#2c3d6e';
  ctx.lineWidth = 2;
  roundRect(ctx, r.x, r.y, r.w, r.h, 12);
  ctx.fill(); ctx.stroke();
  if (title) {
    ctx.fillStyle = GOLD;
    ctx.font = 'bold 15px Georgia, serif';
    ctx.textAlign = 'left';
    ctx.fillText(title, r.x + 16, r.y + 28);
  }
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

function stat(ctx, x, y, label, value, colour = INK) {
  ctx.fillStyle = DIM;
  ctx.font = 'bold 11px Verdana, sans-serif';
  ctx.textAlign = 'left';
  ctx.fillText(label, x, y);
  ctx.fillStyle = colour;
  ctx.font = 'bold 24px Verdana, sans-serif';
  ctx.fillText(value, x, y + 26);
}

function drawKeyIcon(ctx, x, y, got) {
  ctx.strokeStyle = got ? GOLD : '#46598c';
  ctx.fillStyle = got ? GOLD : '#46598c';
  ctx.lineWidth = 3;
  ctx.beginPath(); ctx.arc(x, y, 6, 0, Math.PI * 2); ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(x + 5, y + 4); ctx.lineTo(x + 15, y + 13);
  ctx.moveTo(x + 11, y + 9); ctx.lineTo(x + 15, y + 6);
  ctx.stroke();
}

function drawGemIcon(ctx, x, y, colour = TEAL) {
  ctx.fillStyle = colour;
  ctx.beginPath();
  ctx.moveTo(x, y - 8); ctx.lineTo(x + 6, y); ctx.lineTo(x, y + 9); ctx.lineTo(x - 6, y);
  ctx.closePath(); ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,.75)';
  ctx.beginPath(); ctx.arc(x - 2, y - 3, 1.8, 0, Math.PI * 2); ctx.fill();
}

function drawLeftPanel(ctx, state) {
  panel(ctx, LEFT, 'LANTERN DEEP');
  const x = LEFT.x + 16;
  ctx.fillStyle = INK;
  ctx.font = 'italic 14px Georgia, serif';
  wrapText(ctx, state.level.name, x, LEFT.y + 52, LEFT.w - 32, 18);

  const oilFrac = Math.max(0, state.oil / state.level.oil);
  stat(ctx, x, LEFT.y + 104, 'LANTERN OIL (TIME LEFT)', formatTime(state.oil),
    state.oil < 30 ? '#ff7a6b' : INK);
  ctx.fillStyle = '#0b1020';
  roundRect(ctx, x, LEFT.y + 140, LEFT.w - 32, 12, 6); ctx.fill();
  ctx.fillStyle = oilFrac < 0.2 ? '#ff7a6b' : GOLD;
  if (oilFrac > 0) { roundRect(ctx, x, LEFT.y + 140, (LEFT.w - 32) * oilFrac, 12, 6); ctx.fill(); }

  stat(ctx, x, LEFT.y + 182, 'RUN TIME', formatTime(state.elapsed));
  stat(ctx, x + 118, LEFT.y + 182, 'STEPS', String(state.steps));

  ctx.fillStyle = DIM;
  ctx.font = 'bold 11px Verdana, sans-serif';
  ctx.fillText(state.gateOpen ? 'GATE OPEN — RUN FOR THE EXIT!' : 'BRASS KEYS FOR THE GATE', x, LEFT.y + 246);
  for (let i = 0; i < state.level.keys; i++) {
    drawKeyIcon(ctx, x + 10 + i * 34, LEFT.y + 266, i < state.keysHeld);
  }
  drawGemIcon(ctx, x + 150, LEFT.y + 266);
  ctx.fillStyle = INK;
  ctx.font = 'bold 17px Verdana, sans-serif';
  ctx.fillText(`${state.gemsGot}/${state.level.gems}`, x + 164, LEFT.y + 272);

  stat(ctx, x, LEFT.y + 306, 'SCORE', String(state.score));
  stat(ctx, x + 118, LEFT.y + 306, 'CHALK', `${state.chalkLeft} marks`);

  ctx.fillStyle = DIM;
  ctx.font = '12.5px Verdana, sans-serif';
  const lines = [
    'Move: WASD / arrow keys',
    'Mouse: click a corridor to walk there',
    'Shift: hurry   Space: chalk mark',
    'R: restart depth   M: mute',
    'P: pause / resume',
  ];
  lines.forEach((line, i) => ctx.fillText(line, x, LEFT.y + 366 + i * 18));
}

function wrapText(ctx, text, x, y, maxWidth, lineHeight) {
  const words = text.split(' ');
  let line = '';
  let yy = y;
  for (const word of words) {
    const trial = line ? `${line} ${word}` : word;
    if (ctx.measureText(trial).width > maxWidth && line) {
      ctx.fillText(line, x, yy); yy += lineHeight; line = word;
    } else line = trial;
  }
  if (line) ctx.fillText(line, x, yy);
  return yy;
}

function drawMaze(ctx, state, t) {
  const { maze } = state;
  const g = mazeGeometry(maze);
  ctx.fillStyle = '#0d1430';
  roundRect(ctx, BOARD.x - 6, BOARD.y - 6, BOARD.w + 12, BOARD.h + 12, 12); ctx.fill();

  for (const cell of maze.cells) {
    const px = g.ox + cell.x * g.cell;
    const py = g.oy + cell.y * g.cell;
    const explored = state.explored.has(`${cell.x},${cell.y}`);
    // Checkerboard stone floors; unexplored stone stays in blue shadow.
    const checker = (cell.x + cell.y) % 2 === 0;
    ctx.fillStyle = explored ? (checker ? '#2a3560' : '#242f57') : (checker ? '#141d3d' : '#111936');
    ctx.fillRect(px, py, g.cell + 0.5, g.cell + 0.5);
  }

  // The clicked-route dots, so mouse walking reads at a glance.
  ctx.fillStyle = 'rgba(63,217,192,.85)';
  for (const step of state.route) {
    ctx.beginPath();
    ctx.arc(g.ox + (step.x + 0.5) * g.cell, g.oy + (step.y + 0.5) * g.cell, 3, 0, Math.PI * 2);
    ctx.fill();
  }

  // Chalk marks the player dropped to remember a junction.
  ctx.strokeStyle = '#ffffff';
  ctx.lineWidth = 2.4;
  for (const key of state.chalk) {
    const [cx, cy] = key.split(',').map(Number);
    const px = g.ox + (cx + 0.5) * g.cell;
    const py = g.oy + (cy + 0.5) * g.cell;
    const r = g.cell * 0.22;
    ctx.beginPath();
    ctx.moveTo(px - r, py - r); ctx.lineTo(px + r, py + r);
    ctx.moveTo(px + r, py - r); ctx.lineTo(px - r, py + r);
    ctx.stroke();
  }

  for (const gem of state.gems) {
    if (gem.got) continue;
    const bob = Math.sin(t * 3 + gem.x) * 2;
    drawGemIcon(ctx, g.ox + (gem.x + 0.5) * g.cell, g.oy + (gem.y + 0.5) * g.cell + bob);
  }
  for (const key of state.keys) {
    if (key.got) continue;
    const bob = Math.sin(t * 2.4 + key.y) * 2;
    drawKeyIcon(ctx, g.ox + (key.x + 0.38) * g.cell, g.oy + (key.y + 0.42) * g.cell + bob, true);
  }

  drawExit(ctx, state, g, t);

  // Walls last among the stonework, thick and pale so corridors read instantly.
  ctx.strokeStyle = '#8fa5dd';
  ctx.lineCap = 'round';
  for (const cell of maze.cells) {
    const px = g.ox + cell.x * g.cell;
    const py = g.oy + cell.y * g.cell;
    const explored = state.explored.has(`${cell.x},${cell.y}`);
    ctx.strokeStyle = explored ? '#a9bdf0' : '#3d4f86';
    ctx.lineWidth = Math.max(3, g.cell * 0.14);
    ctx.beginPath();
    if (cell.walls.n) { ctx.moveTo(px, py); ctx.lineTo(px + g.cell, py); }
    if (cell.walls.w) { ctx.moveTo(px, py); ctx.lineTo(px, py + g.cell); }
    if (cell.y === maze.rows - 1 && cell.walls.s) { ctx.moveTo(px, py + g.cell); ctx.lineTo(px + g.cell, py + g.cell); }
    if (cell.x === maze.cols - 1 && cell.walls.e) { ctx.moveTo(px + g.cell, py); ctx.lineTo(px + g.cell, py + g.cell); }
    ctx.stroke();
  }

  for (const wisp of state.wisps) drawWisp(ctx, g, wisp, t);
  drawPlayer(ctx, state, g, t);
}

function drawExit(ctx, state, g, t) {
  const { exit } = state;
  const px = g.ox + exit.x * g.cell;
  const py = g.oy + exit.y * g.cell;
  const pulse = 0.65 + 0.35 * Math.sin(t * 4);
  ctx.fillStyle = state.gateOpen ? `rgba(255,201,77,${0.35 * pulse + 0.25})` : 'rgba(255,122,107,.28)';
  ctx.fillRect(px + 2, py + 2, g.cell - 4, g.cell - 4);
  ctx.strokeStyle = state.gateOpen ? GOLD : '#ff7a6b';
  ctx.lineWidth = 3;
  ctx.strokeRect(px + 3, py + 3, g.cell - 6, g.cell - 6);
  // Gate bars while locked; a shining archway once every key is held.
  if (!state.gateOpen) {
    ctx.strokeStyle = '#e8ecf7';
    ctx.lineWidth = 2.4;
    for (let i = 1; i <= 3; i++) {
      ctx.beginPath();
      ctx.moveTo(px + (g.cell * i) / 4, py + 4);
      ctx.lineTo(px + (g.cell * i) / 4, py + g.cell - 4);
      ctx.stroke();
    }
  } else {
    ctx.fillStyle = '#fff3cf';
    ctx.beginPath();
    ctx.arc(px + g.cell / 2, py + g.cell / 2, g.cell * 0.2 * pulse + 3, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.fillStyle = state.gateOpen ? GOLD : '#ffb3a7';
  ctx.font = `bold ${Math.max(10, g.cell * 0.34)}px Verdana, sans-serif`;
  ctx.textAlign = 'center';
  ctx.fillText('EXIT', px + g.cell / 2, py - 5);
  ctx.textAlign = 'left';
}

function drawWisp(ctx, g, wisp, t) {
  const px = g.ox + (wisp.gx + 0.5) * g.cell;
  const py = g.oy + (wisp.gy + 0.5) * g.cell + Math.sin(t * 5 + wisp.phase) * 2;
  const r = g.cell * 0.3;
  const glow = ctx.createRadialGradient(px, py, 1, px, py, r * 2.4);
  glow.addColorStop(0, 'rgba(196,140,255,.85)');
  glow.addColorStop(1, 'rgba(196,140,255,0)');
  ctx.fillStyle = glow;
  ctx.beginPath(); ctx.arc(px, py, r * 2.4, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#c48cff';
  ctx.beginPath();
  ctx.moveTo(px, py - r * 1.25);
  ctx.quadraticCurveTo(px + r, py - r * 0.2, px + r * 0.7, py + r * 0.8);
  ctx.quadraticCurveTo(px, py + r * 0.35, px - r * 0.7, py + r * 0.8);
  ctx.quadraticCurveTo(px - r, py - r * 0.2, px, py - r * 1.25);
  ctx.fill();
  ctx.fillStyle = '#1b1030';
  ctx.beginPath(); ctx.arc(px - r * 0.32, py - r * 0.1, 2.2, 0, Math.PI * 2); ctx.fill();
  ctx.beginPath(); ctx.arc(px + r * 0.32, py - r * 0.1, 2.2, 0, Math.PI * 2); ctx.fill();
}

function drawPlayer(ctx, state, g, t) {
  const p = state.player;
  const px = g.ox + (p.gx + 0.5) * g.cell;
  const py = g.oy + (p.gy + 0.5) * g.cell;
  // Lantern light: a warm pool that makes the explored stone feel lit.
  const flicker = 1 + Math.sin(t * 9) * 0.04;
  const glow = ctx.createRadialGradient(px, py, 2, px, py, g.cell * 3.1 * flicker);
  glow.addColorStop(0, 'rgba(255,205,110,.42)');
  glow.addColorStop(0.55, 'rgba(255,180,80,.14)');
  glow.addColorStop(1, 'rgba(255,180,80,0)');
  ctx.fillStyle = glow;
  ctx.beginPath(); ctx.arc(px, py, g.cell * 3.1 * flicker, 0, Math.PI * 2); ctx.fill();

  const r = g.cell * 0.34;
  ctx.fillStyle = '#173a5e'; // cloak
  ctx.beginPath(); ctx.arc(px, py + r * 0.25, r, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#f2c79b'; // face
  ctx.beginPath(); ctx.arc(px, py - r * 0.28, r * 0.58, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#7a4a21'; // hood brim
  ctx.beginPath(); ctx.arc(px, py - r * 0.52, r * 0.72, Math.PI, Math.PI * 2); ctx.fill();
  // The lantern itself, held toward the facing direction.
  const lx = px + p.faceX * r * 1.25;
  const ly = py + p.faceY * r * 1.25 + r * 0.2;
  ctx.fillStyle = '#3a2c14';
  ctx.fillRect(lx - 4, ly - 6, 8, 12);
  ctx.fillStyle = GOLD;
  ctx.fillRect(lx - 2.6, ly - 3.6, 5.2, 7.2);
}

function drawRightPanel(ctx, state, t) {
  panel(ctx, RIGHT, 'MAP — FILLS AS YOU GO');
  const { maze } = state;
  const mapX = RIGHT.x + 16;
  const mapY = RIGHT.y + 44;
  const mapW = RIGHT.w - 32;
  const cell = Math.min(mapW / maze.cols, 176 / maze.rows);
  const ox = mapX + (mapW - cell * maze.cols) / 2;
  ctx.fillStyle = '#0b1020';
  roundRect(ctx, mapX - 4, mapY - 4, mapW + 8, cell * maze.rows + 8, 8); ctx.fill();
  for (const c of maze.cells) {
    const explored = state.explored.has(`${c.x},${c.y}`);
    ctx.fillStyle = explored ? '#51639f' : '#1a2447';
    ctx.fillRect(ox + c.x * cell + 0.5, mapY + c.y * cell + 0.5, cell - 1, cell - 1);
  }
  const dot = (cx, cy, colour, r = 3.4) => {
    ctx.fillStyle = colour;
    ctx.beginPath();
    ctx.arc(ox + (cx + 0.5) * cell, mapY + (cy + 0.5) * cell, r, 0, Math.PI * 2);
    ctx.fill();
  };
  for (const key of state.keys) if (!key.got && state.explored.has(`${key.x},${key.y}`)) dot(key.x, key.y, GOLD);
  dot(state.exit.x, state.exit.y, state.gateOpen ? GOLD : '#ff7a6b', 4.4);
  dot(state.player.gx, state.player.gy, '#ffffff', 4);
  const pct = Math.round((state.explored.size / maze.cells.length) * 100);
  ctx.fillStyle = INK;
  ctx.font = 'bold 14px Verdana, sans-serif';
  ctx.fillText(`Explored ${pct}% of this depth`, mapX, mapY + cell * maze.rows + 26);

  // Compass needle toward the exit: direction only, the route is your problem.
  const cx = RIGHT.x + 52;
  const cy = RIGHT.y + 318;
  ctx.strokeStyle = '#2c3d6e';
  ctx.lineWidth = 2;
  ctx.beginPath(); ctx.arc(cx, cy, 34, 0, Math.PI * 2); ctx.stroke();
  const angle = Math.atan2(state.exit.y - state.player.gy, state.exit.x - state.player.gx);
  ctx.strokeStyle = state.gateOpen ? GOLD : '#ff7a6b';
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.moveTo(cx - Math.cos(angle) * 12, cy - Math.sin(angle) * 12);
  ctx.lineTo(cx + Math.cos(angle) * 28, cy + Math.sin(angle) * 28);
  ctx.stroke();
  ctx.fillStyle = DIM;
  ctx.font = 'bold 11px Verdana, sans-serif';
  ctx.fillText('EXIT', cx - 13, cy - 42);
  ctx.fillStyle = INK;
  ctx.font = '13px Georgia, serif';
  const objective = state.gateOpen
    ? 'The gate stands open. Reach the EXIT before the oil runs out!'
    : `Find ${state.level.keys - state.keysHeld} more brass key${state.level.keys - state.keysHeld === 1 ? '' : 's'} to open the exit gate.`;
  wrapText(ctx, objective, RIGHT.x + 102, RIGHT.y + 292, 142, 18);

  ctx.fillStyle = DIM;
  ctx.font = '12.5px Verdana, sans-serif';
  const legend = [
    ['#ffffff', 'you, with the lantern'],
    [GOLD, 'brass key / open gate'],
    [TEAL, 'gem, worth 150'],
    ['#c48cff', 'wisp: touch costs 10s of oil'],
  ];
  legend.forEach(([colour, label], i) => {
    const y = RIGHT.y + 382 + i * 18;
    ctx.fillStyle = colour;
    ctx.beginPath(); ctx.arc(mapX + 6, y - 4, 4.5, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = DIM;
    ctx.fillText(label, mapX + 18, y);
  });
  void t;
}

function overlay(ctx, title, lines, prompt) {
  ctx.fillStyle = 'rgba(7,10,24,.72)';
  ctx.fillRect(BOARD.x, BOARD.y, BOARD.w, BOARD.h);
  const cx = BOARD.x + BOARD.w / 2;
  ctx.textAlign = 'center';
  ctx.fillStyle = GOLD;
  ctx.font = 'bold 46px Georgia, serif';
  ctx.fillText(title, cx, 168);
  ctx.fillStyle = INK;
  ctx.font = '17px Georgia, serif';
  lines.forEach((line, i) => ctx.fillText(line, cx, 210 + i * 26));
  ctx.fillStyle = TEAL;
  ctx.font = 'bold 18px Verdana, sans-serif';
  ctx.fillText(prompt, cx, 210 + lines.length * 26 + 34);
  ctx.textAlign = 'left';
}

export function drawGame(ctx, state, t) {
  ctx.fillStyle = '#0b1020';
  ctx.fillRect(0, 0, VIEW.w, VIEW.h);
  drawLeftPanel(ctx, state);
  drawMaze(ctx, state, t);
  drawRightPanel(ctx, state, t);

  if (state.message && state.messageT > 0) {
    ctx.textAlign = 'center';
    ctx.font = 'bold 19px Georgia, serif';
    const w = ctx.measureText(state.message).width + 36;
    ctx.fillStyle = 'rgba(10,14,32,.88)';
    roundRect(ctx, 640 - w / 2, 424, w, 34, 17); ctx.fill();
    ctx.strokeStyle = GOLD; ctx.lineWidth = 1.6; ctx.stroke();
    ctx.fillStyle = INK;
    ctx.fillText(state.message, 640, 447);
    ctx.textAlign = 'left';
  }

  if (state.paused && state.screen === 'play') {
    overlay(ctx, 'PAUSED', [
      'The lantern holds its breath — oil and wisps are frozen.',
      `${state.level.name} · oil left ${formatTime(state.oil)} · score ${state.score}`,
    ], 'Press P to resume');
  } else if (state.screen === 'title') {
    overlay(ctx, 'LANTERN DEEP', [
      'Five depths of maze, one lantern, and oil that never stops burning.',
      'Find the brass keys, open the gate, and reach the EXIT in time.',
      'Your map fills in as you explore. Wisps steal your oil. Chalk remembers.',
    ], 'Press ENTER or click to descend');
  } else if (state.screen === 'clear') {
    overlay(ctx, 'DEPTH CLEARED!', [
      `${state.level.name} — in ${formatTime(state.elapsed)}, ${state.steps} steps.`,
      `Score so far: ${state.score}`,
    ], 'Press ENTER for the next depth');
  } else if (state.screen === 'win') {
    overlay(ctx, 'YOU ESCAPED THE DEEP!', [
      `All five depths cleared. Final score: ${state.score}`,
      `Total steps: ${state.totalSteps}   Gems gathered: ${state.totalGems}`,
    ], 'Press ENTER to play again');
  } else if (state.screen === 'lose') {
    overlay(ctx, 'THE LANTERN WENT OUT', [
      `Darkness took ${state.level.name}.`,
      `Score: ${state.score}   Steps: ${state.steps}`,
    ], 'Press ENTER to try this depth again');
  }
}
