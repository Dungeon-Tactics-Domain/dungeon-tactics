# Game design docs

Index of the design documents and of what each lab touches. Decision of Nov 14 (Fernando, cleanup grill): content and rules are kept apart so the labs change data, not the engine.

## Documents

| Document | What it holds |
|---|---|
| [pillars.md](pillars.md) | the design pillars and the criterion for every design decision (Oct 25) |
| [narrative.md](narrative.md) | the town and the prisoner's sentence: tone, milestones, residents, story channels, first lines (Nov 15 draft, names pending approval) |
| [design-system.md](design-system.md) | interface tokens, pieces, states, input and contrast; source of truth for the UI |
| [client-battle-screen.md](client-battle-screen.md) | battle HUD, windows, end of battle and input: what each screen does, the request behind it and its date |
| [client-town-expedition.md](client-town-expedition.md) | town, expedition, walkable town, party, standalone crawl rooms and save slots in the browser |
| [client-scene.md](client-scene.md) | half tiles on screen, water, ambience, game feel, terrain, tile marks, dialogue box and music |
| [game-feel-notes.md](game-feel-notes.md) | four ideas from threejs-game-skills (MIT): capped trauma shake, motion defects to check in a clip, two GLB import traps, the five beats of a skill effect |
| [shared-battle-rules.md](shared-battle-rules.md) | battle rules in `src/shared/battle`: FFT turns, water, spikes, charge, attributes, friendly fire, counters, jump, AI, with the request and date |
| [gambit.md](gambit.md) | the heroes on Auto: lists, stances, hand-back, how a turn is played and where it is edited (Nov 28) |
| [shared-maps-units.md](shared-maps-units.md) | tile looks, ramps, the old campaign's maps and units, the large unit, half tiles and the removed FFT study |
| [shared-crawl.md](shared-crawl.md) | crawl rooms (generator and checks), `CRAWL_VERSION` history and the expedition rules in `src/shared/crawl` |
| [towns-party-equipment.md](towns-party-equipment.md) | towns, party management, equipment, recruiting and new classes (Nov 13; historical: written for the Beacon Ashes campaign, removed from the code on Nov 15) |
| [fft-reference.md](fft-reference.md) | Final Fantasy Tactics formulas with sources (the `battle/fft/` study that used them was removed Nov 16) |
| [tactics-ogre-fft-ui-reference.md](tactics-ogre-fft-ui-reference.md) | FFT battle screen and Tactics Ogre mechanics, with sources |

## Labs

**Rule: labs change content in `src/content` first; the engine changes only when a new mechanic needs it.** A lab that only tunes numbers, lines or maps should not touch `src/shared`. How to add each kind of content, and the tests that guard it, is in [`src/content/CLAUDE.md`](../../src/content/CLAUDE.md).

| Lab | Content it changes (`src/content`) | Modules it may touch when content is not enough |
|---|---|---|
| Design system and UX | none (it changes the interface, not the game data) | `src/client/style.css` (`:root` tokens), `dialog.ts`, `icons.ts`, `hud.ts`, `town-ui.ts`, `talk.ts`, `dev-menu.ts`; [design-system.md](design-system.md); screenshots of any screen from code: [sandbox.md](../sandbox.md) |
| Narrative and game loop | `party.ts`, `crawl/rooms.ts` (groups, themes, town, expedition numbers), `items.ts` (prices) | `src/client/group.ts` (recruit cost, party size), `game/crawl.ts` (town and expedition flow), `src/shared/crawl/` (room generator and expedition rules), `music.ts` (tracks) |
| Mechanics and game feel | `units.ts`, `abilities.ts`, `items.ts` (stats), `maps/` | `src/shared/battle/` (a new mechanic: `combat.ts`, `pathing.ts`, `turn-queue.ts`, `ai.ts`), `src/client/timing.ts`, `fx.ts` (ability gestures), `scene/board-looks.ts` (tile looks), `ambience-moods.ts` (map moods), `sound.ts`; gameplay clips of a mechanic before and after a change: [sandbox.md](../sandbox.md#gameplay-clips) |
| Music (PS1 feel) | none yet; tracks are files in `public/music/` | `src/client/music.ts` (`TRACKS`, gain per track), `scripts/music/` (generator: notes to MIDI to SoundFont to a lo-fi `.ogg`); state and eval in [music-psx.md](music-psx.md) |

Content ids also key some client lookup tables that stay in the client because they are drawing, not data of the game: `MODEL` (`markers.ts`), `LOOKS` (`fx.ts`), `LOOK` (`scene/board-looks.ts`), `LOOK_NAME` (`tile-info.ts`), `KIND` (`ambience-moods.ts`), `TRACKS` (`music.ts`). A new class, ability, tile look or map usually needs a line there too.
