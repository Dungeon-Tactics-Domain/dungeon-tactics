// A unit's body on the map: its jump, the cells it lies on (square, long or wide), who is on a tile and whether a body
// fits where it would stop or turn. Kept apart from pathing.ts so the walk and the flight both read one answer.
import { canStand, dist, FACING, type Grid, inBounds, samePos, standH, tileAt } from './grid.ts';
import { rulesOf } from './rules.ts';
import type { BattleState, Pos, UnitState } from './types.ts';
import { UNIT_DEFS } from './units.ts';

// Jump of whoever does not state its own (UnitDef.jump): climbing or descending more than this in one step is blocked (spec, Oct 25). Since Nov 13
// each class may have its own, as in FFT; a scenario may swap it for its own rule (rules.jump)
export const MAX_JUMP = 1;
export const jumpOf = (state: BattleState, def: string) =>
  rulesOf(state).jump?.(def) ?? UNIT_DEFS[def]?.jump ?? MAX_JUMP;

// Large unit (UnitDef.size, night of Nov 12: the boss that occupies 2x2): `pos` is the top-left tile of the square.
// Every "who is on this tile" question goes through here, so walking, blocking and aiming apply to all 4 tiles.
export function cellsOf(p: Pos, size: number): Pos[] {
  const out: Pos[] = [];
  for (let dy = 0; dy < size; dy++) for (let dx = 0; dx < size; dx++) out.push({ x: p.x + dx, y: p.y + dy });
  return out;
}
// a body that is not one square: long (UnitDef.halfLength, the snake) or wide (UnitDef.halfWidth, the bat)
export const shaped = (def: string) => !!(UNIT_DEFS[def].halfLength || UNIT_DEFS[def].halfWidth);
// the side a wide body spreads to: +x when it faces along y, +y when it faces along x, so a half turn keeps its cells
const across = (facing: number): Pos => (FACING[facing].x === 0 ? { x: 1, y: 0 } : { x: 0, y: 1 });
// a long body adds the squares behind the head, opposite its facing; a wide one the squares beside it, across the facing
export function bodyOf(def: string, pos: Pos, facing = 0): Pos[] {
  const d = UNIT_DEFS[def];
  const size = d.size ?? 1;
  const f = FACING[facing],
    a = across(facing);
  const out: Pos[] = [];
  for (let k = 0; k < (d.halfLength ?? 1); k++)
    for (let w = 0; w < (d.halfWidth ?? 1); w++)
      out.push(...cellsOf({ x: pos.x - f.x * k + a.x * w, y: pos.y - f.y * k + a.y * w }, size));
  return out;
}
export const footprint = (u: UnitState): Pos[] => bodyOf(u.def, u.pos, u.facing);
// a shaped body may stop or turn only where every cell is on the map, standable, a step it could climb from the head
// (its jump, by the surface like the walk), free of others and of bodies; `passing`: a step on the way, where it passes
// allies and bodies as the walk does (a square body answers true: its own rules already hold it)
export const bodyFits = (grid: Grid, state: BattleState, u: UnitState, pos: Pos, facing = 0, passing = false) =>
  !shaped(u.def) ||
  bodyOf(u.def, pos, facing).every((c) => {
    if (!inBounds(grid, c) || !canStand(tileAt(grid, c))) return false;
    if (Math.abs(tileAt(grid, c).h - tileAt(grid, pos).h) > jumpOf(state, u.def)) return false;
    const o = unitAt(state, c);
    if (passing) return !o || o.team === u.team;
    return !noStopAt(grid, state, c) && (!o || o.id === u.id);
  });
// where `u` at `pos` looks after turning toward `dir` (to act, to answer a counter): a shaped body keeps its facing when
// the turn does not fit, the same refusal as Battle.face
export const turnedTo = (grid: Grid, state: BattleState, u: UnitState, pos: Pos, dir: number) =>
  bodyFits(grid, state, u, pos, dir) ? dir : u.facing;
// standing height of a square with its corner on `p`: its highest cell (a token straddling a step stands on the upper side)
export const squareH = (grid: Grid, p: Pos, size: number) =>
  Math.max(...cellsOf(p, size).map((c) => standH(tileAt(grid, c))));
export const nearestTile = (u: UnitState, p: Pos): Pos =>
  footprint(u).reduce((a, b) => (dist(b, p) < dist(a, p) ? b : a));

export const unitAt = (state: BattleState, p: Pos): UnitState | undefined =>
  state.units.find((u) => {
    if (shaped(u.def)) return footprint(u).some((c) => samePos(c, p));
    const dx = p.x - u.pos.x;
    const dy = p.y - u.pos.y;
    return dx >= 0 && dy >= 0 && Math.max(dx, dy) < (UNIT_DEFS[u.def].size ?? 1);
  });
// a body lies on the cell: the map's (Tile.noStop) or a unit's that died here (Nov 16). Passed over, never stopped on
export const noStopAt = (grid: Grid, state: BattleState, p: Pos) =>
  !!tileAt(grid, p).noStop || !!state.corpses?.some((c) => samePos(c, p));
