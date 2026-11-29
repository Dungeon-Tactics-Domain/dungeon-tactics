// The page of the 3D gambit screen (the mockup Fernando chose, Nov 28): the help line on top, the hero down the left, the
// sheet with the Auto switch, the stance and the twelve lines of the two lists, and the side panel (gambit-side.ts).
// What changes it is gambit-state.ts; this only draws a state. Pure (tests/gambit3d.test.ts).
import { type Gambit, STANCES, YIELD } from '../../content/gambits.ts';
import { sideOf } from '../../shared/battle/gambit-conditions.ts';
import { actName, conditionName, listName, maxLines, stanceName } from '../gambit-edit.ts';
import { STANCE_GLYPH } from '../gambit-glyphs.ts';
import { type GambitView, helpLine } from '../gambit-help.ts';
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
  join,
  type Parts,
  switchArt,
} from './gambit-pieces.ts';
import { sidePanel } from './gambit-side.ts';
import { bar, type Dir, fill, type Item, neighbour, type Page, text } from './page.ts';

const onLines = (g: Gambit) => [...g.main, ...g.bonus].filter((l) => l.on).length;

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
    text(d.name, GB.name.x, GB.name.y, 36, 'ink', { align: 'c', max: 380 }),
    text(`${d.className} · ${stanceName(d.gambit.stance)}`, GB.name.x, GB.name.y + 38, 20, 'soft', {
      align: 'c',
      max: 380,
    }),
    ...pools
      .filter(([, v]) => v)
      .flatMap(([name, v, tone], i) => {
        const [now, max] = v!,
          y = B.y + i * B.pitch;
        return [
          text(name, B.x, y, 18, 'soft'),
          ...bar({ x: B.x + B.track, y: y - B.h / 2, w: B.w, h: B.h }, now / max, tone),
          text(`${now} / ${max}`, GB.face.x + GB.face.w, y, 18, 'ink', { align: 'r' }),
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
    text(d.bagName, x + 20, y + 72, 20, 'soft'),
    ...(bag.length
      ? bag.slice(0, 4).flatMap(([id, n], i) => {
          const at = { x: x + 20, y: y + 106 + i * 30 };
          return [
            actPicture(id, at.x, at.y, 28),
            text(`${actName(id)} ×${n}`, at.x + 36, at.y, 18, 'ink', { max: 340 }),
          ];
        })
      : [text(t('vazia', 'empty'), x + 20, y + 106, 18, 'soft')]),
    text(
      t('Itens só entram nas linhas Secundárias.', 'Items go only in the Secondary lines.'),
      x + 20,
      y + 224,
      18,
      'soft',
      { max: 384 },
    ),
  );
  const restore = button('restore', GB.restore, t('Restaurar o padrão da classe', 'Restore the class preset'), {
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
  const moved = lifted && s.lift!.from !== row;
  put('num', here, lifted ? 'selfTint' : 'shade', [
    text(moved ? `${s.lift!.from + 1}→${row + 1}` : String(row + 1), C.num[0] + C.num[1] / 2, y, 24, ink, {
      align: 'c',
      max: C.num[1] - 8,
    }),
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
  put('on', `${here}: ${state}`, 'shade', [
    ...switchArt(C.on[0] + 6, y, l.on),
    text(l.on ? t('lig.', 'on') : t('desl.', 'off'), C.on[0] + 62, y, 20, ink, { max: C.on[1] + 4 - GB.reach - 62 }),
  ]);
  const side = sideOf(l.when);
  put('cond', `${here}: ${conditionName(l.when)}`, off ? 'shade' : `${side}Tint`, [
    fill({ x: C.cond[0] + 3, y: rowTop(row) + 3, w: 8, h: GB.row.h - 6 }, side, { a }),
    conditionPicture(l.when, C.cond[0] + 18, y, 28, a),
    text(conditionName(l.when), C.cond[0] + 56, y, 20, ink, { max: C.cond[1] + 4 - GB.reach - 56 }),
  ]);
  put('act', `${here}: ${actName(l.act)}`, 'shade', [
    actPicture(l.act, C.act[0] + 10, y, 32, a),
    text(actName(l.act), C.act[0] + 50, y, 20, ink, { max: C.act[1] - (l.act === YIELD ? 60 : 134) }),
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
    ...stances,
    { items: heads, hits: [] },
    ...Array.from({ length: GRID_ROWS }, (_, row) => line(d, s, row)),
  );
}

function hints(s: GambitScreen): [Act, string][] {
  const move: [Act, string] = ['move', t('andar', 'move')];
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
    ['cancel', t('sair', 'leave')],
  ];
}

// where a cursor left on a button the arrows do not walk now (the pointer put it there) goes back to
export const home = (s: GambitScreen) => {
  if (s.mode === 'list') return 'it0';
  if (s.mode === 'lift') return cellId(s.lift!.row, 'num');
  return s.mode === 'confirm' ? 'keep' : s.at;
};
// where an arrow the state did not take puts the cursor: straight that way or nowhere. The town windows' walk by place
// also takes a nearer button on a slant, which here is a stance over the next cell of a row
export function arrowTo(page: Page, s: GambitScreen, dir: Dir): string | undefined {
  const live = page.hits.filter((h) => !h.out);
  return live.some((h) => h.id === s.at) ? neighbour(live, s.at, dir) : home(s);
}

export function gambitPage(d: GambitView, s: GambitScreen): Page {
  const H = GB.help;
  const frame: Item[] = [
    fill(GB.veil, 'veil', { a: 0.96 }),
    fill(H, 'bar'),
    fill({ ...H, h: 2 }, 'stat'),
    fill({ ...H, y: H.y + H.h - 2, h: 2 }, 'stat'),
    text(helpLine(s, d), H.x + 24, H.y + H.h / 2, 24, 'light', { max: 1560 }),
    text(`${t('Grupo', 'Party')}  ›  Gambit`, H.x + H.w - 20, H.y + H.h / 2, 18, 'dim', { align: 'r' }),
    text('', GB.hints.x, GB.hints.y, 22, 'dim', { align: 'r', keys: hints(s) }),
  ];
  const body = join(sheet(d, s), summary(d, s), sidePanel(d, s));
  return { items: [...frame, ...hero(d), ...body.items], hits: body.hits.map((h) => ({ ...h, glove: GB.glove })) };
}
