// Debug › Bestiary (Fernando, Nov 29): what the 3D model viewer lists and what it picks. Pure: the list merges the
// game's own enemies (live: the crawl tables and the models they wear) with the placeholder versions of
// src/content/bestiary.ts; the viewer (game/bestiary-view.ts) only draws it.
import type { BestiaryMonster } from '../content/bestiary.ts';
import { CRAWL_BOSS, CRAWL_GROUPS } from '../content/crawl/rooms.ts';
import { BATS, HEADS, modelFile } from './bodies.ts';
import { t, unitName } from './i18n.ts';
import { modelOf } from './markers.ts';

export interface Version {
  id: string;
  name: string;
  file: string; // under public/
  placeholder?: true;
}
export interface Entry {
  id: string;
  name: string;
  versions: Version[];
}

// how a game model file reads in the picker: the bat's two, the humanoids' height in heads (bodies.ts)
const fileName = (file: string) =>
  file === 'bat_own'
    ? t('Novo', 'New')
    : file === 'bat'
      ? t('Antigo (Quaternius)', 'Old (Quaternius)')
      : /_(\d)h$/.test(file)
        ? t(`${file.slice(-2, -1)} cabeças`, `${file.slice(-2, -1)} heads`)
        : t('Do jogo', 'In game');

// every enemy an expedition can meet, one entry per model, each file it may draw from as a version
export function gameMonsters(): Entry[] {
  const defs = [...CRAWL_GROUPS.flatMap((g) => g.enemies), ...CRAWL_BOSS.enemies];
  const byModel = new Map<string, string>(); // model -> the first unit wearing it, for the name
  for (const d of defs) if (modelOf(d) && !byModel.has(modelOf(d))) byModel.set(modelOf(d), d);
  return [...byModel].map(([model, def]) => ({
    id: model,
    name: unitName(def),
    versions: [...new Set([...BATS.map((b) => modelFile(model, 2, b)), ...HEADS.map((h) => modelFile(model, h))])].map(
      (f) => ({ id: f, name: fileName(f), file: `models/${f}.glb` }),
    ),
  }));
}

// the game's list first; a placeholder monster with a game model's id adds its versions to that entry, the rest follow
export function catalogue(game: Entry[], extra: BestiaryMonster[]): Entry[] {
  const out = game.map((e) => ({ ...e, versions: [...e.versions] }));
  for (const m of extra) {
    const versions = m.versions.map((v) => ({ ...v, name: t(...v.name) }));
    const same = out.find((e) => e.id === m.id);
    if (same) same.versions.push(...versions);
    else out.push({ id: m.id, name: t(...m.name), versions });
  }
  return out;
}

// One row per clip: the clip and its 12 fps variant (`<name>_12`) side by side, in the GLB's order
export function clipRows(names: string[]): string[][] {
  const rows = new Map<string, string[]>();
  for (const n of names) {
    const base = n.endsWith('_12') ? n.slice(0, -3) : n;
    rows.set(base, [...(rows.get(base) ?? []), n]);
  }
  return [...rows.values()].map((r) => r.sort((a, b) => a.length - b.length)); // the plain clip first
}

// the clip to play after a switch: the same name if the new model has it, else its first
export const clipAfter = (was: string | null, names: string[]): string | null =>
  was && names.includes(was) ? was : (names[0] ?? null);

export interface Pick {
  monster: number;
  version: number;
}
// a new monster opens on its first version; indices stay inside the list
export const pickMonster = (cat: Entry[], i: number): Pick => ({
  monster: Math.max(0, Math.min(i, cat.length - 1)),
  version: 0,
});
export const pickVersion = (cat: Entry[], p: Pick, i: number): Pick => ({
  ...p,
  version: Math.max(0, Math.min(i, cat[p.monster].versions.length - 1)),
});
