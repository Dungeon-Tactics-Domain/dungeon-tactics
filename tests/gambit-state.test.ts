import { describe, expect, it } from 'vitest';
import { cellId, entries, type GambitInput, type GambitScreen, opened, run } from '../src/client/gambit-state.ts';
import { CONDITIONS, type Gambit, PRESETS, YIELD } from '../src/content/gambits.ts';
import { JOBS, type Job } from '../src/content/party.ts';
import { CONSUMABLE_IDS } from '../src/shared/battle/bag.ts';
import { parseGambit } from '../src/shared/battle/gambit-parse.ts';
import { UNIT_DEFS } from '../src/shared/battle/units.ts';

const kit = UNIT_DEFS.archer.abilities;
const preset = PRESETS.archer; // 4 main lines, 1 secondary line

// plays inputs in order, keeping the saved gambit as the window would
function play(inputs: GambitInput[], job: Job = 'archer') {
  const abilities = UNIT_DEFS[job].abilities;
  let gambit: Gambit = PRESETS[job];
  let screen: GambitScreen = opened();
  let last = run(screen, { k: 'focus', id: screen.at }, gambit, abilities);
  for (const input of inputs) {
    last = run(screen, input, gambit, abilities);
    screen = last.screen;
    gambit = last.gambit ?? gambit;
  }
  return { ...last, screen, saved: gambit };
}
const press = (id: string): GambitInput => ({ k: 'press', id });
const focus = (id: string): GambitInput => ({ k: 'focus', id });
const arrow = (dir: 'up' | 'down' | 'left' | 'right'): GambitInput => ({ k: 'arrow', dir });
const back: GambitInput = { k: 'back' };

describe('gambit screen: the grid', () => {
  it('opens on the first condition and leaves the arrows and Esc to the window', () => {
    expect(opened()).toMatchObject({ mode: 'grid', at: 'r0.cond', row: 0 });
    expect(play([arrow('down')]).used).toBe(false);
    expect(play([back]).used).toBe(false);
  });

  it('explains the row in focus', () => {
    expect(play([focus('r9.act')]).screen.row).toBe(9);
    expect(play([focus('r9.act'), focus('auto')]).screen.row).toBe(9);
  });

  it('switches a line from its switch and with the toggle key on any cell of the row', () => {
    expect(play([press('r1.on')]).saved.main[1].on).toBe(false);
    for (const cell of ['num', 'on', 'cond', 'act'] as const)
      expect(play([focus(cellId(8, cell)), { k: 'toggle' }]).saved.bonus[0].on, cell).toBe(false);
  });

  it('says an empty row is empty, and changes nothing', () => {
    for (const input of [press('r6.on'), press('r6.num')]) {
      const out = play([input]);
      expect(out.screen.notice).toEqual({ k: 'empty', row: 6 });
      expect(out.saved).toBe(preset);
      expect(out.screen.mode).toBe('grid');
    }
    expect(play([focus('r6.cond'), { k: 'toggle' }]).screen.notice).toEqual({ k: 'empty', row: 6 });
  });

  it('keeps a notice until the cursor moves', () => {
    expect(play([focus('r6.on'), press('r6.on'), focus('r6.on')]).screen.notice).toBeDefined();
    expect(play([focus('r6.on'), press('r6.on'), focus('r6.cond')]).screen.notice).toBeUndefined();
  });

  it('leaves the toggle key to the button when the cursor is off the lines', () => {
    const out = play([focus('auto'), { k: 'toggle' }]);
    expect(out.used).toBe(false);
    expect(out.gambit).toBeUndefined();
  });

  it('sets the stance and flips Auto', () => {
    expect(play([press('st-hold')]).saved.stance).toBe('hold');
    expect(play([press('st-nothing')]).gambit).toBeUndefined();
    expect(play([press('auto')]).auto).toBe(true);
  });

  it('asks before restoring the class preset', () => {
    const asked = play([press('restore')]);
    expect(asked.screen).toMatchObject({ mode: 'confirm', ask: 'restore', at: 'keep' });
    expect(asked.restore).toBeUndefined();
    expect(play([press('restore'), press('keep')]).screen).toMatchObject({ mode: 'grid', at: 'restore' });
    expect(play([press('restore'), back]).screen.mode).toBe('grid');
    const done = play([press('restore'), press('yes')]);
    expect(done.restore).toBe(true);
    expect(done.screen.mode).toBe('grid');
  });
});

describe('gambit screen: the lists', () => {
  it('opens a list on the tab and the entry in use', () => {
    const cond = play([press('r2.cond')]).screen; // foe_nearest
    expect(cond).toMatchObject({ mode: 'list', list: { kind: 'cond', row: 2, tab: 0 }, at: 'it0' });
    const hand = play([press('r0.act')]).screen; // the hand back line
    expect(hand).toMatchObject({ list: { kind: 'act', tab: 2 }, at: 'it0' });
    const ally = play([press('r0.cond')]).screen; // ally_25
    expect(ally.list?.tab).toBe(1);
    expect(entries(ally.list!, kit)[Number(ally.at.slice(2))]).toBe('ally_25');
  });

  it('keeps every condition and every action that fits in exactly one tab', () => {
    const conds = [0, 1, 2].flatMap((tab) => entries({ kind: 'cond', row: 0, tab }, kit));
    expect([...conds].sort()).toEqual([...CONDITIONS].sort());
    const bonus = [0, 1, 2].flatMap((tab) => entries({ kind: 'act', row: 8, tab }, kit));
    for (const item of CONSUMABLE_IDS) expect(bonus).toContain(item);
    expect(bonus).toContain(YIELD);
    expect(new Set(bonus).size).toBe(bonus.length);
  });

  it('puts the picked value on the line and goes back to its cell', () => {
    const out = play([press('r1.cond'), press('tab2'), press('it0')]);
    expect(out.saved.main[1]).toEqual({ ...preset.main[1], when: 'self_always' });
    expect(out.screen).toMatchObject({ mode: 'grid', at: 'r1.cond', row: 1 });
    expect(out.screen.notice).toBeUndefined();
  });

  it('adds the line of an empty row at the first free row of its part, and says so', () => {
    const out = play([press('r6.cond'), press('it0')]);
    expect(out.saved.main).toHaveLength(5);
    expect(out.screen).toMatchObject({ at: 'r4.cond', row: 4, notice: { k: 'landed', row: 4 } });
    const next = play([press('r9.cond'), press('it0')]);
    expect(next.saved.bonus).toHaveLength(2);
    expect(next.screen.notice).toBeUndefined(); // row 9 was the first free one
  });

  it('keeps the items out of the main lines, and says why', () => {
    const out = play([press('r2.act'), press('tab1')]);
    expect(out.screen.list?.tab).toBe(0);
    expect(out.screen.notice).toEqual({ k: 'locked' });
    // the arrows step over the locked tab
    expect(play([press('r2.act'), arrow('right')]).screen.list?.tab).toBe(2);
    expect(play([press('r0.act'), arrow('left')]).screen.list?.tab).toBe(0);
    expect(play([press('r8.act'), arrow('right')]).screen.list?.tab).toBe(1);
  });

  it('stops the tabs at both ends and leaves up and down to the window', () => {
    expect(play([press('r2.cond'), arrow('left')]).screen.list?.tab).toBe(0);
    expect(play([press('r2.cond'), arrow('right'), arrow('right'), arrow('right')]).screen.list?.tab).toBe(2);
    expect(play([press('r2.cond'), arrow('down')]).used).toBe(false);
  });

  it('opens a list with no ability of the class on a tab that has something', () => {
    const lancer = UNIT_DEFS.lancer.abilities;
    const { list, at } = play([press('r8.act')], 'lancer').screen;
    expect(entries(list!, lancer).length).toBeGreaterThan(0);
    expect(at).toBe('it0');
    const empty = play([press('r8.act'), press('tab0')], 'lancer').screen;
    expect(empty).toMatchObject({ list: { tab: 0 }, at: 'tab0' });
  });

  it('closes on Esc or its button, and any other press closes it and acts', () => {
    for (const out of [play([press('r2.act'), back]), play([press('r2.act'), press('close')])])
      expect(out.screen).toMatchObject({ mode: 'grid', at: 'r2.act' });
    expect(play([press('r2.act'), press('st-hold')]).saved.stance).toBe('hold');
    expect(play([press('r2.act'), press('r1.cond')]).screen.list).toMatchObject({ kind: 'cond', row: 1 });
  });

  it('saves only lines the game accepts, whatever is picked', () => {
    for (const job of JOBS) {
      const abilities = UNIT_DEFS[job].abilities;
      for (const row of [0, 7, 8, 11])
        for (const kind of ['cond', 'act'] as const)
          for (const tab of [0, 1, 2])
            for (let n = 0; n < entries({ kind, row, tab }, abilities).length; n++) {
              const out = play([press(cellId(row, kind)), press(`tab${tab}`), press(`it${n}`)], job);
              expect(parseGambit(out.saved, abilities), `${job} ${row} ${kind} ${tab} ${n}`).toEqual(out.saved);
            }
    }
  });
});

describe('gambit screen: a line in hand', () => {
  it('moves it inside its part, saving each step', () => {
    const out = play([press('r1.num'), arrow('down'), arrow('down')]);
    expect(out.saved.main[3]).toEqual(preset.main[1]);
    expect(out.screen).toMatchObject({ mode: 'lift', row: 3, at: 'r3.num', lift: { row: 3, from: 1 } });
  });

  it('stops at both ends of its part, and says so', () => {
    const top = play([press('r0.num'), arrow('up')]);
    expect(top.screen.notice).toEqual({ k: 'edge', slot: 'main' });
    expect(top.saved).toBe(preset);
    const low = play([press('r8.num'), arrow('down')]);
    expect(low.screen.notice).toEqual({ k: 'edge', slot: 'bonus' });
  });

  it('reaches the panel to the right and comes back', () => {
    expect(play([press('r1.num'), arrow('right')]).screen.at).toBe('del');
    expect(play([press('r1.num'), arrow('right'), arrow('left')]).screen.at).toBe('r1.num');
    expect(play([press('r1.num'), arrow('left')]).screen.at).toBe('r1.num');
    expect(play([press('r1.num'), focus('del'), arrow('up')]).used).toBe(false);
  });

  it('drops it, or puts everything back', () => {
    for (const drop of [press('drop'), press('r2.num')]) {
      const out = play([press('r1.num'), arrow('down'), drop]);
      expect(out.screen).toMatchObject({ mode: 'grid', at: 'r2.num' });
      expect(out.screen.lift).toBeUndefined();
    }
    for (const undo of [press('undo'), back]) {
      const out = play([press('r1.num'), arrow('down'), arrow('down'), undo]);
      expect(out.saved).toEqual(preset);
      expect(out.screen).toMatchObject({ mode: 'grid', at: 'r1.num' });
    }
  });

  it('takes the cursor off a move button that stops working', () => {
    const out = play([press('r1.num'), focus('up'), press('up')]);
    expect(out.screen.at).toBe('r0.num');
  });

  it('ignores presses outside it', () => {
    const out = play([press('r1.num'), press('r2.cond'), press('auto')]);
    expect(out.screen.mode).toBe('lift');
    expect(out.auto).toBeUndefined();
  });

  it('erases only after the confirmation, and from where the line was', () => {
    const asked = play([press('r1.num'), { k: 'erase' }]);
    expect(asked.screen).toMatchObject({ mode: 'confirm', ask: 'erase', at: 'keep' });
    expect(asked.saved).toBe(preset);
    const kept = play([press('r1.num'), press('del'), press('keep')]);
    expect(kept.screen).toMatchObject({ mode: 'lift', at: 'del' });
    const gone = play([press('r1.num'), arrow('down'), press('del'), press('yes')]);
    expect(gone.saved.main).toEqual(preset.main.filter((_, i) => i !== 1));
    expect(gone.screen).toMatchObject({ mode: 'grid', at: 'r1.num' });
  });

  it('does not erase from the grid', () => {
    expect(play([focus('r1.num'), { k: 'erase' }]).used).toBe(false);
  });
});
