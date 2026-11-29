import { describe, expect, it } from 'vitest';
import { walkMap } from '../src/shared/battle/ai.ts';
import { Battle, parseBattleState } from '../src/shared/battle/battle.ts';
import { canStand, tileAt } from '../src/shared/battle/grid.ts';
import { halfDef } from '../src/shared/battle/half.ts';
import { bodyOf, reachable, unitAt } from '../src/shared/battle/pathing.ts';
import { simulatePush } from '../src/shared/battle/push.ts';
import { SCENARIOS } from '../src/shared/battle/scenarios.ts';
import { HALF, UNIT_DEFS } from '../src/shared/battle/units.ts';
import { flat, gridOf, stateOf } from './battle-helpers.ts';

// Nov 29, Fernando: the bat is 2 half tiles wide and 1 deep (UnitDef.halfWidth) and flies straight (form 'flying')
UNIT_DEFS.t_wide = { ...UNIT_DEFS.mini_skeleton, id: 't_wide', size: 1, halfWidth: 2 };
UNIT_DEFS.t_flyer = { ...UNIT_DEFS.mini_skeleton, id: 't_flyer', size: 1, move: 4, jump: 1, form: 'flying' };
UNIT_DEFS.t_bat = { ...UNIT_DEFS.t_flyer, id: 't_bat', halfWidth: 2 };

const at = (def: string, x: number, y: number, facing: number, others: Parameters<typeof stateOf>[0] = []) => {
  const s = stateOf([{ id: 'u', def, team: 'enemy', x, y }, ...others]);
  s.units[0].facing = facing;
  return s;
};

describe('wide body (halfWidth)', () => {
  it('spreads across the facing, the same cells after a half turn', () => {
    const along = [
      { x: 3, y: 3 },
      { x: 4, y: 3 },
    ];
    expect(bodyOf('t_wide', { x: 3, y: 3 }, 0)).toEqual(along);
    expect(bodyOf('t_wide', { x: 3, y: 3 }, 2)).toEqual(along);
    const across = [
      { x: 3, y: 3 },
      { x: 3, y: 4 },
    ];
    expect(bodyOf('t_wide', { x: 3, y: 3 }, 1)).toEqual(across);
    expect(bodyOf('t_wide', { x: 3, y: 3 }, 3)).toEqual(across);
    // the game's bat on the split map: one half tile deep, two wide
    expect(bodyOf(halfDef('bat'), { x: 3, y: 3 }, 0)).toHaveLength(2);
    // a square unit keeps its square
    expect(bodyOf('mini_skeleton', { x: 3, y: 3 }, 1)).toEqual([{ x: 3, y: 3 }]);
  });

  it('is found on its side cell', () => {
    const s = at('t_wide', 3, 3, 0);
    expect(unitAt(s, { x: 4, y: 3 })?.id).toBe('u');
    expect(unitAt(s, { x: 2, y: 3 })).toBeUndefined();
    expect(unitAt(s, { x: 3, y: 4 })).toBeUndefined();
  });

  it('cannot turn its side into a wall', () => {
    const g = gridOf(['.....', '.....', '.....', '..#..', '.....']);
    const b = new Battle(g, at('t_wide', 2, 2, 0)); // side on (3,2)
    b.face(1); // side would go on (2,3), a wall
    expect(b.state.units[0].facing).toBe(0);
    b.face(2); // a half turn keeps (3,2)
    expect(b.state.units[0].facing).toBe(2);
  });

  it('cannot walk to a stop where its side would sit on another unit', () => {
    const s = at('t_wide', 2, 1, 0, [{ id: 'a', def: 'mini_skeleton', team: 'enemy', x: 3, y: 2 }]);
    const r = reachable(flat(5, 5), s, 'u', 1);
    expect(r.has('2,2')).toBe(false); // facing +y, side on the ally at (3,2)
    expect(r.has('1,1')).toBe(true); // facing -x, side on (1,2)
  });

  it('is pushed whole: a wall under its side blocks it', () => {
    const s = at('t_wide', 2, 2, 0); // side on (3,2), pushed toward +y
    expect(simulatePush(flat(5, 5), s, s.units[0], { x: 2, y: 2 }, { x: 2, y: 1 }, 1).to).toEqual({ x: 2, y: 3 });
    const g = gridOf(['.....', '.....', '.....', '...#.', '.....']);
    const p = simulatePush(g, s, s.units[0], { x: 2, y: 2 }, { x: 2, y: 1 }, 1);
    expect(p.to).toEqual({ x: 2, y: 2 });
    expect(p.events.some((e) => e.k === 'bump')).toBe(true);
  });

  it('loads only with a facing and its side on the map', () => {
    const raw = JSON.parse(Battle.start(SCENARIOS.skirmish, 1).save()).state;
    const i = raw.units.findIndex((u: { team: string }) => u.team === 'enemy');
    const half = raw.units[i].def.endsWith(HALF);
    const withBat = (patch: object) => ({
      ...raw,
      units: raw.units.map((u: object, k: number) =>
        k === i ? { ...u, def: half ? `bat${HALF}` : 'bat', hp: 1, vars: { stamina: 30, mana: 30 }, ...patch } : u,
      ),
    });
    expect([0, 1, 2, 3].some((f) => parseBattleState(withBat({ facing: f })))).toBe(true);
    expect(parseBattleState(withBat({ facing: undefined }))).toBeNull();
    // a standable cell on the map's right edge: facing along y puts the side off the map, along x keeps it on
    const g = SCENARIOS[raw.scenario].grid;
    const x = g.width - 1;
    const y = [...Array(g.height - 1).keys()].find(
      (y) =>
        canStand(tileAt(g, { x, y })) &&
        canStand(tileAt(g, { x, y: y + 1 })) &&
        !raw.units.some(
          (u: { pos: { x: number; y: number } }, k: number) =>
            k !== i && u.pos.x >= x - 2 && u.pos.y <= y + 2 && u.pos.y >= y - 2,
        ),
    )!;
    expect(parseBattleState(withBat({ pos: { x, y }, facing: 0 }))).toBeNull();
    expect(parseBattleState(withBat({ pos: { x, y }, facing: 1 }))).not.toBeNull();
  });
});

describe('flight (form flying)', () => {
  const wallCol = gridOf(['...#...', '...#...', '...#...']);

  it('flies straight over a wall the walk cannot pass', () => {
    const r = reachable(wallCol, at('t_flyer', 1, 1, 1), 'u');
    expect(r.get('5,1')).toMatchObject({ cost: 4, path: [{ x: 5, y: 1 }] });
    expect(r.has('3,1')).toBe(false); // never lands on the wall
    const w = reachable(wallCol, stateOf([{ id: 'w', def: 'mini_skeleton', team: 'enemy', x: 1, y: 1 }]), 'w', 4);
    expect(w.has('5,1')).toBe(false);
  });

  it('ignores heights on the way and at the landing', () => {
    const g = gridOf(['.....'], ['00900']);
    const r = reachable(g, at('t_flyer', 0, 0, 1), 'u');
    expect(r.has('2,0')).toBe(true); // on top of the pillar, 9 levels up with jump 1
    expect(r.has('4,0')).toBe(true); // over it
  });

  it('flies over units but never lands on one', () => {
    const s = at('t_flyer', 0, 0, 1, [{ id: 'h', def: 'mini_skeleton', team: 'hero', x: 2, y: 0 }]);
    const r = reachable(flat(5, 1), s, 'u');
    expect(r.has('4,0')).toBe(true);
    expect(r.has('2,0')).toBe(false);
  });

  it('reaches as far as the walk on open ground, no further', () => {
    const r = reachable(flat(9, 9), at('t_flyer', 2, 2, 1), 'u');
    expect(r.has('6,2')).toBe(true);
    expect(r.has('7,2')).toBe(false);
    expect(r.get('4,4')?.cost).toBe(4);
    expect(r.has('5,4')).toBe(false);
    expect(reachable(flat(9, 9), at('t_flyer', 2, 2, 1), 'u', 2).has('4,2')).toBe(true);
    expect(reachable(flat(9, 9), at('t_flyer', 2, 2, 1), 'u', 2).has('5,2')).toBe(false);
  });

  it('never lands on a body', () => {
    const s = at('t_flyer', 0, 0, 1);
    s.corpses = [{ x: 3, y: 0 }];
    const r = reachable(flat(5, 1), s, 'u');
    expect(r.has('3,0')).toBe(false);
    expect(r.has('4,0')).toBe(true);
  });

  it('lands wide only where the whole body fits, by the facing of the flight', () => {
    const g = gridOf(['.....', '.....', '.....', '..#..', '.....']);
    const r = reachable(g, at('t_bat', 0, 0, 1), 'u');
    expect(r.has('2,2')).toBe(false); // flies +x, side on (2,3), a wall
    expect(r.has('2,1')).toBe(true); // flies +x, side on (2,2)
  });

  it('moves in one straight leg and spends the distance', () => {
    // a hero and a Beacon far off keep the test battle going
    const b = new Battle(
      wallCol,
      at('t_flyer', 1, 1, 3, [
        { id: 'h', def: 'mini_skeleton', team: 'hero', x: 6, y: 2 },
        { id: 'o', def: 'beacon', team: 'hero', x: 6, y: 0 },
      ]),
    );
    expect(b.move({ x: 5, y: 2 })).toEqual([]); // 5 cells away, past its move of 4
    const ev = b.move({ x: 5, y: 1 });
    expect(ev.find((e) => e.k === 'move')).toMatchObject({
      path: [
        { x: 1, y: 1 },
        { x: 5, y: 1 },
      ],
    });
    expect(b.state.units[0]).toMatchObject({ pos: { x: 5, y: 1 }, facing: 1 });
    expect(b.state.turn.spent).toBe(4);
  });

  it('the AI counts a flyer straight across the wall', () => {
    const s = at('t_flyer', 1, 1, 1, [{ id: 'h', def: 'mini_skeleton', team: 'hero', x: 5, y: 1 }]);
    expect(walkMap(wallCol, s, s.units[0]).get('1,1')).toBe(4);
    const w = stateOf([
      { id: 'w', def: 'mini_skeleton', team: 'enemy', x: 1, y: 1 },
      { id: 'h', def: 'mini_skeleton', team: 'hero', x: 5, y: 1 },
    ]);
    expect(walkMap(wallCol, w, w.units[0]).get('1,1')).toBeUndefined();
  });
});
