import { describe, expect, it } from 'vitest';
import type { Condition, Gambit, GambitLine, Stance } from '../src/content/gambits.ts';
import { Battle } from '../src/shared/battle/battle.ts';
import { playGambitTurn } from '../src/shared/battle/gambit-turn.ts';
import { dist } from '../src/shared/battle/grid.ts';
import type { BattleState } from '../src/shared/battle/types.ts';
import { flat, HIT_SEED, stateOf } from './battle-helpers.ts';

const line = (when: Condition, act: string, on = true): GambitLine => ({ on, when, act });
const gambit = (main: GambitLine[], bonus: GambitLine[] = [], stance: Stance = 'advance'): Gambit => ({
  stance,
  main,
  bonus,
});
type Units = Parameters<typeof stateOf>[0];
const grid = flat(16, 3);
// a map without a Beacon: a test state counts as one with it, and any action lost the battle
const battleOf = (units: Units, patch: Partial<BattleState> = {}) =>
  new Battle(grid, { ...stateOf(units, HIT_SEED), scenario: 'ash_wood', ...patch });
const hero = (def: string, x = 0, hp?: number) => ({ id: 'me', def, team: 'hero' as const, x, y: 1, hp });
const ally = (x: number, hp?: number, id = 'pal', y = 0) => ({ id, def: 'warrior', team: 'hero' as const, x, y, hp });
const foe = (x: number, hp?: number, id = 'foe', y = 1) => ({ id, def: 'soldier', team: 'enemy' as const, x, y, hp });
const play = (b: Battle, g: Gambit, fallen = false) => playGambitTurn(b, g, { fallen });
const posOf = (b: Battle, id: string) => b.state.units.find((u) => u.id === id)!.pos;

describe('gambit priority', () => {
  it('takes the first line that is true and can be done', () => {
    const b = battleOf([hero('warrior'), foe(1)]);
    const r = play(b, gambit([line('foe_charging', 'shield_bash'), line('foe_nearest', 'strike')]));
    expect(r.done).toEqual([{ slot: 'main', line: 1, act: 'strike', unit: 'foe' }]);
    expect(r.handed).toBeNull();
    expect(b.state.turnsPlayed).toBe(1);
  });

  it('ignores a line switched off', () => {
    const b = battleOf([hero('warrior'), foe(1)]);
    const r = play(b, gambit([line('foe_nearest', 'heavy_strike', false), line('foe_nearest', 'strike')]));
    expect(r.done.map((d) => d.act)).toEqual(['strike']);
  });

  it('falls to the next line when the unit cannot pay', () => {
    const b = battleOf([hero('warrior'), foe(1)]);
    b.actor.vars = { stamina: 0 };
    const r = play(b, gambit([line('foe_nearest', 'heavy_strike'), line('foe_nearest', 'strike')]));
    expect(r.done.map((d) => d.act)).toEqual(['strike']);
  });

  it('skips a line naming an ability the unit does not have', () => {
    const b = battleOf([hero('warrior'), foe(1)]);
    const r = play(b, gambit([line('foe_nearest', 'firebolt'), line('foe_nearest', 'strike')]));
    expect(r.done.map((d) => d.act)).toEqual(['strike']);
  });

  it('orders the targets by the condition and takes the first it can reach', () => {
    const b = battleOf([hero('warrior'), foe(1), foe(15, 10, 'far')]);
    const r = play(b, gambit([line('foe_weakest', 'strike')]));
    expect(r.done).toEqual([{ slot: 'main', line: 0, act: 'strike', unit: 'foe' }]);
  });

  it('picks the weakest foe it can reach', () => {
    const b = battleOf([hero('warrior', 1), foe(2, 100, 'full'), foe(0, 20, 'hurt')]);
    expect(play(b, gambit([line('foe_weakest', 'strike')])).done[0].unit).toBe('hurt');
  });

  it('leaves a used main slot alone', () => {
    const b = battleOf([hero('warrior'), foe(1)]);
    b.state.turn.main = 'strike';
    expect(play(b, gambit([line('foe_nearest', 'strike')])).done).toEqual([]);
  });
});

describe('gambit hand back', () => {
  it('stops before anything on a true pause line and keeps the turn', () => {
    const b = battleOf([hero('warrior'), ally(3, 10), foe(1)]);
    const r = play(b, gambit([line('ally_25', 'yield'), line('foe_nearest', 'strike')]));
    expect(r.handed).toEqual({ slot: 'main', line: 0 });
    expect(r.events).toEqual([]);
    expect(b.state.turnsPlayed).toBe(0);
    expect(b.state.turn.main).toBeNull();
  });

  it('passes a false pause line', () => {
    const b = battleOf([hero('warrior'), ally(3), foe(1)]);
    expect(play(b, gambit([line('ally_25', 'yield'), line('foe_nearest', 'strike')])).handed).toBeNull();
  });

  it('hands over the rest of the turn from the secondary list', () => {
    const b = battleOf([hero('warrior'), foe(1)]);
    const r = play(b, gambit([line('foe_nearest', 'strike')], [line('self_always', 'yield')]));
    expect(r.handed).toEqual({ slot: 'bonus', line: 0 });
    expect(b.state.turn.main).toBe('strike');
    expect(b.state.turnsPlayed).toBe(0);
  });
});

describe('gambit conditions', () => {
  const fired = (b: Battle, when: Condition, fallen = false) => !!play(b, gambit([line(when, 'yield')]), fallen).handed;

  it('reads life below the mark', () => {
    expect(fired(battleOf([hero('warrior', 0, 104), foe(9)]), 'self_50')).toBe(true);
    expect(fired(battleOf([hero('warrior', 0, 105), foe(9)]), 'self_50')).toBe(false);
    expect(fired(battleOf([hero('warrior'), ally(3, 157), foe(9)]), 'ally_75')).toBe(true);
    expect(fired(battleOf([hero('warrior'), ally(3, 158), foe(9)]), 'ally_75')).toBe(false);
  });

  it('reads mana and stamina under 30%', () => {
    // a fresh battle per question: a false line ends the turn
    const dry = (stamina: number, mana: number) => {
      const b = battleOf([hero('warrior'), foe(9)]);
      b.actor.vars = { stamina, mana };
      return b;
    };
    expect(fired(dry(15, 9), 'self_stamina')).toBe(false);
    expect(fired(dry(15, 9), 'self_mana')).toBe(false);
    expect(fired(dry(14, 8), 'self_stamina')).toBe(true);
    expect(fired(dry(14, 8), 'self_mana')).toBe(true);
  });

  it('reads foes adjacent, hurt and bunched', () => {
    expect(fired(battleOf([hero('warrior'), foe(1)]), 'foe_adjacent')).toBe(true);
    expect(fired(battleOf([hero('warrior'), foe(2)]), 'foe_adjacent')).toBe(false);
    expect(fired(battleOf([hero('warrior'), foe(9, 1)]), 'foe_hurt')).toBe(true);
    expect(fired(battleOf([hero('warrior'), foe(9), foe(10, 100, 'b')]), 'foe_cluster')).toBe(true);
    expect(fired(battleOf([hero('warrior'), foe(5), foe(12, 100, 'b')]), 'foe_cluster')).toBe(false);
  });

  it('reads an enemy charge, and one marked on the unit', () => {
    // only a caster that has the spell can mark anyone
    const casting = () =>
      battleOf([hero('warrior'), { ...foe(4), def: 'mage' }], {
        charges: [{ unit: 'foe', ability: 'blast', target: { x: 0, y: 1 }, follow: null, ticks: 3 }],
      });
    expect(fired(battleOf([hero('warrior'), foe(4)]), 'foe_charging')).toBe(false);
    expect(fired(casting(), 'foe_charging')).toBe(true);
    expect(fired(casting(), 'self_marked')).toBe(true);
  });

  it('reads a fallen hero from the context', () => {
    expect(fired(battleOf([hero('warrior'), foe(9)]), 'ally_fell')).toBe(false);
    expect(fired(battleOf([hero('warrior'), foe(9)]), 'ally_fell', true)).toBe(true);
  });

  it('counts only buffs as an active buff', () => {
    const sanded = battleOf([hero('archer'), foe(9)], { effects: [{ unit: 'me', item: 'sand', turns: 2 }] });
    expect(fired(sanded, 'self_no_buff')).toBe(true);
    const focused = battleOf([hero('archer'), foe(9)], { effects: [{ unit: 'me', item: 'focus', turns: 2 }] });
    expect(fired(focused, 'self_no_buff')).toBe(false);
  });
});

describe('gambit actions', () => {
  it('does not start a charge over a charge already queued', () => {
    // far off: ending the turn counts the ticks down, and a charge due before the next turn would fire
    const queued = { unit: 'me', ability: 'blast', target: { x: 8, y: 1 }, follow: null, ticks: 99 };
    const b = battleOf([hero('mage'), ally(1, 40), foe(12)], { charges: [queued] });
    const r = play(b, gambit([], [line('ally_50', 'heal')], 'hold'));
    expect(r.done).toEqual([]);
    expect(b.state.charges.map((c) => c.ability)).toEqual(['blast']);
  });

  it('does not use an area that would hurt more allies than enemies', () => {
    const b = battleOf([hero('warrior', 5), ally(5, 210, 'a', 0), ally(5, 210, 'b', 2), foe(6)]);
    b.state.turn.spent = 4;
    expect(play(b, gambit([line('foe_nearest', 'spin')], [], 'hold')).done).toEqual([]);
  });

  it('uses the area of a "2+ together" line only when it catches two', () => {
    const one = battleOf([hero('warrior', 5), foe(6), foe(8, 100, 'near')]);
    one.state.turn.spent = 4;
    expect(play(one, gambit([line('foe_cluster', 'spin')], [], 'hold')).done).toEqual([]);
    const two = battleOf([hero('warrior', 5), foe(6), foe(4, 100, 'b')]);
    expect(play(two, gambit([line('foe_cluster', 'spin')], [], 'hold')).done.map((d) => d.act)).toEqual(['spin']);
  });

  it('spends a bag item from the secondary list', () => {
    const b = battleOf([hero('warrior'), ally(2, 40), foe(12)], { bag: { life_potion: 2 } });
    const r = play(b, gambit([], [line('ally_50', 'life_potion')]));
    expect(r.done).toEqual([{ slot: 'bonus', line: 0, act: 'life_potion', unit: 'pal' }]);
    expect(b.state.bag).toEqual({ life_potion: 1 });
  });

  it('keeps an item that would do nothing', () => {
    const b = battleOf([hero('warrior'), foe(12)], { bag: { life_potion: 1 } });
    expect(play(b, gambit([], [line('self_always', 'life_potion')])).done).toEqual([]);
    expect(b.state.bag).toEqual({ life_potion: 1 });
  });

  it('takes its own buff', () => {
    const b = battleOf([hero('archer'), foe(15)]);
    const r = play(b, gambit([], [line('self_no_buff', 'focus')]));
    expect(r.done).toEqual([{ slot: 'bonus', line: 0, act: 'focus', unit: 'me' }]);
  });

  it('throws the knife from the secondary slot', () => {
    const b = battleOf([hero('rogue'), foe(1)]);
    const r = play(b, gambit([], [line('foe_nearest', 'throwing_knife')], 'hold'));
    expect(r.done.map((d) => d.slot)).toEqual(['bonus']);
    expect(r.events.some((e) => e.k === 'hit')).toBe(true);
  });
});

describe('gambit stances', () => {
  it('walks toward the target of a line out of reach', () => {
    const b = battleOf([hero('warrior'), foe(15)]);
    expect(play(b, gambit([line('foe_nearest', 'strike')])).done).toEqual([]);
    expect(posOf(b, 'me').x).toBe(4);
    expect(b.state.turnsPlayed).toBe(1);
  });

  it('walks toward an ally to reach next turn', () => {
    const b = battleOf([hero('mage', 15), ally(0, 40), foe(14, 100, 'foe', 0)]);
    play(b, gambit([], [line('ally_50', 'heal')]));
    expect(posOf(b, 'me').x).toBeLessThan(15);
  });

  it('holds its tile instead of chasing', () => {
    const b = battleOf([hero('warrior'), foe(15)]);
    play(b, gambit([line('foe_nearest', 'strike')], [], 'hold'));
    expect(posOf(b, 'me')).toEqual({ x: 0, y: 1 });
  });

  it('walks only as much as the action needs when holding', () => {
    const b = battleOf([hero('archer'), foe(6)]);
    play(b, gambit([line('foe_nearest', 'shot')], [], 'hold'));
    expect(posOf(b, 'me')).toEqual({ x: 0, y: 1 });
  });

  it('ends near an ally with the group stance', () => {
    const b = battleOf([hero('archer', 2), ally(0), foe(8)]);
    play(b, gambit([line('foe_nearest', 'shot')], [], 'group'));
    expect(dist(posOf(b, 'me'), posOf(b, 'pal'))).toBeLessThanOrEqual(2);
  });

  it('waits when no condition is true', () => {
    const b = battleOf([hero('warrior'), foe(9)]);
    expect(play(b, gambit([line('self_25', 'strike')])).done).toEqual([]);
    expect(posOf(b, 'me')).toEqual({ x: 0, y: 1 });
    expect(b.state.turnsPlayed).toBe(1);
  });
});
