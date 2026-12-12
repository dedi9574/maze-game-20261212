// The five depths of Lantern Deep. Each is wider, darker and less forgiving:
// more keys between you and the gate, more wisps on patrol, less oil to spare.

export const LEVELS = [
  { name: 'Depth I — The Cellar Stairs', cols: 17, rows: 11, keys: 1, gems: 4, wisps: 0, oil: 150, braid: 0.16 },
  { name: 'Depth II — The Flooded Vault', cols: 19, rows: 12, keys: 2, gems: 5, wisps: 1, oil: 165, braid: 0.14 },
  { name: 'Depth III — The Chalk Galleries', cols: 21, rows: 13, keys: 2, gems: 6, wisps: 2, oil: 180, braid: 0.12 },
  { name: 'Depth IV — The Bell Shafts', cols: 23, rows: 13, keys: 3, gems: 7, wisps: 2, oil: 195, braid: 0.10 },
  { name: 'Depth V — The Lantern Deep', cols: 25, rows: 14, keys: 3, gems: 8, wisps: 3, oil: 210, braid: 0.09 },
];

export const SCORE = {
  gem: 150,
  key: 250,
  depthCleared: 1000,
  oilSecondLeft: 5,
  wispTouchPenaltySeconds: 10,
  chalkMarks: 8,
};
