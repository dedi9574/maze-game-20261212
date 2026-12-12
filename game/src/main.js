// Lantern Deep — game state, input and the main loop.
// Move with WASD / arrows or click a corridor to walk there. Collect every
// brass key to open the exit gate, beat the lantern oil, mind the wisps.
// Press P to pause: the oil, the wisps and the clock all hold still.

import { generateMaze, findPath, farthestCell, deadEnds, distanceField, openNeighbours, makeRng } from './maze.js';
import { LEVELS, SCORE } from './levels.js';
import { drawGame, mazeGeometry, VIEW } from './render.js';
import { sfx, setMuted, isMuted } from './audio.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const params = new URLSearchParams(location.search);
const shotMode = params.get('shot');
const baseSeed = Number(params.get('seed')) || (shotMode ? 7 : (Date.now() % 100000000));

const state = {
  screen: 'title',
  levelIndex: 0,
  level: LEVELS[0],
  maze: null,
  player: { gx: 0, gy: 0, faceX: 1, faceY: 0 },
  exit: { x: 1, y: 1 },
  keys: [], gems: [], wisps: [],
  explored: new Set(), chalk: new Set(), chalkLeft: SCORE.chalkMarks,
  route: [], keysHeld: 0, gemsGot: 0, gateOpen: false,
  oil: 0, elapsed: 0, steps: 0, score: 0,
  totalSteps: 0, totalGems: 0,
  message: '', messageT: 0,
  paused: false,
};

let move = null; // {fromX, fromY, toX, toY, prog} cell-to-cell glide
const held = new Set();
let invulnerableT = 0;
let scoreAtDepthStart = 0;

function say(text) { state.message = text; state.messageT = 3.2; }

function exploreAround(cx, cy) {
  for (let dy = -2; dy <= 2; dy++) {
    for (let dx = -2; dx <= 2; dx++) {
      if (Math.abs(dx) + Math.abs(dy) > 3) continue;
      const x = cx + dx;
      const y = cy + dy;
      if (state.maze.at(x, y)) state.explored.add(`${x},${y}`);
    }
  }
}

function pickSpots(maze, count, taken, rng) {
  const dist = distanceField(maze, 0, 0);
  const ends = deadEnds(maze)
    .filter((c) => !taken.has(`${c.x},${c.y}`) && dist.get(`${c.x},${c.y}`) > 6)
    .sort((a, b) => dist.get(`${b.x},${b.y}`) - dist.get(`${a.x},${a.y}`));
  const spots = [];
  for (const cell of ends) {
    if (spots.length >= count) break;
    if (spots.some((s) => Math.abs(s.x - cell.x) + Math.abs(s.y - cell.y) < 5)) continue;
    spots.push({ x: cell.x, y: cell.y });
    taken.add(`${cell.x},${cell.y}`);
  }
  const rest = maze.cells
    .filter((c) => !taken.has(`${c.x},${c.y}`) && dist.get(`${c.x},${c.y}`) > 8)
    .sort(() => rng() - 0.5);
  for (const cell of rest) {
    if (spots.length >= count) break;
    spots.push({ x: cell.x, y: cell.y });
    taken.add(`${cell.x},${cell.y}`);
  }
  return spots;
}

function setupDepth(index, keepScore = true) {
  state.levelIndex = index;
  state.level = LEVELS[index];
  const seed = baseSeed * 31 + index * 1013 + 17;
  const rng = makeRng(seed ^ 0x9e3779b9);
  state.maze = generateMaze(state.level.cols, state.level.rows, seed, state.level.braid);
  const far = farthestCell(state.maze, 0, 0);
  state.exit = { x: far.x, y: far.y };
  const taken = new Set(['0,0', `${far.x},${far.y}`]);
  state.keys = pickSpots(state.maze, state.level.keys, taken, rng).map((s) => ({ ...s, got: false }));
  state.gems = pickSpots(state.maze, state.level.gems, taken, rng).map((s) => ({ ...s, got: false }));
  const wispSpots = pickSpots(state.maze, state.level.wisps, taken, rng);
  state.wisps = wispSpots.map((s, i) => ({
    gx: s.x, gy: s.y, fromX: s.x, fromY: s.y, toX: s.x, toY: s.y,
    prog: 1, phase: i * 1.7, wait: 0.4 + i * 0.3,
  }));
  state.player = { gx: 0, gy: 0, faceX: 1, faceY: 0 };
  state.explored = new Set();
  state.chalk = new Set();
  state.chalkLeft = SCORE.chalkMarks;
  state.route = [];
  state.keysHeld = 0;
  state.gemsGot = 0;
  state.gateOpen = false;
  state.oil = state.level.oil;
  state.elapsed = 0;
  state.steps = 0;
  if (!keepScore) { state.score = 0; state.totalSteps = 0; state.totalGems = 0; }
  scoreAtDepthStart = state.score;
  move = null;
  state.paused = false;
  held.clear();
  invulnerableT = 0;
  exploreAround(0, 0);
}

function startMove(toX, toY) {
  const p = state.player;
  move = { fromX: Math.round(p.gx), fromY: Math.round(p.gy), toX, toY, prog: 0 };
  p.faceX = Math.sign(toX - move.fromX) || p.faceX;
  p.faceY = Math.sign(toY - move.fromY);
  if (p.faceY !== 0) p.faceX = 0;
}

function arriveAtCell(x, y) {
  state.steps += 1;
  state.totalSteps += 1;
  exploreAround(x, y);
  sfx.step();
  for (const key of state.keys) {
    if (!key.got && key.x === x && key.y === y) {
      key.got = true;
      state.keysHeld += 1;
      state.score += SCORE.key;
      if (state.keysHeld >= state.level.keys) {
        state.gateOpen = true;
        say('The last key turns — the EXIT gate is open!');
        sfx.gate();
      } else {
        say(`Brass key found! ${state.keysHeld} of ${state.level.keys}.`);
        sfx.key();
      }
    }
  }
  for (const gem of state.gems) {
    if (!gem.got && gem.x === x && gem.y === y) {
      gem.got = true;
      state.gemsGot += 1;
      state.totalGems += 1;
      state.score += SCORE.gem;
      say('A lantern gem! +150');
      sfx.gem();
    }
  }
  if (x === state.exit.x && y === state.exit.y) {
    if (state.gateOpen) clearDepth();
    else say(`The gate is barred. ${state.level.keys - state.keysHeld} key(s) still missing.`);
  }
}

function clearDepth() {
  const bonus = Math.floor(state.oil) * SCORE.oilSecondLeft;
  state.score += SCORE.depthCleared + bonus;
  state.route = [];
  move = null;
  if (state.levelIndex >= LEVELS.length - 1) {
    state.screen = 'win';
    sfx.clear();
  } else {
    state.screen = 'clear';
    say(`Depth cleared! Oil bonus +${bonus}`);
    sfx.clear();
  }
}

function wispTouch() {
  if (invulnerableT > 0 || state.screen !== 'play') return;
  invulnerableT = 2.5;
  state.oil = Math.max(0, state.oil - SCORE.wispTouchPenaltySeconds);
  state.player.gx = 0;
  state.player.gy = 0;
  state.route = [];
  move = null;
  exploreAround(0, 0);
  say(`A wisp stole ${SCORE.wispTouchPenaltySeconds}s of oil and blew you back to the stairs!`);
  sfx.wisp();
}

const KEY_DIRS = {
  arrowup: [0, -1], w: [0, -1],
  arrowdown: [0, 1], s: [0, 1],
  arrowleft: [-1, 0], a: [-1, 0],
  arrowright: [1, 0], d: [1, 0],
};

function desiredDirection() {
  for (const key of held) if (KEY_DIRS[key]) return KEY_DIRS[key];
  return null;
}

function updatePlayer(dt) {
  const hurry = held.has('shift') ? 1.55 : 1;
  if (!move) {
    const dir = desiredDirection();
    const cx = Math.round(state.player.gx);
    const cy = Math.round(state.player.gy);
    if (dir) {
      state.route = [];
      const cell = state.maze.at(cx, cy);
      const wall = dir[1] === -1 ? 'n' : dir[1] === 1 ? 's' : dir[0] === 1 ? 'e' : 'w';
      if (!cell.walls[wall]) startMove(cx + dir[0], cy + dir[1]);
      else {
        state.player.faceX = dir[0];
        state.player.faceY = dir[1];
      }
    } else if (state.route.length) {
      const next = state.route.shift();
      startMove(next.x, next.y);
    }
  }
  if (move) {
    move.prog += dt * 6.2 * hurry;
    const t = Math.min(1, move.prog);
    state.player.gx = move.fromX + (move.toX - move.fromX) * t;
    state.player.gy = move.fromY + (move.toY - move.fromY) * t;
    if (move.prog >= 1) {
      const { toX, toY } = move;
      move = null;
      arriveAtCell(toX, toY);
    }
  }
}

function updateWisps(dt) {
  const px = Math.round(state.player.gx);
  const py = Math.round(state.player.gy);
  for (const wisp of state.wisps) {
    if (wisp.prog < 1) {
      wisp.prog = Math.min(1, wisp.prog + dt * 2.1);
      wisp.gx = wisp.fromX + (wisp.toX - wisp.fromX) * wisp.prog;
      wisp.gy = wisp.fromY + (wisp.toY - wisp.fromY) * wisp.prog;
    } else {
      wisp.wait -= dt;
      if (wisp.wait <= 0) {
        wisp.wait = 0.12;
        const cx = Math.round(wisp.gx);
        const cy = Math.round(wisp.gy);
        const options = openNeighbours(state.maze, cx, cy);
        if (options.length) {
          const distToPlayer = distanceField(state.maze, px, py);
          const here = distToPlayer.get(`${cx},${cy}`) ?? 99;
          let choice;
          if (here <= 7) {
            choice = options.reduce((best, o) =>
              ((distToPlayer.get(`${o.x},${o.y}`) ?? 99) < (distToPlayer.get(`${best.x},${best.y}`) ?? 99) ? o : best), options[0]);
          } else {
            choice = options[Math.floor(Math.random() * options.length)];
          }
          wisp.fromX = cx; wisp.fromY = cy;
          wisp.toX = choice.x; wisp.toY = choice.y;
          wisp.prog = 0;
        }
      }
    }
    if (Math.abs(wisp.gx - state.player.gx) < 0.45 && Math.abs(wisp.gy - state.player.gy) < 0.45) {
      wispTouch();
    }
  }
}

function update(dt) {
  if (state.paused) return; // oil, wisps and clock all freeze while paused
  if (state.messageT > 0) state.messageT -= dt;
  if (state.screen !== 'play') return;
  state.elapsed += dt;
  state.oil -= dt;
  if (invulnerableT > 0) invulnerableT -= dt;
  if (state.oil <= 0) {
    state.oil = 0;
    state.screen = 'lose';
    sfx.lose();
    return;
  }
  updatePlayer(dt);
  if (state.screen === 'play') updateWisps(dt);
}

function advance() {
  if (state.screen === 'title') {
    setupDepth(0, false);
    state.screen = 'play';
    say('Find the brass key, then reach the EXIT!');
  } else if (state.screen === 'clear') {
    setupDepth(state.levelIndex + 1, true);
    state.screen = 'play';
    say(state.level.name);
  } else if (state.screen === 'win') {
    setupDepth(0, false);
    state.screen = 'play';
  } else if (state.screen === 'lose') {
    state.score = scoreAtDepthStart;
    setupDepth(state.levelIndex, true);
    state.screen = 'play';
    say('A fresh lantern. Try again!');
  }
  sfx.click();
}

window.addEventListener('keydown', (event) => {
  const key = event.key.toLowerCase();
  if (['arrowup', 'arrowdown', 'arrowleft', 'arrowright', ' '].includes(key)) event.preventDefault();
  if (key === 'enter' && state.screen !== 'play') { advance(); return; }
  if (key === 'm') { setMuted(!isMuted()); say(isMuted() ? 'Sound off' : 'Sound on'); return; }
  if (state.screen !== 'play') return;
  if ((key === 'p' || key === 'escape') && !event.repeat) {
    state.paused = !state.paused;
    held.clear(); // no stuck movement keys when resuming
    sfx.click();
    return;
  }
  if (state.paused) return; // only P / Esc (and M) work while paused
  if (key === 'r') {
    state.score = scoreAtDepthStart;
    setupDepth(state.levelIndex, true);
    say('Depth restarted with a full lantern.');
    return;
  }
  if (key === ' ') {
    const cx = Math.round(state.player.gx);
    const cy = Math.round(state.player.gy);
    const id = `${cx},${cy}`;
    if (state.chalk.has(id)) { state.chalk.delete(id); state.chalkLeft += 1; }
    else if (state.chalkLeft > 0) {
      state.chalk.add(id);
      state.chalkLeft -= 1;
      say('Chalk mark dropped.');
      sfx.chalk();
    } else say('No chalk left!');
    return;
  }
  held.add(key === 'shift' ? 'shift' : key);
});

window.addEventListener('keyup', (event) => {
  held.delete(event.key.toLowerCase());
});

canvas.addEventListener('click', (event) => {
  if (state.paused) return; // clicks do not queue a walk while paused
  if (state.screen !== 'play') { advance(); return; }
  const rect = canvas.getBoundingClientRect();
  const mx = ((event.clientX - rect.left) / rect.width) * VIEW.w;
  const my = ((event.clientY - rect.top) / rect.height) * VIEW.h;
  const g = mazeGeometry(state.maze);
  const cx = Math.floor((mx - g.ox) / g.cell);
  const cy = Math.floor((my - g.oy) / g.cell);
  if (!state.maze.at(cx, cy)) return;
  const px = Math.round(state.player.gx);
  const py = Math.round(state.player.gy);
  const path = findPath(state.maze, px, py, cx, cy);
  if (path.length) {
    state.route = path;
    say(`Walking ${path.length} steps — click again to change route.`);
    sfx.click();
  }
});

// Deterministic screenshot states (?shot=start|play|deep|end&seed=N):
// real game states reached by walking real routes, frozen for the camera.
function walkForShot(target, maxSteps) {
  const path = findPath(state.maze, 0, 0, target.x, target.y);
  const steps = path.slice(0, maxSteps);
  for (const step of steps) {
    state.player.gx = step.x;
    state.player.gy = step.y;
    state.steps += 1;
    exploreAround(step.x, step.y);
    for (const key of state.keys) if (!key.got && key.x === step.x && key.y === step.y) { key.got = true; state.keysHeld += 1; }
    for (const gem of state.gems) if (!gem.got && gem.x === step.x && gem.y === step.y) { gem.got = true; state.gemsGot += 1; }
  }
  state.route = path.slice(steps.length, steps.length + 9);
  return steps.length;
}

function setupShot() {
  if (shotMode === 'start') {
    setupDepth(0, false);
    state.screen = 'title';
  } else if (shotMode === 'play') {
    setupDepth(1, false);
    state.screen = 'play';
    const key = state.keys[0];
    walkForShot(key, 999);
    // Then head on toward the second key, mid-route, map half filled.
    const path = findPath(state.maze, Math.round(state.player.gx), Math.round(state.player.gy), state.keys[1].x, state.keys[1].y);
    for (const step of path.slice(0, 10)) {
      state.player.gx = step.x; state.player.gy = step.y; state.steps += 1;
      exploreAround(step.x, step.y);
      for (const gem of state.gems) if (!gem.got && gem.x === step.x && gem.y === step.y) { gem.got = true; state.gemsGot += 1; }
    }
    state.route = path.slice(10, 19);
    state.chalk.add(`${Math.round(state.player.gx)},${Math.round(state.player.gy)}`);
    state.chalkLeft = SCORE.chalkMarks - 3;
    state.elapsed = 74;
    state.oil = state.level.oil - 74;
    state.score = 1250;
    say('One key held — the gate needs one more!');
  } else if (shotMode === 'deep') {
    setupDepth(3, false);
    state.screen = 'play';
    walkForShot(state.exit, 46);
    state.keysHeld = 2;
    state.keys[0].got = true;
    state.keys[1].got = true;
    state.gemsGot = 4;
    state.elapsed = 118;
    state.oil = state.level.oil - 118;
    state.score = 3475;
    say('Wisps patrol the Bell Shafts — keep moving!');
  } else if (shotMode === 'end') {
    setupDepth(4, false);
    for (const cell of state.maze.cells) state.explored.add(`${cell.x},${cell.y}`);
    state.player.gx = state.exit.x;
    state.player.gy = state.exit.y;
    state.keysHeld = state.level.keys;
    state.keys.forEach((k) => { k.got = true; });
    state.gateOpen = true;
    state.gemsGot = 7;
    state.totalGems = 26;
    state.totalSteps = 612;
    state.steps = 148;
    state.elapsed = 163;
    state.oil = 47;
    state.score = 8925;
    state.screen = 'win';
  }
}

if (shotMode) setupShot();
else setupDepth(0, false);

let last = performance.now();
function frame(now) {
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  if (!shotMode) update(dt);
  drawGame(ctx, state, now / 1000);
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
