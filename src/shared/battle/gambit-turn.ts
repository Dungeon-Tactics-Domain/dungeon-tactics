// A hero's turn played by its gambit (content/gambits.ts): the main list, then the secondary one, each taking its first
// true line that can be done this turn; the stance picks the tile to do it from and where to end. Deterministic, like the
// enemy AI, whose tile scoring it borrows (ai.ts); the dice are the battle's own.
import { type Gambit, type GambitLine, type Stance, YIELD } from '../../content/gambits.ts';
import { ABILITIES } from './abilities.ts';
import { type ActionKind, abilityKind } from './action-slots.ts';
import { AI_WEIGHTS, chooseRetreat, faceFoe, positionScore, walkMap } from './ai.ts';
import { CONSUMABLE, CONSUMABLE_IDS, type ItemOptions, itemOptions } from './bag.ts';
import type { Battle } from './battle.ts';
import type { Preview } from './combat.ts';
import { aimOf, alliesOf, conditionUnits, type GambitContext, hasEffect, targetsOf } from './gambit-conditions.ts';
import { fitsSlot } from './gambit-parse.ts';
import { dist, posKey, samePos, subOf, tileAt } from './grid.ts';
import { type AbilityOptions, actionOptions } from './options.ts';
import { cellsOf } from './pathing.ts';
import type { BattleEvent, BattleState, Pos, UnitState } from './types.ts';
import { UNIT_DEFS } from './units.ts';

export interface GambitAct {
  slot: ActionKind;
  line: number; // index in its list
  act: string;
  unit: string; // whom it was aimed at
}
export interface GambitTurn {
  events: BattleEvent[];
  done: GambitAct[];
  // the "hand back" line that was true: the turn stays open, the player's
  handed: { slot: ActionKind; line: number } | null;
  // how many of `events` are the unit's own: the turn's end then fires the charges due and starts the next unit's turn
  own?: number;
}

const W = AI_WEIGHTS;
// cautious fears the tiles foes reach three times as much and is not drawn to them; group is not drawn to them either
const STANCE_W: Record<Stance, typeof W> = {
  advance: W,
  cautious: { ...W, THREAT: W.THREAT * 3, APPROACH: 0 },
  group: { ...W, APPROACH: 0 },
  hold: W,
};
const GROUP_PULL = 10; // per tile away from the nearest ally past one, in the group stance (position weights' own scale)

const groupPull = (state: BattleState, me: UnitState, stance: Stance, sub: number) => {
  const mates = stance === 'group' ? alliesOf(state, me).filter((u) => u.id !== me.id) : [];
  return (at: Pos) =>
    mates.length ? -GROUP_PULL * Math.max(0, Math.min(...mates.map((u) => dist(at, u.pos))) / sub - 1) : 0;
};

// what a tile is worth to the unit in its stance
function scorer(battle: Battle, stance: Stance): (at: Pos) => number {
  const { grid, state } = battle;
  const me = battle.actor;
  const walk = walkMap(grid, state, me);
  const pull = groupPull(state, me, stance, subOf(grid));
  const seen = new Map<string, number>();
  return (at) => {
    let v = seen.get(posKey(at));
    if (v === undefined) {
      const moved = { ...state, units: state.units.map((u) => (u === me ? { ...u, pos: at } : u)) };
      const there = moved.units.find((u) => u.id === me.id)!;
      v = positionScore(grid, moved, there, at, true, walk, STANCE_W[stance]) + pull(at);
      seen.set(posKey(at), v);
    }
    return v;
  };
}

// what an ability's preview is worth, in expected life (as the AI weighs it)
function worth(state: BattleState, me: UnitState, p: Preview): number {
  let total = 0;
  for (const t of p.targets) {
    const u = state.units.find((x) => x.id === t.unit)!;
    const friend = u.team === me.team;
    if (t.healMax > 0) {
      const healed = Math.min((t.healMin + t.healMax) / 2, UNIT_DEFS[u.def].hp - u.hp);
      total += (t.chance / 100) * (friend ? healed : -healed * W.FRIENDLY);
      continue;
    }
    const dmg = (t.dmgMin + t.dmgMax) / 2;
    const value = (t.chance / 100) * (Math.min(dmg, u.hp) + (dmg >= u.hp ? W.KILL : 0));
    total += friend ? -value * W.FRIENDLY : value;
  }
  return total;
}

// an area that would hurt more allies than foes is not used; a "2+ together" line needs two foes caught by an area
function allowed(state: BattleState, me: UnitState, line: GambitLine, p: Preview): boolean {
  if (aimOf(line.act) !== 'foe') return true;
  const hit = p.targets.map((t) => state.units.find((u) => u.id === t.unit)!);
  const foes = hit.filter((u) => u.team !== me.team).length;
  if (hit.length - foes > foes) return false;
  return line.when !== 'foe_cluster' || !ABILITIES[line.act].radius || foes >= 2;
}

// whether the action would do anything to the unit: no healing a whole one, no effect it already has
function useful(state: BattleState, u: UnitState, act: string): boolean {
  const d = UNIT_DEFS[u.def];
  if (CONSUMABLE_IDS.has(act)) {
    const c = CONSUMABLE[act];
    const mana = d.vars?.mana ?? 0;
    return (
      (!!c.heal && u.hp < d.hp) ||
      (!!c.mana && !!mana && (u.vars?.mana ?? mana) < mana) ||
      (!!c.buff && !hasEffect(state, u.id, act))
    );
  }
  const a = ABILITIES[act];
  if (a.heal[1] > 0) return u.hp < d.hp;
  const onlyEffect = !a.damage[1] && !a.push && !!a.buff;
  return !onlyEffect || !hasEffect(state, u.id, act);
}

interface Choice {
  unit: UnitState;
  from: Pos; // the tile to act from
  aim: Pos;
}
// what a line comes to now: a choice to do it; 'far' = payable, but nobody it is for is in reach; null = cannot
type Found = Choice | { far: UnitState } | null;

interface Options {
  abilities: AbilityOptions[];
  items: ItemOptions[];
}

function find(battle: Battle, stance: Stance, line: GambitLine, units: UnitState[], options: Options): Found {
  const { state } = battle;
  const me = battle.actor;
  const item = CONSUMABLE_IDS.has(line.act);
  if (!item && ABILITIES[line.act].charge && state.charges.some((c) => c.unit === me.id)) return null; // it would drop the queued one
  const entry = item
    ? options.items.find((i) => i.item === line.act)
    : options.abilities.find((a) => a.ability === line.act);
  if (!entry || (!entry.enabled && !['range', 'sight', 'no-target'].includes(entry.reason ?? ''))) return null;
  const wanted = targetsOf(state, me, line.when, line.act, units).filter((u) => useful(state, u, line.act));
  let score: ((at: Pos) => number) | null = null;
  let far: UnitState | null = null;
  for (const unit of wanted) {
    const spots: { from: Pos; aim: Pos; cost: number; value: number }[] = [];
    let reached = false;
    if (item) {
      const t = (entry as ItemOptions).targets.find((x) => x.unit === unit.id);
      for (const s of t?.spots ?? [])
        spots.push({ from: s.pos, aim: unit.id === me.id ? s.pos : t!.pos, cost: s.cost, value: 0 });
      reached = spots.length > 0;
    } else
      for (const t of (entry as AbilityOptions).targets)
        for (const s of t.spots) {
          if (!s.preview.targets.some((x) => x.unit === unit.id)) continue;
          reached = true;
          if (!allowed(state, me, line, s.preview)) continue;
          const aim = t.kind === 'self' ? s.pos : t.pos;
          spots.push({ from: s.pos, aim, cost: s.cost, value: worth(state, me, s.preview) });
        }
    if (!reached) far ??= unit;
    if (!spots.length) continue;
    score ??= scorer(battle, stance);
    const at = score;
    // holding takes the cheapest tile, then the better hit; the others the best of hit and tile together
    const key = (s: (typeof spots)[number]) =>
      stance === 'hold' ? [-s.cost, s.value] : [s.value + at(s.from), -s.cost];
    const best = spots
      .map((s) => ({ s, k: key(s) }))
      .reduce((a, b) => (b.k[0] > a.k[0] || (b.k[0] === a.k[0] && b.k[1] > a.k[1]) ? b : a)).s;
    return { unit, from: best.from, aim: best.aim };
  }
  return far ? { far } : null;
}

const standing = (battle: Battle) => !battle.over && battle.state.units.some((u) => u.id === battle.state.turn.actor);

// Walks toward a unit by the way on foot, staying off spikes; it stays if no tile is closer
function approach(battle: Battle, stance: Stance, target: UnitState): BattleEvent[] {
  const { grid } = battle;
  const me = battle.actor;
  const walk = walkMap(grid, battle.state, me, [target.pos]);
  const size = UNIT_DEFS[me.def].size ?? 1;
  const away = (at: Pos) =>
    (walk.get(posKey(at)) ?? Infinity) + (cellsOf(at, size).some((c) => tileAt(grid, c).spikes) ? 1000 : 0);
  const score = scorer(battle, stance);
  let best: Pos = me.pos;
  for (const { pos } of battle.reach().values()) {
    const d = away(pos) - away(best);
    if (d < 0 || (d === 0 && !samePos(best, me.pos) && score(pos) > score(best))) best = pos;
  }
  return best === me.pos ? [] : battle.move(best);
}

// Plays the current unit's turn by `gambit` and ends it, unless a "hand back" line was true. Re-entrant: a slot already
// used is left alone
export function playGambitTurn(battle: Battle, gambit: Gambit, ctx: GambitContext): GambitTurn {
  const out: GambitTurn = { events: [], done: [], handed: null };
  if (battle.over) return out;
  const { stance } = gambit;
  let far: UnitState | null = null;
  for (const slot of ['main', 'bonus'] as const) {
    if (!standing(battle) || battle.state.turn[slot]) continue;
    const id = battle.actor.id;
    const kit = UNIT_DEFS[battle.actor.def].abilities;
    let options: Options | null = null;
    for (const [i, line] of gambit[slot].entries()) {
      if (!line.on || !fitsSlot(line.act, slot, kit)) continue;
      const units = conditionUnits(battle.grid, battle.state, battle.actor, line.when, ctx);
      if (!units) continue;
      if (line.act === YIELD) return { ...out, handed: { slot, line: i } };
      options ??= {
        abilities: actionOptions(battle.grid, battle.state, id),
        items: slot === 'bonus' ? itemOptions(battle.grid, battle.state, id) : [],
      };
      const found = find(battle, stance, line, units, options);
      if (!found) continue;
      if ('far' in found) {
        far ??= found.far;
        continue;
      }
      if (!samePos(found.from, battle.actor.pos)) out.events.push(...battle.move(found.from));
      if (!standing(battle)) break; // a counter on the way ended it
      const events = CONSUMABLE_IDS.has(line.act)
        ? battle.useItem(line.act, found.aim)
        : battle.act(line.act, found.aim, undefined, abilityKind(ABILITIES[line.act]) === slot ? undefined : slot);
      out.events.push(...events);
      if (events.length) out.done.push({ slot, line: i, act: line.act, unit: found.unit.id });
      break;
    }
  }
  if (standing(battle) && stance !== 'hold') {
    if (!out.done.length && far) out.events.push(...approach(battle, stance, far));
    else if (out.done.length) {
      const me = battle.actor;
      const to = chooseRetreat(
        battle.grid,
        battle.state,
        me.id,
        battle.reach(),
        STANCE_W[stance],
        groupPull(battle.state, me, stance, subOf(battle.grid)),
      );
      if (to) out.events.push(...battle.move(to));
    }
  }
  faceFoe(battle);
  out.own = out.events.length;
  out.events.push(...battle.endTurn());
  return out;
}
