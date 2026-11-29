import { existsSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { buildDevScenario, unitFrom } from '../src/client/dev-roster.ts';
import { barYOf, MARKER, portraitUrl, unitHeight } from '../src/client/markers.ts';
import { UNIT_LIST } from '../src/content/units.ts';
import { UNIT_DEFS } from '../src/shared/battle/units.ts';

// Oct 25 bug (mobile, PR 1 environment): the cursor frame and the yellow arrow were drawn on top of the hero
describe('marker heights', () => {
  // whole-tile sheets: a half-tile token's height is counted in half tiles (setup.ts registers some)
  const tallest = Math.max(
    ...Object.keys(UNIT_DEFS)
      .filter((d) => !d.endsWith('½'))
      .map(unitHeight),
  );

  it('the cursor frame sits on the ground and respects depth (the character covers it)', () => {
    expect(MARKER.frameY).toBeLessThan(0.1);
    expect(MARKER.frameDepthTest).toBe(true);
  });

  // a cast built from sheets (dev menu, expedition rooms) gets units of its own (dev-e0…), drawn at the class's height
  it("a unit on its own sheet has its class's height", () => {
    const s = buildDevScenario({ map: 'beacon_hill', heroes: [unitFrom('warrior')], enemies: [unitFrom('bone_boss')] });
    const boss = s.spawns.find((sp) => sp.team === 'enemy')!;
    expect(boss.def).not.toBe('bone_boss');
    expect(unitHeight(boss.def)).toBe(unitHeight('bone_boss'));
    expect(unitHeight(boss.def)).toBeGreaterThan(unitHeight('warrior'));
  });

  it('the health bar sits above each character, the large one included', () => {
    for (const def of Object.keys(UNIT_DEFS)) expect(barYOf(def), def).toBeGreaterThan(unitHeight(def));
    expect(barYOf('bone_boss')).toBeGreaterThan(tallest - 0.01);
  });

  it('the arrow floats above the health bar, even at the lowest point of the bob', () => {
    expect(MARKER.arrowY - MARKER.arrowBob - MARKER.arrowHalf).toBeGreaterThan(MARKER.barY + MARKER.barHalf);
  });

  // Nov 29 smoke: the boss room once asked for /chars/bat.webp and /chars/bone_boss.webp before those files existed
  it('a portrait is a rendered file or none, never a missing one', () => {
    for (const { id } of UNIT_LIST) {
      const url = portraitUrl(id);
      if (url) expect(existsSync(`public${url}`), id).toBe(true);
    }
    expect(portraitUrl('warrior')).toBe('/chars/knight.webp');
    expect(portraitUrl('bone_boss')).toBe('/chars/bone_boss.webp'); // the concept-art placeholder (Nov 29)
  });
});
