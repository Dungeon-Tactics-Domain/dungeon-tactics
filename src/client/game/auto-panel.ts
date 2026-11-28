// The battle's Auto window (Nov 28 grill): the heroes with their switch, from the next turn, and their lists. The battle
// waits while it or the editor is open (turn-loop.ts).
import { controlOf, SCENARIOS } from '../../shared/battle/scenarios.ts';
import { jobOf } from '../auto-turn.ts';
import { unitName } from '../i18n.ts';
import { type GambitSwitch, heroesWindow } from './gambit-ui.ts';
import type { LoopHost } from './turn-loop.ts';

export function autoPanel(g: LoopHost): Promise<void> {
  // the player has this turn on screen: switching its hero on waits for the next one
  const playing = () => g.heroTurn && g.acting === null;
  const heroes = () =>
    g.battle.state.units.flatMap((u): GambitSwitch[] => {
      const job = jobOf(u.def);
      if (!job || controlOf(SCENARIOS[g.battle.state.scenario], u.team) !== 'player') return [];
      const on = g.auto.isOn(u.id);
      return [
        {
          member: g.auto.member(u.id),
          def: u.def,
          name: unitName(u.def),
          job,
          on,
          toggle: () => g.auto.set(g.battle, u.id, !on, playing()),
        },
      ];
    });
  return new Promise((done) => heroesWindow(heroes, done));
}
