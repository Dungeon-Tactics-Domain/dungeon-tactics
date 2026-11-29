// The Auto heroes of one battle: who plays by their gambit, which turn the player keeps (handed back, or Auto switched on
// in the middle of it) and the line that says what an automatic turn did. Pure and tested; the loop is game/turn-loop.ts
// and the window game/auto-panel.ts.
import { type Condition, type Gambit, PRESETS, YIELD } from '../content/gambits.ts';
import { JOBS, type Job } from '../content/party.ts';
import type { ActionKind } from '../shared/battle/action-slots.ts';
import type { Battle } from '../shared/battle/battle.ts';
import { alliesOf } from '../shared/battle/gambit-conditions.ts';
import { type GambitTurn, playGambitTurn } from '../shared/battle/gambit-turn.ts';
import type { BattleEvent, UnitState } from '../shared/battle/types.ts';
import { baseDef } from '../shared/battle/units.ts';
import { eventLog } from './battle-text.ts';
import { classOf } from './dev-roster.ts';
import { actName } from './gambit-edit.ts';
import { type Gambits, gambitOf, isAuto, restoreGambit, setAuto, setGambit } from './gambits.ts';
import { t, unitName } from './i18n.ts';

export interface GambitStore {
  load(): Gambits;
  save(s: Gambits): void;
}
// what one automatic turn did, for the history (Nov 28: this battle only, kept in memory)
export interface AutoEntry {
  turn: number;
  who: string; // the unit that played it: the gambit screen opens its hero
  def: string;
  member: string | null;
  lines: { slot: ActionKind; line: number; when: Condition; act: string; unit?: string }[]; // a hand-back aims at nobody
  said: string; // what happened, as the help line says it
}
const HISTORY = 12; // turns kept

// who stands on each hero spawn of an expedition room (crawl.ts CrawlRoom.heroes)
export type Members = Record<string, { id: string }>;

// the class whose lists a sheet follows; null for what has none (a creature on the heroes' side)
export const jobOf = (def: string): Job | null => {
  const job = (classOf(def) ?? baseDef(def)) as Job;
  return JOBS.includes(job) ? job : null;
};

const turnKey = (b: Battle) => `${b.state.turnsPlayed}:${b.state.turn.actor}`;

export class AutoTurns {
  history: AutoEntry[] = []; // newest first
  private kept = ''; // the turn the player keeps
  private readonly here = new Set<string>(); // a hero with no party member (outside an expedition): this battle only
  private readonly lists = new Map<string, Gambit>(); // and its lists changed on the gambit screen, this battle only
  private start: UnitState[] = [];
  private readonly seen = new Map<string, string[]>(); // who stood with each hero at its last turn

  constructor(
    private readonly members: Members | null,
    private readonly store: GambitStore,
    battle: Battle,
  ) {
    this.reset(battle);
  }

  // a new or restarted battle; the switches stay
  reset(battle: Battle) {
    this.kept = '';
    this.seen.clear();
    this.history = [];
    this.start = [...battle.state.units];
  }

  member(unit: string): string | null {
    return this.members && Object.hasOwn(this.members, unit) ? this.members[unit].id : null;
  }

  isOn(unit: string): boolean {
    const id = this.member(unit);
    return id ? isAuto(this.store.load(), id) : this.here.has(unit);
  }

  // `playing`: the player has this turn on screen now; switched on during it, Auto waits for the next one
  set(battle: Battle, unit: string, on: boolean, playing: boolean) {
    const id = this.member(unit);
    if (id) this.store.save(setAuto(this.store.load(), id, on));
    else if (on) this.here.add(unit);
    else this.here.delete(unit);
    if (on && playing && !battle.over && battle.state.turn.actor === unit) this.kept = turnKey(battle);
  }

  // outside an expedition, the class preset
  gambit(unit: UnitState): Gambit | null {
    const job = jobOf(unit.def);
    if (!job) return null;
    const id = this.member(unit.id);
    return id ? gambitOf(this.store.load(), id, job) : (this.lists.get(unit.id) ?? PRESETS[job]);
  }

  // the gambit screen's change of a hero's lists; null puts back the class preset
  edit(unit: UnitState, g: Gambit | null) {
    const job = jobOf(unit.def);
    if (!job) return;
    const id = this.member(unit.id);
    if (id) this.store.save(g ? setGambit(this.store.load(), id, job, g) : restoreGambit(this.store.load(), id, job));
    else if (g) this.lists.set(unit.id, g);
    else this.lists.delete(unit.id);
  }

  plays(battle: Battle): boolean {
    if (battle.over) return false;
    const me = battle.actor;
    return !!me && this.isOn(me.id) && !!jobOf(me.def) && this.kept !== turnKey(battle);
  }

  // notes who stands with the current unit, for its "a hero fell since my last turn"
  mark(battle: Battle) {
    const me = battle.over ? undefined : battle.actor;
    if (me)
      this.seen.set(
        me.id,
        alliesOf(battle.state, me).map((u) => u.id),
      );
  }

  private fallen(battle: Battle): boolean {
    const me = battle.actor;
    // at a hero's first turn, whoever the battle started with counts
    const before = this.seen.get(me.id) ?? alliesOf({ ...battle.state, units: this.start }, me).map((u) => u.id);
    return before.some((id) => !battle.state.units.some((u) => u.id === id));
  }

  private record(battle: Battle, me: UnitState, gambit: Gambit, turn: GambitTurn, played: number) {
    const used = [...turn.done, ...(turn.handed ? [{ ...turn.handed, act: YIELD }] : [])];
    this.history.unshift({
      turn: played,
      who: me.id,
      def: me.def,
      member: this.member(me.id),
      lines: used.map((u) => ({ ...u, when: gambit[u.slot][u.line].when })),
      said: eventLog(turn.events.slice(0, turn.own), battle.state), // this turn only: the history names it by its hero
    });
    this.history.length = Math.min(this.history.length, HISTORY);
  }

  // the current hero's turn by its gambit, and the line that says it
  play(battle: Battle): { events: BattleEvent[]; said: string; handed: boolean } {
    const me = battle.actor;
    const gambit = this.gambit(me)!;
    const ctx = { fallen: this.fallen(battle) };
    this.mark(battle);
    const key = turnKey(battle);
    const defs = new Map(battle.state.units.map((u) => [u.id, u.def]));
    const played = battle.state.turnsPlayed; // before the turn ends and counts itself
    const turn = playGambitTurn(battle, gambit, ctx);
    if (turn.handed) this.kept = key;
    this.record(battle, me, gambit, turn, played);
    return { events: turn.events, said: autoLine(me.id, turn, defs), handed: !!turn.handed };
  }
}

const lineName = (slot: 'main' | 'bonus', line: number) =>
  slot === 'main'
    ? t(`linha ${line + 1}`, `line ${line + 1}`)
    : t(`secundária, linha ${line + 1}`, `secondary line ${line + 1}`);

// "Odo (auto): Cura em Bran · secundária, linha 1" (Nov 28 grill: what happened and by which line)
export function autoLine(me: string, turn: GambitTurn, defs: Map<string, string>): string {
  const name = (id: string) => unitName(defs.get(id)!);
  const said = turn.done.map((d) => {
    const on = d.unit === me ? '' : t(` em ${name(d.unit)}`, ` on ${name(d.unit)}`);
    return `${actName(d.act)}${on} · ${lineName(d.slot, d.line)}`;
  });
  if (turn.handed)
    said.push(`${t('devolveu o controle', 'handed back')} · ${lineName(turn.handed.slot, turn.handed.line)}`);
  if (!said.length)
    said.push(
      turn.events.some((e) => e.k === 'move' && e.unit === me)
        ? t('só andou', 'only walked')
        : t('nada a fazer', 'nothing to do'),
    );
  return `${name(me)} (auto): ${said.join('; ')}`;
}
