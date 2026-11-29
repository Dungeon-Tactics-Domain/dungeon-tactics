// The side panel of the 3D gambit screen (gambit-view.ts): the line under the cursor explained, the open list, the moves
// of a line in hand or the question before erasing and restoring. Pure.
import { type Condition, type GambitLine, YIELD } from '../../content/gambits.ts';
import { CONSUMABLE_IDS } from '../../shared/battle/bag.ts';
import { sideOf } from '../../shared/battle/gambit-conditions.ts';
import { abilityDetail, itemDetail } from '../battle-text.ts';
import { actName, conditionName, listName } from '../gambit-edit.ts';
import { actHelp, type GambitView, helpLine, lineWhy, lockLine } from '../gambit-help.ts';
import { COND_TABS, entries, type GambitList, type GambitScreen, lineAt, locked, slotOf } from '../gambit-state.ts';
import { t } from '../i18n.ts';
import { GB, IN, sideButton } from './gambit-layout.ts';
import { actPicture, button, chip, conditionPicture, framed, glyph, join, type Parts } from './gambit-pieces.ts';
import { fill, type Item, text } from './page.ts';

const only = (items: Item[]): Parts => ({ items, hits: [] });
const title = (says: string) => text(says, IN.x, 128, 30, 'ink', { max: 430 });
const wrapped = (says: string, y: number, maxH: number, size = 22, x = IN.x, w = IN.w) =>
  text(says, x, y, size, 'ink', { wrap: w, maxH });

// the line as its two halves, under the words of the sheet's column heads
function sentence(line: GambitLine): Item[] {
  const x = IN.x + 110,
    name = (says: string, y: number) => text(says, x + 40, y, 22, 'ink', { max: IN.w - 164 });
  return [
    ...framed({ x: IN.x, y: 158, w: IN.w, h: 100 }, 'shade'),
    text(t('Quando', 'When'), IN.x + 16, 186, 20, 'soft', { max: 86 }),
    conditionPicture(line.when, x, 186, 30),
    name(conditionName(line.when), 186),
    text(t('Faço', 'I do'), IN.x + 16, 230, 20, 'soft', { max: 86 }),
    actPicture(line.act, x, 230, 30),
    name(actName(line.act), 230),
  ];
}

// what the stripe colours of the condition cells and the hand back stand for
function legend(): Item[] {
  const y = 980;
  const sides = [t('Inimigo', 'Foe'), t('Aliado', 'Ally'), t('Eu', 'Me')];
  return [
    ...COND_TABS.flatMap((side, i) => [
      fill({ x: IN.x + i * 108, y: y - 10, w: 8, h: 20 }, side),
      text(sides[i], IN.x + i * 108 + 16, y, 18, 'soft', { max: 86 }),
    ]),
    glyph('ret', IN.x + 324, y, 24),
    text(t('Devolver', 'Hand back'), IN.x + 354, y, 18, 'soft', { max: 104 }),
  ];
}

function linePanel(d: GambitView, s: GambitScreen): Parts {
  const line = lineAt(d.gambit, s.row);
  const here = t(`Linha ${s.row + 1}`, `Line ${s.row + 1}`);
  if (!line) {
    const says = t(
      'Linha vazia. Escolha a condição ou a ação na ficha para criar.',
      'Empty line. Pick its condition or action on the sheet to make it.',
    );
    return only([title(here), wrapped(says, 170, 110), ...legend()]);
  }
  const { act } = line,
    facts = act === YIELD ? actHelp(act, d.bag) : CONSUMABLE_IDS.has(act) ? itemDetail(act) : abilityDetail(act),
    lock = act === YIELD ? null : lockLine(d, act, s.row);
  return only([
    title(`${here} · ${listName(slotOf(s.row))}`),
    ...sentence(line),
    wrapped(lineWhy(d, line), 276, 80),
    actPicture(act, IN.x, 402, 64),
    text(actName(act), IN.x + 80, 402, 26, 'ink', { max: IN.w - 164 }),
    ...chip(act, d.bag, IN.x + IN.w, 402),
    wrapped(facts, 450, 130, 20),
    ...(lock
      ? [...framed({ x: IN.x, y: 600, w: IN.w, h: 90 }, 'selfTint'), wrapped(lock, 614, 62, 20, IN.x + 14, IN.w - 28)]
      : []),
    ...legend(),
  ]);
}

function listPanel(d: GambitView, s: GambitScreen, list: GambitList): Parts {
  const cond = list.kind === 'cond',
    line = lineAt(d.gambit, list.row),
    n = list.row + 1;
  const heading = cond
    ? t(`Condição da linha ${n}`, `Condition of line ${n}`)
    : t(`Ação da linha ${n}`, `Action of line ${n}`);
  const tabs = cond
    ? [t('Inimigo', 'Foe'), t('Aliado', 'Ally'), t('Eu', 'Me')]
    : [t('Habilidade', 'Ability'), t('Itens', 'Items'), t('Devolver', 'Hand back')];
  const rows = entries(list, d.kit).map((value, i): Parts => {
    const box = { x: IN.x, y: 226 + i * 62, w: IN.w, h: 58 },
      cy = box.y + box.h / 2,
      id = `it${i}`,
      current = !!line && (cond ? line.when : line.act) === value,
      says = cond ? conditionName(value as Condition) : actName(value),
      cost = cond ? [] : chip(value, d.bag, box.x + box.w - 10, cy),
      right = box.x + box.w - (cost.length ? 92 : 14);
    return {
      hits: [{ id, box, name: current ? `${says}, ${t('atual', 'current')}` : says, on: 'paper', picked: current }],
      items: [
        ...framed(box, cond ? `${sideOf(value as Condition)}Tint` : 'shade', s.at === id),
        ...(current ? [fill({ x: box.x + 3, y: box.y + 3, w: 8, h: box.h - 6 }, 'edge')] : []),
        cond ? conditionPicture(value as Condition, box.x + 22, cy, 40) : actPicture(value, box.x + 22, cy, 44),
        text(says, box.x + 80, cy, 20, 'ink', { max: right - box.x - 80 - (current ? 76 : 0) }),
        ...cost,
        ...(current ? [text(t('atual', 'current'), right, cy, 18, 'soft', { align: 'r', max: 68 })] : []),
      ],
    };
  });
  return join(
    only([title(heading)]),
    button('close', { x: GB.side.x + GB.side.w - 68, y: 104, w: 48, h: 48 }, '×', {
      focus: s.at === 'close',
      name: t('Fechar a lista', 'Close the list'),
    }),
    ...tabs.map((label, i) => {
      const id = `tab${i}`,
        shut = locked(list, i);
      return button(id, { x: IN.x + i * 154, y: 160, w: 150, h: 52 }, shut ? t('só 9–12', '9–12 only') : label, {
        focus: s.at === id,
        on: list.tab === i,
        tone: shut ? 'band' : 'shade',
        name: shut ? t('Itens: só nas linhas 9 a 12', 'Items: lines 9 to 12 only') : label,
      });
    }),
    ...rows,
  );
}

// the buttons of a line in hand or of a question
type Choice = [id: string, label: string, line: number, half?: 0 | 1];
const choices = (s: GambitScreen, rows: Choice[]) =>
  rows.map(([id, label, line, half]) => button(id, sideButton(290, line, half), label, { focus: s.at === id }));

function liftPanel(s: GambitScreen, d: GambitView): Parts {
  const row = s.lift!.row;
  const heading = t(`Linha ${row + 1} na mão`, `Line ${row + 1} in hand`);
  return join(
    only([title(heading), ...sentence(lineAt(d.gambit, row)!), ...legend()]),
    ...choices(s, [
      ['up', t('Subir', 'Up'), 0, 0],
      ['down', t('Descer', 'Down'), 0, 1],
      ['drop', t('Soltar aqui', 'Drop here'), 1, 0],
      ['undo', t('Desfazer', 'Undo'), 1, 1],
      ['del', t('Apagar a linha', 'Erase the line'), 2],
    ]),
  );
}

function askPanel(s: GambitScreen, d: GambitView): Parts {
  const erase = s.ask === 'erase';
  const heading = erase ? t('Apagar a linha?', 'Erase the line?') : t('Restaurar o padrão?', 'Restore the preset?');
  return join(
    only([title(heading), wrapped(helpLine(s, d), 170, 100)]),
    ...choices(s, [
      ['keep', t('Manter', 'Keep'), 0, 0],
      ['yes', erase ? t('Apagar', 'Erase') : t('Restaurar', 'Restore'), 0, 1],
    ]),
  );
}

function body(d: GambitView, s: GambitScreen): Parts {
  if (s.mode === 'list') return listPanel(d, s, s.list!);
  if (s.mode === 'lift') return liftPanel(s, d);
  return s.mode === 'confirm' ? askPanel(s, d) : linePanel(d, s);
}

export const sidePanel = (d: GambitView, s: GambitScreen) => join(only([{ k: 'paper', box: GB.side }]), body(d, s));
