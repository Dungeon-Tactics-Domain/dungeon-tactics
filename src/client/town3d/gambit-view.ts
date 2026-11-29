// The page of the 3D gambit screen (the mockup Fernando chose, Nov 28): the help line on top, the party's faces, the hero
// and the switch of all down the left, the sheet with the Auto switch, the history, the stance and the twelve lines of
// the two lists, and the side panel (gambit-side.ts).
// What changes it is gambit-state.ts; this only draws a state. Pure (tests/gambit3d.test.ts).
import { type Gambit, STANCES, YIELD } from '../../content/gambits.ts';
import { sideOf } from '../../shared/battle/gambit-conditions.ts';
import type { AutoEntry } from '../auto-turn.ts';
import { actName, conditionName, listName, maxLines, stanceName } from '../gambit-edit.ts';
import { STANCE_GLYPH } from '../gambit-glyphs.ts';
import { type GambitView, helpLine } from '../gambit-help.ts';
import { onAuto } from '../gambit-party.ts';
import { cellId, type GambitScreen, GRID_ROWS, lineAt } from '../gambit-state.ts';
import type { Act } from '../glyphs.ts';
import { t } from '../i18n.ts';
import { cellBox, GB, rowTop } from './gambit-layout.ts';
import {
  actPicture,
  button,
  chip,
  conditionPicture,
  framed,
  glyph,
  grow,
  join,
  type Parts,
  switchArt,
} from './gambit-pieces.ts';
import { sidePanel } from './gambit-side.ts';
import { bar, type Dir, fill, type Item, neighbour, type Page, text } from './page.ts';

const onLines = (g: Gambit) => [...g.main, ...g.bonus].filter((l) => l.on).length;

// the heroes the carousel walks, the one shown and this battle's auto turns
export interface GambitParty {
  faces: { def: string; name: string; auto: boolean }[];
  hero: number;
  history: AutoEntry[];
}
const alone = (d: GambitView): GambitParty => ({
  faces: [{ def: d.def, name: d.name, auto: d.auto }],
  hero: 0,
  history: [],
});

// the party's faces, each saying whether it is on Auto, and the switch of all with its count
function party(p: GambitParty, s: GambitScreen): Parts {
  const C = GB.carousel,
    I = GB.inner,
    n = p.faces.length,
    out = s.mode !== 'grid';
  const size = Math.min(C.face, (I.w - (n - 1) * C.gap) / n),
    x0 = I.x + (I.w - n * size - (n - 1) * C.gap) / 2;
  const faces = p.faces.map((f, i): Parts => {
    const box = { x: x0 + i * (size + C.gap), y: C.y, w: size, h: size },
      id = `hero${i}`,
      state = f.auto ? t('automático ligado', 'Auto on') : t('automático desligado', 'Auto off');
    return {
      hits: [{ id, box, name: `${f.name}, ${state}`, on: 'paper', out, picked: i === p.hero }],
      items: [
        ...framed(box, i === p.hero ? 'edge' : 'shade', s.at === id || i === p.hero),
        { k: 'face', box: grow(box, -4), def: f.def },
        text(f.auto ? 'auto' : '—', box.x + size / 2, C.mark, 16, f.auto ? 'ink' : 'soft', {
          align: 'c',
          max: size + C.gap,
        }),
      ],
    };
  });
  const on = onAuto(p.faces.map((f) => f.auto)),
    A = GB.all,
    says = t(`Todos no automático (${on} de ${n})`, `All on auto (${on} of ${n})`);
  const all: Parts = {
    hits: [{ id: 'all', box: A, name: says, on: 'paper', out }],
    items: [
      ...framed(A, 'shade', s.at === 'all'),
      ...switchArt(A.x + 12, A.y + A.h / 2, on === n || (!!on && 'some')),
      text(says, A.x + 74, A.y + A.h / 2, 18, 'ink', { wrap: A.w - 80, maxH: A.h - 4, mid: true }),
    ],
  };
  return join(...faces, all);
}

function hero(d: GambitView): Item[] {
  const B = GB.bars;
  const pools: [string, [number, number] | undefined, 'hp' | 'mp' | 'sp'][] = [
    [t('Vida', 'HP'), d.pools.hp, 'hp'],
    ['MP', d.pools.mana, 'mp'],
    ['ST', d.pools.stamina, 'sp'],
  ];
  return [
    { k: 'paper', box: GB.hero },
    fill({ x: GB.face.x - 4, y: GB.face.y - 4, w: GB.face.w + 8, h: GB.face.h + 8 }, 'stat'),
    fill(GB.face, 'edge'),
    { k: 'face', box: GB.face, def: d.def },
    text(d.name, GB.name.x, GB.name.y, 36, 'ink', { align: 'c', max: GB.inner.w }),
    text(`${d.className} · ${stanceName(d.gambit.stance)}`, GB.name.x, GB.name.y + 38, 20, 'soft', {
      align: 'c',
      max: GB.inner.w,
    }),
    ...pools
      .filter(([, v]) => v)
      .flatMap(([name, v, tone], i) => {
        const [now, max] = v!,
          y = B.y + i * B.pitch;
        return [
          text(name, B.x, y, 18, 'soft'),
          ...bar({ x: B.x + B.track, y: y - B.h / 2, w: B.w, h: B.h }, now / max, tone),
          text(`${now} / ${max}`, GB.inner.x + GB.inner.w, y, 18, 'ink', { align: 'r' }),
        ];
      }),
  ];
}

function summary(d: GambitView, s: GambitScreen): Parts {
  const { x, y } = GB.summary,
    items: Item[] = [{ k: 'paper', box: GB.summary }],
    g = d.gambit,
    all = g.main.length + g.bonus.length,
    bag = Object.entries(d.bag).filter(([, n]) => n > 0);
  items.push(
    text(t(`${onLines(g)} de ${all} linhas ligadas`, `${onLines(g)} of ${all} lines on`), x + 20, y + 30, 24, 'ink'),
    text(d.bagName, x + 20, y + 62, 20, 'soft'),
    ...(bag.length
      ? bag.slice(0, 4).flatMap(([id, n], i) => {
          const at = { x: x + 20, y: y + 94 + i * 28 };
          return [
            actPicture(id, at.x, at.y, 28),
            text(`${actName(id)} ×${n}`, at.x + 36, at.y, 18, 'ink', { max: GB.summary.w - 76 }),
          ];
        })
      : [text(t('vazia', 'empty'), x + 20, y + 94, 18, 'soft')]),
    text(
      t('Itens só entram nas linhas Secundárias.', 'Items go only in the Secondary lines.'),
      x + 20,
      y + 196,
      18,
      'soft',
      {
        wrap: GB.summary.w - 40,
        maxH: 82,
      },
    ),
  );
  const restore = button('restore', GB.restore, t('Restaurar o padrão', 'Restore the class preset'), {
    focus: s.at === 'restore',
    out: s.mode !== 'grid',
  });
  return join({ items, hits: [] }, restore);
}

// a line of the lists: its number, its switch, the condition on its side's ground and the action with its cost
function line(d: GambitView, s: GambitScreen, row: number): Parts {
  const l = lineAt(d.gambit, row),
    lifted = s.lift?.row === row,
    off = !!l && !l.on;
  const out: Parts = { items: [], hits: [] };
  const put = (cell: keyof typeof GB.cols, name: string, tone: Parameters<typeof framed>[1], items: Item[]) => {
    const box = cellBox(row, cell),
      id = cellId(row, cell);
    // the cell the open list fills keeps its gold frame while the cursor is away in the list
    const editing = s.mode === 'list' && s.list!.row === row && s.list!.kind === cell;
    const live = s.mode === 'grid' || (s.mode === 'lift' && lifted && cell === 'num');
    out.hits.push({ id, box, name, on: 'paper', out: !live });
    out.items.push(...framed(box, tone, s.at === id || editing || lifted), ...items);
  };
  const y = rowTop(row) + GB.row.h / 2,
    C = GB.cols,
    here = t(`Linha ${row + 1}`, `Line ${row + 1}`),
    ink = off || !l ? 'soft' : 'ink',
    a = off ? 0.45 : 1;
  put('num', here, lifted ? 'selfTint' : 'shade', [
    text(String(row + 1), C.num[0] + C.num[1] / 2, y, 24, ink, { align: 'c', max: C.num[1] - 8 }),
  ]);
  if (!l) {
    put('on', `${here}: ${t('vazia', 'empty')}`, 'shade', [text('—', C.on[0] + 16, y, 20, 'soft')]);
    put('cond', `${here}: ${t('escolher a condição', 'pick the condition')}`, 'shade', [
      text(t('— vazia', '— empty'), C.cond[0] + 20, y, 20, 'soft'),
    ]);
    put('act', `${here}: ${t('escolher a ação', 'pick the action')}`, 'shade', [
      text('—', C.act[0] + 16, y, 20, 'soft'),
    ]);
    return out;
  }
  const state = l.on ? t('ligada', 'on') : t('desligada', 'off');
  put('on', `${here}: ${state}`, 'shade', [...switchArt(C.on[0] + 6, y, l.on)]);
  const side = sideOf(l.when);
  put('cond', `${here}: ${conditionName(l.when)}`, off ? 'shade' : `${side}Tint`, [
    fill({ x: C.cond[0] + 3, y: rowTop(row) + 3, w: 8, h: GB.row.h - 6 }, side, { a }),
    conditionPicture(l.when, C.cond[0] + 18, y, 28, a),
    text(conditionName(l.when), C.cond[0] + 56, y, 20, ink, { max: C.cond[1] + 4 - GB.reach - 56 }),
  ]);
  put('act', `${here}: ${actName(l.act)}`, 'shade', [
    actPicture(l.act, C.act[0] + 10, y, 32, a),
    text(actName(l.act), C.act[0] + 50, y, 20, ink, { max: C.act[1] - (l.act === YIELD ? 60 : 162) }),
    ...chip(l.act, d.bag, C.act[0] + C.act[1] - 8, y, ink),
  ]);
  return out;
}

function sheet(d: GambitView, s: GambitScreen): Parts {
  const A = GB.auto,
    S = GB.stance,
    C = GB.cols,
    out = s.mode !== 'grid';
  const items: Item[] = [
    { k: 'paper', box: GB.sheet },
    glyph('star', GB.title.x, GB.title.y, 28),
    text(t(`Gambits de ${d.name}`, `Gambits of ${d.name}`), GB.title.x + 40, GB.title.y, 30, 'ink', {
      max: A.x - GB.reach - GB.title.x - 40,
    }),
  ];
  const auto: Parts = {
    hits: [{ id: 'auto', box: A, name: t(`Automático de ${d.name}`, `Auto of ${d.name}`), on: 'paper', out }],
    items: [
      ...framed(A, 'shade', s.at === 'auto'),
      ...switchArt(A.x + 12, A.y + A.h / 2, d.auto),
      text(
        d.auto ? t('Automático ligado', 'Auto on') : t('Automático desligado', 'Auto off'),
        A.x + 76,
        A.y + A.h / 2,
        18,
        'ink',
        { max: A.w - 86 },
      ),
    ],
  };
  const hist = button('hist', GB.hist, t('Histórico', 'History'), {
    focus: s.at === 'hist',
    on: s.mode === 'hist',
    out,
    name: t('Histórico dos turnos automáticos', 'History of the auto turns'),
  });
  const stances = STANCES.map((st, i) =>
    button(`st-${st}`, { x: S.x + i * (S.w + S.gap), y: S.y, w: S.w, h: S.h }, stanceName(st), {
      focus: s.at === `st-${st}`,
      on: d.gambit.stance === st,
      picture: STANCE_GLYPH[st],
      out,
    }),
  );
  const end = C.act[0] + C.act[1];
  const divider = (slot: 'main' | 'bonus', y: number, says: string): Item[] => [
    fill({ x: C.num[0], y: y - 1, w: 180, h: 3 }, 'edge'),
    text(`${listName(slot)} · ${maxLines(slot)} ${says}`, (C.num[0] + end) / 2, y, 20, 'ink', {
      align: 'c',
      max: end - C.num[0] - 384,
    }),
    fill({ x: end - 180, y: y - 1, w: 180, h: 3 }, 'edge'),
  ];
  const heads: Item[] = [
    text(t('Nº', 'No.'), C.num[0] + C.num[1] / 2, GB.heads, 18, 'soft', { align: 'c' }),
    text(t('Liga', 'Switch'), C.on[0] + 10, GB.heads, 18, 'soft'),
    text(t('Condição: quando…', 'Condition: when…'), C.cond[0] + 10, GB.heads, 18, 'soft'),
    text(t('Ação: faço…', 'Action: I…'), C.act[0] + 10, GB.heads, 18, 'soft'),
    ...divider('main', GB.mainHead, t('linhas, a ação do turno', 'lines, the turn’s action')),
    ...divider('bonus', GB.bonusHead, t('linhas, bônus e itens', 'lines, bonus and items')),
  ];
  return join(
    { items, hits: [] },
    auto,
    hist,
    ...stances,
    { items: heads, hits: [] },
    ...Array.from({ length: GRID_ROWS }, (_, row) => line(d, s, row)),
  );
}

function hints(s: GambitScreen, heroes: number): [Act, string][] {
  const move: [Act, string] = ['move', t('andar', 'move')];
  if (s.mode === 'hist')
    return [move, ['confirm', t('ir à linha', 'go to the line')], ['history', t('fechar', 'close')]];
  if (s.mode === 'list')
    return [
      move,
      ['confirm', t('usar', 'use')],
      ['sides', t('outra aba', 'other tab')],
      ['cancel', t('fechar', 'close')],
    ];
  if (s.mode === 'lift')
    return [
      ['move', t('levar', 'carry')],
      ['confirm', t('soltar', 'drop')],
      ['lineErase', t('apagar', 'erase')],
      ['cancel', t('desfazer', 'undo')],
    ];
  if (s.mode === 'confirm') return [move, ['confirm', t('escolher', 'choose')], ['cancel', t('manter', 'keep')]];
  return [
    move,
    ['confirm', t('escolher', 'choose')],
    ['lineSwitch', t('liga ou desliga a linha', 'line on or off')],
    ['history', t('histórico', 'history')],
    ...(heroes > 1 ? [['tabs', t('outro herói', 'other hero')] as [Act, string]] : []),
    ['cancel', t('sair', 'leave')],
  ];
}

// where a cursor left on a button the arrows do not walk now (the pointer put it there) goes back to
export const home = (s: GambitScreen) => {
  if (s.mode === 'list') return 'it0';
  if (s.mode === 'hist') return 'close';
  if (s.mode === 'lift') return cellId(s.lift!.row, 'num');
  return s.mode === 'confirm' ? 'keep' : s.at;
};
// where an arrow the state did not take puts the cursor: straight that way or nowhere. The town windows' walk by place
// also takes a nearer button on a slant, which here is a stance over the next cell of a row
export function arrowTo(page: Page, s: GambitScreen, dir: Dir): string | undefined {
  const live = page.hits.filter((h) => !h.out);
  return live.some((h) => h.id === s.at) ? neighbour(live, s.at, dir) : home(s);
}

export function gambitPage(d: GambitView, s: GambitScreen, p: GambitParty = alone(d)): Page {
  const H = GB.help;
  const frame: Item[] = [
    fill(GB.veil, 'veil', { a: 0.96 }),
    fill(H, 'bar'),
    fill({ ...H, h: 2 }, 'stat'),
    fill({ ...H, y: H.y + H.h - 2, h: 2 }, 'stat'),
    text(helpLine(s, d, p.history), H.x + 24, H.y + H.h / 2, 24, 'light', { wrap: 1560, maxH: H.h, mid: true }),
    // the hero shown, as the carousel changes it; the help line wraps before it (1560 of the band's 1856)
    text(`${t('Grupo', 'Party')}  ›  Gambit  ›  ${d.name}`, H.x + H.w - 20, H.y + H.h / 2, 18, 'dim', {
      align: 'r',
      max: 260,
    }),
    text('', GB.hints.x, GB.hints.y, 22, 'dim', { align: 'r', keys: hints(s, p.faces.length) }),
  ];
  const body = join(sheet(d, s), party(p, s), summary(d, s), sidePanel(d, s, p.history));
  return { items: [...frame, ...hero(d), ...body.items], hits: body.hits.map((h) => ({ ...h, glove: GB.glove })) };
}
