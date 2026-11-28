# Client: town, expedition, crawl rooms and saves

How the dungeon loop is wired in the browser, moved out of `src/client/CLAUDE.md` (the rules of code stay there). Rules of the crawl itself live in `src/shared/crawl`; decisions with their dates are also in [docs/decisions.md](../decisions.md).

## Town and expedition

Nov 15, Fernando: the game opens in the town, no world map; the expedition is the F2 of the dungeon loop. Code in `game/crawl.ts`.

- **Ways in:** the title's New game (a new save slot, see Save slots) and Continue (only with a saved game: the list of them; a loaded game with a room in play reopens it, see below) lead to the town (Fernando, Nov 15). Every way home goes through `?home` (`goHome`), which boots the walkable town and then `homeScreen` over it.
- **Quest rows:** the gate (`questGate`) and the town menu (`townMenu`) share them (`questRows`). With an expedition in progress (`liveExpedition`: `dt:crawl` saved and its boss still up) "Continue the expedition" (floor N of 3) comes first and opens its map, and "New expedition" asks a 2nd tap, since it abandons that one. The gate window adds an information box under its commands (Nov 16, the FFT map): the dungeon in one line (floors and the boss) and, with an expedition in progress, its floor and the gold found.
- **Town menu rows:** Shop (`openShop`), Tavern (`openBar`, recruits only), Party (`openParty`, the FFT-style Party screen in `town-party.ts`) and Back to title (the bare address); Shop and Tavern are in `town-shop.ts`.
- **Into the expedition:** the quest takes the town's deployed party (class, name, equipment; max life = the battle sheet's) into `startExpedition`.
- **Expedition map** (`expeditionScreen` in `game/expedition-map.ts`; Nov 16, Fernando: the interface after FFT's world map, nothing copied): a window with the whole descent as a chart of places linked by their ways, from the gate at the top down to the boss, each floor a band with its name. The chart is pure (`chart` in `expedition-places.ts`, tested): each place's spot, its state (`cleared`, `open`, `ahead`: still reachable, `skipped`: no way leads there any more) and each way's kind (walked, open, to come, closed).
  - **Places:** a round mark for a room with its enemy count inside, a square with a drawn chest, a bigger mark with the skull for the boss; ✓ on a cleared one, ✕ and a dashed edge on a path not taken, a yellow edge and glow on the open ones; the party's flag stands on the last place cleared (the gate before the first). Every place is a button named "name: state", closed ones included, so each can be read before it opens.
  - **Picking is not entering:** focus (arrows, d-pad) or a tap picks a place: the box at the foot says its name and floor, its enemies counted ("Skeleton minion ×3"), its reward (the gold range of its drops or of the chest, `goldRange`; the gold found once cleared) and its way (the state, "leads to the chest", "clearing it leads down a floor: +50% life"). Enter, A or the tap also moves the focus on to the commands.
  - **Commands** (a command menu): Travel, named by what it does ("Enter the room", "Open the chest"), the only way in, off with the reason under its name when the picked place is not open; Information (the marks' legend and the descent's rules: the heals, what Back to town and a fall do to the gold); Back to town (2nd tap: the descent ends and its gold goes to town).
  - **Around the chart:** the gold found on the head band, the party in the top right corner (still face, name, class, life and mana bars). The chart scrolls inside its own window when the descent is taller than the screen, opened on the first open place; up to 900 px wide the commands and the party go under the box, up to 600 px in one column, and up to 700 px tall (a phone lying down) the window grows and the overlay scrolls. The arrows walk the places in reading order, then the commands (`.arrow-walk`).
  - **Chest:** its window opens over the map as it is after the chest (`chestScreen`), and closing it gives the focus back to the map.
  - **Gambit** (Nov 28, [gambit.md](gambit.md)): a command under Information opens the party with each Auto switch and
    an Edit button, between rooms.
- **Gold** (Fernando's gold grill, Nov 15 and 16): it comes only from the drops of a won room's enemies (`CRAWL_GOLD`) and the chests, rolled from the node's seed (`nodeGold`), so a Restart cannot roll it again; the gold found is read back from the path (`descentGold`). A chest opens by walking to it, with no battle (`takeChest`, a window with its gold). When the descent ends `endExpedition` adds it to the town's (`dt:chest`) and clears the save in one step: all of it with the boss down, on Back to town or a new quest over it; half, rounded down, when the party falls or leaves a room (`goldHome`). A map drawn in another tab acts on the save as it is now (`retreat`, `takeChest`): the same expedition (seed) still live, else nothing, so a stale window never pays twice, brings back an ended expedition or undoes a step taken elsewhere. The town menu shows the town's gold on its head band; a new game starts with 0.
- **A room** opens by `?room=<node>`. `selectBattle` refuses a room that is not open (cleared, off the path, typed) and goes home; otherwise it builds the room from the node's seed, depth and boss through `generateRoom`, and `castRoom` puts the party on its hero spawns as dev-roster sheets (`buildDevScenario` under the room's id, so the mood still reads the theme). `newBattle(scenario, room)` sets each hero's carried life, Restart included. Save key `dt:battle:expedition`; the room is saved from its first frame (`entry.ts` boot).
- **End of a room:** `settleRoom` writes the expedition before any window (`winRoom`, or the save cleared and its gold banked on a defeat or the last boss; a room that is no longer open, ended in another tab, is ignored) and `finishRoom` shows the result (the room's gold, the descent's and, when it ended, what went to town; the victory's yellow title on a win; "Floor N cleared!" when the room leads down): back to the map through `?home=expedition` (the only address that opens the map), or to the town.
- **Restart and leaving** (Fernando, Nov 15): Restart is a free retry with the life the party entered with. Leaving the room before it ends loses the expedition: Options → Leave the room (2nd tap) or `?home` goes home, where `leftRoom` finds the room still saved, clears both saves and says so; `?room=` of another room while one is saved goes home the same way. It takes half the gold found home, like a fall. `?room=` of a chest node goes home too: a chest has no battle.
- **Closing the tab is not leaving:** loading the game from the title's Continue finds the room still saved (`savedRoom`, by `roomId`) and reopens it at `?room=<node>`; a room in play travels with its save slot.
- **One meaning for Continue per screen:** the title's lists the saved games and the one loaded resumes (the room in play, else the town); the town's opens the expedition map. Options and the end-of-battle window name the way home with `homeLabel` (always Town).

## Walkable town

Nov 15, Fernando's grill: a 3D town in Ash Wood's painted style instead of a menu over the backdrop battle. Code in `game/town.ts`, rules in `town-map.ts`, map and people in `src/content/crawl/town.ts`.

- `?home` (`entry.ts` boot) opens `bootTown`, which draws the halved town map with `BattleScene` (the `forest` mood; the houses are `house` looks in `scene/board-looks.ts`, KayKit Medieval Hexagon models over a 3x3 lot, picked as their centre tile) and no unit markers (`hideMarkers`).
- **Walking:** the first deployed member walks it (`ME`), freely (Fernando, Nov 18: the fluid walk is the only one, with no option; the cell-by-cell walk and `townTarget` are gone): W A S D and arrows held (`keyAction`), the gamepad's d-pad and stick (`padActions`; with a window open, `padDialog` in `dialog.ts`, shared with `battleInput` in `battle-input.ts`), or a click (`TouchInput`: on the ground it walks there, on a house to its door, on someone beside them, and turns to what was clicked). `Town.freeStep` moves the walker every frame, a cell per step time at full pace (the battle's walking pace); `route` takes the nearest stop by single steps (`steps`), never through anyone, and is worked out again every frame.
- **Acting** (Nov 16, Fernando: nothing opens by walking or clicking): only the action button acts, Enter, A or a click on the action balloon, on the target `freeTarget` picks (below), worked out again as the walker or a townsperson moves.
- **Action balloon** (`.town-act`, a `.panel` button in the town's `.hud`): shows the target's kind (`TownAct`: talk, party, shop, tavern, enter, quest, soon) as its `UI_ICON` symbol with the Enter hint, over the person's head (`screenOf`) or on the building's middle (`BattleScene.screenAt`). `poll` only moves it every frame; its content changes with the target; it hides with nothing in reach or a window open.
- **Debug grid** (Nov 16, Fernando; off by default, `dt:town-grid`, `parseTownGrid`): Town grid in Options → Video and effects and at the foot of the town menu (`townGridChoice` in `game/options.ts`, passed into `townMenu`, since the town has no Options). A faint dot on every floor cell (`floorCells`) and a 2x2 `frame` mark under everyone and every doorstep (`townSquares`), drawn by `Marks.setDebugGrid` and refreshed every frame.
- **Fluid movement** (Nov 16, Fernando's grill; always on since Nov 18, the `dt:town-free` key no longer read). Rules in `town-map.ts`, pure and tested:
  - **Collision** (`slide`): the walker is a circle of `BODY` 0.8 cells pushed out of every cell that is not floor (lots, trees, crates, the well, the map's edge) and of everyone's square, deepest first, so it slides along them; a long frame moves in short hops and never jumps a wall. The unit keeps the square snapped under the circle (`cellUnder`): above √½ of radius that square never overlaps a wall or anyone, so `route`, `clear`, `near`, `castParty` and the debug grid's frame go on reading a whole cell.
  - **Input:** the held keys and the d-pad as a screen direction, diagonals included, turned with the camera (`groundDir`); the gamepad's left stick gives direction and pace past its own dead zone (`stick`, `STICK_DEAD` 0.25; `padActions` keeps its 0.5 for cursors); a click walks through the middles of `route`'s cells, worked out again every frame, and stops on the middle of the last one, turned to what was clicked.
  - **Acting** (`freeTarget`): measured from the walker's centre: the nearest within `TALK` 3 cells inside 60° to each side of the way it faces, else the door whose step the centre is over (a quarter cell of slack), else the nearest within `TALK`.
  - **Scene:** `Units.slide` stands the walker between cells and `CameraRig.focusAt` aims the same following camera there; its existing slide is the only smoothing (no easing of its own, so nothing more to switch off under `prefers-reduced-motion`). The debug grid still draws the mesh, the walker's frame on the snapped square.
- **Places** (`TOWN_PLACES`): the Guild opens Party, the Shop, the Tavern, the dungeon gate (`questGate`), and the Blacksmith and Enchanter a coming-soon window (equipment and gold are another session's work, Nov 15).
- **The party** stands by the Guild (`castParty` on `GUILD_SPOTS`, off the street to its door, refreshed when a window closes, so a recruit, a class change or a new leader shows at once); talking to one greets and opens the Party screen on them (`openParty`).
- **Townsfolk:** four (`TOWNSFOLK`) stroll near home and tell their rumours in turn through `talk()` with their painted faces (cosmetic, so `Math.random` there, outside the battle rules). They stand still while the walker is beside them, and every cell they step on must be `clear` (review of Nov 15: on nobody, off every doorstep, and leaving every door and everyone within the walker's single steps), checked when the stroll is chosen (`strollPath`) and again before each step.
- Esc, H, Start, the right button or the corner button open the town menu. Nothing new is saved: everyone starts at the same place on every visit.

## Town menu as the lab kit's command menu

Nov 15, the Design lab's approved mockups.

- The town menu (Esc over the walkable town) is a 440 px command menu in the top right corner (`commandRow`, an orb per row). Shop, Tavern and Party open beside it while it stays on screen with the open row picked; another row swaps the window. So only the topmost window takes Esc (`dialog.ts`) and the gamepad (`padDialog`), and a `close` event closes a window from outside without its `onBack`.
- The title (`titleScreen`) takes the same command menu look under the 96 px name, its key hint alone at the foot of the screen.
- Shop and Tavern are the counter screen of an FFT shop (`town-shop.ts`, Fernando, Nov 16; design system, Counter screen), with the gold counter on the head band: the commands (Buy, Sell, Leave; Recruit, Leave), the list with each price and the detail box of the picked row with its action. The Shop's Buy lists Gear (only the common pieces, Nov 16) and then Consumables (listed, Buy off until a battle can use them); Sell has one row per kind of piece in the chest (half the price). The box says what a piece gives, how many the party has and what it would change on each member; the Tavern's box shows the class's face, numbers and abilities and, after a recruit, who joined. A row is picked first and bought from the box (Enter twice, or two taps); Leave closes the window like Esc and ✕. The list scrolls inside the window at 1280x720, the gold counter always in view (design system, Debts).

## Party, recruiting and class change

Nov 13, delivery 5 of [towns-party-equipment.md](towns-party-equipment.md).

- Pure rules in `group.ts` (`dt:party`): the 4 from the story never leave; recruits join through the town's Tavern (`RECRUIT_COST`, cap `GROUP_MAX` 8) and are dismissed on the sheet (Dismiss asks a 2nd tap since Nov 16, Fernando's grill); anyone switches among the classes of `JOBS` (the 4 starting ones and the Lancer since Nov 13, with the barbarian's character until it gets its own); up to 4 go to battle (`deployed`), never none: the last one going has Leave at camp off, with the reason under it.
- `heroesFor` builds who fights, with the whole kit of the class and the equipment kept by member id. The Tavern is `openBar` in `town-shop.ts`.
- The Status page's Gambit button (Nov 28, [gambit.md](gambit.md)) closes the Party screen, opens the member's editor and
  comes back to the same member.
- **The rest of the town in 3D** (`town3d/street.ts`, `hud3d.ts`, `window3d/talk3d.ts`, Nov 17, Fernando: every piece of the
  interface in the 3D look; only 3D since Nov 18):
  the town menu (dark rows down the left with the glove, after the reference's list of places, the town's box beside
  them, the help band saying the row in focus), the gate's quest and a place still to come (plaques and a parchment
  box), the HUD (slate plates as the battle's 3D HUD: the reference has no walkable town; its balloon writes what Enter
  does, so the top pill says it only with nothing in reach, the walk keys, never twice: `promptSays`, Nov 18 review at
  844x390) and the speech box
  (parchment, the name on a dark plaque; the painted face stays the HTML one, over it). The openers hand each window over
  through `looks3d.ts` (`menu`, `gate`, `soon`);
  a 3D window covers the page, so Shop, Tavern and Party opened from the menu replace it and give it back, on their
  row, when they close. New expedition over a live one asks a 2nd press (disarmed by moving off it or after 5 s; Esc
  closes the menu). The cursor follows what the eye sees (Fernando, Nov 17; `neighbour()` in `town3d/page.ts`, pure and
  tested): an arrow or the d-pad goes to the button on that side, stays when there is none (no wrap), and on a
  switch left and right change its value. "Voltar à rua" is the way out a finger has. Shots in
  `docs/media/ui3d-cidade-resto`.
- **Shop, Tavern and Party in 3D** (`town3d/`, Nov 17; only 3D since Nov 18, handed over through `looks3d.ts` `shop`,
  `bar`, `party`): the windows drawn on the shared 3D layer after FFT: The Ivalice Chronicles' menus (town darkened,
  parchment panels, dark plaques on the left edge, the glove, help band and button hints at the foot). They run the
  same rules (`buy`, `sell`, `equip`, `recruit`, `dismiss`, `toggleDeploy`, `changeClass`) from pure pages
  (`shop-view.ts`, `party-view.ts`). In the counter, focusing a row shows it in the box and pressing it moves the cursor
  to the box's action, so nothing is bought by the first press; in the Party, left and right turn the pages on the
  keyboard and Dismiss asks a second press.
- **The 3D windows on a touch tablet** (Nov 28; `tabletTouch`, `TAP_REF` in `town3d/town-layout.ts`: a device without a
  mouse and a shorter side of 600 px or more): the window stretches down until 62 px of the reference measure 44, the
  Party's roster rows and gear slots and every action button grow to it (the roster's heads shrink so 8 members fit);
  phones and a PC keep the drawing. The Party's head shows the pools two to a line, left of the totals, at every size.
- **Expedition map in 3D** (`town3d/map3d.ts`, Nov 17; only 3D since Nov 18):
  the same window (`expeditionScreen`) stays under the drawing, unseen, with every button, so keys, mouse, touch,
  gamepad and the screen reader are the window's; `looks3d.ts` (`map`) hands the 3D screen the window's parts (`MapView`) and
  `changed` when the picked place changes. After FFT: The Ivalice Chronicles' world map: the descent on one sheet of
  parchment in the middle (no scroll: the rows pack into the sheet), the party's panel and the picked place's box
  beside it, the commands as the town's plaques on the left edge, the help band at the foot saying the picked place
  or why a command is off. Where everything sits is pure (`map-layout.ts`, tested). The places stand on a grid (rooms in
  columns, every row on the middle one under the gate and over the boss, a chest at the sheet's edge in its room's
  row), so the arrows and the d-pad go straight: down to what is below, sideways to what is beside, never on a slant
  (`spot-walk.ts`). Information and the opened chest are notices drawn in 3D (`window3d/note3d.ts`). No WebGL or a
  lost context shows the warning (`no3d.ts`).
- **The Party screen** (`openParty` in `town-party.ts`; Nov 16, Fernando: the interface rebuilt on its FFT counterpart, the formation and unit menus) is one window where there were three (Party list, Sheet, Equipment): the unit list on the left (face, name, class, life and pool bars; who goes to battle first, under "Battle party 3/4", in the order `roster` gives) and the picked member's page on the right, one of Status (who goes, Dismiss, each total as a bar with its origin), Equipment, Abilities and Class. Up and down walk the list and Enter picks; left and right turn the pages; every action saves and rebuilds the window on the same member and page (`PartyView`), the focus back on the same button. No level shows: the game has none.

## Equipment in 7 slots

Nov 16, slice 3 of the Nov 15 grill; the rule is `withGear` in `src/shared/battle/equipment.ts` ([shared-battle-rules.md](shared-battle-rules.md)).

- `dt:equip` keeps each member's loadout and `dt:chest` the gold and the loose pieces (`chest.ts`); `parseEquip` rebuilds both field by field and puts each known piece in a slot of its kind, its saved slot first, so a save from the 3-slot days (weapon, armor, accessory) keeps every piece; a member called `__proto__` is dropped. New game (`newGame` in `saves.ts`) writes the story members' weapons (`STARTING_WEAPON` in `src/content/party.ts`) with the chest at 0 gold; a game without the key (one from before, a broken save) gets none, so no load hands them out again (review of Nov 16). The chest keeps `CHEST_MAX` (99) loose pieces, as `parseChest` reads them: buying, taking a piece off and dismissing a recruit stop there, each with the reason on screen.
- The Party screen's Status page shows the totals the battle counts with their origin (`sheetRows`) and its Equipment page the 7 slots and the chest's pieces of the open slot's kind with the totals each would change, now → after (`compareRows`). Both read the sheet as the battle does (`withGear`, the caps of `resistOf` and `dodgeOf`); past a cap they also say the raw sum and, for physical and magic resistance, what a charging unit keeps, since the charging drop comes off the raw sum (combat.ts; whether the cap should come before the drop is Fernando's call, the rule is unchanged).

## Standalone crawl rooms

Nov 15, Fernando: a new mode; rules in `src/shared/crawl`.

- `?crawl=SEED` (plus `depth=N`, `boss=1`, `theme=dungeon|forest|mountain`) makes `selectBattle` build the room from the seed, register it whole and halve it like any battle.
- The mood reads the theme at the end of the room's id (`ROOM_KIND` in `ambience-moods.ts`). The dungeon theme is the `cave` mood, the crypt's dark and embers without its walls, so every room draws on the smooth painted terrain like Ash Wood (Fernando's request of Nov 15); a lone blocking rock is the `boulder` look, the painted rock of `props.ts`.
- The save key is `dt:battle:crawl`; a save of another room id (another seed or `CRAWL_VERSION`) starts the room over.
- A seed whose 200 layouts all fail (none of the 500 tested) gives way to the next one; if that fails too, an alert says so and the page goes back home (`tests/crawl-boot.test.ts`; expedition rooms share this fallback).
- The survival goal banner follows the battle in play (`isSurvival(scenario.id)`), so `?crawl` with `?scenario=survival` opens the room without it.
- A standalone `?crawl=` room has no party: the 4 base classes (`CRAWL_PARTY`) with their whole kit. Expedition rooms take the town's party instead (`castRoom`, above).

## Save slots

Nov 15, Fernando: "save games so New game does not erase the progress".

- The game reads and writes its progress keys as before; a slot is a copy of them (`PROGRESS_KEYS` plus `dt:played`) in the `dt:saves` manifest (`saves.ts`, pure and tested; `parseManifest` is the trust boundary).
- The active slot's truth is the live keys: `readSaves` writes them into it, and live progress with no slot (the single save from before, a town reached by `?home`) becomes a new slot.
- New game, load and delete check every write in the browser itself (`store.saved`, not the tab's memory) and stop at a refused one (full storage): the manifest goes first, with no slot in play while the live keys change, so a refused key puts the game in play back and never leaves a slot holding a mix of two games; deleting the slot in play clears the live keys.
- Slot ids are safe integers, a new slot takes the first free one, and a stored manifest the parse cannot give back whole is copied to `dt:saves:bad` before it is replaced. `store.set` stamps `dt:played` on every progress write.
- The window is `game/saves-ui.ts` (Continue's list, the latest played first; Delete asks a 2nd tap).
