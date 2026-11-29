// What a 3D town window shows (town3d.ts draws it): a page is a flat list of things to draw and of buttons, every place
// in px of the 1920x1080 reference (town-layout.ts), so the drawing is thin and the same list could feed another engine
// (Fernando, Nov 16: positions as data, state apart from the drawing). The views (shop-view.ts, party-view.ts) build
// pages from the saved game; nothing here touches the DOM or Three.js. Tested in tests/town3d.test.ts.
import type { GlyphName } from '../gambit-glyphs.ts';
import type { Act } from '../glyphs.ts';
import type { Box } from '../ui3d/layout.ts';
import { neighbour as seenThatWay } from '../ui3d/walk.ts';
import { T } from './town-layout.ts';

export type { Box };
// text colours: the paper's inks (ink, soft, off), the light ones over the darkened town (light, dim, gold) and the
// direction of a change (up, down; the arrow beside it says the same)
export type Ink = 'ink' | 'soft' | 'off' | 'light' | 'dim' | 'gold' | 'up' | 'down';
// flat colours: the dark backdrop pieces, the paper's inset band, and the bars; for the gambit screen's cells also the
// paper's shade, lit and edge colours, the gold of a switch on and the three sides a condition looks at, strong and pale
export type Tone =
  | 'veil'
  | 'bar'
  | 'plate'
  | 'line'
  | 'band'
  | 'track'
  | 'hp'
  | 'mp'
  | 'sp'
  | 'stat'
  | 'shade'
  | 'lit'
  | 'edge'
  | 'foe'
  | 'ally'
  | 'self'
  | 'foeTint'
  | 'allyTint'
  | 'selfTint';

interface InList {
  row?: number; // inside the page's scrolling list: the row it belongs to, hidden with it past the list's edge
}
export interface Paper extends InList {
  k: 'paper';
  box: Box;
  head?: number; // height of the darker head band
}
export interface Fill extends InList {
  k: 'fill';
  box: Box;
  tone: Tone;
  a?: number; // opacity, 1 when absent
}
export interface Text extends InList {
  k: 'text';
  str: string;
  x: number;
  y: number; // the middle of its line; with `wrap`, the top of the block
  size: number;
  ink: Ink;
  align?: 'l' | 'c' | 'r'; // which end `x` is; left when absent
  max?: number; // shrinks to this width
  wrap?: number; // wraps at this width
  mid?: boolean; // a wrapped block centred on `y` instead of starting there
  maxH?: number; // a wrapped block shrinks to this height; with `max`, a tablet breaks a long line in two (town3d.ts)
  keys?: [Act, string][]; // a line of key hints in place of `str`: the drawing words it for the input in use (glyphs.ts hintLine)
}
export interface Face extends InList {
  k: 'face';
  box: Box; // square
  def: string; // the unit sheet whose painted face (or rendered portrait) shows
}
export interface Picture extends InList {
  k: 'icon';
  box: Box; // square
  ability: string; // whose cell of the atlas shows (icons.ts); one with none draws nothing
  a?: number;
}
export interface Glyph extends InList {
  k: 'glyph';
  box: Box; // square
  name: GlyphName; // one of our 12x12 pictures (gambit-glyphs.ts)
  tint: Tone; // the colour of its `x` pixels
  level?: number; // how full it is, 0 to 1
  a?: number;
}
export type Item = Paper | Fill | Text | Face | Picture | Glyph;

// A button: what the cursor (keys, pad, mouse, finger) lands on. `on` says what it lies over, so the drawing knows how
// to light it: a row of a paper panel, or a dark plaque of its own
export interface Hit extends InList {
  id: string;
  box: Box;
  name: string; // what a screen reader and the tests read
  on: 'paper' | 'dark';
  off?: boolean; // disabled; the page says why beside it
  out?: boolean; // not a place for the arrows now (the Party's roster and its page take them in turns); it still clicks
  picked?: boolean; // the open tab, the member whose pages show
  hand?: number; // where the glove points, in px under the box's top (its middle when not given)
  glove?: number; // the glove's size where buttons stand close, so it hides no words (T.hand when not given)
}
export interface Page {
  items: Item[];
  hits: Hit[]; // in the order the cursor walks them
  list?: { box: Box; rowH: number; rows: number }; // the scrolling list: row i sits at box.y + i * rowH
}

// Where an arrow or the d-pad takes the cursor (Fernando, Nov 17: the cursor follows what the eye sees): the nearest
// button whose middle lies on that side of the one in focus and that is lined up with it (their spans across the
// direction overlap, give or take `tol` px); none there, it stays (undefined), never around to the other end
export type Dir = 'up' | 'down' | 'left' | 'right';
export function neighbour(hits: Hit[], at: string, dir: Dir, tol = 8): string | undefined {
  const from = hits.find((h) => h.id === at)?.box;
  if (!from) return undefined;
  const flat = dir === 'left' || dir === 'right',
    sign = dir === 'down' || dir === 'right' ? 1 : -1;
  // a box as [start, size] along the direction and across it
  const span = (b: Box) => (flat ? [b.x, b.w, b.y, b.h] : [b.y, b.h, b.x, b.w]);
  const [a0, aw, c0, cw] = span(from);
  let best: { id: string; far: number; off: number } | undefined;
  for (const h of hits) {
    if (h.id === at || h.off) continue;
    const [b0, bw, d0, dw] = span(h.box);
    const far = (b0 + bw / 2 - (a0 + aw / 2)) * sign;
    if (far <= 0 || d0 > c0 + cw + tol || d0 + dw < c0 - tol) continue;
    const off = Math.abs(d0 + dw / 2 - (c0 + cw / 2));
    if (!best || far < best.far || (far === best.far && off < best.off)) best = { id: h.id, far, off };
  }
  return best?.id;
}

// The buttons the arrows can go to, where they are seen: the ones that are on and not `out`, the list's rows moved up by its scroll
// (`top`, px of the reference) and only those in the list's window or peeking at its edge (the next row up or down).
// So the cursor that leaves a row goes to the command level with it on screen, comes back to the row level with a
// command, and never lands on a row scrolled out of sight
export function seen(page: Page, top: number): Hit[] {
  const L = page.list;
  return page.hits.flatMap((h) => {
    if (h.off || h.out) return [];
    if (h.row === undefined || !L) return [h];
    const y = h.box.y - top;
    return y + h.box.h > L.box.y - L.rowH && y < L.box.y + L.box.h + L.rowH ? [{ ...h, box: { ...h.box, y } }] : [];
  });
}

// Where an arrow takes the cursor from the button `at`: the one seen on that side (ui3d/walk.ts), or where it is
export function step(page: Page, top: number, at: string, dir: Dir): string | undefined {
  const hits = seen(page, top);
  const boxes = hits.map((h) => h.box);
  return hits[
    seenThatWay(
      boxes,
      hits.findIndex((h) => h.id === at),
      dir,
    )
  ]?.id;
}

export const fill = (box: Box, tone: Tone, o: Partial<Fill> = {}): Fill => ({ k: 'fill', box, tone, ...o });
export const text = (str: string, x: number, y: number, size: number, ink: Ink, o: Partial<Text> = {}): Text => ({
  k: 'text',
  str,
  x,
  y,
  size,
  ink,
  ...o,
});
// a bar with its track: `share` 0 to 1
export const bar = (box: Box, share: number, tone: Tone, o: InList = {}): Item[] => [
  fill(box, 'track', o),
  fill({ ...box, w: box.w * Math.max(0, Math.min(1, share)) }, tone, o),
];

// What every town window has around its panels, after FFT's menus: the town darkened, the window's name (and where in
// it) top left over a hairline, the gold top right with a second counter under it, the help line on its band and the
// button hints at the foot
export function chrome(o: {
  crumbs: string[];
  gold: [label: string, value: number];
  note?: string;
  help: string;
  hints: [Act, string][];
}): Item[] {
  return [
    fill({ x: -40, y: -40, w: 2000, h: 1160 }, 'veil', { a: 0.86 }),
    text(o.crumbs.join('  ›  '), T.title.x, T.title.y, T.title.size, 'light'),
    fill(T.rule, 'line'),
    text(String(o.gold[1]), T.gold.x, T.gold.y, 34, 'gold', { align: 'r' }),
    text(o.gold[0], T.gold.x - 150, T.gold.y, 22, 'dim', { align: 'r' }),
    ...(o.note ? [text(o.note, T.gold.x, T.gold.y + 50, 24, 'dim', { align: 'r' })] : []),
    fill(T.help, 'bar', { a: 0.8 }),
    text(o.help, 960, T.help.y + T.help.h / 2, 28, 'light', { align: 'c', max: 1700 }),
    text('', T.hints.x, T.hints.y, 24, 'dim', { align: 'r', keys: o.hints }),
  ];
}

// The plaques down the left edge (FFT's Tavern and Status commands): a dark plate each, its name in the middle
export function plaques(rows: { id: string; label: string; picked?: boolean; off?: boolean }[]): {
  items: Item[];
  hits: Hit[];
} {
  const P = T.plaque;
  const box = (i: number): Box => ({ x: P.x, y: P.y + i * (P.h + P.gap), w: P.w, h: P.h });
  return {
    hits: rows.map((r, i) => ({ id: r.id, box: box(i), name: r.label, on: 'dark', picked: r.picked, off: r.off })),
    items: rows.map((r, i) =>
      text(r.label, P.x + P.w / 2 + 20, box(i).y + P.h / 2, 30, r.off ? 'dim' : 'light', {
        align: 'c',
        max: P.w - 110,
      }),
    ),
  };
}
