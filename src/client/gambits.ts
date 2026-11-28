// Each party member's gambit as the browser keeps it (dt:gambit, a progress key of the save slot): the Auto switch and the
// lists they changed, one per class they have been. Pure and tested; the windows are game/gambit-ui.ts.
import { type Gambit, PRESETS } from '../content/gambits.ts';
import { JOBS, type Job } from '../content/party.ts';
import { parseGambit } from '../shared/battle/gambit-parse.ts';
import { UNIT_DEFS } from '../shared/battle/units.ts';

export const GAMBIT_KEY = 'dt:gambit';

export interface HeroGambit {
  auto: boolean;
  sets: Partial<Record<Job, Gambit>>; // a class without one uses its preset
}
export type Gambits = Record<string, HeroGambit>; // by member id (group.ts)

// a story member's id is its starting class, a recruit's r1, r2…
const isMember = (id: string) => (JOBS as readonly string[]).includes(id) || /^r\d{1,4}$/.test(id);
const obj = (v: unknown) => (v && typeof v === 'object' && !Array.isArray(v) ? (v as Record<string, unknown>) : null);

// Trust boundary: rebuilt field by field; a list the parse refuses falls back to the preset
export function parseGambits(raw: unknown): Gambits {
  const out: Gambits = {};
  for (const [id, v] of Object.entries(obj(raw) ?? {})) {
    const hero = isMember(id) ? obj(v) : null;
    if (!hero) continue;
    const sets: HeroGambit['sets'] = {};
    for (const job of JOBS) {
      const g = parseGambit(obj(hero.sets)?.[job], UNIT_DEFS[job].abilities);
      if (g) sets[job] = g;
    }
    out[id] = { auto: hero.auto === true, sets };
  }
  return out;
}

const entry = (s: Gambits, id: string): HeroGambit => s[id] ?? { auto: false, sets: {} };
export const isAuto = (s: Gambits, id: string) => entry(s, id).auto;
export const gambitOf = (s: Gambits, id: string, job: Job): Gambit => entry(s, id).sets[job] ?? PRESETS[job];
export const setAuto = (s: Gambits, id: string, auto: boolean): Gambits => ({ ...s, [id]: { ...entry(s, id), auto } });
export const setGambit = (s: Gambits, id: string, job: Job, g: Gambit): Gambits => ({
  ...s,
  [id]: { ...entry(s, id), sets: { ...entry(s, id).sets, [job]: g } },
});
export function restoreGambit(s: Gambits, id: string, job: Job): Gambits {
  const { [job]: _, ...sets } = entry(s, id).sets;
  return { ...s, [id]: { ...entry(s, id), sets } };
}
// a dismissed recruit's id is taken by the next one (group.ts recruit)
export function forgetGambit(s: Gambits, id: string): Gambits {
  const { [id]: _, ...rest } = s;
  return rest;
}
