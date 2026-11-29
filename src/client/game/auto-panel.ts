// The battle's Auto window (Nov 28 grill): the 3D gambit screen with the heroes in the fight, their switch (from the next
// turn), their lists and this battle's auto turns. The battle waits while it is open (turn-loop.ts). A touch device and a
// page too small for the screen keep the sheet window of the heroes (gambit-ui.ts heroesWindow).
import { poolOf } from '../../shared/battle/pools.ts';
import { UNIT_DEFS } from '../../shared/battle/units.ts';
import { jobOf } from '../auto-turn.ts';
import type { GambitHero } from '../gambit-help.ts';
import { fightHeroes } from '../gambit-party.ts';
import { t, unitName } from '../i18n.ts';
import { looks3d } from '../looks3d.ts';
import { type GambitSwitch, heroesWindow } from './gambit-ui.ts';
import type { LoopHost } from './turn-loop.ts';

export function autoPanel(g: LoopHost): Promise<void> {
  // the player has this turn on screen: switching its hero on waits for the next one
  const playing = () => g.heroTurn && g.acting === null;
  const state = () => g.battle.state;
  const live = (id: string) => state().units.find((u) => u.id === id);
  const heroes = fightHeroes(state()).map((u): GambitHero => {
    const id = u.id,
      job = jobOf(u.def)!;
    return {
      key: id,
      data: () => {
        const now = live(id) ?? u;
        const def = UNIT_DEFS[now.def];
        const pool = (k: string): [number, number] | undefined =>
          def.vars?.[k] === undefined ? undefined : [poolOf(now, k), def.vars[k]];
        return {
          name: unitName(now.def),
          def: now.def,
          className: unitName(job),
          kit: def.abilities,
          gambit: g.auto.gambit(now)!,
          auto: g.auto.isOn(id),
          pools: { hp: [now.hp, def.hp], mana: pool('mana'), stamina: pool('stamina') },
          bag: state().bag ?? {},
          bagName: t('Bolsa do grupo', 'Party bag'),
        };
      },
      // a quick battle's hero keeps its changed lists for this battle (auto-turn.ts)
      save: (next) => g.auto.edit(live(id) ?? u, next),
      restore: () => g.auto.edit(live(id) ?? u, null),
      toggleAuto: () => g.auto.set(g.battle, id, !g.auto.isOn(id), playing()),
    };
  });
  const actor = state().turn.actor;
  return new Promise((done) => {
    const open = {
      heroes,
      first: Math.max(
        0,
        heroes.findIndex((h) => h.key === actor),
      ),
      history: () => g.auto.history,
      onBack: done,
    };
    if (!looks3d.gambit?.(open)) heroesWindow(switches, done);
  });

  function switches() {
    return fightHeroes(state()).map((u): GambitSwitch => {
      const on = g.auto.isOn(u.id);
      return {
        member: g.auto.member(u.id),
        def: u.def,
        name: unitName(u.def),
        job: jobOf(u.def)!,
        on,
        toggle: () => g.auto.set(g.battle, u.id, !on, playing()),
      };
    });
  }
}
