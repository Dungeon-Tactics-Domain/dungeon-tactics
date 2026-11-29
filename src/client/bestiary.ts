// Debug › Bestiary (Fernando, Nov 29): what the 3D model viewer lists and what it picks. Pure: the list merges the
// game's own enemies (live: the crawl tables and the models they wear) with the placeholder versions of
// src/content/bestiary.ts; the viewer (game/bestiary-view.ts) only draws it.
import { type BestiaryMonster, OLD_MONSTERS } from '../content/bestiary.ts';
import { CRAWL_BOSS, CRAWL_GROUPS } from '../content/crawl/rooms.ts';
import { ABILITIES } from '../shared/battle/abilities.ts';
import { SUB } from '../shared/battle/half.ts';
import { bodyMetres, dodgeOf, UNIT_DEFS } from '../shared/battle/units.ts';
import { BATS, batName, HEADS, modelFile } from './bodies.ts';
import { abilityName, LOCALE, t, unitName } from './i18n.ts';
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
  def?: string; // the first game unit wearing the model: a game enemy has a sheet, a bestiary-only model none
  old?: true; // a monster that left the game (Nov 29), listed in its own group
}

// how a game model file reads in the picker: the bat's three (bodies.ts), the humanoids' height in heads
const fileName = (file: string) => {
  const bat = BATS.find((b) => modelFile('bat', 2, b) === file);
  return bat
    ? batName(bat)
    : /_(\d)h$/.test(file)
      ? t(`${file.slice(-2, -1)} cabeças`, `${file.slice(-2, -1)} heads`)
      : t('Do jogo', 'In game');
};
// each file a model may draw from: every bat, every height
const filesOf = (model: string): Version[] =>
  [...new Set([...BATS.map((b) => modelFile(model, 2, b)), ...HEADS.map((h) => modelFile(model, h))])].map((f) => ({
    id: f,
    name: fileName(f),
    file: `models/${f}.glb`,
  }));

// every enemy an expedition can meet, one entry per model, each file it may draw from as a version; then the monsters
// that left the game (Nov 29), by the model they wore
export function gameMonsters(): Entry[] {
  const defs = [...CRAWL_GROUPS.flatMap((g) => g.enemies), ...CRAWL_BOSS.enemies];
  const byModel = new Map<string, string>(); // model -> the first unit wearing it, for the name
  for (const d of defs) if (modelOf(d) && !byModel.has(modelOf(d))) byModel.set(modelOf(d), d);
  return [
    ...[...byModel].map(([model, def]) => ({ id: model, name: unitName(def), def, versions: filesOf(model) })),
    ...OLD_MONSTERS.map((m): Entry => ({ id: m.id, name: t(...m.name), old: true, versions: filesOf(m.id) })),
  ];
}

// the game's list first; a placeholder monster with a game model's id adds its versions to that entry, the rest follow
export function catalogue(game: Entry[], extra: BestiaryMonster[]): Entry[] {
  const out = game.map((e) => ({ ...e, versions: [...e.versions] }));
  for (const m of extra) {
    const versions = m.versions.map((v) => ({ ...v, name: t(...v.name) }));
    const same = out.find((e) => e.id === m.id);
    // a game monster already draws from one of its files (Nov 29): that file stays once, as the game's
    if (same) same.versions.push(...versions.filter((v) => !same.versions.some((w) => w.file === v.file)));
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

// The pictures the list shows: the rendered portrait the humanoids have (scripts/portraits.mjs renders the KayKit
// figures, the ones drawn at several head heights), else null and the window draws the name's letter
export const portraitOf = (e: Entry): string | null =>
  e.versions.some((v) => /_\dh$/.test(v.id)) ? `chars/${e.id}.webp` : null;

// a clip's name as the list shows it: the armature's prefix (`BatArmature|Bat_Flying`) goes, the full name stays a title
export const clipLabel = (name: string) => name.slice(name.lastIndexOf('|') + 1).replace(/_12$/, '');
// the clip a row plays: its 12 fps twin when that rhythm is picked and the row has one
export const rowClip = (row: string[], at12: boolean): string => (at12 && row.find((n) => n.endsWith('_12'))) || row[0];
export const hasTwins = (names: string[]) => clipRows(names).some((r) => r.length > 1);

// numbers as the window prints them, in the player's language ("1,78 MB", "0,84 s")
const fixed = (n: number, d: number) =>
  n.toLocaleString(LOCALE, { minimumFractionDigits: d, maximumFractionDigits: d });
export const megabytes = (bytes: number) => `${fixed(bytes / 1048576, 2)} MB`;
export const seconds = (s: number) => `${fixed(s, 2)} s`;
export const count = (n: number) => n.toLocaleString(LOCALE);

// What a loaded GLB measures (its JSON: clips, the first skin's joints, the POSITION counts, images) and its size
export interface ModelFacts {
  clips: string[];
  bones: number;
  vertices: number;
  textures: number;
  bytes: number;
}
// the tech plate's rows, label and value; `twins`: the clips' 12 fps copies, counted apart
export function factRows(f: ModelFacts): [string, string][] {
  const rows = clipRows(f.clips);
  const twins = rows.filter((r) => r.length > 1).length;
  return [
    [t('Clipes', 'Clips'), twins ? `${rows.length} · +${twins} ${t('a 12 fps', 'at 12 fps')}` : String(rows.length)],
    [t('Ossos', 'Bones'), count(f.bones)],
    [t('Vértices', 'Vertices'), count(f.vertices)],
    [t('Texturas', 'Textures'), count(f.textures)],
    [t('Arquivo', 'File'), megabytes(f.bytes)],
  ];
}
// the rows whose value differs from the other side's, by label (the compare panes underline them)
export const differs = (a: [string, string][], b: [string, string][]): Set<string> =>
  new Set(a.filter(([k, v]) => b.find(([l]) => l === k)?.[1] !== v).map(([k]) => k));

// The game sheet of a unit (units.ts): Move, Jump and the body in the half tiles the game spends (sheet value x SUB)
export function sheetFacts(def: string) {
  const d = UNIT_DEFS[def];
  const side = d.halfSize ?? (d.size ?? 1) * SUB;
  const tags = [
    d.form === 'flying' && t('voa', 'flies'),
    d.swarm && t('enxame', 'swarm'),
    d.undead && t('morto-vivo', 'undead'),
  ].filter((x): x is string => !!x);
  const rooms = [...CRAWL_GROUPS, CRAWL_BOSS].filter((g) => g.enemies.includes(def)).map((g) => t(...g.name));
  return {
    name: unitName(def),
    tags,
    hp: d.hp,
    stats: [
      [t('Movimento', 'Move'), String(d.move * SUB)],
      [t('Salto', 'Jump'), String((d.jump ?? 1) * SUB)],
      [t('Velocidade', 'Speed'), String(d.speed)],
      [t('Esquiva', 'Dodge'), `${dodgeOf(d)}%`],
      [t('Corpo', 'Body'), `${d.halfWidth ?? side}×${d.halfLength ?? side}`],
      [t('Altura', 'Height'), `${fixed(bodyMetres(def), 2)} m`],
    ] as [string, string][],
    abilities: d.abilities.map((id): [string, string] => {
      const a = ABILITIES[id];
      const cost = a.cost && `${a.cost[1]} ${a.cost[0] === 'mana' ? 'MP' : a.cost[0] === 'stamina' ? 'ST' : a.cost[0]}`;
      const dmg = a.damage[1] ? `${a.damage[0]}–${a.damage[1]}` : a.heal[1] ? `+${a.heal[0]}–${a.heal[1]}` : null;
      return [abilityName(id), [dmg, `${a.accuracy}%`, cost].filter(Boolean).join(' · ')];
    }),
    rooms,
  };
}
