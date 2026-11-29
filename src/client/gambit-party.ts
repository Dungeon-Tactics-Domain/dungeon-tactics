// The party side of the 3D gambit screen: whose lists the carousel walks and in what order, how many heroes are on
// Auto and which line a turn of the history was played by. Pure and tested (tests/gambit-party.test.ts); the window is
// town3d/gambit3d.ts.
import { type Gambit, MAIN_LINES } from '../content/gambits.ts';
import { controlOf, SCENARIOS } from '../shared/battle/scenarios.ts';
import type { BattleState, UnitState } from '../shared/battle/types.ts';
import { type AutoEntry, jobOf } from './auto-turn.ts';
import { cellId, type GambitScreen } from './gambit-state.ts';

// Q/E and the shoulders go round the party, past the last back to the first
export const heroAt = (at: number, by: number, n: number) => (((at + by) % n) + n) % n;

// in battle: the heroes the player commands, in the battle's own order (a creature on their side has no lists)
export const fightHeroes = (s: BattleState): UnitState[] =>
  s.units.filter((u) => jobOf(u.def) && controlOf(SCENARIOS[s.scenario], u.team) === 'player');

// in town: the deployed party in its order; the member opened from Party joins at the end when it stays in town
export const townHeroes = (deployed: readonly string[], opened: string): string[] =>
  deployed.includes(opened) ? [...deployed] : [...deployed, opened];

// "Todos no automático (N de M)"
export const onAuto = (autos: readonly boolean[]) => autos.filter(Boolean).length;
// the switch of all: whoever is off goes on; with every one on already, all go off. The heroes to flip
export function allFlips(autos: readonly boolean[]): number[] {
  const all = autos.every(Boolean);
  return autos.flatMap((on, i) => (on === all ? [i] : []));
}

// the sheet's row of the first line a turn was played by, while that line still says the same; null when it moved,
// changed or the turn played none ("nothing to do")
export function historyRow(e: AutoEntry, g: Gambit): number | null {
  const l = e.lines[0];
  const now = l && g[l.slot][l.line];
  if (!now || now.when !== l.when || now.act !== l.act) return null;
  return l.slot === 'main' ? l.line : MAIN_LINES + l.line;
}
// where opening a turn of the history goes: its hero (by unit id) and its row; null when either is gone
export function jumpTo(e: AutoEntry, keys: readonly string[], gambitOf: (hero: number) => Gambit) {
  const hero = keys.indexOf(e.who);
  const row = hero < 0 ? null : historyRow(e, gambitOf(hero));
  return row === null ? null : { hero, row };
}
export const landed = (row: number): GambitScreen => ({ mode: 'grid', at: cellId(row, 'cond'), row });

// another hero: the sheet and the history stay where they are, anything open over them closes
export const switched = (s: GambitScreen): GambitScreen =>
  s.mode === 'grid' || s.mode === 'hist' ? { ...s, notice: undefined } : landed(s.row);
