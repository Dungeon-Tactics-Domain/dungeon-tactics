import { existsSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import {
  catalogue,
  clipAfter,
  clipLabel,
  clipRows,
  differs,
  type Entry,
  factRows,
  gameMonsters,
  hasTwins,
  pickMonster,
  pickVersion,
  portraitOf,
  rowClip,
  sheetFacts,
} from '../src/client/bestiary.ts';
import { BESTIARY } from '../src/content/bestiary.ts';

describe('bestiary list', () => {
  it('lists each game enemy model once, the old monsters after them, the bat with its three files, skeletons by heads', () => {
    const game = gameMonsters();
    const ids = game.map((e) => e.id);
    expect(new Set(ids).size).toBe(ids.length);
    // Nov 29: the game's monsters are Fernando's five; the old ones stay listed by the model they wore
    expect(
      game
        .filter((e) => !e.old)
        .map((e) => e.id)
        .sort(),
    ).toEqual(['bat', 'bone_boss', 'mimic', 'slime', 'wolf']);
    expect(ids).toEqual(expect.arrayContaining(['rat', 'spider', 'snake', 'skeleton_minion', 'barbarian']));
    expect(game.find((e) => e.id === 'bat')!.versions.map((v) => v.file)).toEqual([
      'models/bestiary/bat/repainted.glb',
      'models/bat_own.glb',
      'models/bat.glb',
    ]);
    expect(game.find((e) => e.id === 'mimic')!.versions.map((v) => v.file)).toEqual([
      'models/bestiary/mimic/hi3d_rig.glb',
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

describe('bestiary window helpers', () => {
  it('shows a clip without the armature prefix or the 12 fps tail, and plays the twin only at 12 fps', () => {
    expect(clipLabel('BatArmature|Bat_Flying_12')).toBe('Bat_Flying');
    expect(clipLabel('Idle')).toBe('Idle');
    expect(rowClip(['Walk', 'Walk_12'], true)).toBe('Walk_12');
    expect(rowClip(['Walk', 'Walk_12'], false)).toBe('Walk');
    expect(rowClip(['Idle'], true)).toBe('Idle');
    expect(hasTwins(['Idle', 'Walk'])).toBe(false);
    expect(hasTwins(['Idle', 'Idle_12'])).toBe(true);
  });

  it('counts clips with their 12 fps twins apart and underlines only the values that differ', () => {
    const a = factRows({
      clips: ['hover', 'hover_12', 'bite'],
      bones: 35,
      vertices: 2318,
      textures: 1,
      bytes: 1048576,
    });
    expect(a.map(([, v]) => v)).toEqual([
      expect.stringMatching(/^2 · \+1 /),
      '35',
      expect.any(String),
      '1',
      expect.stringMatching(/^1[,.]00 MB$/),
    ]);
    const b = factRows({
      clips: ['hover', 'hover_12', 'bite'],
      bones: 45,
      vertices: 2318,
      textures: 1,
      bytes: 1048576,
    });
    expect([...differs(a, b)]).toEqual([a[1][0]]);
    expect(differs(a, a).size).toBe(0);
  });

  it('the bat sheet speaks in half tiles and names the room that brings it', () => {
    const f = sheetFacts('bat');
    const stat = Object.fromEntries(f.stats);
    expect(stat).toMatchObject({ [f.stats[0][0]]: '12', [f.stats[1][0]]: '8', [f.stats[4][0]]: '2×1' });
    expect(f.abilities.find(([, v]) => v.includes('ST'))?.[1]).toBe('60–85 · 85% · 20 ST');
    expect(f.rooms.length).toBeGreaterThan(0);
    expect(f.tags).toHaveLength(2);
  });

  it('portraits exist for the humanoids; others and placeholders get none; game entries carry their unit', () => {
    const cat = catalogue(gameMonsters(), BESTIARY);
    const withPic = cat.filter((e) => portraitOf(e));
    expect(withPic.length).toBeGreaterThan(0);
    expect(withPic.filter((e) => !existsSync(`public/${portraitOf(e)}`))).toEqual([]);
    expect(portraitOf(cat.find((e) => e.id === 'bat')!)).toBeNull();
    expect(gameMonsters().every((e) => !!e.def !== !!e.old)).toBe(true);
    const rat = cat.find((e) => e.id === 'rat')!;
    expect([rat.old, rat.def]).toEqual([true, undefined]);
  });
});
