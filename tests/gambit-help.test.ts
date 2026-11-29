import { describe, expect, it } from 'vitest';
import type { AutoEntry } from '../src/client/auto-turn.ts';
import {
  actHelp,
  condHelp,
  costChip,
  entryLine,
  type GambitData,
  helpLine,
  lineWhy,
  lockLine,
} from '../src/client/gambit-help.ts';
import { type GambitScreen, opened } from '../src/client/gambit-state.ts';
import { CONDITIONS, PRESETS, STANCES, YIELD } from '../src/content/gambits.ts';
import { ABILITIES } from '../src/shared/battle/abilities.ts';
import { CONSUMABLE_IDS } from '../src/shared/battle/bag.ts';
import { UNIT_DEFS } from '../src/shared/battle/units.ts';

const mage: GambitData = {
  name: 'Odo',
  kit: UNIT_DEFS.mage.abilities,
  gambit: PRESETS.mage,
  auto: true,
  pools: { hp: [90, 100], mana: [22, 60] },
  bag: { life_potion: 2 },
};
const at = (patch: Partial<GambitScreen>): GambitScreen => ({ ...opened(), ...patch });

describe('gambit help', () => {
  it('says when every condition holds, naming the hero where it is about them', () => {
    const seen = new Set(CONDITIONS.map((c) => condHelp(c, 'Odo')));
    expect(seen.size).toBe(CONDITIONS.length);
    for (const c of CONDITIONS.filter((x) => x.startsWith('self_') && x !== 'self_always'))
      expect(condHelp(c, 'Odo'), c).toContain('Odo');
  });

  it('describes every action, with the bag count for an item', () => {
    for (const id of Object.keys(ABILITIES)) expect(actHelp(id, mage.bag), id).not.toContain('undefined');
    expect(actHelp('life_potion', mage.bag)).toContain('2 na bolsa');
    for (const item of CONSUMABLE_IDS) expect(actHelp(item, {}), item).toContain('nenhum na bolsa');
    expect(actHelp(YIELD, {})).toContain('você');
  });

  it('writes the cost as the bars name it', () => {
    expect(costChip('blast', {})).toBe('25 MP');
    expect(costChip('shield_bash', {})).toBe('10 ST');
    expect(costChip('strike', {})).toBe('grátis');
    expect(costChip('life_potion', mage.bag)).toBe('×2');
    expect(costChip(YIELD, {})).toBe('');
  });

  it('warns of a line the hero cannot pay now', () => {
    expect(lockLine(mage, 'blast', 1)).toContain('Com 22 MP a linha 2 não cabe');
    expect(lockLine(mage, 'firebolt', 2)).toBeNull();
    expect(lockLine(mage, 'ether', 8)).toContain('bolsa');
    expect(lockLine(mage, 'life_potion', 8)).toBeNull();
    expect(lockLine(mage, YIELD, 0)).toBeNull();
    expect(lockLine({ ...mage, pools: { hp: [1, 1], mana: [25, 60] } }, 'blast', 1)).toBeNull();
  });

  it('explains a line in one sentence for each stance', () => {
    const line = mage.gambit.main[1];
    const seen = new Set(STANCES.map((stance) => lineWhy({ ...mage, gambit: { ...mage.gambit, stance } }, line)));
    expect(seen.size).toBe(STANCES.length);
    expect(lineWhy(mage, mage.gambit.main[0])).toContain('devolve');
  });

  it('has a help line for every place the cursor can be', () => {
    const lift = { row: 1, from: 1, orig: mage.gambit };
    const screens: GambitScreen[] = [
      ...['r0.num', 'r0.on', 'r0.cond', 'r0.act', 'r7.cond', 'auto', 'st-hold', 'restore'].map((id) =>
        at({ at: id, row: Number(/^r(\d+)/.exec(id)?.[1] ?? 0) }),
      ),
      at({ mode: 'list', list: { kind: 'cond', row: 1, tab: 0 }, at: 'it0' }),
      at({ mode: 'list', list: { kind: 'act', row: 1, tab: 0 }, at: 'it0' }),
      at({ mode: 'list', list: { kind: 'act', row: 1, tab: 0 }, at: 'tab1' }),
      at({ mode: 'list', list: { kind: 'act', row: 1, tab: 0 }, at: 'close' }),
      at({ mode: 'lift', lift, at: 'r1.num' }),
      at({ mode: 'lift', lift, at: 'del' }),
      at({ mode: 'confirm', ask: 'erase', lift, at: 'keep' }),
      at({ mode: 'confirm', ask: 'restore', at: 'keep' }),
      at({ notice: { k: 'empty', row: 6 } }),
      at({ notice: { k: 'landed', row: 4 } }),
      at({ notice: { k: 'locked' } }),
      at({ notice: { k: 'edge', slot: 'bonus' } }),
    ];
    for (const s of screens) {
      const line = helpLine(s, mage);
      expect(line, `${s.mode} ${s.at}`).toBeTruthy();
      expect(line, `${s.mode} ${s.at}`).not.toContain('undefined');
    }
  });

  it('writes a turn of the history and the history help', () => {
    const e: AutoEntry = {
      turn: 4,
      who: 'h1',
      def: 'archer',
      member: null,
      lines: [{ slot: 'main', line: 2, when: 'foe_nearest', act: 'shot', unit: 'e0' }],
      said: 'acertou',
    };
    expect(entryLine(e)).toMatch(/^Turno 5: .+, .+ · linha 3 — acertou$/);
    expect(entryLine({ ...e, lines: [], said: '' })).toMatch(/nada a fazer$/);
    const hist = at({ mode: 'hist', at: 'h0' });
    expect(helpLine(hist, mage, [e])).toBe(entryLine(e));
    expect(helpLine(at({ mode: 'hist', at: 'close' }), mage, [])).toContain('batalha atual');
    expect(helpLine(at({ mode: 'hist', at: 'h0', notice: { k: 'none' } }), mage, [e])).toContain('nenhuma linha');
    expect(helpLine(at({ mode: 'hist', at: 'h0', notice: { k: 'gone' } }), mage, [e])).toContain('mudou');
  });
});
