// Maze generation and pathfinding for Lantern Deep.
// A maze is a grid of cells; each cell records which of its four walls stand.

export function makeRng(seed) {
  let s = (seed >>> 0) || 1;
  return function rng() {
    s ^= s << 13; s >>>= 0;
    s ^= s >> 17;
    s ^= s << 5; s >>>= 0;
    return s / 4294967296;
  };
}

export const DIRS = [
  { dx: 0, dy: -1, wall: 'n', opposite: 's' },
  { dx: 1, dy: 0, wall: 'e', opposite: 'w' },
  { dx: 0, dy: 1, wall: 's', opposite: 'n' },
  { dx: -1, dy: 0, wall: 'w', opposite: 'e' },
];

// Recursive-backtracker maze, then a few walls knocked through ("braiding")
// so there are loops: a wrong turn is a detour, not always a dead end.
export function generateMaze(cols, rows, seed, braid = 0.14) {
  const rng = makeRng(seed);
  const cells = [];
  for (let y = 0; y < rows; y++) {
    for (let x = 0; x < cols; x++) {
      cells.push({ x, y, walls: { n: true, e: true, s: true, w: true }, seen: false });
    }
  }
  const at = (x, y) => (x < 0 || y < 0 || x >= cols || y >= rows ? null : cells[y * cols + x]);
  const stack = [at(0, 0)];
  stack[0].seen = true;
  while (stack.length) {
    const cur = stack[stack.length - 1];
    const options = DIRS
      .map((d) => ({ d, next: at(cur.x + d.dx, cur.y + d.dy) }))
      .filter((o) => o.next && !o.next.seen);
    if (!options.length) { stack.pop(); continue; }
    const { d, next } = options[Math.floor(rng() * options.length)];
    cur.walls[d.wall] = false;
    next.walls[d.opposite] = false;
    next.seen = true;
    stack.push(next);
  }
  for (const cell of cells) {
    if (rng() < braid) {
      const d = DIRS[Math.floor(rng() * 4)];
      const next = at(cell.x + d.dx, cell.y + d.dy);
      if (next) { cell.walls[d.wall] = false; next.walls[d.opposite] = false; }
    }
    delete cell.seen;
  }
  return { cols, rows, cells, at };
}

export function openNeighbours(maze, x, y) {
  const cell = maze.at(x, y);
  const out = [];
  for (const d of DIRS) {
    if (!cell.walls[d.wall]) out.push({ x: x + d.dx, y: y + d.dy, dir: d });
  }
  return out;
}

// Breadth-first distances from one cell to every reachable cell.
export function distanceField(maze, sx, sy) {
  const dist = new Map([[`${sx},${sy}`, 0]]);
  const queue = [{ x: sx, y: sy }];
  for (let i = 0; i < queue.length; i++) {
    const cur = queue[i];
    const d = dist.get(`${cur.x},${cur.y}`);
    for (const n of openNeighbours(maze, cur.x, cur.y)) {
      const key = `${n.x},${n.y}`;
      if (!dist.has(key)) { dist.set(key, d + 1); queue.push(n); }
    }
  }
  return dist;
}

// Shortest cell path from (sx,sy) to (tx,ty), excluding the start cell.
export function findPath(maze, sx, sy, tx, ty) {
  const prev = new Map([[`${sx},${sy}`, null]]);
  const queue = [{ x: sx, y: sy }];
  for (let i = 0; i < queue.length; i++) {
    const cur = queue[i];
    if (cur.x === tx && cur.y === ty) break;
    for (const n of openNeighbours(maze, cur.x, cur.y)) {
      const key = `${n.x},${n.y}`;
      if (!prev.has(key)) { prev.set(key, cur); queue.push(n); }
    }
  }
  if (!prev.has(`${tx},${ty}`)) return [];
  const path = [];
  let cur = { x: tx, y: ty };
  while (cur && !(cur.x === sx && cur.y === sy)) {
    path.unshift(cur);
    cur = prev.get(`${cur.x},${cur.y}`);
  }
  return path;
}

// The cell farthest (by corridor distance) from the start: where the exit goes.
export function farthestCell(maze, sx, sy) {
  const dist = distanceField(maze, sx, sy);
  let best = { x: sx, y: sy, d: 0 };
  for (const [key, d] of dist) {
    if (d > best.d) {
      const [x, y] = key.split(',').map(Number);
      best = { x, y, d };
    }
  }
  return best;
}

// Dead ends (one opening) make good hiding places for keys and gems.
export function deadEnds(maze) {
  return maze.cells.filter((c) => openNeighbours(maze, c.x, c.y).length === 1);
}
