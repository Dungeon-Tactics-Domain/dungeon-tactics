import { describe, expect, it } from 'vitest';
import {
  forgetGambit,
  GAMBIT_KEY,
  gambitOf,
  isAuto,
  parseGambits,
  restoreGambit,
  setAuto,
  setGambit,
} from '../src/client/gambits.ts';
import { PROGRESS_KEYS } from '../src/client/saves.ts';
import { type Gambit, PRESETS } from '../src/content/gambits.ts';

const mine: Gambit = { stance: 'hold', main: [{ on: true, when: 'foe_nearest', act: 'shot' }], bonus: [] };
const round = (v: unknown) => parseGambits(JSON.parse(JSON.stringify(v)));

describe('saved gambits', () => {
  it('travel with the save slot', () => {
    expect(PROGRESS_KEYS).toContain(GAMBIT_KEY);
  });

  it('start with Auto off and the class preset', () => {
    expect(isAuto({}, 'archer')).toBe(false);
    expect(gambitOf({}, 'archer', 'archer')).toEqual(PRESETS.archer);
  });

  it('keep the switch and one list per class for each member', () => {
    const s = setGambit(setAuto({}, 'r2', true), 'r2', 'archer', mine);
    expect(round(s)).toEqual(s);
    expect(isAuto(s, 'r2')).toBe(true);
    expect(gambitOf(s, 'r2', 'archer')).toEqual(mine);
    expect(gambitOf(s, 'r2', 'mage')).toEqual(PRESETS.mage);
    expect(gambitOf(s, 'archer', 'archer')).toEqual(PRESETS.archer);
  });

  it('go back to the preset when restored, and leave with the member', () => {
    const s = setGambit(setAuto({}, 'r1', true), 'r1', 'archer', mine);
    expect(gambitOf(restoreGambit(s, 'r1', 'archer'), 'r1', 'archer')).toEqual(PRESETS.archer);
    expect(isAuto(restoreGambit(s, 'r1', 'archer'), 'r1')).toBe(true);
    expect(forgetGambit(s, 'r1')).toEqual({});
  });

  it('rebuild an edited save, dropping what does not fit', () => {
    for (const bad of [null, 3, 'x', []]) expect(parseGambits(bad)).toEqual({});
    expect(
      round({
        constructor: { auto: true, sets: {} },
        archer: { auto: 'yes', sets: { archer: { stance: 'berserk' }, mage: mine, wizard: mine }, extra: 1 },
        r1: null,
      }),
    ).toEqual({ archer: { auto: false, sets: { mage: { stance: 'hold', main: [], bonus: [] } } } });
  });
});
