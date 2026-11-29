// The state of the 3D gambit screen: where the cursor is, what is open over the grid (a list, a line in hand, a
// question, the history of the auto turns) and what each input changes. Pure and tested (tests/gambit-state.test.ts): the window only draws it and
// feeds it. `used` false leaves the input to the window: the cursor walks, the button is pressed, Esc leaves.
import {
  BONUS_LINES,
  CONDITIONS,
  type Condition,
  type Gambit,
  MAIN_LINES,
  STANCES,
  YIELD,
} from '../content/gambits.ts';
import type { ActionKind } from '../shared/battle/action-slots.ts';
import { CONSUMABLE_IDS } from '../shared/battle/bag.ts';
import { type Aim, sideOf } from '../shared/battle/gambit-conditions.ts';
import { actionsFor, fillLine, moveLine, removeLine, setLine, toggleLine } from './gambit-edit.ts';
import type { WalkDir } from './spot-walk.ts';

// the grid's rows: the main list, then the secondary one
export const GRID_ROWS = MAIN_LINES + BONUS_LINES;
export type Cell = 'num' | 'on' | 'cond' | 'act';
export const cellId = (row: number, cell: Cell) => `r${row}.${cell}`;
export const slotOf = (row: number): ActionKind => (row < MAIN_LINES ? 'main' : 'bonus');
export const indexOf = (row: number) => (row < MAIN_LINES ? row : row - MAIN_LINES);
const rowOf = (slot: ActionKind, i: number) => (slot === 'main' ? i : MAIN_LINES + i);
export const lineAt = (g: Gambit, row: number) => g[slotOf(row)][indexOf(row)];
export function cellOf(id: string): { row: number; cell: Cell } | null {
  const m = /^r(\d+)\.(num|on|cond|act)$/.exec(id);
  return m ? { row: Number(m[1]), cell: m[2] as Cell } : null;
}

export interface GambitList {
  kind: 'cond' | 'act';
  row: number;
  tab: number;
}
export const COND_TABS: readonly Aim[] = ['foe', 'ally', 'self'];
const actTab = (act: string) => (act === YIELD ? 2 : CONSUMABLE_IDS.has(act) ? 1 : 0);
// what the open tab offers, in the order shown
export const entries = (list: GambitList, kit: readonly string[]): string[] =>
  list.kind === 'cond'
    ? CONDITIONS.filter((c) => sideOf(c) === COND_TABS[list.tab])
    : actionsFor(slotOf(list.row), kit).filter((a) => actTab(a) === list.tab);
// items go only in the secondary list (gambit-parse.ts)
export const locked = (list: GambitList, tab: number) =>
  list.kind === 'act' && tab === 1 && slotOf(list.row) === 'main';

export type GambitNotice =
  | { k: 'empty' | 'landed'; row: number }
  | { k: 'locked' }
  | { k: 'gone' }
  | { k: 'none' }
  | { k: 'edge'; slot: ActionKind };
export interface GambitScreen {
  mode: 'grid' | 'list' | 'lift' | 'confirm' | 'hist';
  at: string; // the button under the cursor
  row: number; // the line the side panel explains
  list?: GambitList;
  lift?: { row: number; from: number; orig: Gambit }; // `orig` is what putting it back restores
  ask?: 'erase' | 'restore';
  notice?: GambitNotice; // why nothing, or something else, happened; gone with the next input
}
export type GambitInput =
  | { k: 'focus' | 'press'; id: string }
  | { k: 'arrow'; dir: WalkDir }
  | { k: 'toggle' | 'erase' | 'back' }
  | { k: 'history'; n: number }; // the history opened or closed; `n` turns in it
export interface GambitResult {
  screen: GambitScreen;
  used: boolean;
  gambit?: Gambit; // to save
  restore?: true; // back to the class preset
  auto?: true; // flip the Auto switch
  all?: true; // flip the switch of the whole party
  hero?: number; // show this hero of the carousel
  jump?: number; // go to the line this turn of the history was played by
}
export const opened = (): GambitScreen => ({ mode: 'grid', at: cellId(0, 'cond'), row: 0 });

const to = (screen: GambitScreen, more: Omit<GambitResult, 'screen' | 'used'> = {}): GambitResult => ({
  screen,
  used: true,
  ...more,
});
const pass = (screen: GambitScreen): GambitResult => ({ screen, used: false });
const gridAt = (s: GambitScreen, at: string): GambitScreen => ({ mode: 'grid', at, row: cellOf(at)?.row ?? s.row });

function showTab(s: GambitScreen, list: GambitList, tab: number, kit: readonly string[]): GambitScreen {
  const next = { ...list, tab };
  return { ...s, mode: 'list', list: next, at: entries(next, kit).length ? 'it0' : `tab${tab}` };
}
// a list opens on the value the line has; on an empty row, on the first tab with something
function openList(s: GambitScreen, list: GambitList, g: Gambit, kit: readonly string[]): GambitScreen {
  const line = lineAt(g, list.row);
  const value = line && (list.kind === 'cond' ? line.when : line.act);
  const tabs = [0, 1, 2].filter((tab) => !locked(list, tab));
  const offers = (tab: number) => entries({ ...list, tab }, kit);
  const tab = tabs.find((n) => value && offers(n).includes(value)) ?? tabs.find((n) => offers(n).length) ?? 0;
  const open = showTab(s, list, tab, kit);
  const n = value ? offers(tab).indexOf(value) : -1;
  return n < 0 ? open : { ...open, at: `it${n}` };
}

function gridPress(s: GambitScreen, id: string, g: Gambit, kit: readonly string[]): GambitResult {
  const there = gridAt(s, id);
  const cell = cellOf(id);
  if (cell) {
    const { row } = cell;
    if (cell.cell === 'cond' || cell.cell === 'act')
      return to(openList(there, { kind: cell.cell, row, tab: 0 }, g, kit));
    if (!lineAt(g, row)) return to({ ...there, notice: { k: 'empty', row } });
    if (cell.cell === 'on') return to(there, { gambit: toggleLine(g, slotOf(row), indexOf(row)) });
    return to({ ...there, mode: 'lift', lift: { row, from: row, orig: g } });
  }
  if (id === 'auto') return to(there, { auto: true });
  if (id === 'all') return to(there, { all: true });
  const face = /^hero(\d+)$/.exec(id);
  if (face) return to(there, { hero: Number(face[1]) });
  if (id === 'restore') return to({ ...there, mode: 'confirm', ask: 'restore', at: 'keep' });
  const stance = STANCES.find((x) => id === `st-${x}`);
  return stance ? to(there, { gambit: { ...g, stance } }) : pass(s);
}

function onGrid(s: GambitScreen, input: GambitInput, g: Gambit, kit: readonly string[]): GambitResult {
  if (input.k === 'press') return gridPress(s, input.id, g, kit);
  const cell = input.k === 'toggle' ? cellOf(s.at) : null;
  if (!cell) return pass(s);
  if (!lineAt(g, cell.row)) return to({ ...s, notice: { k: 'empty', row: cell.row } });
  return to(s, { gambit: toggleLine(g, slotOf(cell.row), indexOf(cell.row)) });
}

function onList(s: GambitScreen, input: GambitInput, g: Gambit, kit: readonly string[]): GambitResult {
  const list = s.list!;
  const closed = gridAt(s, cellId(list.row, list.kind));
  if (input.k === 'back') return to(closed);
  if (input.k === 'arrow') {
    if (input.dir !== 'left' && input.dir !== 'right') return pass(s);
    const by = input.dir === 'left' ? -1 : 1;
    let tab = list.tab + by;
    while (locked(list, tab)) tab += by;
    return to(tab < 0 || tab > 2 ? s : showTab(s, list, tab, kit));
  }
  if (input.k !== 'press') return pass(s);
  if (input.id === 'close') return to(closed);
  const tabId = /^tab([0-2])$/.exec(input.id);
  if (tabId) {
    const tab = Number(tabId[1]);
    return to(locked(list, tab) ? { ...s, at: input.id, notice: { k: 'locked' } } : showTab(s, list, tab, kit));
  }
  const item = /^it(\d+)$/.exec(input.id);
  if (!item) return gridPress(closed, input.id, g, kit);
  const value = entries(list, kit)[Number(item[1])];
  if (!value) return pass(s);
  const patch = list.kind === 'cond' ? { when: value as Condition } : { act: value };
  const slot = slotOf(list.row);
  const filled = lineAt(g, list.row);
  // a list has no holes: a line made on an empty row lands on the first free one
  const row = filled ? list.row : rowOf(slot, g[slot].length);
  const gambit = filled ? setLine(g, slot, indexOf(row), patch) : fillLine(g, slot, patch, kit);
  const screen = gridAt(s, cellId(row, list.kind));
  return to(row === list.row ? screen : { ...screen, notice: { k: 'landed', row } }, { gambit });
}

// the line in hand goes one row up or down inside its list, saved at each step
function shift(s: GambitScreen, by: -1 | 1, g: Gambit): GambitResult {
  const lift = s.lift!;
  const slot = slotOf(lift.row);
  const gambit = moveLine(g, slot, indexOf(lift.row), by);
  if (gambit === g) return to({ ...s, notice: { k: 'edge', slot } });
  const row = lift.row + by;
  const i = indexOf(row);
  // the cursor leaves a move button that has nowhere else to go
  const stuck = s.at === (by < 0 ? 'up' : 'down') && (i === 0 || i === gambit[slot].length - 1);
  const at = stuck || s.at === cellId(lift.row, 'num') ? cellId(row, 'num') : s.at;
  return to({ ...s, at, row, lift: { ...lift, row } }, { gambit });
}

function onLift(s: GambitScreen, input: GambitInput, g: Gambit): GambitResult {
  const lift = s.lift!;
  const num = cellId(lift.row, 'num');
  const undo = () => to(gridAt(s, cellId(lift.from, 'num')), { gambit: lift.orig });
  const ask = () => to({ ...s, mode: 'confirm', ask: 'erase', at: 'keep' });
  if (input.k === 'back') return undo();
  if (input.k === 'erase') return ask();
  if (input.k === 'arrow') {
    if (s.at !== num)
      return input.dir === 'left' && ['del', 'up', 'drop'].includes(s.at) ? to({ ...s, at: num }) : pass(s);
    if (input.dir === 'up') return shift(s, -1, g);
    if (input.dir === 'down') return shift(s, 1, g);
    return to(input.dir === 'right' ? { ...s, at: 'del' } : s);
  }
  if (input.k !== 'press') return pass(s);
  if (input.id === 'up' || input.id === 'down') return shift({ ...s, at: input.id }, input.id === 'up' ? -1 : 1, g);
  if (input.id === 'drop' || input.id === num) return to(gridAt(s, num));
  if (input.id === 'undo') return undo();
  return input.id === 'del' ? ask() : to(s);
}

function onConfirm(s: GambitScreen, input: GambitInput): GambitResult {
  const kept: GambitScreen =
    s.ask === 'erase' ? { ...s, mode: 'lift', ask: undefined, at: 'del' } : gridAt(s, 'restore');
  if (input.k === 'back') return to(kept);
  if (input.k !== 'press') return pass(s);
  if (input.id === 'keep') return to(kept);
  if (input.id !== 'yes') return to(s);
  if (s.ask !== 'erase') return to(gridAt(s, 'restore'), { restore: true });
  // erased from where the line was picked up, so the moves made with it in hand do not stay
  const { from, orig } = s.lift!;
  return to(gridAt(s, cellId(from, 'num')), { gambit: removeLine(orig, slotOf(from), indexOf(from)) });
}

function onHist(s: GambitScreen, input: GambitInput, g: Gambit, kit: readonly string[]): GambitResult {
  const closed = gridAt(s, 'hist');
  if (input.k === 'back') return to(closed);
  if (input.k !== 'press') return pass(s);
  if (input.id === 'close') return to(closed);
  const turn = /^h(\d+)$/.exec(input.id);
  return turn ? to(s, { jump: Number(turn[1]) }) : gridPress(closed, input.id, g, kit);
}

export function run(s: GambitScreen, input: GambitInput, g: Gambit, kit: readonly string[]): GambitResult {
  if (input.k === 'focus') {
    if (input.id === s.at) return to(s);
    const row = (s.mode === 'grid' ? cellOf(input.id)?.row : undefined) ?? s.row;
    return to({ ...s, at: input.id, row, notice: undefined });
  }
  const now = { ...s, notice: undefined };
  if (input.k === 'history') {
    if (s.mode === 'hist') return to(gridAt(now, 'hist'));
    // only from the sheet: a list, a line in hand and a question are closed first
    return s.mode === 'grid' ? to({ mode: 'hist', at: input.n ? 'h0' : 'close', row: s.row }) : pass(s);
  }
  if (s.mode === 'hist') return onHist(now, input, g, kit);
  if (s.mode === 'list') return onList(now, input, g, kit);
  if (s.mode === 'lift') return onLift(now, input, g);
  if (s.mode === 'confirm') return onConfirm(now, input);
  return onGrid(now, input, g, kit);
}
