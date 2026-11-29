// Debug › Bestiary's pieces (Fernando, Nov 29): a monster's picture and list row, a version's line, the tech plate of
// a loaded model, the game sheet and a footer hint. Only DOM from what bestiary.ts works out; the window is
// bestiary-view.ts.
import { type Entry, factRows, megabytes, portraitOf, sheetFacts, type Version } from '../bestiary.ts';
import { type Act, capsOf } from '../glyphs.ts';
import { t } from '../i18n.ts';
import { button, type Child, el } from '../icons.ts';
import { hint, live } from '../key-hints.ts';
import type { Loaded } from './bestiary-stage.ts';

// the rendered portrait where the game has one, else the name's letter on a dashed tile
export function picture(e: Entry, cls: string): HTMLElement {
  const src = portraitOf(e);
  return src
    ? el('span', { class: cls }, el('img', { src: `/${src}`, alt: '' }))
    : el('span', { class: `${cls} letter`, 'aria-hidden': 'true' }, e.name[0]);
}

// a placeholder count in words and in its red, so colour is not the only signal
const sealed = (n: number) => el('span', { class: 'ph' }, `${n} placeholder`);
export function monsterRow(e: Entry, onPick: () => void): HTMLButtonElement {
  const n = e.versions.length,
    ph = e.versions.filter((v) => v.placeholder).length;
  const meta: Child[] =
    ph === n ? [sealed(ph)] : [n === 1 ? t('1 versão', '1 version') : t(`${n} versões`, `${n} versions`)];
  if (ph && ph < n) meta.push(' · ', sealed(ph));
  return button(
    'bestiary-mon',
    [
      picture(e, 'bestiary-pic'),
      el(
        'span',
        { class: 'mon-text' },
        el('span', { class: 'mon-name' }, e.name),
        el('span', { class: 'mon-meta' }, ...meta),
      ),
    ],
    onPick,
  );
}

// a version's second line: what it is and, once known, how big its file is
export const versionKind = (v: Version, bytes?: number | null) =>
  [v.placeholder ? 'placeholder' : t('do jogo', 'in game'), bytes ? megabytes(bytes) : null]
    .filter(Boolean)
    .join(' · ');

// The tech plate: clips, bones, vertices, textures, size and the path; `diff`: the labels to underline (compare)
export function techPlate(m: Loaded | null, file: string, diff = new Set<string>()): HTMLElement {
  const rows = m ? factRows(m.facts) : [];
  return el(
    'dl',
    { class: 'bestiary-plate bestiary-tech' },
    ...rows.flatMap(([k, v]) => [el('dt', {}, k), el('dd', { class: diff.has(k) ? 'diff' : '' }, v)]),
    el('dd', { class: 'file' }, file),
  );
}

// The game sheet of a game enemy (units.ts), or the one line saying the model is no unit of the game
export function sheet(e: Entry): HTMLElement {
  const head = (note?: string) => el('h3', {}, t('Ficha do jogo', 'Game sheet'), note ? el('span', {}, note) : null);
  if (!e.def)
    return el(
      'section',
      { class: 'bestiary-sheet' },
      head(),
      el(
        'p',
        { class: 'sheet-empty' },
        el('b', {}, t(`${e.name} não é uma unidade do jogo.`, `${e.name} is not a game unit.`)),
        ' ',
        t(
          'Sem ficha, sem sala que o traga: aparece só aqui até virar inimigo.',
          'No sheet, no room that brings it: it shows only here until it becomes an enemy.',
        ),
      ),
    );
  const f = sheetFacts(e.def);
  return el(
    'section',
    { class: 'bestiary-sheet' },
    head(`units.ts · ${e.def}`),
    el(
      'div',
      { class: 'sheet-body' },
      el(
        'div',
        { class: 'sheet-unit' },
        picture(e, 'sheet-face'),
        el(
          'div',
          {},
          el('div', { class: 'sheet-name' }, f.name),
          el('div', { class: 'sheet-tag' }, `◆ ${[t('Inimigo', 'Enemy'), ...f.tags].join(' · ')}`),
        ),
      ),
      el(
        'div',
        { class: 'sheet-hp' },
        el('span', {}, t('Vida', 'Life')),
        el('i', { 'aria-hidden': 'true' }),
        el('b', {}, String(f.hp)),
      ),
      el('dl', { class: 'sheet-stats' }, ...f.stats.flatMap(([k, v]) => [el('dt', {}, k), el('dd', {}, v)])),
      el(
        'ul',
        { class: 'sheet-abil' },
        ...f.abilities.map(([n, v]) => el('li', {}, el('b', {}, n), el('span', {}, v))),
      ),
      el(
        'p',
        { class: 'sheet-where' },
        [
          t('Movimento, salto e corpo em meias casas', 'Move, jump and body in half tiles'),
          f.rooms.length
            ? `${t('sala', 'room')}: ${f.rooms[0]}${f.rooms.length > 1 ? ` +${f.rooms.length - 1}` : ''}`
            : null,
        ]
          .filter(Boolean)
          .join(' · '),
      ),
    ),
  );
}

// a key hint with its label, hidden whole while the pad's icons show and the pad has no button for it
export const keyHint = (act: Act, label: string) =>
  live(el('span', { class: 'bestiary-hint' }, hint(act, 'bestiary-keys'), label), (e, s) => {
    e.hidden = !capsOf(act, s);
  });
