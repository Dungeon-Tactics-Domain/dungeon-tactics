# Gambit: the heroes on Auto

Nov 28 grill with Fernando: a Final Fantasy XII style automation, for whoever likes managing more than deciding turn by
turn. Nothing is copied from the original: the conditions, presets and rules are our own.

## What the player sets

- **Auto, per hero.** A switch, off at the start. It applies from the hero's next turn and is remembered between rooms.
- **Two lists**, Main (8 lines, fills the main action slot) and Secondary (4 lines, fills the bonus slot). A line is
  *condition → action*, switched on or off, and moves up or down. Every condition and every action of the class is free
  from the start; items go only in the Secondary list.
- **Stance**, how the hero walks: Advance (as the enemy AI), Cautious (weighs the tiles the foes reach three times as
  much, falls back after acting), With the party (stays near the allies), Hold ground (walks only as far as the action
  needs, and never afterwards).
- **Hand back** is an action like any other: when its line is true, Auto stops and the turn is the player's. Every class
  preset starts with "Ally below 25% → Hand back", switched on. No preset spends an item.
- **Each class keeps its own lists**: changing class brings that class's lists back. "Restore the class preset" (2nd
  tap) drops the changes.

## Where

The same windows in three places: the town's Party screen (Gambit button on the Status page), the expedition map
(Gambit command) and the battle's Auto button in the corner (also a row in Options). The battle and the map list the
heroes with their switch and an Edit button; the town opens one member's editor. The battle waits while one of these
windows is open. Outside an expedition (quick battle, developer battle) a hero uses its class preset, the switch lasts
that battle only, and there is nothing to edit.

In town on a PC the member's editor is a 3D screen (`town3d/gambit3d.ts`): the twelve lines on one sheet, the hero with
life, mana and stamina on the left (full in town; the bag shown is the one a descent starts with), and on the right the
line under the cursor explained, the list of conditions or actions, the moves of a picked line or the question before
erasing and restoring. A line switches from its switch or with Space; pressing its number picks it up to move or erase
(Del). A touch tablet and a page below the design scale keep the sheet editor, as the battle and the map do for now.

## How a turn is played

`src/shared/battle/gambit-turn.ts`, deterministic, with the battle's own dice.

1. The Main list, then the Secondary one. Each list takes its **first line that is on, true and can be done now**.
2. The condition says who is a candidate, best first; the action goes to the first one it can reach and would do
   something to (no healing a whole unit, no effect it already has). An area that would hit more allies than foes is
   not used, and an "enemies bunched up" line needs two foes caught by an area.
3. A condition about the other side only gates the line: "Me: always → an attack" takes the nearest foe, "Me ... → an
   ally action" takes the hero itself.
4. The stance picks the tile to act from.
5. If nothing was done and a line was true but out of reach, the hero walks toward that target. After acting, every
   stance but Hold may fall back with the movement left.
6. The turn ends, unless a Hand back line was true.

A handed-back turn stays the player's to the end, with what Auto already did standing (Undo works as after a move by
hand). Reloading during it evaluates the gambit again. A Hand back line fires on every turn of that hero while it stays
true.

## Files

- Data: `src/content/gambits.ts` (conditions, stances, list sizes, presets).
- Rules: `src/shared/battle/gambit-conditions.ts`, `gambit-parse.ts` (what fits each list; the saved gambit's trust
  boundary), `gambit-turn.ts`.
- Browser: `src/client/gambits.ts` and `gambit-store.ts` (`dt:gambit`, part of the save slot), `auto-turn.ts` (who is on
  Auto, the line that says what a turn did), `gambit-edit.ts` (line operations and names), `game/turn-loop.ts`,
  `game/auto-panel.ts`, `game/gambit-ui.ts`.
- 3D screen: `gambit-state.ts`, `gambit-help.ts`, `gambit-glyphs.ts` and `town3d/gambit*.ts`.
- The enemy AI is unchanged.

## Left out for now

An expedition that plays itself, conditions bought in the shop, lines that only move.

## Balance

Nov 28 simulations, the class presets (hand-backs played by the AI) against the AI playing the heroes. The warrior and
the rogue went from Advance to With the party, the best of the changes tried on 80 expeditions. Over those and 160
unseen ones (240 in all): expeditions completed 111 (before: 109; AI: 129), rooms won 1097 (before: 1112; AI: 1144),
heroes fallen 1057 (before: 1229; AI: 1087). Fewer heroes fall, expeditions are completed about as often. On the unseen
seeds alone the change completed fewer (68 against 78).

The lancer was measured in the warrior's place, 240 expeditions (completed on seeds 1–80 / 101–260 / total, then heroes
fallen per room): AI 48 / 78 / 126, 0.881; its preset (Advance) 31 / 77 / 108, 0.937; With the party 37 / 74 / 111,
0.921; Cautious 34 / 70 / 104, 0.925. No stance wins both ranges, so nothing changed. Balance is decided by playing.
