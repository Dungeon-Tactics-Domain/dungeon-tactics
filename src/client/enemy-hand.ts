// Debug › Enemies in my hand (Fernando, Nov 29): the enemy side's turns open the hero turn menu and are played by hand
// instead of by the AI, to test a monster's abilities. Saved in dt:enemy-hand, off by default. Only the battle's turn
// owner reads it (Game.heroTurn, the HUD): the gambit party, Auto heroes and the rules stay as they are.
import type { Control } from '../shared/battle/scenarios.ts';
import type { Team } from '../shared/battle/types.ts';
import { store } from './store.ts';

export const ENEMY_HAND_KEY = 'dt:enemy-hand';
export const parseEnemyHand = (v: unknown): boolean => v === true;

let on = parseEnemyHand(store.json(ENEMY_HAND_KEY));
export const enemyHand = (): boolean => on;
export function setEnemyHand(v: boolean) {
  on = v;
  store.set(ENEMY_HAND_KEY, JSON.stringify(v));
}

// who plays a side: the battle's own control (scenarios.ts controlOf), the enemy's handed to the player when `hand` is on
export const handControl = (control: Control, team: Team, hand: boolean): Control =>
  hand && team === 'enemy' ? 'player' : control;
