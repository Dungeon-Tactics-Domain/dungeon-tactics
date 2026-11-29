// The town's windows drawn in 3D (Shop, Tavern, Party; Fernando, Nov 17), one
// screen of the shared 3D layer (ui3d/layer.ts) for all of them, after FFT: The Ivalice Chronicles' menus: the town
// darkened, parchment panels, dark plaques down the left edge and the pointing glove.
//   State: nothing here decides anything. A window hands it a page (page.ts: what to draw and the buttons, in px of
//   the reference) and it draws that; screens.ts builds the pages from the saved game and runs the actions.
//   Input: the page's buttons as real ones, unseen, over the drawn ones, inside a window of dialog.ts, so keys, pad,
//   mouse and finger work as in every window; the glove points at the one in focus. Its list scrolls in a real box
import { Group, type Mesh, type ShaderMaterial } from 'three';
import { dialog } from '../dialog.ts';
import { KEYS } from '../hud-pieces.ts';
import { el } from '../icons.ts';
import { alpha, clamp01, Icon, move } from '../menu3d/column.ts';
import type { PieceName } from '../ui-pieces.ts';
import type { Ui3dLayer, Ui3dScreen } from '../ui3d/layer.ts';
import { land, spring } from '../ui3d/spring.ts';
import { type Box, type Dir, type Hit, type Page, step } from './page.ts';
import { PageDraw, type Part } from './page-draw.ts';
import { T, tabletTouch, townFrame } from './town-layout.ts';

export interface WindowOpts {
  name: string;
  onBack?: () => void; // Esc, B, the right button: what opens when the player leaves
  leave?(): boolean; // Esc and B come here first: true keeps the window open (the Party's page back to its roster)
  pick(id: string): void; // a button pressed
  focus?(id: string): void; // the cursor landed on a button
  key?(e: KeyboardEvent): void; // a key the window did not take (left and right turn the Party's pages)
  byPlace?: boolean; // an arrow `key` left (the pad's come as arrows: dialog.ts) goes to the button seen that way
  shoulder?(dir: 1 | -1): void; // the pad's LB and RB (dialog.ts)
  pad?(a: 'status' | 'info'): void; // the pad's X and Y (dialog.ts)
}
export interface Window3d {
  // draws the page; `focus`: the button the cursor goes to ('' the page's own start), where it is when absent
  set(page: Page, focus?: string): void;
  at(): string; // the button in focus
  close(): void;
}
export class Town3d implements Ui3dScreen {
  readonly flat = new Group();
  readonly deep = new Group();
  // the page's buttons, in a window list so the arrows walk them (dialog.ts); a `byPlace` window walks them itself
  private readonly hits = el('div', { class: 'town3d-hits' });
  readonly host = el('div', { class: 'camp-list' }, this.hits);
  private readonly rows = el('div', { class: 'town3d-rows' });
  private readonly scroller = el('div', { class: 'town3d-list' }, this.rows);
  private readonly list = new Group(); // what scrolls
  private readonly glove = new Icon(null, 'glove', undefined, 0.035);
  private readonly draw: PageDraw;
  private readonly open = spring();
  private readonly gx = spring();
  private readonly gy = spring(Number.NaN); // not placed yet: it lands on the first button, no flight from the corner
  private win?: { overlay: HTMLElement; close(): void };
  private opts?: WindowOpts;
  private page?: Page;
  private parts: Part[] = [];
  private plates: { mesh: Mesh; hit: Hit }[] = [];
  private more: Mesh[] = []; // the list's ▲ and ▼, shown while there is more list past that edge
  private buttons = new Map<string, HTMLButtonElement>();
  private shape = ''; // which buttons the host holds
  private focus = '';

  constructor(
    readonly layer: Ui3dLayer,
    name: PieceName = 'town',
  ) {
    this.draw = new PageDraw(layer, this.flat, this.list);
    this.flat.add(this.list);
    this.glove.model.rotation.set(0.2, -0.3, 0);
    this.glove.group.visible = false;
    this.deep.add(this.glove.group);
    const id = (e: Event) => (e.target instanceof Element ? e.target.closest('button') : null)?.dataset.id;
    this.hits.addEventListener('focusin', (e) => {
      const at = id(e);
      if (!at || at === this.focus) return;
      this.focus = at;
      this.layer.wake();
      this.opts?.focus?.(at);
    });
    let seen = ''; // where the pointer last was: a button rebuilt under a resting pointer leaves the cursor to the keys
    this.hits.addEventListener('pointerover', (e) => {
      const at = id(e);
      const here = `${e.clientX},${e.clientY}`;
      if (at && here !== seen) this.buttons.get(at)?.focus({ preventScroll: true }); // the wheel scrolls the list
      seen = here;
    });
    this.hits.addEventListener('click', (e) => {
      const at = id(e);
      if (at) this.opts?.pick(at);
    });
    this.hits.addEventListener('keydown', (e) => this.key(e));
    this.scroller.addEventListener('scroll', () => this.layer.wake());
    layer.add(this, name);
  }

  // A window over the town: closes the one before it, without its onBack
  window(opts: WindowOpts): Window3d {
    this.hide();
    this.opts = opts;
    this.host.className = opts.byPlace ? 'place-walk' : 'camp-list';
    const win = (this.win = dialog('town3d', opts.name, [this.host], { onBack: opts.onBack, leave: opts.leave }));
    win.overlay.addEventListener('shoulder', (e) => opts.shoulder?.((e as CustomEvent<1 | -1>).detail));
    win.overlay.addEventListener('padkey', (e) => opts.pad?.((e as CustomEvent<'status' | 'info'>).detail));
    land(this.open, 0);
    this.open.to = 1;
    return {
      set: (page, focus) => {
        if (this.win !== win) return;
        this.page = page;
        this.build();
        this.sync(focus);
      },
      at: () => this.focus,
      close: () => win.close(),
    };
  }

  private key(e: KeyboardEvent) {
    this.opts?.key?.(e);
    if (e.defaultPrevented || !this.opts?.byPlace || !this.page || !e.key.startsWith('Arrow')) return;
    e.preventDefault();
    const top = this.scroller.scrollTop / this.at().sy;
    this.buttons.get(step(this.page, top, this.focus, e.key.slice(5).toLowerCase() as Dir) ?? '')?.focus();
  }

  private hide() {
    this.win?.close();
    this.win = this.opts = this.page = undefined;
    this.build();
    this.hits.replaceChildren();
    this.buttons.clear();
    this.shape = this.focus = '';
    this.glove.group.visible = false;
    this.layer.wake();
  }

  resize() {
    this.build();
    this.sync();
  }

  // a touch tablet: the pages are built with their buttons grown. By the device, not the last input: sizes that changed
  // on a finger's first press after a key moved the button away from under it (Nov 28)
  get tap() {
    return tabletTouch(this.layer.w, this.layer.h, !KEYS);
  }
  // page px per px of the reference
  get scale() {
    return this.at().s;
  }
  // the reference's px on the page: the whole window is one region, centred, stretched down a tall tablet (townFrame)
  private at = () => townFrame(this.layer.w, this.layer.h, undefined, this.tap);
  private box(b: Box): Box {
    const { x, y, s, sy } = this.at();
    return { x: x + b.x * s, y: y + b.y * sy, w: b.w * s, h: b.h * sy };
  }

  private build() {
    const old = this.parts;
    const frame = { ...this.at(), box: (b: Box) => this.box(b) };
    ({ parts: this.parts, plates: this.plates, more: this.more } = this.draw.build(this.page, frame));
    this.draw.drop(old);
    this.layer.wake();
  }

  // The page's buttons over what was drawn: kept while the page holds the same ones (a redraw must not move the
  // focus), rebuilt when they change. The list's rows go in the scrolling box, where the first of them stands
  private sync(focus?: string) {
    const { page } = this;
    if (!page) return;
    const inside = this.hits.contains(document.activeElement); // read before a rebuild drops the focused button
    const shape = JSON.stringify(page.hits.map((h) => [h.id, h.row !== undefined]));
    if (shape !== this.shape) {
      this.shape = shape;
      this.buttons = new Map(page.hits.map((h) => [h.id, el('button', { type: 'button', 'data-id': h.id })]));
      const first = page.hits.findIndex((h) => h.row !== undefined);
      const out = (hits: Hit[]) => hits.filter((h) => h.row === undefined).map((h) => this.buttons.get(h.id)!);
      this.rows.replaceChildren(...page.hits.filter((h) => h.row !== undefined).map((h) => this.buttons.get(h.id)!));
      this.hits.replaceChildren(
        ...out(page.hits.slice(0, Math.max(0, first))),
        ...(first < 0 ? [] : [this.scroller]),
        ...out(page.hits.slice(Math.max(0, first))),
      );
    }
    const px = (b: Box) => ({ left: `${b.x}px`, top: `${b.y}px`, width: `${b.w}px`, height: `${b.h}px` });
    const lb = page.list && this.box(page.list.box);
    if (lb && page.list) {
      Object.assign(this.scroller.style, px(lb));
      this.rows.style.height = `${page.list.rows * page.list.rowH * this.at().sy}px`;
    }
    for (const h of page.hits) {
      const b = this.buttons.get(h.id)!,
        at = this.box(h.box);
      Object.assign(b.style, px(lb && h.row !== undefined ? { ...at, x: at.x - lb.x, y: at.y - lb.y } : at));
      b.disabled = !!h.off;
      b.setAttribute('aria-label', h.name);
      b.toggleAttribute('aria-current', !!h.picked);
    }
    // the cursor: where asked, else where it was, else the picked row or the first the arrows walk, else any live one
    const live = (id?: string) => (id && !this.buttons.get(id)?.disabled ? this.buttons.get(id) : undefined);
    const here = live(focus) ?? (focus === undefined && inside ? live(this.focus) : undefined);
    const pick = page.hits.find((h) => h.picked && h.on === 'paper') ?? page.hits.find((h) => !h.off && !h.out);
    const to = here ?? live(pick?.id) ?? live(page.hits.find((h) => !h.off)?.id);
    if (to && to !== document.activeElement) {
      to.focus();
      land(this.gy, Number.NaN); // a new page: the glove lands where the cursor is
    }
    this.focus = to?.dataset.id ?? '';
  }

  frame(dt: number, time: number) {
    if (this.win && !this.win.overlay.isConnected) this.hide(); // closed from outside (Esc, the game)
    const { page, layer, glove } = this;
    if (!page) return false;
    const { s, sy } = this.at(),
      still = layer.still;
    move(this.open, dt, still, 240, 31);
    const o = clamp01(this.open.x);
    // the list: scrolled as its box is, a row fading out as it leaves the box
    const L = page.list,
      lb = L && this.box(L.box),
      scroll = this.scroller.scrollTop;
    this.list.position.y = scroll;
    const shown = (row?: number) => {
      if (row === undefined || !L || !lb) return 1;
      const top = row * L.rowH * sy - scroll;
      return clamp01(1 - Math.max(0, -top, top + L.rowH * sy - lb.h) / (0.4 * L.rowH * sy));
    };
    for (const p of this.parts) alpha(p.mesh, p.a * o * shown(p.row));
    const past = this.scroller.scrollHeight - this.scroller.clientHeight - scroll;
    this.more.forEach((m, i) => void alpha(m, (i ? past : scroll) > 1 ? o : 0));
    for (const { mesh, hit } of this.plates) {
      const on = hit.id === this.focus,
        dark = hit.on === 'dark';
      const c = this.draw.lit[dark ? (on ? 'gold' : hit.picked ? 'picked' : 'plate') : on ? 'paper' : 'band'];
      const u = (mesh.material as ShaderMaterial).uniforms;
      u.uColor.value.set(...c);
      u.uAlpha.value = o * shown(hit.row) * (dark ? (hit.off ? 0.55 : 0.94) : on ? 1 : hit.picked ? 0.55 : 0);
    }
    // the glove points at the button in focus from its left (inside a plaque, which starts at the page's edge)
    const hit = page.hits.find((h) => h.id === this.focus);
    const see = hit ? o * shown(hit.row) : 0;
    glove.group.visible = see > 0.004;
    if (hit) {
      const b = this.box(hit.box),
        hand = hit.glove ?? T.hand;
      this.gx.to = b.x + (hit.on === 'dark' && hit.box.x < T.hand ? 58 : -hand / 2 + 6) * s;
      this.gy.to = b.y + (hit.hand === undefined ? b.h / 2 : hit.hand * sy) - (hit.row === undefined ? 0 : scroll);
      if (Number.isNaN(this.gy.x)) {
        land(this.gx);
        land(this.gy);
      }
      move(this.gx, dt, still, 330, 25);
      move(this.gy, dt, still, 330, 25);
      const nudge = still ? 0 : Math.sin(time * 5.2) * 3.2 * s;
      glove.group.position.set(layer.snap(this.gx.x + nudge), -layer.snap(this.gy.x), 300);
      glove.group.scale.setScalar(hand * s * see);
    }
    return !still; // the glove sways for as long as the window shows
  }

  dispose() {
    this.hide();
    this.layer.remove(this);
    this.glove.dispose();
    this.draw.dispose();
    this.host.remove();
  }
}
