// What may go in each gambit list, and the trust boundary for a saved gambit (content/gambits.ts).
import {
  BONUS_LINES,
  CONDITIONS,
  type Condition,
  type Gambit,
  type GambitLine,
  MAIN_LINES,
  STANCES,
  type Stance,
  YIELD,
} from '../../content/gambits.ts';
import { ABILITIES } from './abilities.ts';
import { type ActionKind, abilityKind } from './action-slots.ts';
import { CONSUMABLE_IDS } from './bag.ts';

// Whether `act` may go in the list of `slot` for a unit with the abilities `kit`: items only in the secondary one, a dual
// ability in both
export function fitsSlot(act: string, slot: ActionKind, kit: readonly string[]): boolean {
  if (act === YIELD) return true;
  if (CONSUMABLE_IDS.has(act)) return slot === 'bonus';
  if (!kit.includes(act)) return false;
  const a = ABILITIES[act];
  return slot === 'main' ? abilityKind(a) === 'main' : abilityKind(a) === 'bonus' || a.bonusShare !== undefined;
}

const isObj = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object' && !Array.isArray(v);

// null on a broken shape; a line whose action no longer fits its list or class is dropped, the rest stays
function parseList(raw: unknown, slot: ActionKind, max: number, kit: readonly string[]): GambitLine[] | null {
  if (!Array.isArray(raw) || raw.length > max) return null;
  const out: GambitLine[] = [];
  for (const l of raw) {
    if (!isObj(l) || typeof l.on !== 'boolean' || typeof l.act !== 'string') return null;
    if (!CONDITIONS.includes(l.when as Condition)) return null;
    if (fitsSlot(l.act, slot, kit)) out.push({ on: l.on, when: l.when as Condition, act: l.act });
  }
  return out;
}

export function parseGambit(raw: unknown, kit: readonly string[]): Gambit | null {
  if (!isObj(raw) || !STANCES.includes(raw.stance as Stance)) return null;
  const main = parseList(raw.main, 'main', MAIN_LINES, kit);
  const bonus = parseList(raw.bonus, 'bonus', BONUS_LINES, kit);
  return main && bonus ? { stance: raw.stance as Stance, main, bonus } : null;
}
