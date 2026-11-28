// Gambits (Nov 28, Fernando: a Final Fantasy XII style automation for the heroes, for whoever likes managing more than
// deciding turn by turn): a priority list of "condition → action", one list per action slot, and a stance that says how
// the hero walks. Data only: the engine reads it in src/shared/battle/gambit-turn.ts.
import type { Job } from './party.ts';

export const STANCES = ['advance', 'cautious', 'group', 'hold'] as const;
export type Stance = (typeof STANCES)[number];

export const CONDITIONS = [
  'foe_nearest',
  'foe_weakest',
  'foe_strongest',
  'foe_hurt',
  'foe_adjacent',
  'foe_charging',
  'foe_cluster',
  'ally_75',
  'ally_50',
  'ally_25',
  'ally_mana',
  'ally_fell',
  'self_always',
  'self_50',
  'self_25',
  'self_mana',
  'self_stamina',
  'self_adjacent',
  'self_no_buff',
  'self_marked',
] as const;
export type Condition = (typeof CONDITIONS)[number];

export const YIELD = 'yield'; // the action that hands the turn back to the player

export interface GambitLine {
  on: boolean;
  when: Condition;
  act: string; // YIELD, an ability id or (secondary list only) an item id
}
export interface Gambit {
  stance: Stance;
  main: GambitLine[];
  bonus: GambitLine[];
}
export const MAIN_LINES = 8;
export const BONUS_LINES = 4;

const line = (when: Condition, act: string): GambitLine => ({ on: true, when, act });
// every preset opens with it, switched on (Nov 28 grill): an ally about to fall is the player's call
const PAUSE = line('ally_25', YIELD);

// no preset spends an item: the bag is the player's until they say otherwise
export const PRESETS: Record<Job, Gambit> = {
  warrior: {
    stance: 'group', // charging alone, the two melee presets lost more heroes than the AI (Nov 28 simulation)
    main: [
      PAUSE,
      line('foe_cluster', 'spin'),
      line('foe_charging', 'shield_bash'),
      line('foe_weakest', 'heavy_strike'),
      line('foe_nearest', 'strike'),
    ],
    bonus: [],
  },
  archer: {
    stance: 'cautious',
    main: [PAUSE, line('foe_weakest', 'aimed_shot'), line('foe_nearest', 'shot'), line('foe_adjacent', 'dagger')],
    bonus: [line('self_no_buff', 'focus')],
  },
  mage: {
    stance: 'cautious',
    main: [PAUSE, line('foe_cluster', 'blast'), line('foe_weakest', 'firebolt'), line('foe_adjacent', 'dagger')],
    bonus: [line('ally_50', 'heal')],
  },
  rogue: {
    stance: 'group',
    main: [PAUSE, line('foe_weakest', 'deathblow'), line('foe_nearest', 'stab')],
    bonus: [line('foe_nearest', 'throwing_knife')],
  },
  lancer: {
    stance: 'advance',
    main: [PAUSE, line('foe_weakest', 'lance_jump'), line('foe_nearest', 'lance')],
    bonus: [],
  },
};
