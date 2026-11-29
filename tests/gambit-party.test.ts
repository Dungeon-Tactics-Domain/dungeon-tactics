import { describe, expect, it } from 'vitest';
import type { AutoEntry } from '../src/client/auto-turn.ts';
import {
  allFlips,
  fightHeroes,
  heroAt,
  historyRow,
  jumpTo,
  landed,
  onAuto,
  switched,
  townHeroes,
} from '../src/client/gambit-party.ts';
import { cellId, opened, run } from '../src/client/gambit-state.ts';
import { type Gambit, MAIN_LINES, PRESETS } from '../src/content/gambits.ts';
import { UNIT_DEFS } from '../src/shared/battle/units.ts';
import { stateOf } from './battle-helpers.ts';

const archer = PRESETS.archer; // main: pause, aimed shot, shot, dagger; bonus: focus
const kit = UNIT_DEFS.archer.abilities;
// a turn the archer h1 played by its main line 3 (the plain shot)
const shot: AutoEntry = {
  turn: 4,
  who: 'h1',
  def: 'archer',
  member: null,
  lines: [{ slot: 'main', line: 2, when: 'foe_nearest', act: 'shot', unit: 'e0' }],
  said: '',
};

describe('gambit screen: the carousel', () => {
  it('goes round the party both ways', () => {
    expect([0, 1, 2].map((i) => heroAt(i, 1, 3))).toEqual([1, 2, 0]);
    expect([0, 1, 2].map((i) => heroAt(i, -1, 3))).toEqual([2, 0, 1]);
    expect(heroAt(0, 1, 1)).toBe(0);
  });

  it('walks the heroes of the fight in the battle order, without foes or creatures', () => {
    const s = {
      ...stateOf([
        { id: 'h1', def: 'archer', team: 'hero', x: 3, y: 0 },
        { id: 'e0', def: 'warrior', team: 'enemy', x: 1, y: 0 },
        { id: 'b0', def: 'bat', team: 'hero', x: 2, y: 0 },
        { id: 'h0', def: 'warrior', team: 'hero', x: 0, y: 0 },
      ]),
      scenario: 'ash_wood',
    };
    expect(fightHeroes(s).map((u) => u.id)).toEqual(['h1', 'h0']);
  });

  it('walks the deployed party in town, and the member opened from the bench at its end', () => {
    expect(townHeroes(['a', 'b', 'c'], 'b')).toEqual(['a', 'b', 'c']);
    expect(townHeroes(['a', 'b'], 'z')).toEqual(['a', 'b', 'z']);
  });

  it('keeps the sheet on another hero and closes what was open over it', () => {
    const grid = { ...opened(), at: 'r3.act', row: 3, notice: { k: 'gone' as const } };
    expect(switched(grid)).toEqual({ ...grid, notice: undefined });
    const list = run(opened(), { k: 'press', id: 'r2.cond' }, archer, kit).screen;
    expect(list.mode).toBe('list');
    expect(switched(list)).toEqual(landed(2));
    expect(landed(2)).toEqual({ mode: 'grid', at: cellId(2, 'cond'), row: 2 });
  });
});

describe('gambit screen: all on auto', () => {
  it('counts the heroes on Auto', () => {
    expect(onAuto([true, false, true])).toBe(2);
    expect(onAuto([])).toBe(0);
  });

  it('switches on whoever is off, and all off when every one is on', () => {
    expect(allFlips([true, false, false])).toEqual([1, 2]);
    expect(allFlips([false, false])).toEqual([0, 1]);
    expect(allFlips([true, true])).toEqual([0, 1]);
  });
});

describe('gambit screen: the history', () => {
  it('opens the line a turn was played by while it still says the same', () => {
    expect(historyRow(shot, archer)).toBe(2);
    const bonus: AutoEntry = { ...shot, lines: [{ slot: 'bonus', line: 0, when: 'self_no_buff', act: 'focus' }] };
    expect(historyRow(bonus, archer)).toBe(MAIN_LINES);
  });

  it('finds no line when it moved, changed, left the list or none played', () => {
    const swapped: Gambit = { ...archer, main: [archer.main[0], archer.main[2], archer.main[1], archer.main[3]] };
    expect(historyRow(shot, swapped)).toBeNull();
    expect(historyRow(shot, { ...archer, main: archer.main.slice(0, 2) })).toBeNull();
    expect(historyRow({ ...shot, lines: [] }, archer)).toBeNull();
  });

  it('jumps to its hero and row, or nowhere when the hero is not in the carousel', () => {
    const keys = ['h0', 'h1'];
    expect(jumpTo(shot, keys, () => archer)).toEqual({ hero: 1, row: 2 });
    expect(jumpTo({ ...shot, who: 'h9' }, keys, () => archer)).toBeNull();
  });

  it('opens from the sheet on its newest turn, closes on the same key, and a turn asks for the jump', () => {
    const open = run(opened(), { k: 'history', n: 2 }, archer, kit).screen;
    expect(open).toMatchObject({ mode: 'hist', at: 'h0' });
    expect(run(opened(), { k: 'history', n: 0 }, archer, kit).screen.at).toBe('close');
    expect(run(open, { k: 'history', n: 2 }, archer, kit).screen).toMatchObject({ mode: 'grid', at: 'hist' });
    expect(run(open, { k: 'back' }, archer, kit).screen.mode).toBe('grid');
    expect(run(open, { k: 'press', id: 'h1' }, archer, kit).jump).toBe(1);
    const list = run(opened(), { k: 'press', id: 'r0.cond' }, archer, kit).screen;
    expect(run(list, { k: 'history', n: 2 }, archer, kit).used).toBe(false);
  });

  it('asks the window for the switch of all and for another hero', () => {
    expect(run(opened(), { k: 'press', id: 'all' }, archer, kit).all).toBe(true);
    expect(run(opened(), { k: 'press', id: 'hero2' }, archer, kit).hero).toBe(2);
  });
});
