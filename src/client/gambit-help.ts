// The words of the 3D gambit screen: what each condition, action and cost means, why a line cannot be paid now and the
// help line for wherever the cursor is. Pure and tested (tests/gambit-help.test.ts); no key is named here, the hints at
// the foot of the screen do that.
import {
  type Condition,
  type Gambit,
  type GambitLine,
  MAIN_LINES,
  STANCES,
  type Stance,
  YIELD,
} from '../content/gambits.ts';
import { ABILITIES } from '../shared/battle/abilities.ts';
import { CONSUMABLE_IDS } from '../shared/battle/bag.ts';
import type { AutoEntry } from './auto-turn.ts';
import { abilityPages, itemDetail } from './battle-text.ts';
import { actName, conditionName, listName, stanceHelp } from './gambit-edit.ts';
import {
  cellOf,
  entries,
  type GambitList,
  type GambitScreen,
  indexOf,
  lineAt,
  locked,
  slotOf,
} from './gambit-state.ts';
import { t, unitName } from './i18n.ts';

// what the screen knows of the hero shown
export interface GambitData {
  name: string;
  kit: readonly string[];
  gambit: Gambit;
  auto: boolean;
  pools: { hp: [number, number]; mana?: [number, number]; stamina?: [number, number] }; // [now, max]
  bag: Record<string, number>;
}
// what the screen draws besides the words
export interface GambitView extends GambitData {
  def: string; // whose face shows
  className: string;
  bagName: string; // which bag the counts are of
}
// one hero of the carousel: read again after each change, and the changes
export interface GambitHero {
  key: string; // the unit id in battle (the history's `who`), the member id elsewhere
  data(): GambitView;
  save(g: Gambit): void;
  restore(): void; // back to the class preset
  toggleAuto(): void;
}
// what the screen's openers give it (game/gambit-ui.ts, game/auto-panel.ts)
export interface GambitOpen {
  heroes: GambitHero[];
  first: number; // the one shown first
  history(): AutoEntry[]; // this battle's auto turns, newest first; none out of a battle
  onBack(): void;
}

// "holds when …", one clause per condition, naming the hero where it is about them
const WHEN: Record<Condition, (n: string) => [pt: string, en: string]> = {
  foe_nearest: () => ['houver um inimigo; mira o mais perto', 'there is a foe; aims at the nearest'],
  foe_weakest: () => ['houver um inimigo; mira o de menos vida', 'there is a foe; aims at the lowest HP'],
  foe_strongest: () => ['houver um inimigo; mira o de mais vida', 'there is a foe; aims at the highest HP'],
  foe_hurt: () => ['um inimigo estiver abaixo de 50% da vida', 'a foe is below 50% HP'],
  foe_adjacent: (n) => [`houver um inimigo ao lado de ${n}, diagonal inclusa`, `a foe is next to ${n}, diagonals too`],
  foe_charging: () => ['um inimigo estiver preparando uma ação', 'a foe is charging an action'],
  foe_cluster: () => ['dois inimigos estiverem a até 2 casas um do outro', 'two foes are within 2 tiles of each other'],
  ally_75: () => ['alguém do grupo estiver abaixo de 75% da vida', 'someone in the party is below 75% HP'],
  ally_50: () => ['alguém do grupo estiver abaixo de 50% da vida', 'someone in the party is below 50% HP'],
  ally_25: () => ['alguém do grupo estiver abaixo de 25% da vida', 'someone in the party is below 25% HP'],
  ally_mana: () => ['alguém do grupo estiver com menos de 30% da mana', 'someone in the party is below 30% mana'],
  ally_fell: (n) => [`um herói tiver caído desde o último turno de ${n}`, `a hero fell since the last turn of ${n}`],
  self_always: () => ['sempre', 'always'],
  self_50: (n) => [`${n} estiver abaixo de 50% da vida`, `${n} is below 50% HP`],
  self_25: (n) => [`${n} estiver abaixo de 25% da vida`, `${n} is below 25% HP`],
  self_mana: (n) => [`${n} estiver com menos de 30% da mana`, `${n} is below 30% mana`],
  self_stamina: (n) => [`${n} estiver com menos de 30% da ST`, `${n} is below 30% ST`],
  self_adjacent: (n) => [`${n} tiver um inimigo ao lado`, `${n} has a foe alongside`],
  self_no_buff: (n) => [`${n} não tiver bônus ativo`, `${n} has no buff running`],
  self_marked: (n) => [`uma magia inimiga for cair onde ${n} está`, `an enemy spell will land where ${n} stands`],
};
export function condHelp(c: Condition, name: string): string {
  const [pt, en] = WHEN[c](name);
  return t(`${conditionName(c)}: vale quando ${pt}.`, `${conditionName(c)}: holds when ${en}.`);
}

// an ability's facts without how a charge is aimed, which a hero on Auto handles alone: the long text does not fit
export function actFacts(id: string): string {
  const [hit, more, cost] = abilityPages(id);
  const { charge } = ABILITIES[id];
  if (charge) cost.splice(-1, 1, t(`carrega ${charge} tiques`, `charges ${charge} ticks`));
  return [...hit, ...more, ...cost].join(' · ');
}

export function actHelp(act: string, bag: Record<string, number>): string {
  if (act === YIELD)
    return t(
      'Devolver o controle: o turno fica com você, para jogar na mão.',
      'Hand back: the turn stays with you, to play by hand.',
    );
  if (!CONSUMABLE_IDS.has(act)) return `${actName(act)}: ${actFacts(act)}`;
  const n = bag[act] ?? 0;
  const left = n ? t(`${n} na bolsa`, `${n} in the bag`) : t('nenhum na bolsa', 'none in the bag');
  return `${actName(act)}: ${itemDetail(act)} · ${left}`;
}

const POOL_TAG: Record<string, string> = { mana: 'MP', stamina: 'ST' };
const tagged = (amount: number, pool: string) => `${amount} ${POOL_TAG[pool] ?? pool}`;
export function costChip(act: string, bag: Record<string, number>): string {
  if (act === YIELD) return '';
  if (CONSUMABLE_IDS.has(act)) return `×${bag[act] ?? 0}`;
  const cost = ABILITIES[act].cost;
  return cost ? tagged(cost[1], cost[0]) : t('grátis', 'free');
}

const lineName = (row: number) =>
  slotOf(row) === 'main'
    ? t(`linha ${row + 1}`, `line ${row + 1}`)
    : t(`linha ${indexOf(row) + 1} da secundária`, `secondary line ${indexOf(row) + 1}`);

// why the hero would skip the line right now; null when it can be paid
export function lockLine(data: GambitData, act: string, row: number): string | null {
  const skips = t(
    `${data.name} pula para a próxima linha que vale.`,
    `${data.name} skips to the next line that holds.`,
  );
  if (CONSUMABLE_IDS.has(act)) {
    if (data.bag[act]) return null;
    return t(`Sem ${actName(act)} na bolsa: ${skips}`, `No ${actName(act)} in the bag: ${skips}`);
  }
  const cost = ABILITIES[act]?.cost;
  if (!cost) return null;
  const have = data.pools[cost[0] as 'mana' | 'stamina']?.[0] ?? 0;
  if (have >= cost[1]) return null;
  const left = tagged(have, cost[0]);
  return t(
    `Com ${left} a ${lineName(row)} não cabe: ${skips}`,
    `With ${left}, ${lineName(row)} does not fit: ${skips}`,
  );
}

const MANNER: Record<Stance, [pt: string, en: string]> = {
  advance: ['avançando', 'pushing in'],
  cautious: ['com cautela', 'with caution'],
  group: ['junto do grupo', 'staying with the party'],
  hold: ['andando só o que a ação pede', 'walking only as far as the action needs'],
};
// the line read as one sentence, in the stance's manner
export function lineWhy(data: GambitData, line: GambitLine): string {
  const when = conditionName(line.when);
  if (line.act === YIELD)
    return t(
      `Quando "${when}", ${data.name} devolve o turno para você.`,
      `On "${when}", ${data.name} hands you the turn.`,
    );
  const [pt, en] = MANNER[data.gambit.stance];
  const act = actName(line.act);
  return t(`Quando "${when}", ${data.name} usa ${act}, ${pt}.`, `On "${when}", ${data.name} uses ${act}, ${en}.`);
}

const itemsOnly = () => t('Itens só entram na lista secundária.', 'Items go only in the secondary list.');
const order = () =>
  t(
    'A lista é lida de cima para baixo: vale a primeira linha que der para fazer.',
    'The list is read from the top: the first line that can be done is taken.',
  );

function noticeLine(s: GambitScreen): string {
  const n = s.notice!;
  if (n.k === 'locked') return itemsOnly();
  if (n.k === 'gone')
    return t(
      'Essa linha mudou ou saiu da lista desde aquele turno.',
      'That line changed or left the list since that turn.',
    );
  if (n.k === 'none')
    return t(
      'Nesse turno nenhuma linha valeu: não há linha para abrir.',
      'No line held on that turn: there is no line to open.',
    );
  if (n.k === 'edge') {
    const list = listName(n.slot);
    return t(`A linha já está na ponta da lista ${list}.`, `The line is already at the end of the ${list} list.`);
  }
  const line = lineName(n.row);
  if (n.k === 'empty')
    return t(
      `A ${line} está vazia: escolha a condição ou a ação para criar.`,
      `Nothing on ${line}: pick its condition or action to make it.`,
    );
  return t(`A linha nova entrou como ${line}: a lista não deixa buracos.`, `The new line became ${line}: no holes.`);
}

const TAB_NAMES: Record<GambitList['kind'], [pt: string, en: string][]> = {
  cond: [
    ['Condições sobre inimigos.', 'Conditions on foes.'],
    ['Condições sobre o grupo.', 'Conditions on the party.'],
    ['Condições sobre quem age.', 'Conditions on the one acting.'],
  ],
  act: [
    ['Habilidades da classe.', 'The class abilities.'],
    ['Itens da bolsa.', 'Items from the bag.'],
    ['Devolver o turno para você.', 'Handing the turn back to you.'],
  ],
};

function listLine(s: GambitScreen, list: GambitList, data: GambitData): string {
  const tab = /^tab([0-2])$/.exec(s.at);
  if (tab) {
    const n = Number(tab[1]);
    return locked(list, n) ? itemsOnly() : t(...TAB_NAMES[list.kind][n]);
  }
  const value = entries(list, data.kit)[Number(/^it(\d+)$/.exec(s.at)?.[1] ?? -1)];
  if (!value) return t('Fechar a lista sem mudar a linha.', 'Close the list and leave the line as it is.');
  if (list.kind === 'cond') return condHelp(value as Condition, data.name);
  return lockLine(data, value, list.row) ?? actHelp(value, data.bag);
}

function askLine(s: GambitScreen): string {
  if (s.ask === 'restore')
    return t(
      'Voltar às listas prontas da classe? As suas linhas e a postura saem.',
      'Back to the class preset? Your lines and stance go.',
    );
  const line = lineName(s.lift!.row);
  return t(
    `Apagar a ${line}? A condição e a ação saem; as linhas de baixo sobem.`,
    `Erase ${line}? Its condition and action go; the lines below move up.`,
  );
}

const LIFT_WORDS: Record<string, [pt: string, en: string]> = {
  up: ['Subir a linha um lugar.', 'Move the line one place up.'],
  down: ['Descer a linha um lugar.', 'Move the line one place down.'],
  drop: ['Soltar a linha aqui.', 'Drop the line here.'],
  undo: ['Voltar a linha para onde estava.', 'Put the line back where it was.'],
  del: ['Apagar a linha, com confirmação.', 'Erase the line, after a question.'],
};
function liftLine(s: GambitScreen): string {
  if (Object.hasOwn(LIFT_WORDS, s.at)) return t(...LIFT_WORDS[s.at]);
  const line = lineName(s.lift!.row);
  return t(
    `Movendo a ${line}: leve para cima ou para baixo e solte.`,
    `Moving ${line}: take it up or down, then drop.`,
  );
}

function gridLine(s: GambitScreen, data: GambitData): string {
  const cell = cellOf(s.at);
  if (!cell) {
    const stance = STANCES.find((x) => s.at === `st-${x}`);
    if (stance) return stanceHelp(stance);
    if (s.at === 'auto')
      return data.auto
        ? t(
            `${data.name} joga sozinho pelas listas. Desligue para decidir cada turno.`,
            `${data.name} plays by the lists. Switch off to decide each turn.`,
          )
        : t(
            `${data.name} espera por você. Ligue para jogar pelas listas.`,
            `${data.name} waits for you. Switch on to play by the lists.`,
          );
    if (s.at === 'restore')
      return t('Voltar às listas prontas da classe, com confirmação.', 'Back to the class preset, after a question.');
    if (s.at === 'all')
      return t(
        'Liga o automático de todos; com todos ligados, desliga todos. O herói da vez muda só no próximo turno dele.',
        'Turns Auto on for everyone; with all on, turns all off. The hero playing now changes from its next turn.',
      );
    if (s.at === 'hist')
      return t(
        'Os turnos automáticos desta batalha; abrir um leva à linha que o jogou.',
        'This battle’s auto turns; opening one goes to the line that played it.',
      );
    if (/^hero\d+$/.test(s.at)) return t('Ver as listas deste herói.', 'See this hero’s lists.');
    return order();
  }
  const line = lineAt(data.gambit, cell.row);
  if (cell.cell === 'num' || (cell.cell === 'on' && !line)) return order();
  if (cell.cell === 'on')
    return line.on
      ? t('Linha ligada: desligada, a lista pula por ela.', 'Line on: switched off, the list steps over it.')
      : t('Linha desligada: a lista pula por ela.', 'Line off: the list steps over it.');
  if (cell.cell === 'cond')
    return line ? condHelp(line.when, data.name) : t('Escolha quando a linha vale.', 'Pick when the line holds.');
  if (!line) return t('Escolha o que a linha faz.', 'Pick what the line does.');
  return lockLine(data, line.act, cell.row) ?? actHelp(line.act, data.bag);
}

const rowName = (slot: 'main' | 'bonus', line: number) => lineName(slot === 'main' ? line : MAIN_LINES + line);
// one turn of the history: who, what by which line, and what came of it
export function entryLine(e: AutoEntry): string {
  const did = e.lines.length
    ? e.lines.map((l) => `${actName(l.act)} · ${rowName(l.slot, l.line)}`).join('; ')
    : t('nada a fazer', 'nothing to do');
  const came = e.said ? ` — ${e.said}` : '';
  return t(
    `Turno ${e.turn + 1}: ${unitName(e.def)}, ${did}${came}`,
    `Turn ${e.turn + 1}: ${unitName(e.def)}, ${did}${came}`,
  );
}
function histLine(s: GambitScreen, history: readonly AutoEntry[]): string {
  const e = history[Number(/^h(\d+)$/.exec(s.at)?.[1] ?? -1)];
  if (e) return entryLine(e);
  return history.length
    ? t('Fechar o histórico.', 'Close the history.')
    : t(
        'Nenhum turno automático nesta batalha ainda. O histórico guarda só a batalha atual.',
        'No auto turn in this battle yet. The history keeps the current battle only.',
      );
}

export function helpLine(s: GambitScreen, data: GambitData, history: readonly AutoEntry[] = []): string {
  if (s.notice) return noticeLine(s);
  if (s.mode === 'hist') return histLine(s, history);
  if (s.mode === 'confirm') return askLine(s);
  if (s.mode === 'list') return listLine(s, s.list!, data);
  return s.mode === 'lift' ? liftLine(s) : gridLine(s, data);
}
