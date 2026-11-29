// Where the 3D gambit screen puts its parts, in px of the 1920x1080 reference (the mockup Fernando chose, Nov 28): the
// help band on top, the hero down the left, the sheet with its twelve lines in the middle and the side panel on the
// right. The party carousel and the switch of all sit in the hero's column, the history beside the hero's Auto. Pure
// numbers.
import { MAIN_LINES } from '../../content/gambits.ts';
import type { Box } from './page.ts';

export const GB = {
  glove: 32, // the cells touch: a full glove would cover the words of the cell before
  reach: 29, // how far left of a button that glove draws: a neighbour's words end before it
  veil: { x: -40, y: -40, w: 2000, h: 1160 },
  help: { x: 32, y: 6, w: 1856, h: 80 }, // two lines of facts at the 16px floor
  hero: { x: 32, y: 90, w: 360, h: 560 },
  inner: { x: 52, w: 320 }, // the hero column inside its paper
  carousel: { y: 98, face: 60, gap: 8, mark: 170 }, // the faces, and under each whether it is on Auto
  face: { x: 114, y: 190, w: 196, h: 196 },
  name: { x: 212, y: 410 },
  bars: { x: 52, y: 476, track: 70, w: 118, h: 14, pitch: 32 }, // room for the numbers at the 16px floor
  all: { x: 52, y: 560, w: 320, h: 86 }, // two lines of words at the 16px floor of a 1152x648 page (measured)
  summary: { x: 32, y: 664, w: 360, h: 351 }, // four items and a two-line note above the button
  restore: { x: 52, y: 947, w: 320, h: 48 },
  // the widths below are the longest words of both languages at 16px on the smallest page that shows this screen
  sheet: { x: 406, y: 90, w: 974, h: 925 },
  title: { x: 426, y: 130 },
  auto: { x: 760, y: 106, w: 390, h: 48 },
  hist: { x: 1162, y: 106, w: 206, h: 48 },
  stance: { x: 418, y: 164, w: 230, h: 48, gap: 8 },
  heads: 232,
  mainHead: 262,
  bonusHead: 734,
  cols: { num: [418, 52], on: [474, 88], cond: [566, 410], act: [980, 388] } as const,
  row: { h: 50, pitch: 54, main: 282, bonus: 754 },
  side: { x: 1394, y: 90, w: 494, h: 925 },
  hints: { x: 1880, y: 1052 },
};
// the side panel's inside: its left edge and width
export const IN = { x: 1412, w: 458 };

export const rowTop = (row: number) =>
  row < MAIN_LINES ? GB.row.main + row * GB.row.pitch : GB.row.bonus + (row - MAIN_LINES) * GB.row.pitch;
export const cellBox = (row: number, cell: keyof typeof GB.cols): Box => {
  const [x, w] = GB.cols[cell];
  return { x, y: rowTop(row), w, h: GB.row.h };
};
// a button of a pair (left 0, right 1) or the whole width of the side panel, `line` rows under `y`
export const sideButton = (y: number, line: number, half?: 0 | 1): Box => {
  const w = half === undefined ? IN.w : (IN.w - 6) / 2;
  return { x: IN.x + (half ?? 0) * (w + 6), y: y + line * 64, w, h: 52 };
};
