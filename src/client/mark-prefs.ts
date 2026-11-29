// The board marks' own Options (Fernando, Nov 29: battle visuals like Final Fantasy Tactics, "keep only the FFT
// essentials"): the movement and the ability previews, both off by default, and the marks' opacity, 50% of their drawn
// strength by default. Saved in dt:move-preview, dt:skill-preview and dt:marks-opacity; a change redraws the open
// battle's marks (mark-style.ts redrawMarks). What each preview hides is `gateMarks`, pure and tested.
import type { Screen } from './command.ts';
import { redrawMarks } from './mark-style.ts';
import { store } from './store.ts';
import type { turnMarks } from './turn-marks.ts';

export const MOVE_PREVIEW_KEY = 'dt:move-preview';
export const SKILL_PREVIEW_KEY = 'dt:skill-preview';
export const OPACITY_KEY = 'dt:marks-opacity';
export const OPACITY_DEFAULT = 50;

export const parsePreview = (v: unknown): boolean => v === true;
// 0 to 100 in the bars' steps of 5; anything else is the default
export const parseOpacity = (v: unknown): number =>
  typeof v === 'number' && Number.isInteger(v) && v >= 0 && v <= 100 && v % 5 === 0 ? v : OPACITY_DEFAULT;

export interface Previews {
  move: boolean;
  skill: boolean;
}
let shown: Previews = {
  move: parsePreview(store.json(MOVE_PREVIEW_KEY)),
  skill: parsePreview(store.json(SKILL_PREVIEW_KEY)),
};
let opacity = parseOpacity(store.json(OPACITY_KEY));

export const previews = (): Previews => shown;
export function setPreview(which: keyof Previews, on: boolean) {
  store.set(which === 'move' ? MOVE_PREVIEW_KEY : SKILL_PREVIEW_KEY, JSON.stringify(on));
  shown = { ...shown, [which]: on };
  redrawMarks();
}
// Options' value, 0 to 100
export const marksOpacityPct = (): number => opacity;
// the multiplier every mark material takes on its own opacity (mark-kit.ts litPaint and the flat marks)
export const marksOpacity = (): number => opacity / 100;
export function setMarksOpacity(pct: number) {
  opacity = parseOpacity(pct);
  store.set(OPACITY_KEY, JSON.stringify(opacity));
  redrawMarks();
}

type TurnMarks = ReturnType<typeof turnMarks>;

// What the turn's marks keep under the previews (Fernando, Nov 29). Always kept: the blue move tiles, the ability's
// range, area and target tiles and the strike forecast. Movement preview: the path dots, the stops that draw a
// counter (red, else blue like any stop), the counters a destination draws and the cursor's "-N", an inspected unit's
// threat, the move screen's range ring and the menu's walk outline. Ability preview: the range ring and the
// trajectory of an aimed ability, the counters a strike would owe and a charging unit's line from its destination.
// Another unit's painted range (rangeMarks) is the movement preview too: Game.update drops it before turnMarks
export function gateMarks(m: TurnMarks, k: Screen['k'], p: Previews): TurnMarks {
  const walking = k === 'map' || k === 'menu';
  const hl =
    m.hl && !p.move
      ? {
          ...m.hl,
          path: null,
          tiles: m.hl.tiles
            .filter((x) => x.kind !== 'threat')
            .map((x) => (x.kind === 'counter' ? { ...x, kind: 'move' as const } : x)),
        }
      : m.hl;
  const own = walking ? p.move : p.skill;
  return {
    ...m,
    hl,
    charge: p.skill ? m.charge : null,
    counters: own ? m.counters : null,
    note: p.move ? m.note : null,
    ring: own ? m.ring : null,
    trajectory: p.skill ? m.trajectory : null,
  };
}
