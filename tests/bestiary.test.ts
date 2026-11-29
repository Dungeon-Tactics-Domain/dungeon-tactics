import { existsSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import {
  catalogue,
  clipAfter,
  clipRows,
  type Entry,
  gameMonsters,
  pickMonster,
  pickVersion,
} from '../src/client/bestiary.ts';
import { BESTIARY } from '../src/content/bestiary.ts';

describe('bestiary list', () => {
  it('lists each game enemy model once, the bat with the new and the old file, skeletons by heads', () => {
    const game = gameMonsters();
    const ids = game.map((e) => e.id);
    expect(new Set(ids).size).toBe(ids.length);
    expect(ids).toEqual(expect.arrayContaining(['bat', 'rat', 'spider', 'snake', 'skeleton_minion']));
    expect(game.find((e) => e.id === 'bat')!.versions.map((v) => v.file)).toEqual([
      'models/bat_own.glb',
      'models/bat.glb',
    ]);
    expect(game.find((e) => e.id === 'skeleton_minion')!.versions.map((v) => v.id)).toEqual([
      'skeleton_minion',
      'skeleton_minion_3h',
      'skeleton_minion_4h',
      'skeleton_minion_5h',
    ]);
    expect(game.flatMap((e) => e.versions).every((v) => !v.placeholder)).toBe(true);
  });

  it('every shipped file exists in public/', () => {
    const files = catalogue(gameMonsters(), BESTIARY).flatMap((e) => e.versions.map((v) => v.file));
    expect(files.filter((f) => !existsSync(`public/${f}`))).toEqual([]);
  });

  it('merges a placeholder into the game entry of the same id and appends the rest, sealed', () => {
    const game: Entry[] = [{ id: 'bat', name: 'Morcego', versions: [{ id: 'bat_own', name: 'Novo', file: 'a' }] }];
    const cat = catalogue(game, [
      {
        id: 'bat',
        name: ['Morcego', 'Bat'],
        versions: [{ id: 'x', name: ['X pt', 'X en'], file: 'b', placeholder: true }],
      },
      {
        id: 'slime',
        name: ['Slime', 'Slime'],
        versions: [{ id: 'y', name: ['Y', 'Y'], file: 'c', placeholder: true }],
      },
    ]);
    expect(cat.map((e) => e.id)).toEqual(['bat', 'slime']);
    expect(cat[0].versions.map((v) => [v.file, v.name, !!v.placeholder])).toEqual([
      ['a', 'Novo', false],
      ['b', 'X pt', true],
    ]);
    expect(game[0].versions).toHaveLength(1); // the input is not changed
  });

  it('every content version is a placeholder under models/bestiary', () => {
    for (const m of BESTIARY)
      for (const v of m.versions) {
        expect(v.placeholder).toBe(true);
        expect(v.file).toBe(`models/bestiary/${m.id}/${v.id}.glb`);
      }
  });
});

describe('bestiary clips and picks', () => {
  it('pairs each clip with its 12 fps twin, the plain one first, in the GLB order', () => {
    expect(clipRows(['Walk_12', 'Idle', 'Walk', 'Idle_12', 'Hit_12'])).toEqual([
      ['Walk', 'Walk_12'],
      ['Idle', 'Idle_12'],
      ['Hit_12'],
    ]);
    expect(clipRows([])).toEqual([]);
  });

  it('keeps the clip across a switch when the new model has it', () => {
    expect(clipAfter('Walk', ['Idle', 'Walk'])).toBe('Walk');
    expect(clipAfter('Fly', ['Idle', 'Walk'])).toBe('Idle');
    expect(clipAfter(null, [])).toBeNull();
  });

  it('a new monster opens on its first version; picks stay inside the list', () => {
    const cat = catalogue(gameMonsters(), BESTIARY);
    const p = pickVersion(cat, pickMonster(cat, 1), 99);
    expect(p).toEqual({ monster: 1, version: cat[1].versions.length - 1 });
    expect(pickMonster(cat, -3)).toEqual({ monster: 0, version: 0 });
    expect(pickMonster(cat, 999).monster).toBe(cat.length - 1);
  });
});
