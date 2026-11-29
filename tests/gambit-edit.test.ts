import { describe, expect, it } from 'vitest';
import {
  actionsFor,
  actName,
  addLine,
  conditionName,
  fillLine,
  maxLines,
  moveLine,
  removeLine,
  stanceHelp,
  stanceName,
  toggleLine,
} from '../src/client/gambit-edit.ts';
import { CONDITIONS, PRESETS, STANCES, YIELD } from '../src/content/gambits.ts';
import { JOBS } from '../src/content/party.ts';
import { CONSUMABLE_IDS } from '../src/shared/battle/bag.ts';
import { parseGambit } from '../src/shared/battle/gambit-parse.ts';
import { UNIT_DEFS } from '../src/shared/battle/units.ts';

const g = PRESETS.archer;
const kit = UNIT_DEFS.archer.abilities;

describe('gambit editor', () => {
  it('moves a line one place and stops at the ends', () => {
    const down = moveLine(g, 'main', 0, 1);
    expect(down.main.slice(0, 2)).toEqual([g.main[1], g.main[0]]);
    expect(moveLine(g, 'main', 0, -1)).toBe(g);
    expect(moveLine(g, 'main', g.main.length - 1, 1)).toBe(g);
  });

  it('switches and removes a line without touching the preset', () => {
    const before = structuredClone(g);
    expect(toggleLine(g, 'main', 0).main[0].on).toBe(false);
    expect(removeLine(g, 'main', 0).main).toEqual(g.main.slice(1));
    expect(g).toEqual(before);
  });

  it('offers each list only what fits it', () => {
    const main = actionsFor('main', kit);
    expect(main).toContain('shot');
    expect(main).toContain(YIELD);
    expect(main.some((a) => CONSUMABLE_IDS.has(a))).toBe(false);
    const bonus = actionsFor('bonus', kit);
    expect(bonus).toContain('focus');
    expect(bonus).not.toContain('shot');
    for (const item of CONSUMABLE_IDS) expect(bonus).toContain(item);
  });

  it('adds a line that spends no item, up to the list size', () => {
    for (const job of JOBS)
      for (const slot of ['main', 'bonus'] as const) {
        let out = PRESETS[job];
        for (let i = 0; i < 10; i++) out = addLine(out, slot, UNIT_DEFS[job].abilities);
        expect(out[slot]).toHaveLength(maxLines(slot));
        expect(out[slot].some((l) => CONSUMABLE_IDS.has(l.act))).toBe(false);
        expect(parseGambit(out, UNIT_DEFS[job].abilities)).toEqual(out);
      }
  });

  it('does not start a list with no ability of the class on a hand-back that fires every turn', () => {
    const out = addLine(PRESETS.lancer, 'bonus', UNIT_DEFS.lancer.abilities);
    expect(out.bonus.at(-1)).toEqual({ on: true, when: 'ally_25', act: YIELD });
  });

  it('fills an empty row with what was picked, and the rest as a new line', () => {
    const when = fillLine(g, 'main', { when: 'foe_charging' }, kit);
    expect(when.main.at(-1)).toEqual({ on: true, when: 'foe_charging', act: 'shot' });
    const act = fillLine(g, 'main', { act: YIELD }, kit);
    expect(act.main.at(-1)).toEqual({ on: true, when: 'ally_25', act: YIELD });
    let full = g;
    for (let i = 0; i < 10; i++) full = fillLine(full, 'bonus', { act: YIELD }, kit);
    expect(full.bonus).toHaveLength(maxLines('bonus'));
  });

  it('names every condition, stance and action', () => {
    for (const c of CONDITIONS) expect(conditionName(c)).toBeTruthy();
    for (const s of STANCES) expect(stanceName(s) && stanceHelp(s)).toBeTruthy();
    for (const a of actionsFor('bonus', kit)) expect(actName(a)).not.toBe(a);
  });
});
