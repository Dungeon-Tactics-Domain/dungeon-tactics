import { describe, expect, it } from 'vitest';
import { flyLift } from '../src/client/fly-arc.ts';

const a = { x: 0, y: 0, z: 0 },
  b = { x: 10, y: 0, z: 0 };
const arcY = (lift: number, t: number) => 4 * lift * t * (1 - t);

describe('flyLift', () => {
  it('stays flat with nothing under the line', () => {
    expect(flyLift(a, b, [])).toBe(0);
    expect(flyLift(a, b, [{ x: 5, z: 3, top: 2, r: 0.5 }])).toBe(0); // beside the line, out of reach
    expect(flyLift(a, b, [{ x: 5, z: 0, top: -1, r: 0.5 }])).toBe(0); // lower than the line
  });

  it('clears a unit in the middle by its top', () => {
    const lift = flyLift(a, b, [{ x: 5, z: 0.3, top: 1.9, r: 0.5 }]);
    expect(arcY(lift, 0.5)).toBeCloseTo(1.9);
  });

  it('clears an obstacle off-centre where the arc passes over it', () => {
    const lift = flyLift(a, b, [{ x: 2, z: 0, top: 1.5, r: 0.5 }]);
    expect(arcY(lift, 0.2)).toBeCloseTo(1.5);
    expect(arcY(lift, 0.5)).toBeGreaterThan(1.5);
  });

  it('measures over a sloped line between two heights', () => {
    const lift = flyLift(a, { x: 10, y: 4, z: 0 }, [{ x: 5, z: 0, top: 3, r: 0.5 }]);
    expect(2 + arcY(lift, 0.5)).toBeCloseTo(3); // the line is at 2 mid-way
  });

  it('ignores what lies behind the start or past the landing', () => {
    expect(flyLift(a, b, [{ x: -1, z: 0, top: 5, r: 2 }])).toBe(0);
    expect(flyLift(a, b, [{ x: 11, z: 0, top: 5, r: 2 }])).toBe(0);
  });
});
