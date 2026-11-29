// Debug › Bestiary's plates over the stage (Fernando, Nov 29): the name plate with its one-line placeholder seal, the
// tech plate measured from the GLB and the orbit hint; in compare, each pane's A or B badge, its seal and its tech plate
// with the values that differ from the other side underlined. Drawn again on every pick (bestiary-view.ts).
import { clipLabel, differs, type Entry, factRows, type Version } from '../bestiary.ts';
import { t } from '../i18n.ts';
import { el } from '../icons.ts';
import { keyHint, techPlate } from './bestiary-parts.ts';
import type { BestiaryStage } from './bestiary-stage.ts';

const seal = () =>
  el(
    'p',
    { class: 'bestiary-seal' },
    el('b', {}, `◆ ${t('Placeholder interno', 'Internal placeholder')}`),
    ' · ',
    t(
      'textura não comercial (FLUX.2 Klein), design com referência de jogos de terceiros',
      'non-commercial texture (FLUX.2 Klein), a design that references third-party games',
    ),
  );

export function drawPlates(
  box: HTMLElement,
  stage: BestiaryStage,
  e: Entry,
  [a, b]: Version[],
  clip: string | null,
  status: string,
) {
  const note = status ? el('p', { class: 'bestiary-plate bestiary-status' }, status) : null;
  if (!stage.compare) {
    return box.replaceChildren(
      el(
        'div',
        { class: 'bestiary-plate bestiary-who' },
        el('h2', {}, e.name),
        el('p', {}, [a.name, clip && clipLabel(clip)].filter(Boolean).join(' · ')),
        a.placeholder ? seal() : null,
      ),
      techPlate(stage.sides[0], a.file),
      el(
        'div',
        { class: 'bestiary-plate bestiary-orbit' },
        el('span', {}, el('b', {}, t('Arrastar', 'Drag')), ` ${t('gira', 'turns')}`),
        el('span', {}, el('b', {}, t('Roda', 'Wheel')), ` ${t('aproxima', 'zooms')}`),
        keyHint('spin', t('girar', 'turn')),
        keyHint('zoom', 'zoom'),
        keyHint('recenter', t('recentrar', 'recentre')),
      ),
      note ?? '',
    );
  }
  const rows = stage.sides.map((m) => (m ? factRows(m.facts) : []));
  const pane = (i: 0 | 1, v: Version) =>
    el(
      'div',
      { class: `bestiary-pane pane-${i}` },
      el('span', { class: 'bestiary-badge', 'aria-hidden': 'true' }, i ? 'B' : 'A'),
      v.placeholder
        ? el(
            'p',
            { class: 'bestiary-plate bestiary-seal short' },
            el('b', {}, `◆ ${t('Placeholder interno', 'Internal placeholder')}`),
          )
        : null,
      // the path without models/: two of them share the stage's width
      techPlate(stage.sides[i], v.file.replace(/^models\//, ''), differs(rows[i], rows[1 - i])),
    );
  box.replaceChildren(
    pane(0, a),
    pane(1, b),
    el('span', { class: 'bestiary-split', 'aria-hidden': 'true' }),
    el(
      'p',
      { class: 'bestiary-plate bestiary-sync' },
      t('Câmera, clipe e tempo iguais nos dois lados', 'Camera, clip and time shared by both sides'),
      ' · ',
      el('b', {}, t('sublinhado', 'underlined')),
      ` = ${t('valor diferente', 'a value that differs')}`,
    ),
    note ?? '',
  );
}
