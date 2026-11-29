import { ABILITIES, type AbilityDef, defaultLock } from './abilities.ts';
import { type ActionKind, abilityKind, freeSlot } from './action-slots.ts';
import type { Battle } from './battle.ts';
import { COMBAT, canPay, damageRange, previewAbility, regen } from './combat.ts';
import { pendingCounters } from './counter.ts';
import { canStand, dist, facingTo, type Grid, neighbors, posKey, stepCost, subOf, TERRAIN, tileAt } from './grid.ts';
import { cellsOf, footprint, jumpOf, leaps, reachable, type Step, squareH, squareMoves } from './pathing.ts';
import { simulatePush } from './push.ts';
import { chargeAim, TURN_THRESHOLD } from './turn-queue.ts';
import type { BattleEvent, BattleState, Pos, UnitState } from './types.ts';
import { isObjective, UNIT_DEFS } from './units.ts';

// Initial weights from Oct 25 (in "expected life points"): the AI is greedy for one turn and has no rolls, so with the same
// situation it plays the same. The player sees its reach; the intent only shows on its turn (spec).
// Life and damage x5 on Nov 15 (Fernando's grill): the weights counted in life points scale with them, so the AI weighs a
// tile, a kill and a charge against a hit as before (a ranged counter that would kill no longer lost to the hit it allows)
const LIFE = 5;
const W = {
  KILL: 8 * LIFE, // bonus for killing (times the chance)
  OBJECTIVE: 1.5, // multiplies the value of hitting the target to protect
  FRIENDLY: 1.5, // multiplies the loss from hurting an ally
  CHARGE: 0.5 * LIFE, // per charge tick (the target may leave the tile); it was 0.05 per delay point, 10 delay = 1 tick
  COVER: 1 * LIFE,
  HEIGHT: 0.4 * LIFE, // per tile level
  APPROACH: 0.35 * LIFE, // per tile of distance from the most interesting target
  OBJECTIVE_PULL: 3, // how much the target to protect "pulls" the enemies (as if it were closer)
  THREAT: 0.25, // per point of average damage of whoever reaches the tile
  ADVANCE: 1.2 * LIFE, // per tile of distance when there is nobody to hit this turn
  GUARD: 2 * LIFE, // per tile the hero moves away from the target to protect beyond the guard radius
  // Aimed Shot (charge on the tile) against whoever plays before it fires is worth 40% (they may leave). Measured on Nov 12 (1,000
  // seeds): Hill 72.8% → 72.7% for the heroes, Skirmish 45.2% → 43.7%. Applying it to every charge was a mistake: the spell
  // follows the unit, and the AI stopped using the Blast on fast targets (Hill dropped to 64.1%)
  ESCAPE: 0.4,
  // per expected life point a queued charge would take on the tile (Nov 15, Fernando: the enemies leave the line of fire or
  // hide behind cover and allies); initial weight, unmeasured
  LINE: 1,
  // per swarm ally touching the stop, for a swarm unit (Nov 20, Fernando: "Enxame chega junto"); about one and a half tiles of
  // approach, and chooseTurn never lets it turn an attack into a wait
  KIN: 0.5 * LIFE,
};
export const AI_WEIGHTS: Readonly<typeof W> = W;
// How far the AI hero leaves the target to protect to go meet the enemy. Measured on Nov 11 on the 20x20
// (1,000 seeds): with 10 the heroes hold the middle hill and win 53.3%; with 7 they stay in the open (29%) and with no
// limit they spread out (41%). The result is sensitive to this number: if the map changed, measure again.
export const GUARD_RADIUS = 10;

export interface Plan {
  moveTo: Pos | null;
  ability: { id: string; target: Pos } | null;
  score: number;
}

const avg = ([lo, hi]: [number, number]) => (lo + hi) / 2;

// `charged`: a charge already started (it paid its cost); `tile`: locked on the tile, so whoever plays first may leave it
function attackScore(
  grid: Grid,
  state: BattleState,
  actor: UnitState,
  abilityId: string,
  target: Pos,
  charged = false,
  tile = defaultLock(ABILITIES[abilityId]) === 'tile',
): number {
  const ability = ABILITIES[abilityId];
  const p = previewAbility(grid, state, actor.id, abilityId, target, charged);
  if (!p.ok) return -Infinity;
  let total = -W.CHARGE * ability.charge;
  for (const t of p.targets) {
    const u = state.units.find((x) => x.id === t.unit)!;
    const chance = t.chance / 100;
    // the preview's own numbers: an enemy heals half and the undead take damage instead (Nov 15), so the Acolyte does
    // not "heal" its skeletons
    if (t.healMax > 0) {
      const healed = chance * Math.min((t.healMin + t.healMax) / 2, UNIT_DEFS[u.def].hp - u.hp);
      total += u.team === actor.team ? healed : -healed * W.FRIENDLY;
      continue;
    }
    const pushDmg = ability.push > 0 ? simulatePush(grid, state, u, p.center, actor.pos, ability.push).dmg : 0;
    const dmg = (t.dmgMin + t.dmgMax) / 2; // from the preview: it is the same range the roll uses
    const expected = chance * (Math.min(dmg + pushDmg, u.hp) + (dmg + pushDmg >= u.hp ? W.KILL : 0));
    const foe = u.team !== actor.team;
    // a charge locked on the tile (the Aimed Shot's default): whoever plays before it fires probably leaves and the hit lands on
    // nothing (Nov 12). One locked on the character follows the unit and loses nothing from this
    const leaves =
      tile && ability.charge && u.ct + UNIT_DEFS[u.def].speed * ability.charge >= TURN_THRESHOLD ? W.ESCAPE : 1;
    total += (foe ? expected * (isObjective(u.def) ? W.OBJECTIVE : 1) : -expected * W.FRIENDLY) * leaves;
  }
  return total;
}

// where the ability can be aimed: each unit's tile and, for an area, the neighbors (the blast may graze)
function candidateTargets(grid: Grid, state: BattleState, actor: UnitState, ability: AbilityDef): Pos[] {
  if (ability.range[1] === 0) return [actor.pos];
  const out = new Map<string, Pos>();
  for (const u of state.units) {
    if (u.id === actor.id) continue;
    // large unit: any of its tiles (footprint); for whoever occupies 1 tile, the same order as before
    for (const f of footprint(u)) {
      out.set(posKey(f), f);
      if (ability.radius > 0) for (const n of neighbors(grid, f)) out.set(posKey(n), n);
    }
  }
  return [...out.values()];
}

// Tile value. When attacking, it weighs the threat (hitting from a safe place). With nobody in reach, the threat does not count and the
// distance weighs more: on the 20x20 map the enemy fled the heroes' reach instead of advancing and the battle did not move
// (measured on Nov 11: 28 of 40 enemy turns without attacking). The hero advances only up to the guard radius of the target to protect.
// On-foot distance from each tile to the nearest enemy, in movement points (stepCost), and the jump is that of whoever
// walks (units on the path do not count). It used to be the straight-line distance: on the FFT study map (removed Nov 16), two units on neighboring
// rooftops thought they were "2 tiles away" and nobody went down to go around; with shallow water (Nov 12) there were 35 stuck battles
// in 1,000 in the class study. The search starts from the enemies: the cost of each step is that of entering the tile it comes from.
// `seeds`: walk toward these tiles instead of the enemies (a gambit hero heading for one unit, gambit-turn.ts)
export function walkMap(grid: Grid, state: BattleState, actor: UnitState, seeds?: Pos[]): Map<string, number> {
  const jump = jumpOf(state, actor.def);
  const size = UNIT_DEFS[actor.def].size ?? 1;
  const best = new Map<string, number>();
  const queue: { p: Pos; cost: number }[] = [];
  for (const p of seeds ?? []) {
    best.set(posKey(p), 0);
    queue.push({ p, cost: 0 });
  }
  for (const o of seeds ? [] : state.units) {
    if (o.team === actor.team) continue;
    const cost = isObjective(o.def) ? -W.OBJECTIVE_PULL * subOf(grid) : 0;
    if ((best.get(posKey(o.pos)) ?? Infinity) <= cost) continue;
    best.set(posKey(o.pos), cost);
    queue.push({ p: o.pos, cost });
  }
  for (let i = 0; i < queue.length; i++) {
    const { p, cost } = queue[i];
    if (cost > (best.get(posKey(p)) ?? Infinity)) continue;
    // a flyer goes straight over everything (pathing.ts flights): its distance is the open-ground count, cell by cell
    if (UNIT_DEFS[actor.def].form === 'flying') {
      for (const n of neighbors(grid, p))
        if ((best.get(posKey(n)) ?? Infinity) > cost + 1) {
          best.set(posKey(n), cost + 1);
          queue.push({ p: n, cost: cost + 1 });
        }
      continue;
    }
    // a token (half tiles) walks as its square, like `reachable`: a 1-cell walker slipped through gaps it cannot pass (Nov 14
    // review). Steps are symmetric but the gap is not: it never lands higher, so read from the enemy side it misses a leap
    // down toward them, the same heuristic as on whole tiles
    if (size > 1) {
      for (const { to, cost: step } of squareMoves(grid, p, size, jump, () => false)) {
        if ((best.get(posKey(to)) ?? Infinity) <= cost + step) continue;
        best.set(posKey(to), cost + step);
        queue.push({ p: to, cost: cost + step });
      }
      continue;
    }
    const here = tileAt(grid, p);
    for (const n of neighbors(grid, p)) {
      const t = tileAt(grid, n);
      const next = cost + stepCost(here);
      if (!canStand(t) || Math.abs(t.h - here.h) > jump || (best.get(posKey(n)) ?? Infinity) <= next) continue; // jump by the surface, like reachable
      best.set(posKey(n), next);
      queue.push({ p: n, cost: next });
    }
    // gap (pathing.ts leaps), read from the enemies' side: it never lands higher, so a leap down toward them is missed (heuristic)
    for (const { to: n, over } of leaps(grid, p, jump)) {
      const next = cost + over.length + stepCost(here);
      if ((best.get(posKey(n)) ?? Infinity) <= next) continue;
      best.set(posKey(n), next);
      queue.push({ p: n, cost: next });
    }
  }
  return best;
}

export function positionScore(
  grid: Grid,
  state: BattleState,
  actor: UnitState,
  at: Pos,
  attacking: boolean,
  walk: Map<string, number>,
  w: Readonly<typeof W> = W, // a gambit stance's own weights; the enemies keep W
): number {
  // a token reads its whole square, like the rules (Nov 14 review: the top-left cell alone let a token stop half on spikes)
  const size = UNIT_DEFS[actor.def].size ?? 1;
  const cells = cellsOf(at, size).map((c) => tileAt(grid, c));
  // the weights are per whole tile: on the split map (half.ts) the cells between the corners are counted back in tiles
  const tiles = (d: number) => d / subOf(grid);
  // spikes: ending the turn there costs their damage (grid.ts), on any cell of the square (spikeAtTurnEnd)
  // a spike that kills whoever ends the turn on it counts as their own death (Nov 13, review: the Brute with 5 life stopped there)
  const spike = !cells.some((t) => t.spikes) ? 0 : actor.hp <= COMBAT.SPIKE_DAMAGE ? 1000 : COMBAT.SPIKE_DAMAGE;
  // cover only when every cell has it: the hit chance reads the cell nearest the attacker, which may be any of them
  const cover = cells.every((t) => TERRAIN[t.terrain].cover);
  let score = (cover ? w.COVER : 0) + w.HEIGHT * squareH(grid, at, size) - spike;
  let nearest = Infinity;
  let threat = 0;
  for (const o of state.units) {
    if (o.team === actor.team) {
      if (!attacking && isObjective(o.def)) score -= w.GUARD * Math.max(0, tiles(dist(at, o.pos)) - GUARD_RADIUS);
      continue;
    }
    nearest = Math.min(nearest, tiles(dist(at, o.pos)) - (isObjective(o.def) ? w.OBJECTIVE_PULL : 0));
    const def = UNIT_DEFS[o.def];
    if (def.speed === 0 || !def.abilities.length) continue;
    const reach = tiles(def.move) + Math.max(...def.abilities.map((a) => ABILITIES[a].range[1]));
    // only what it can pay for on its next turn, after that turn's regen (regen replaces vars and sets life on the copy, so `o` stays intact)
    const ready = { ...o };
    regen(ready);
    if (tiles(dist(at, o.pos)) <= reach)
      // what it would deal this unit, by the rule's own numbers (power, resistances: Nov 15)
      threat +=
        w.THREAT *
        Math.max(
          0,
          ...def.abilities
            .filter((a) => canPay(ready, ABILITIES[a]))
            .map((a) => avg(damageRange(state, o, ABILITIES[a], actor))),
        );
  }
  // on foot when there is a path; in a straight line only if no enemy is reachable by walking
  const walked = walk.get(posKey(at));
  if (walked !== undefined) nearest = tiles(walked);
  // with no hit, the threat stays under what one movement point closer is worth: it picks the safer of the stops about as
  // close and never keeps the unit away (counted in full, Nov 25 and Nov 11, units hid and 20x20 battles hung at 300 turns)
  const closer = w.ADVANCE / subOf(grid);
  return (
    score -
    (attacking || !threat ? threat : (closer * threat) / (threat + closer)) -
    (attacking ? w.APPROACH : w.ADVANCE) * (Number.isFinite(nearest) ? nearest : 0) -
    w.LINE * inLine(grid, state, actor)
  );
}

// Life the queued charges of others would take from `actor` where it stands, traced as when they fire (turn-queue.ts): off a
// locked tile, out of range, behind cover or behind an ally a physical shot stops on, it takes nothing. Its own side's
// charges count too, at the half friendly fire leaves
function inLine(grid: Grid, state: BattleState, actor: UnitState): number {
  let lost = 0;
  for (const c of state.charges) {
    if (c.unit === actor.id) continue;
    const t = previewAbility(grid, state, c.unit, c.ability, chargeAim(state, c), true).targets.find(
      (x) => x.unit === actor.id,
    );
    if (t) lost += (t.chance / 100) * avg([t.dmgMin, t.dmgMax]);
  }
  return lost;
}

// Swarm allies touching `me` where it stands (8 neighbours, by every cell of both bodies); 0 for a unit that is not swarm
function kinNear(state: BattleState, me: UnitState): number {
  if (!UNIT_DEFS[me.def].swarm) return 0;
  const mine = footprint(me);
  return state.units.filter(
    (o) =>
      o.id !== me.id &&
      o.team === me.team &&
      UNIT_DEFS[o.def].swarm &&
      footprint(o).some((c) => mine.some((m) => Math.max(Math.abs(c.x - m.x), Math.abs(c.y - m.y)) <= 1)),
  ).length;
}

// Best move of the turn: tests each reachable tile (and staying put) with each ability and each target, and picks the one with the
// highest expected value (expected damage and kills, hurting an ally and delay count against, plus position). It only reads the state.
export function chooseTurn(grid: Grid, state: BattleState, unitId: string): Plan {
  const actor = state.units.find((u) => u.id === unitId)!;
  const spots = [actor.pos, ...[...reachable(grid, state, unitId).values()].map((s) => s.pos)];
  const walk = walkMap(grid, state, actor);
  const plans: { plan: Plan; kin: number }[] = [];
  for (const spot of spots) {
    const moved = { ...state, units: state.units.map((u) => (u === actor ? { ...u, pos: spot } : u)) };
    const me = moved.units.find((u) => u.id === unitId)!;
    let attack: Plan['ability'] = null;
    let attackBest = -Infinity;
    for (const id of UNIT_DEFS[actor.def].abilities) {
      for (const target of candidateTargets(grid, moved, me, ABILITIES[id])) {
        const s = attackScore(grid, moved, me, id, target);
        // worth it when it does more good than harm before the charge's wait (Nov 25: a 34% Gust with 4 ticks of charge
        // came out negative and the bat only walked; Fernando wants every available attack taken)
        if (s + W.CHARGE * ABILITIES[id].charge > 0 && s > attackBest) {
          attackBest = s;
          attack = { id, target };
        }
      }
    }
    const score = (attack ? attackBest : 0) + positionScore(grid, moved, me, spot, !!attack, walk);
    plans.push({
      plan: { moveTo: spot === actor.pos ? null : spot, ability: attack, score },
      kin: W.KIN * kinNear(moved, me),
    });
  }
  // a stop that attacks always beats one that does not (Nov 25, Fernando: "devem atacar sempre q disponivel"; in 56 of 75
  // enemy turns of six rooms a hero was in reach and the enemy only walked); the kin bonus then picks among those stops,
  // first in order winning ties, so a unit with no kin plays the best of them
  const attacks = plans.filter((p) => p.plan.ability);
  return (attacks.length ? attacks : plans).reduce((a, b) => (b.plan.score + b.kin > a.plan.score + a.kin ? b : a))
    .plan;
}

// Life the counters a move to `to` would cost `me`, by the rule's own reading (pendingCounters, at half), and a death weighed
// like the kill it would give
function counterCost(grid: Grid, state: BattleState, me: UnitState, to: Pos): number {
  let lost = 0;
  for (const c of pendingCounters(grid, state, me.id, to)) {
    const t = c.preview.targets.find((x) => x.unit === me.id);
    const dmg = t ? avg([t.dmgMin, t.dmgMax]) * COMBAT.COUNTER : 0;
    if (t) lost += (t.chance / 100) * (Math.min(dmg, me.hp) + (dmg >= me.hp ? W.KILL : 0));
  }
  return lost;
}

// Retreat after acting: each still-reachable tile is worth its position (positionScore, as for an attacker) minus the expected damage
// of the counter-attacks the step provokes (counterCost); it stays put if nothing is worth more than the current tile
export function chooseRetreat(
  grid: Grid,
  state: BattleState,
  unitId: string,
  reach: Map<string, Step>,
  w: Readonly<typeof W> = W,
  extra: (at: Pos) => number = () => 0,
): Pos | null {
  const me = state.units.find((u) => u.id === unitId)!;
  const walk = walkMap(grid, state, me);
  // its own charge goes off from where it ends up (Nov 15): a step that loses the shot (range, sight, an ally in the way) costs it
  const own = state.charges.find((c) => c.unit === unitId);
  const value = (spot: Pos) => {
    const moved = { ...state, units: state.units.map((u) => (u === me ? { ...u, pos: spot } : u)) };
    const at = moved.units.find((u) => u.id === unitId)!;
    let s = positionScore(grid, moved, at, spot, true, walk, w) + extra(spot);
    if (own) s += attackScore(grid, moved, at, own.ability, chargeAim(moved, own), true, own.follow === null);
    s += W.KIN * kinNear(moved, at);
    return spot === me.pos ? s : s - counterCost(grid, state, me, spot);
  };
  let best: Pos | null = null,
    bestScore = value(me.pos);
  for (const step of reach.values()) {
    const v = value(step.pos);
    if (v > bestScore + 0.5 * LIFE) {
      bestScore = v;
      best = step.pos;
    } // margin: it does not dance around for almost nothing
  }
  return best;
}

// The best action of `kind` worth taking from where the unit stands now, if its slot is free (the same two slots as the
// player's, Nov 19): only a positive balance before the charge's wait counts (as chooseTurn, Nov 25), ties go to the
// first in the unit's own order, so it stays deterministic
function extraAction(battle: Battle, kind: ActionKind): Plan['ability'] {
  const me = battle.actor;
  let best: Plan['ability'] = null;
  let bestScore = -Infinity;
  for (const id of UNIT_DEFS[me.def].abilities) {
    if (abilityKind(ABILITIES[id]) !== kind || !freeSlot(battle.state.turn, kind)) continue;
    for (const target of candidateTargets(battle.grid, battle.state, me, ABILITIES[id])) {
      const s = attackScore(battle.grid, battle.state, me, id, target);
      if (s + W.CHARGE * ABILITIES[id].charge > 0 && s > bestScore) {
        bestScore = s;
        best = { id, target };
      }
    }
  }
  return best;
}

// With direction: ends the turn facing the nearest enemy (our own choice; the FFT AI has no source). Whoever retreated
// may have died to the counter-attack: without an actor, no turning
export function faceFoe(battle: Battle): void {
  if (
    battle.over ||
    !battle.state.units.some((u) => u.id === battle.state.turn.actor) ||
    battle.actor.facing === undefined
  )
    return;
  const me = battle.actor;
  const foes = battle.state.units.filter((u) => u.team !== me.team);
  if (foes.length)
    battle.face(facingTo(me.pos, foes.reduce((a, b) => (dist(me.pos, b.pos) < dist(me.pos, a.pos) ? b : a)).pos));
}

// Plays the whole turn of the current unit (walk, act and pass the turn) and returns the events for the client to animate.
export function playAiTurn(battle: Battle): BattleEvent[] {
  const plan = chooseTurn(battle.grid, battle.state, battle.actor.id);
  const events: BattleEvent[] = [];
  if (plan.moveTo) events.push(...battle.move(plan.moveTo));
  if (plan.ability) events.push(...battle.act(plan.ability.id, plan.ability.target));
  // the other slot too (Nov 19): a main attack after a heal it chose first, then a bonus (the heal) after the attack; a free slot
  // with nothing worth doing stays empty
  for (const kind of ['main', 'bonus'] as const) {
    const extra = plan.ability && !battle.over ? extraAction(battle, kind) : null;
    if (extra) events.push(...battle.act(extra.id, extra.target));
  }
  // with movement left after acting (Nov 13, movement in parts), it retreats if the new tile is worth more than the counter-attack
  if (!battle.over && plan.ability) {
    const to = chooseRetreat(battle.grid, battle.state, battle.actor.id, battle.reach());
    if (to) events.push(...battle.move(to));
  }
  faceFoe(battle);
  events.push(...battle.endTurn());
  return events;
}
