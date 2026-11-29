import { describe, expect, it } from 'vitest';
import { AutoTurns, jobOf, type Members } from '../src/client/auto-turn.ts';
import { type Gambits, setGambit } from '../src/client/gambits.ts';
import type { Gambit } from '../src/content/gambits.ts';
import { Battle } from '../src/shared/battle/battle.ts';
import { flat, stateOf } from './battle-helpers.ts';

const unit = (id: string, def: string, team: 'hero' | 'enemy', x: number) => ({ id, def, team, x, y: 0 });
// the warrior acts; ash_wood has no Beacon, so an action is no defeat (battle-gambit.test.ts)
function battle() {
  const state = stateOf([
    unit('h0', 'warrior', 'hero', 0),
    unit('h1', 'archer', 'hero', 5),
    unit('e0', 'warrior', 'enemy', 1),
  ]);
  return new Battle(flat(8, 1), { ...state, scenario: 'ash_wood' });
}
function turns(b: Battle, members: Members | null = null) {
  let saved: Gambits = {};
  const store = { load: () => saved, save: (s: Gambits) => void (saved = s) };
  return { auto: new AutoTurns(members, store, b), store };
}
const yieldWhen = (when: 'ally_fell' | 'self_always'): Gambit => ({
  stance: 'hold',
  main: [{ on: true, when, act: 'yield' }],
  bonus: [],
});

describe('auto turns', () => {
  it('know the class of a sheet, and none of a creature', () => {
    expect(jobOf('warrior')).toBe('warrior');
    expect(jobOf('bat')).toBeNull();
  });

  it('play no hero until switched on', () => {
    const b = battle();
    const { auto } = turns(b);
    expect(auto.plays(b)).toBe(false);
    auto.set(b, 'h0', true, false);
    expect(auto.plays(b)).toBe(true);
  });

  it('wait for the next turn when switched on during the player one', () => {
    const b = battle();
    const { auto } = turns(b);
    auto.set(b, 'h0', true, true);
    expect(auto.isOn('h0')).toBe(true);
    expect(auto.plays(b)).toBe(false);
    b.state.turnsPlayed++;
    expect(auto.plays(b)).toBe(true);
  });

  it('keep a handed back turn with the player, and say the line', () => {
    const b = battle();
    const { auto, store } = turns(b, { h0: { id: 'warrior' } });
    store.save(setGambit({}, 'warrior', 'warrior', yieldWhen('self_always')));
    auto.set(b, 'h0', true, false);
    const r = auto.play(b);
    expect(r.handed).toBe(true);
    expect(r.said).toContain('(auto): devolveu o controle · linha 1');
    expect(b.state.turnsPlayed).toBe(0);
    expect(auto.plays(b)).toBe(false);
  });

  it('save the switch by member in an expedition, and only in memory outside one', () => {
    const b = battle();
    const room = turns(b, { h0: { id: 'r3' } });
    room.auto.set(b, 'h0', true, false);
    expect(room.store.load()).toEqual({ r3: { auto: true, sets: {} } });
    const alone = turns(b);
    alone.auto.set(b, 'h0', true, false);
    expect(alone.store.load()).toEqual({});
    expect(alone.auto.isOn('h0')).toBe(true);
    alone.auto.set(b, 'h0', false, false);
    expect(alone.auto.isOn('h0')).toBe(false);
  });

  it('play the turn and say what was done to whom', () => {
    const b = battle();
    const { auto } = turns(b);
    auto.set(b, 'h0', true, false);
    const r = auto.play(b);
    expect(r.handed).toBe(false);
    expect(r.said).toMatch(/\(auto\): .+ em .+ · linha \d/);
    expect(b.state.turnsPlayed).toBe(1);
  });

  it('tell a hero that an ally fell since its last turn, once', () => {
    const b = battle();
    const { auto, store } = turns(b, { h0: { id: 'warrior' } });
    store.save(setGambit({}, 'warrior', 'warrior', yieldWhen('ally_fell')));
    auto.set(b, 'h0', true, false);
    b.state.units = b.state.units.filter((u) => u.id !== 'h1');
    expect(auto.play(b).handed).toBe(true);
    b.state.turn = { ...b.state.turn, main: null, bonus: null };
    b.state.turn.actor = 'h0';
    b.state.turnsPlayed = 5;
    expect(auto.play(b).handed).toBe(false);
  });

  it('keep what each automatic turn did, newest first, for this battle only', () => {
    const b = battle();
    const { auto, store } = turns(b, { h0: { id: 'warrior' } });
    store.save(setGambit({}, 'warrior', 'warrior', yieldWhen('self_always')));
    auto.play(b);
    expect(auto.history).toEqual([
      {
        turn: 0,
        def: 'warrior',
        member: 'warrior',
        lines: [{ slot: 'main', line: 0, when: 'self_always', act: 'yield' }],
        said: '',
      },
    ]);
    for (let i = 1; i <= 15; i++) {
      b.state.turnsPlayed = i;
      auto.play(b);
    }
    expect(auto.history).toHaveLength(12);
    expect(auto.history[0].turn).toBe(15);
    auto.reset(b);
    expect(auto.history).toEqual([]);
  });

  it('keep whom each line was aimed at and what happened', () => {
    const b = battle();
    const { auto } = turns(b);
    auto.play(b);
    expect(auto.history[0].member).toBeNull();
    expect(auto.history[0].lines[0].unit).toBe('e0');
    expect(auto.history[0].said).toBeTruthy();
  });
});
