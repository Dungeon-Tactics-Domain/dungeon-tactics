// The turns nobody plays by hand: the enemy's and an Auto hero's, one unit at a time with a pause so it can be read; ends
// on the player's turn or with the battle. Out of main.ts so that file stays under the 400 lines.
import { playAiTurn } from '../../shared/battle/ai.ts';
import type { Battle } from '../../shared/battle/battle.ts';
import type { BattleEvent } from '../../shared/battle/types.ts';
import type { AutoTurns } from '../auto-turn.ts';
import { eventLog } from '../battle-text.ts';
import { startScreen } from '../command.ts';
import type { HeroTurn } from '../hero-turn.ts';
import type { HudView } from '../hud.ts';
import { freshUi, type Ui } from '../interaction.ts';
import type { BattleScene } from '../scene.ts';
import { TIMING } from '../timing.ts';

export interface LoopHost {
  readonly battle: Battle;
  readonly scene: BattleScene;
  readonly turn: HeroTurn;
  readonly auto: AutoTurns;
  readonly heroTurn: boolean;
  held: Promise<void>; // the Auto window is open: the next turn waits for it to close
  busy: boolean;
  acting: HudView['acting'];
  log: string;
  handBack: string; // the line of the last hand-back
  frameTurn(): void;
  update(ui: Ui): void;
  animate(events: BattleEvent[], enemy: boolean): Promise<void>;
  save(): void;
  finish(): void;
}

// an Auto hero's turn: the help line says what its gambit decided and by which line, then what came of it
async function autoTurn(g: LoopHost) {
  const { events, said, handed } = g.auto.play(g.battle);
  g.log = said;
  if (events.length) {
    await g.animate(events, true);
    const came = eventLog(events, g.battle.state);
    g.log = came ? `${said} — ${came}` : said;
  }
  if (handed) g.handBack = g.log;
  return events.length > 0;
}

export async function runTurns(g: LoopHost) {
  // a turn handed back and ended without a word of its own (Wait) would show the next hero a stale line
  if (g.log === g.handBack) g.log = '';
  while (!g.battle.over && !g.heroTurn) {
    const { id, def } = g.battle.actor;
    g.busy = true;
    g.acting = { id, def };
    g.frameTurn();
    g.scene.pop(id);
    g.update(g.turn.ui);
    await g.scene.wait(TIMING.enemyStart);
    await g.held;
    if (g.heroTurn) break; // Auto was switched off before the turn was played
    let played = true;
    if (g.auto.plays(g.battle)) played = await autoTurn(g);
    else await g.animate(playAiTurn(g.battle), true);
    // the state has already passed the turn (maybe to a hero): stays locked during the pause, otherwise the tap or key of
    // this window counted and was erased right after by freshUi (found by the keyboard-only test, Oct 25)
    if (played) {
      g.busy = true;
      g.update(g.turn.ui); // shows the summary still with the name of who acted
      await g.scene.wait(TIMING.enemyAfter);
    }
    g.save();
  }
  g.acting = null;
  g.busy = false;
  // ended (maybe on the actor's death, with no actor left to read): straight to the end, before the turn menu
  if (g.battle.over) return g.finish();
  g.turn.screen = startScreen(g.battle);
  if (g.heroTurn) {
    g.auto.mark(g.battle);
    g.turn.cursorToActor();
    g.frameTurn();
    g.scene.pop(g.battle.actor.id);
  }
  g.update(freshUi(g.battle));
}
