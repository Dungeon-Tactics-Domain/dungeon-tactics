// The small pieces the gambit screen is made of (gambit-view.ts, gambit-side.ts): framed cells, buttons, the switch, the
// picture of a condition or an action and its cost. Pure: items and hits of a page (page.ts).
import type { Condition } from '../../content/gambits.ts';
import { ABILITIES } from '../../shared/battle/abilities.ts';
import { CONSUMABLE_IDS } from '../../shared/battle/bag.ts';
import { sideOf } from '../../shared/battle/gambit-conditions.ts';
import { actGlyph, CONDITION_GLYPH, type GlyphName } from '../gambit-glyphs.ts';
import { costChip } from '../gambit-help.ts';
import { type Box, fill, type Hit, type Item, type Tone, text } from './page.ts';

export interface Parts {
  items: Item[];
  hits: Hit[];
}
export const grow = (b: Box, by: number): Box => ({ x: b.x - by, y: b.y - by, w: b.w + 2 * by, h: b.h + 2 * by });

// a flat cell with a hard edge; the one under the cursor is lit and framed in gold
export const framed = (b: Box, tone: Tone, focus = false): Item[] => [
  ...(focus ? [fill(grow(b, 3), 'edge')] : []),
  fill(focus ? grow(b, 1) : b, focus ? 'stat' : 'band'),
  fill(grow(b, focus ? -3 : -2), focus ? 'lit' : tone),
];

export const glyph = (name: GlyphName, x: number, cy: number, size: number, tint: Tone = 'stat'): Item => ({
  k: 'glyph',
  box: { x, y: cy - size / 2, w: size, h: size },
  name,
  tint,
});

export const conditionPicture = (c: Condition, x: number, cy: number, size: number, a?: number): Item => {
  const [name, level] = CONDITION_GLYPH[c];
  return { k: 'glyph', box: { x, y: cy - size / 2, w: size, h: size }, name, level, tint: sideOf(c), a };
};

const ITEM_TINT: Record<string, Tone> = { life_potion: 'foe', ether: 'mp', fire_oil: 'sp' };
// an ability's cell of the atlas; the hand back and the items have pictures of ours
export function actPicture(act: string, x: number, cy: number, size: number, a?: number): Item {
  const box = { x, y: cy - size / 2, w: size, h: size };
  const name = actGlyph(act, CONSUMABLE_IDS.has(act));
  if (!name) return { k: 'icon', box, ability: act, a };
  return { k: 'glyph', box, name, tint: name === 'flask' ? (ITEM_TINT[act] ?? 'band') : 'stat', a };
}

const POOL_EDGE: Record<string, Tone> = { mana: 'mp', stamina: 'sp' };
// the cost of an action in a small box whose right end is `right`; nothing for the hand back
export function chip(act: string, bag: Record<string, number>, right: number, cy: number, ink: 'ink' | 'soft' = 'ink') {
  const says = costChip(act, bag);
  if (!says) return [];
  const w = 96,
    box = { x: right - w, y: cy - 15, w, h: 30 };
  const cost = ABILITIES[act]?.cost;
  return [
    fill(box, (cost && POOL_EDGE[cost[0]]) || 'band'),
    fill(grow(box, -2), 'lit'),
    text(says, box.x + w / 2, cy, 18, ink, { align: 'c', max: w - 8 }),
  ];
}

// 'some': the switch of all with only part of the party on, the knob in the middle and half the track gold
export function switchArt(x: number, cy: number, on: boolean | 'some'): Item[] {
  const track = { x, y: cy - 14, w: 52, h: 28 },
    knob = { x: x + (on === 'some' ? 16 : on ? 28 : 4), y: cy - 10, w: 20, h: 20 };
  return [
    fill(track, 'edge'),
    fill(grow(track, -2), on === true ? 'stat' : 'band'),
    ...(on === 'some' ? [fill({ ...grow(track, -2), w: 24 }, 'stat')] : []),
    fill(knob, 'edge'),
    fill(grow(knob, -2), 'lit'),
  ];
}

export interface ButtonLook {
  focus?: boolean;
  on?: boolean; // the chosen one of a group: dark, its text in gold
  out?: boolean;
  picture?: GlyphName;
  tone?: Tone;
  name?: string; // what a screen reader reads, when it says more than the label
}
export function button(id: string, box: Box, label: string, o: ButtonLook = {}): Parts {
  const cy = box.y + box.h / 2,
    dark = o.on && !o.focus,
    left = o.picture ? 36 : 0,
    right = o.picture ? 22 : 0; // a pictured button has a neighbour whose glove reaches over its right end
  return {
    hits: [{ id, box, name: o.name ?? label, on: 'paper', out: o.out, picked: o.on }],
    items: [
      ...framed(box, dark ? 'edge' : (o.tone ?? 'shade'), o.focus),
      ...(o.on && o.focus ? [fill({ x: box.x + 8, y: box.y + box.h - 9, w: box.w - 16, h: 4 }, 'edge')] : []),
      ...(o.picture ? [glyph(o.picture, box.x + 12, cy, 26)] : []),
      text(label, box.x + left + (box.w - left - right) / 2, cy, 20, dark ? 'gold' : 'ink', {
        align: 'c',
        max: box.w - left - right - (o.picture ? 4 : 6),
      }),
    ],
  };
}

export const join = (...parts: Parts[]): Parts => ({
  items: parts.flatMap((p) => p.items),
  hits: parts.flatMap((p) => p.hits),
});
