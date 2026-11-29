// The window of the 3D gambit screen: it keeps the screen's state and the hero shown, draws them (gambit-view.ts) and
// feeds them the keys, the pad, the pointer and the back button. What each input changes is gambit-state.ts, the party's
// part gambit-party.ts. The town draws it among its windows (screens.ts); a battle on its own layer (Gambit3d below).
import type { GambitOpen } from '../gambit-help.ts';
import { allFlips, heroAt, jumpTo, landed, switched } from '../gambit-party.ts';
import { cellOf, type GambitInput, opened, run } from '../gambit-state.ts';
import { keyAction } from '../keyboard.ts';
import { fill } from '../looks3d.ts';
import { sfx } from '../sound.ts';
import type { WalkDir } from '../spot-walk.ts';
import type { Ui3dLayer } from '../ui3d/layer.ts';
import { MIN_SCALE } from '../ui3d/layout.ts';
import { arrowTo, type GambitParty, gambitPage } from './gambit-view.ts';
import type { Page } from './page.ts';
import { Town3d } from './town3d.ts';

// false when this page keeps the sheet editor: the 3D screen is the PC's for now (Nov 28), so a touch tablet and a page
// too small for its text do not get it
export function gambitWindow(ui: Town3d, o: GambitOpen): boolean {
  if (ui.tap || ui.scale < MIN_SCALE || !o.heroes.length) return false;
  let hero = Math.min(Math.max(o.first, 0), o.heroes.length - 1);
  let screen = opened();
  let page: Page;
  const party = (): GambitParty => ({
    faces: o.heroes.map((h) => {
      const d = h.data();
      return { def: d.def, name: d.name, auto: d.auto };
    }),
    hero,
    history: o.history(),
  });
  const draw = () => {
    page = gambitPage(o.heroes[hero].data(), screen, party());
    win.set(page, screen.at);
  };
  const show = (to: number) => {
    hero = to;
    screen = switched(screen);
  };
  const apply = (input: GambitInput) => {
    const h = o.heroes[hero];
    const { gambit, kit } = h.data();
    const r = run(screen, input, gambit, kit);
    if (!r.used) return false;
    screen = r.screen;
    if (r.gambit) h.save(r.gambit);
    if (r.restore) h.restore();
    if (r.auto) h.toggleAuto();
    if (r.all) for (const i of allFlips(o.heroes.map((x) => x.data().auto))) o.heroes[i].toggleAuto();
    if (r.hero !== undefined) show(r.hero);
    if (r.jump !== undefined) {
      const e = o.history()[r.jump];
      const to = jumpTo(
        e,
        o.heroes.map((x) => x.key),
        (i) => o.heroes[i].data().gambit,
      );
      if (to) hero = to.hero;
      screen = to ? landed(to.row) : { ...screen, notice: { k: e.lines.length ? 'gone' : 'none' } };
    }
    if (input.k !== 'focus' && (input.k !== 'arrow' || r.gambit))
      sfx(input.k === 'back' || screen.notice ? 'cancel' : 'confirm');
    draw();
    return true;
  };
  const history = () => apply({ k: 'history', n: o.history().length });
  const toggle = () => screen.mode === 'grid' && !!cellOf(screen.at) && apply({ k: 'toggle' });
  // Q/E and the shoulders: the hero before or after, round the party
  const turn = (by: 1 | -1) => {
    if (o.heroes.length < 2) return;
    show(heroAt(hero, by, o.heroes.length));
    sfx('confirm');
    draw();
  };
  const key = (e: KeyboardEvent) => {
    if (e.key.startsWith('Arrow')) {
      e.preventDefault(); // the screen walks its own buttons: the window's walk by place never runs
      const dir = e.key.slice(5).toLowerCase() as WalkDir;
      if (apply({ k: 'arrow', dir })) return;
      const to = arrowTo(page, screen, dir);
      if (to) apply({ k: 'focus', id: to });
      return;
    }
    if (e.key === ' ') {
      if (toggle()) e.preventDefault(); // else Space would also press the button
      return;
    }
    if (e.key === 'Delete') {
      if (apply({ k: 'erase' })) e.preventDefault();
      return;
    }
    // the keys that mean help and zoom in battle (keyboard.ts) are the history and the hero here (glyphs.ts history, tabs)
    const a = keyAction(e);
    if (a?.k === 'help' && !e.repeat) {
      e.preventDefault();
      history();
    } else if (a?.k === 'zoom' && !e.repeat) {
      e.preventDefault();
      turn(a.factor > 1 ? -1 : 1);
    }
  };
  const under = ui.layer.solo;
  const win = ui.window({
    name: `Gambit: ${o.heroes[hero].data().name}`,
    // the other screens of the layer stay out while it shows (the expedition map under it, a battle's HUD)
    onBack: () => {
      ui.layer.solo = under;
      o.onBack();
    },
    byPlace: true,
    leave: () => apply({ k: 'back' }),
    pick: (id) => void (id === 'hist' ? history() : apply({ k: 'press', id })),
    // drawing focuses the state's own button: only a cursor that moved by itself is news
    focus: (id) => {
      if (id !== screen.at) apply({ k: 'focus', id });
    },
    key,
    shoulder: turn,
    pad: (a) => void (a === 'status' ? toggle() : history()),
  });
  ui.layer.solo = ui;
  draw();
  return true;
}

// The battle's: the same window on the battle's own layer (hud-skin.ts), for its Auto button
export class Gambit3d extends Town3d {
  private readonly release = fill('gambit', (o) => gambitWindow(this, o));
  constructor(layer: Ui3dLayer) {
    super(layer, 'gambit');
  }
  dispose() {
    this.release();
    super.dispose();
  }
}
