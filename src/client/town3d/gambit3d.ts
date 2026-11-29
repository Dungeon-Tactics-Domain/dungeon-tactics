// The window of the 3D gambit screen: it keeps the screen's state, draws it (gambit-view.ts) and feeds it the keys, the
// pad's arrows, the pointer and the back button. What each input changes is gambit-state.ts.
import type { GambitOpen } from '../gambit-help.ts';
import { cellOf, type GambitInput, opened, run } from '../gambit-state.ts';
import { sfx } from '../sound.ts';
import type { WalkDir } from '../spot-walk.ts';
import { arrowTo, gambitPage } from './gambit-view.ts';
import type { Page } from './page.ts';
import type { Town3d } from './town3d.ts';

export function gambitWindow(ui: Town3d, o: GambitOpen) {
  let screen = opened();
  let page: Page;
  const draw = () => {
    page = gambitPage(o.data(), screen);
    win.set(page, screen.at);
  };
  const apply = (input: GambitInput) => {
    const { gambit, kit } = o.data();
    const r = run(screen, input, gambit, kit);
    if (!r.used) return false;
    screen = r.screen;
    if (r.gambit) o.save(r.gambit);
    if (r.restore) o.restore();
    if (r.auto) o.toggleAuto();
    if (input.k !== 'focus' && (input.k !== 'arrow' || r.gambit))
      sfx(input.k === 'back' || screen.notice ? 'cancel' : 'confirm');
    draw();
    return true;
  };
  const key = (e: KeyboardEvent) => {
    if (e.key.startsWith('Arrow')) {
      e.preventDefault(); // the screen walks its own buttons: the window's walk by place never runs
      const dir = e.key.slice(5).toLowerCase() as WalkDir;
      if (apply({ k: 'arrow', dir })) return;
      const to = arrowTo(page, screen, dir);
      if (to) apply({ k: 'focus', id: to });
    } else if (e.key === ' ' && screen.mode === 'grid' && cellOf(screen.at)) {
      e.preventDefault(); // else Space would also press the button
      apply({ k: 'toggle' });
    } else if (e.key === 'Delete' && apply({ k: 'erase' })) e.preventDefault();
  };
  const win = ui.window({
    name: `Gambit: ${o.data().name}`,
    onBack: o.onBack,
    byPlace: true,
    leave: () => apply({ k: 'back' }),
    pick: (id) => void apply({ k: 'press', id }),
    // drawing focuses the state's own button: only a cursor that moved by itself is news
    focus: (id) => {
      if (id !== screen.at) apply({ k: 'focus', id });
    },
    key,
  });
  draw();
}
