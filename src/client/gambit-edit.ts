// What the gambit editor changes and what it calls each piece: the line operations (each returns a new gambit) and the
// names of conditions, stances and actions. Pure and tested; the windows are game/gambit-ui.ts.
import {
  BONUS_LINES,
  type Condition,
  type Gambit,
  type GambitLine,
  MAIN_LINES,
  type Stance,
  YIELD,
} from '../content/gambits.ts';
import type { ActionKind } from '../shared/battle/action-slots.ts';
import { CONSUMABLE_IDS } from '../shared/battle/bag.ts';
import { fitsSlot } from '../shared/battle/gambit-parse.ts';
import { itemName } from './battle-text.ts';
import { abilityName, t } from './i18n.ts';

export const maxLines = (slot: ActionKind) => (slot === 'main' ? MAIN_LINES : BONUS_LINES);

// what a line of the list may do: the class's abilities, handing the turn back, then the bag's items
export const actionsFor = (slot: ActionKind, kit: readonly string[]) =>
  [...kit, YIELD, ...CONSUMABLE_IDS].filter((a) => fitsSlot(a, slot, kit));

const withLines = (g: Gambit, slot: ActionKind, lines: GambitLine[]): Gambit => ({ ...g, [slot]: lines });
export const setLine = (g: Gambit, slot: ActionKind, i: number, patch: Partial<GambitLine>) =>
  withLines(
    g,
    slot,
    g[slot].map((l, n) => (n === i ? { ...l, ...patch } : l)),
  );
export const toggleLine = (g: Gambit, slot: ActionKind, i: number) => setLine(g, slot, i, { on: !g[slot][i]?.on });
export const removeLine = (g: Gambit, slot: ActionKind, i: number) =>
  withLines(
    g,
    slot,
    g[slot].filter((_, n) => n !== i),
  );

export function moveLine(g: Gambit, slot: ActionKind, i: number, by: -1 | 1): Gambit {
  const lines = [...g[slot]];
  const to = i + by;
  if (!lines[i] || !lines[to]) return g;
  [lines[i], lines[to]] = [lines[to], lines[i]];
  return withLines(g, slot, lines);
}

// a new line takes what was picked and fills the rest: the class's first fitting action, never an item (the bag is spent
// only by the player's choice). A hand-back, all a list with no ability of the class has (the lancer's secondary), waits
// for an ally about to fall instead of firing every turn
export function fillLine(g: Gambit, slot: ActionKind, patch: Partial<GambitLine>, kit: readonly string[]): Gambit {
  if (g[slot].length >= maxLines(slot)) return g;
  const act = patch.act ?? actionsFor(slot, kit)[0];
  const line: GambitLine = { on: true, when: act === YIELD ? 'ally_25' : 'foe_nearest', ...patch, act };
  return withLines(g, slot, [...g[slot], line]);
}
export const addLine = (g: Gambit, slot: ActionKind, kit: readonly string[]) => fillLine(g, slot, {}, kit);

const CONDITION_NAMES: Record<Condition, [pt: string, en: string]> = {
  foe_nearest: ['Inimigo mais perto', 'Nearest foe'],
  foe_weakest: ['Inimigo com menos vida', 'Foe with the least HP'],
  foe_strongest: ['Inimigo com mais vida', 'Foe with the most HP'],
  foe_hurt: ['Inimigo abaixo de 50%', 'Foe below 50%'],
  foe_adjacent: ['Inimigo ao lado', 'Foe next to me'],
  foe_charging: ['Inimigo preparando magia', 'Foe casting'],
  foe_cluster: ['Inimigos juntos', 'Foes bunched up'],
  ally_75: ['Aliado abaixo de 75%', 'Ally below 75%'],
  ally_50: ['Aliado abaixo de 50%', 'Ally below 50%'],
  ally_25: ['Aliado abaixo de 25%', 'Ally below 25%'],
  ally_mana: ['Aliado com pouca mana', 'Ally low on mana'],
  ally_fell: ['Um aliado caiu', 'An ally fell'],
  self_always: ['Eu: sempre', 'Me: always'],
  self_50: ['Eu abaixo de 50%', 'Me below 50%'],
  self_25: ['Eu abaixo de 25%', 'Me below 25%'],
  self_mana: ['Eu com pouca mana', 'Me low on mana'],
  self_stamina: ['Eu com pouca ST', 'Me low on ST'],
  self_adjacent: ['Eu com inimigo ao lado', 'Me with a foe next to me'],
  self_no_buff: ['Eu sem bônus ativo', 'Me with no buff'],
  self_marked: ['Eu na mira de uma magia', 'Me under an enemy spell'],
};
const STANCE_NAMES: Record<Stance, [pt: string, en: string, helpPt: string, helpEn: string]> = {
  advance: ['Avançar', 'Advance', 'Anda como o inimigo: vai para cima.', 'Walks like the enemy: goes in.'],
  cautious: [
    'Cauteloso',
    'Cautious',
    'Pesa o perigo e recua depois de agir.',
    'Weighs danger, falls back after acting.',
  ],
  group: ['Junto do grupo', 'With the party', 'Anda sem se afastar dos aliados.', 'Walks without leaving the allies.'],
  hold: ['Guardar posição', 'Hold ground', 'Só anda o que a ação pede.', 'Walks only as far as the action needs.'],
};

export const conditionName = (c: Condition) => t(...CONDITION_NAMES[c]);
export const stanceName = (s: Stance) => t(STANCE_NAMES[s][0], STANCE_NAMES[s][1]);
export const stanceHelp = (s: Stance) => t(STANCE_NAMES[s][2], STANCE_NAMES[s][3]);
export const listName = (slot: ActionKind) => (slot === 'main' ? t('Principal', 'Main') : t('Secundária', 'Secondary'));
export const actName = (act: string) => {
  if (act === YIELD) return t('Devolver o controle', 'Hand back');
  return CONSUMABLE_IDS.has(act) ? itemName(act) : abilityName(act);
};
