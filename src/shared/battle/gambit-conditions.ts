// Which units a gambit line's condition picks (content/gambits.ts), and which of them its action goes to. Pure reading of
// the state.
import type { Condition } from '../../content/gambits.ts';
import { ABILITIES } from './abilities.ts';
import { CONSUMABLE_IDS } from './bag.ts';
import { poolOf, previewAbility } from './combat.ts';
import type { Grid } from './grid.ts';
import { farCells, footprint, gap } from './pathing.ts';
import { chargeAim } from './turn-queue.ts';
import type { BattleState, UnitState } from './types.ts';
import { UNIT_DEFS } from './units.ts';

// what the battle state does not keep
export interface GambitContext {
  fallen: boolean; // a hero fell since this unit's last turn
}
export type Aim = 'foe' | 'ally' | 'self';

// whom an ability or item is for: items and heals an ally, a damageless one with no range the user, the rest a foe
export const aimOf = (id: string): Aim => {
  if (CONSUMABLE_IDS.has(id)) return 'ally';
  const a = ABILITIES[id];
  if (a.heal[1] > 0) return 'ally';
  return a.range[1] === 0 && a.damage[1] === 0 ? 'self' : 'foe';
};

// which side a condition looks at, by the prefix of its name
export const sideOf = (when: Condition): Aim =>
  when.startsWith('foe') ? 'foe' : when.startsWith('ally') ? 'ally' : 'self';

export const alliesOf = (state: BattleState, me: UnitState) =>
  state.units.filter((u) => u.team === me.team && UNIT_DEFS[u.def].speed > 0);
export const hasEffect = (state: BattleState, unit: string, id: string) =>
  !!state.effects?.some((e) => e.unit === unit && e.item === id);

const life = (u: UnitState) => u.hp / UNIT_DEFS[u.def].hp;
const poolLow = (u: UnitState, pool: string) => {
  const max = UNIT_DEFS[u.def].vars?.[pool];
  return !!max && poolOf(u, pool) < max * 0.3;
};
// two bodies within `tiles` whole tiles of each other, diagonals counted
const within = (grid: Grid, a: UnitState, b: UnitState, tiles: number) => {
  const far = farCells(grid, tiles);
  return footprint(a).some((p) => footprint(b).some((q) => Math.max(Math.abs(p.x - q.x), Math.abs(p.y - q.y)) <= far));
};

// near to far, ties in the state's order
const nearFirst = (me: UnitState, units: UnitState[]) =>
  [...units].sort((a, b) => gap(footprint(me), footprint(a)) - gap(footprint(me), footprint(b)));
const foesOf = (state: BattleState, me: UnitState) =>
  nearFirst(
    me,
    state.units.filter((u) => u.team !== me.team),
  );

// an enemy's queued spell that would hit `me` where it stands
const marked = (grid: Grid, state: BattleState, me: UnitState) =>
  state.charges.some(
    (c) =>
      state.units.some((u) => u.id === c.unit && u.team !== me.team) &&
      previewAbility(grid, state, c.unit, c.ability, chargeAim(state, c), true).targets.some((t) => t.unit === me.id),
  );

// The units that make `when` true, best first; null when it is false. 'ally_fell' is true with nobody to point at
export function conditionUnits(
  grid: Grid,
  state: BattleState,
  me: UnitState,
  when: Condition,
  ctx: GambitContext,
): UnitState[] | null {
  const foes = () => foesOf(state, me);
  const allies = () => nearFirst(me, alliesOf(state, me)).sort((a, b) => life(a) - life(b));
  const adjacent = () => foes().filter((u) => within(grid, me, u, 1));
  const some = (units: UnitState[]) => (units.length ? units : null);
  const self = (holds: boolean) => (holds ? [me] : null);
  switch (when) {
    case 'foe_nearest':
      return some(foes());
    case 'foe_weakest':
      return some(foes().sort((a, b) => a.hp - b.hp));
    case 'foe_strongest':
      return some(foes().sort((a, b) => b.hp - a.hp));
    case 'foe_hurt':
      return some(
        foes()
          .filter((u) => life(u) < 0.5)
          .sort((a, b) => life(a) - life(b)),
      );
    case 'foe_adjacent':
      return some(adjacent());
    case 'foe_charging':
      return some(foes().filter((u) => state.charges.some((c) => c.unit === u.id)));
    case 'foe_cluster': {
      const all = foes();
      return some(all.filter((u) => all.some((o) => o !== u && within(grid, u, o, 2))));
    }
    case 'ally_75':
      return some(allies().filter((u) => life(u) < 0.75));
    case 'ally_50':
      return some(allies().filter((u) => life(u) < 0.5));
    case 'ally_25':
      return some(allies().filter((u) => life(u) < 0.25));
    case 'ally_mana':
      return some(allies().filter((u) => poolLow(u, 'mana')));
    case 'ally_fell':
      return ctx.fallen ? [] : null;
    case 'self_always':
      return [me];
    case 'self_50':
      return self(life(me) < 0.5);
    case 'self_25':
      return self(life(me) < 0.25);
    case 'self_mana':
      return self(poolLow(me, 'mana'));
    case 'self_stamina':
      return self(poolLow(me, 'stamina'));
    case 'self_adjacent':
      return self(adjacent().length > 0);
    case 'self_no_buff':
      // an enemy's effect (sand, the shield bash's stun) is no buff
      return self(!state.effects?.some((e) => e.unit === me.id && aimOf(e.item) !== 'foe'));
    case 'self_marked':
      return self(marked(grid, state, me));
  }
}

// Whom the line's action goes to, best first: the condition's own units when they are on the side the action is for; a
// "self" condition points an ally action at the user; otherwise the condition only gates, and the action takes its own
// side (the nearest foe, the ally lowest on life)
export function targetsOf(
  state: BattleState,
  me: UnitState,
  when: Condition,
  act: string,
  units: UnitState[],
): UnitState[] {
  const aim = aimOf(act);
  const side = sideOf(when);
  if (aim === 'self') return [me];
  if (side === aim && units.length) return units;
  if (aim === 'foe') return foesOf(state, me);
  if (side === 'self') return [me];
  return nearFirst(me, alliesOf(state, me)).sort((a, b) => life(a) - life(b));
}
