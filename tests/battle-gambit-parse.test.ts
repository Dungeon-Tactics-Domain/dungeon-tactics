import { describe, expect, it } from 'vitest';
import { BONUS_LINES, MAIN_LINES, PRESETS } from '../src/content/gambits.ts';
import { JOBS } from '../src/content/party.ts';
import { parseGambit } from '../src/shared/battle/gambit-parse.ts';
import { UNIT_DEFS } from '../src/shared/battle/units.ts';

const kit = UNIT_DEFS.warrior.abilities;
const strike = { on: true, when: 'foe_nearest', act: 'strike' };
const raw = (main: unknown[], bonus: unknown[] = [], stance: unknown = 'advance') => ({ stance, main, bonus });

describe('parseGambit', () => {
  it('reads every class preset back whole', () => {
    for (const job of JOBS) {
      const p = PRESETS[job];
      expect(parseGambit(JSON.parse(JSON.stringify(p)), UNIT_DEFS[job].abilities)).toEqual(p);
    }
  });

  it('rejects a broken shape', () => {
    for (const bad of [
      null,
      [],
      'x',
      raw([strike], [], 'berserk'),
      { stance: 'advance', main: [strike] },
      raw(Array(MAIN_LINES + 1).fill(strike)),
      raw([], Array(BONUS_LINES + 1).fill({ on: true, when: 'self_always', act: 'yield' })),
      raw([null]),
      raw([{ ...strike, on: 'yes' }]),
      raw([{ ...strike, when: 'foe_ugliest' }]),
      raw([{ ...strike, act: 7 }]),
    ])
      expect(parseGambit(bad, kit)).toBeNull();
  });

  it('drops a line whose action does not belong to its list or class', () => {
    const parsed = parseGambit(
      raw(
        [strike, { ...strike, act: 'shove' }, { ...strike, act: 'life_potion' }, { ...strike, act: 'firebolt' }],
        [strike, { ...strike, act: 'shove' }, { ...strike, act: 'life_potion' }, { ...strike, act: 'yield' }],
      ),
      kit,
    )!;
    expect(parsed.main.map((l) => l.act)).toEqual(['strike']);
    expect(parsed.bonus.map((l) => l.act)).toEqual(['shove', 'life_potion', 'yield']);
  });

  it('rebuilds each line field by field', () => {
    const parsed = parseGambit({ ...raw([{ ...strike, extra: 1 }]), more: true }, kit)!;
    expect(parsed).toEqual({ stance: 'advance', main: [strike], bonus: [] });
  });
});
