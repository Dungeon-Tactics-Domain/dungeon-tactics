import { describe, expect, it } from 'vitest';
import {
  gateMarks,
  marksOpacity,
  marksOpacityPct,
  OPACITY_DEFAULT,
  parseOpacity,
  parsePreview,
  previews,
  setMarksOpacity,
  setPreview,
} from '../src/client/mark-prefs.ts';
import type { turnMarks } from '../src/client/turn-marks.ts';

type Marks = ReturnType<typeof turnMarks>;
const p = { x: 1, y: 1 };
// every piece a turn may mark, as turnMarks returns them
const all = (): Marks => ({
  hl: {
    tiles: [
      { pos: p, kind: 'move' },
      { pos: { x: 2, y: 1 }, kind: 'counter' },
      { pos: { x: 3, y: 1 }, kind: 'threat' },
      { pos: { x: 4, y: 1 }, kind: 'range' },
      { pos: { x: 5, y: 1 }, kind: 'target' },
    ],
    path: [p],
    preview: null,
  },
  charge: { from: { x: 0, y: 0, size: 1 } } as unknown as Marks['charge'],
  counters: {} as Marks['counters'],
  note: '−3',
  cursor: p,
  size: 1,
  fits: true,
  ring: { from: [p], range: 4 },
  trajectory: {} as Marks['trajectory'],
});
const kinds = (m: Marks) => m.hl?.tiles.map((x) => x.kind);

// Fernando, Nov 29: battle visuals like Final Fantasy Tactics, "keep only the FFT essentials"
describe('mark previews', () => {
  it('both off by default; only a saved true turns one on', () => {
    expect(previews()).toEqual({ move: false, skill: false });
    expect([true, 'true', 1, null, '1'].map(parsePreview)).toEqual([true, false, false, false, false]);
  });

  it('off: the move tiles, the ability tiles, the cursor and the forecast stay; every extra goes', () => {
    for (const k of ['map', 'menu', 'spot'] as const) {
      const m = gateMarks(all(), k, { move: false, skill: false });
      expect(kinds(m)).toEqual(['move', 'move', 'range', 'target']); // a counter stop reads as any stop
      expect(m.hl?.path).toBeNull();
      expect([m.charge, m.counters, m.note, m.ring, m.trajectory]).toEqual([null, null, null, null, null]);
      expect(m.cursor).toEqual(p);
    }
  });

  it('movement preview: the path, counter stops, -N, threat and the move ring, on the move screens only', () => {
    const on = { move: true, skill: false };
    const map = gateMarks(all(), 'map', on);
    expect(kinds(map)).toEqual(kinds(all()));
    expect(map.hl?.path).toEqual([p]);
    expect([map.note, map.ring, map.counters]).toEqual(['−3', all().ring, all().counters]);
    expect([map.charge, map.trajectory]).toEqual([null, null]); // a charge's line from the stop is the ability's
    const spot = gateMarks(all(), 'spot', on);
    expect([spot.ring, spot.counters]).toEqual([null, null]); // an aimed ability's ring and owed counters are not
  });

  it('ability preview: the ring, trajectory, owed counters and the charge line', () => {
    const on = { move: false, skill: true };
    const spot = gateMarks(all(), 'spot', on);
    expect([spot.ring, spot.trajectory, spot.counters]).toEqual([all().ring, all().trajectory, all().counters]);
    expect(gateMarks(all(), 'map', on).charge).toEqual(all().charge);
    expect(gateMarks(all(), 'map', on).ring).toBeNull(); // the move ring is the movement preview's
  });

  it('both on: the marks of before', () => {
    expect(gateMarks(all(), 'map', { move: true, skill: true })).toEqual(all());
    expect(gateMarks(all(), 'spot', { move: true, skill: true })).toEqual(all());
  });

  it('a switch is kept and read back', () => {
    setPreview('move', true);
    expect(previews()).toEqual({ move: true, skill: false });
    setPreview('move', false);
    expect(previews().move).toBe(false);
  });
});

describe('marks opacity', () => {
  it('50% of the drawn strength by default; a bad value is the default', () => {
    expect(OPACITY_DEFAULT).toBe(50);
    expect(marksOpacityPct()).toBe(50);
    expect(marksOpacity()).toBe(0.5);
    expect([0, 5, 100].map(parseOpacity)).toEqual([0, 5, 100]);
    expect([null, '80', -5, 105, 42, 2.5, Number.NaN].map(parseOpacity)).toEqual(Array(7).fill(50));
  });

  it('a change is kept as the multiplier', () => {
    setMarksOpacity(100);
    expect(marksOpacity()).toBe(1);
    setMarksOpacity(7); // not a step of 5: back to the default
    expect(marksOpacityPct()).toBe(50);
  });
});
