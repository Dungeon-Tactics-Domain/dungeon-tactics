// The ability icons' atlas (icons.ts has the order of its cells), for the 3D screens that draw from it: the turn list
// and the town's pages. Pure.
export const ATLAS_URL = '/ui/fft/atlas-32.png';
export const ATLAS_CELL = 32; // px of one icon

// a cell as [u, v, width, height] of a picture loaded the right way up (v = 1 at its top)
export const cellUv = (cell: [x: number, y: number], w: number, h: number): [number, number, number, number] => [
  (cell[0] * ATLAS_CELL) / w,
  1 - ((cell[1] + 1) * ATLAS_CELL) / h,
  ATLAS_CELL / w,
  ATLAS_CELL / h,
];
