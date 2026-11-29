import { describe, expect, it } from 'vitest';
import { actGlyph, CONDITION_GLYPH, GLYPH_PX, glyphPixels } from '../src/client/gambit-glyphs.ts';
import type { GambitView } from '../src/client/gambit-help.ts';
import { cellId, type GambitInput, type GambitScreen, GRID_ROWS, opened, run } from '../src/client/gambit-state.ts';
import { arrowTo, gambitPage, home } from '../src/client/town3d/gambit-view.ts';
import { type Dir, neighbour, type Page } from '../src/client/town3d/page.ts';
import { CONDITIONS, type Gambit, PRESETS, STANCES, YIELD } from '../src/content/gambits.ts';
import { START_BAG } from '../src/content/items.ts';
import { JOBS, type Job } from '../src/content/party.ts';
import { UNIT_DEFS } from '../src/shared/battle/units.ts';

const view = (job: Job, gambit: Gambit = PRESETS[job]): GambitView => ({
  name: 'Ana',
  def: job,
  className: job,
  bagName: 'bolsa',
  kit: UNIT_DEFS[job].abilities,
  gambit,
  auto: false,
  pools: { hp: [100, 100], mana: [10, 30], stamina: [0, 40] },
  bag: START_BAG,
});
// the screen after some inputs, as the window plays them
function played(job: Job, inputs: GambitInput[]) {
  let data = view(job),
    screen = opened();
  for (const input of inputs) {
    const r = run(screen, input, data.gambit, data.kit);
    screen = r.screen;
    data = { ...data, gambit: r.gambit ?? data.gambit };
  }
  return { data, screen, page: gambitPage(data, screen) };
}
const press = (id: string): GambitInput => ({ k: 'press', id });
const MODES: Record<string, GambitInput[]> = {
  grid: [],
  empty: [{ k: 'focus', id: 'r6.cond' }],
  conditions: [press('r0.cond')],
  actions: [press('r0.act')],
  items: [press('r8.act'), press('tab1')],
  lift: [press('r1.num')],
  erase: [press('r1.num'), press('del')],
  restore: [press('restore')],
  hist: [{ k: 'history', n: 0 }],
};
const walk = (page: Page, at: string, dir: Dir) => neighbour(page.hits, at, dir);

describe('gambit screen: the page', () => {
  it('names the hero shown in the breadcrumb', () => {
    const { data, page } = played('mage', []);
    const crumb = page.items.find((i) => i.k === 'text' && i.str.startsWith('Grupo'));
    expect(crumb && 'str' in crumb && crumb.str).toBe(`Grupo  ›  Gambit  ›  ${data.name}`);
  });

  it('builds every mode of every class with its words, inside the screen', () => {
    for (const job of JOBS)
      for (const [mode, inputs] of Object.entries(MODES)) {
        const { page, screen } = played(job, inputs);
        for (const item of page.items)
          if (item.k === 'text') expect(item.str, `${job} ${mode}`).not.toMatch(/undefined|NaN|\[object/);
        const ids = page.hits.map((h) => h.id);
        expect(new Set(ids).size, `${job} ${mode}`).toBe(ids.length);
        expect(ids, `${job} ${mode}`).toContain(screen.at);
        for (const { id, box } of page.hits)
          expect(box.x >= 0 && box.y >= 0 && box.x + box.w <= 1920 && box.y + box.h <= 1080, `${mode} ${id}`).toBe(
            true,
          );
      }
  });

  it('puts no button over another', () => {
    for (const [mode, inputs] of Object.entries(MODES)) {
      const { hits } = played('archer', inputs).page;
      for (const [i, a] of hits.entries())
        for (const b of hits.slice(i + 1)) {
          const over =
            a.box.x < b.box.x + b.box.w &&
            b.box.x < a.box.x + a.box.w &&
            a.box.y < b.box.y + b.box.h &&
            b.box.y < a.box.y + a.box.h;
          expect(over, `${mode}: ${a.id} over ${b.id}`).toBe(false);
        }
    }
  });

  it('shows the twelve lines, empty ones too, the switch, the stances and the restore button', () => {
    const ids = played('lancer', []).page.hits.map((h) => h.id);
    for (let row = 0; row < GRID_ROWS; row++)
      for (const cell of ['num', 'on', 'cond', 'act'] as const) expect(ids).toContain(cellId(row, cell));
    expect(ids).toEqual(expect.arrayContaining(['auto', 'restore', ...STANCES.map((s) => `st-${s}`)]));
    // + the switch, the history, the restore button, the hero's face and the switch of all
    expect(ids).toHaveLength(GRID_ROWS * 4 + STANCES.length + 5);
  });

  it('keeps the arrows off the sheet while a list, a line in hand or a question is open', () => {
    const walked = (inputs: GambitInput[]) =>
      played('archer', inputs)
        .page.hits.filter((h) => !h.out)
        .map((h) => h.id);
    expect(walked(MODES.conditions).every((id) => /^(it\d|tab\d|close)/.test(id))).toBe(true);
    expect(walked(MODES.lift)).toEqual(['r1.num', 'up', 'down', 'drop', 'undo', 'del']);
    expect(walked(MODES.erase)).toEqual(['keep', 'yes']);
  });

  it('has the button the cursor goes back to in every open mode', () => {
    for (const mode of ['conditions', 'actions', 'items', 'lift', 'erase', 'restore']) {
      const { page, screen } = played('archer', MODES[mode]);
      expect(page.hits.find((h) => h.id === home(screen))?.out, mode).toBeFalsy();
      expect(
        page.hits.map((h) => h.id),
        mode,
      ).toContain(home(screen));
    }
  });
});

describe('gambit screen: the arrows on the sheet', () => {
  const { page } = played('archer', []);
  const rows = Array.from({ length: GRID_ROWS }, (_, i) => i);

  it('walks a row left and right and stops after the action', () => {
    for (const row of rows) {
      const cells = (['num', 'on', 'cond', 'act'] as const).map((c) => cellId(row, c));
      for (let i = 0; i < 3; i++) {
        expect(walk(page, cells[i], 'right')).toBe(cells[i + 1]);
        expect(walk(page, cells[i + 1], 'left')).toBe(cells[i]);
      }
      expect(walk(page, cells[3], 'right')).toBeUndefined();
    }
  });

  it('walks a column down both lists, across the divider, and stops at the last line', () => {
    for (const cell of ['num', 'on', 'cond', 'act'] as const) {
      for (const row of rows.slice(1)) {
        expect(walk(page, cellId(row - 1, cell), 'down'), `${row} ${cell}`).toBe(cellId(row, cell));
        expect(walk(page, cellId(row, cell), 'up'), `${row} ${cell}`).toBe(cellId(row - 1, cell));
      }
      expect(walk(page, cellId(GRID_ROWS - 1, cell), 'down')).toBeUndefined();
    }
  });

  it('reaches the stances, the Auto switch and the restore button and comes back', () => {
    expect(walk(page, 'r0.on', 'up')).toBe('st-advance');
    expect(walk(page, 'st-advance', 'down')).toBe('r0.on');
    expect(walk(page, 'st-advance', 'left')).toBe('hero0'); // the party's faces down the left
    expect(walk(page, 'st-hold', 'right')).toBeUndefined();
    expect(walk(page, 'st-cautious', 'up')).toBe('auto');
    expect(walk(page, 'auto', 'up')).toBeUndefined();
    expect(walk(page, 'auto', 'right')).toBe('hist');
    expect(walk(page, 'hist', 'left')).toBe('auto');
    expect(walk(page, 'auto', 'down')).toMatch(/^st-/);
    expect(walk(page, 'r11.num', 'left')).toBe('restore');
    expect(walk(page, 'restore', 'right')).toBe('r11.num');
    expect(walk(page, 'restore', 'left')).toBeUndefined();
    expect(walk(page, 'restore', 'down')).toBeUndefined();
  });

  it('leaves no button of the sheet out of reach', () => {
    const seen = new Set(['r0.cond']);
    for (const id of seen)
      for (const dir of ['up', 'down', 'left', 'right'] as const) {
        const to = walk(page, id, dir);
        if (to) seen.add(to);
      }
    expect([...seen].sort()).toEqual(page.hits.map((h) => h.id).sort());
  });
});

describe('gambit screen: the arrows on the side panel', () => {
  // one arrow as the window plays it: the state first, else the walk by place
  const arrows = (from: { screen: GambitScreen; data: GambitView }, ...dirs: Dir[]) => {
    let { screen, data } = from;
    for (const dir of dirs) {
      const r = run(screen, { k: 'arrow', dir }, data.gambit, data.kit);
      if (r.used) {
        screen = r.screen;
        data = { ...data, gambit: r.gambit ?? data.gambit };
        continue;
      }
      const to = arrowTo(gambitPage(data, screen), screen, dir);
      if (to) screen = run(screen, { k: 'focus', id: to }, data.gambit, data.kit).screen;
    }
    return screen.at;
  };

  it('walks a list, goes up to the tabs and stops at the last item', () => {
    const open = played('archer', MODES.conditions);
    const first = open.screen.at;
    expect(arrows(open, 'down', 'up')).toBe(first);
    expect(arrows(open, 'up', 'up', 'up', 'up', 'up', 'up', 'up', 'up')).toMatch(/^(tab\d|close)$/);
    const last = arrows(open, ...Array<Dir>(12).fill('down'));
    expect(arrows(open, ...Array<Dir>(13).fill('down'))).toBe(last);
  });

  it('walks the buttons of a line in hand and goes back to its number', () => {
    const lifted = played('archer', [...MODES.lift, { k: 'focus', id: 'up' }]);
    expect(arrows(lifted, 'right')).toBe('down');
    expect(arrows(lifted, 'right', 'left')).toBe('up');
    expect(arrows(lifted, 'down')).toBe('drop');
    expect(arrows(lifted, 'down', 'right')).toBe('undo');
    expect(arrows(lifted, 'down', 'down')).toBe('del');
    expect(arrows(lifted, 'down', 'down', 'down')).toBe('del');
    expect(arrows(lifted, 'left')).toBe('r1.num');
    expect(arrows(lifted, 'left', 'right')).toBe('del');
    expect(arrows(lifted, 'up')).toBe('up');
  });

  it('walks between the two answers of a question and nowhere else', () => {
    const asked = played('archer', MODES.restore);
    expect(asked.screen.at).toBe('keep');
    expect(arrows(asked, 'right')).toBe('yes');
    expect(arrows(asked, 'right', 'right')).toBe('yes');
    expect(arrows(asked, 'right', 'left')).toBe('keep');
    for (const dir of ['up', 'down', 'left'] as const) expect(arrows(asked, dir)).toBe('keep');
  });
});

describe('gambit pictures', () => {
  it('draws every condition, empty to full, in its 12x12 square', () => {
    for (const c of CONDITIONS) {
      const pixels = glyphPixels(...CONDITION_GLYPH[c]);
      expect(pixels, c).toHaveLength(GLYPH_PX);
      for (const row of pixels) expect(row, c).toHaveLength(GLYPH_PX);
    }
  });
  it('shows a lower line of life the less of it is left', () => {
    const lit = (level: number) =>
      glyphPixels('heart', level)
        .flat()
        .filter((p) => p === 'x').length;
    expect(lit(0.25)).toBeLessThan(lit(0.5));
    expect(lit(0.5)).toBeLessThan(lit(0.75));
    expect(lit(0.75)).toBeLessThan(lit(1));
  });
  it('keeps the atlas for the abilities and draws the hand back and the items itself', () => {
    expect(actGlyph(YIELD, false)).toBe('ret');
    expect(actGlyph('life_potion', true)).toBe('flask');
    expect(actGlyph('shot', false)).toBeNull();
  });
});
