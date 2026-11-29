// The gambit windows (Nov 28 grill). The 3D gambit screen's openers for the expedition map and the town (town3d/gambit3d.ts),
// and where that screen does not open (touch, a small page) the dialog() windows drawn as 3D sheets: the heroes with
// their Auto switch (the battle's Auto and the expedition map) and one hero's editor (those two and the town's Party
// screen): the two lists, a line's condition and action, and the stance. Each change is saved at once.
import { CONDITIONS, type Gambit, PRESETS, STANCES } from '../../content/gambits.ts';
import { START_BAG } from '../../content/items.ts';
import type { Job } from '../../content/party.ts';
import type { ActionKind } from '../../shared/battle/action-slots.ts';
import { withGear } from '../../shared/battle/equipment.ts';
import { UNIT_DEFS, type UnitDef } from '../../shared/battle/units.ts';
import type { Expedition } from '../../shared/crawl/expedition.ts';
import { dialog, secondTap } from '../dialog.ts';
import * as edit from '../gambit-edit.ts';
import type { GambitHero as GambitHero3d, GambitOpen, GambitView } from '../gambit-help.ts';
import { loadGambits, saveGambits } from '../gambit-store.ts';
import { gambitOf, isAuto, restoreGambit, setAuto, setGambit } from '../gambits.ts';
import { stillFace } from '../hud-pieces.ts';
import { t, unitName } from '../i18n.ts';
import { button, el } from '../icons.ts';
import { looks3d } from '../looks3d.ts';
import { loadEquip } from '../sheet-lines.ts';
import { group } from './crawl.ts';
import { type SheetRow, showSheet } from './sheets.ts';

export interface GambitHero {
  member: string | null; // null outside an expedition: the class preset, nothing to edit
  def: string; // whose face shows
  name: string;
  job: Job;
}
export interface GambitSwitch extends GambitHero {
  on: boolean;
  toggle(): void;
}
type Member = GambitHero & { member: string };

// one row of a window: what it says, what it does, and its second button
interface Row extends SheetRow {
  run: () => void;
  confirm?: string; // asks a 2nd tap, saying this
  other?: { label: string; run: () => void };
}

// `at`: the row that takes the focus, on its second button with `side`
function listWindow(title: string, note: string, rows: Row[], onBack: () => void, at = 0, side = false) {
  const step = (run: () => void) => {
    d.close();
    run();
  };
  const buttons = rows.map((r) => {
    const text = [r.name, r.sub ? el('small', {}, r.sub) : null];
    const main = button(
      'secondary gambit-row',
      r.confirm
        ? r.name
        : [
            r.face ? stillFace(r.face, 'neutral') : null,
            el('span', { class: 'save-text' }, ...text),
            el('span', { class: 'save-meta' }, r.right ?? ''),
          ],
      (e: Event) => {
        if (r.confirm && !secondTap(e, r.confirm)) return;
        step(r.run);
      },
    );
    const other = r.other;
    return other ? [main, button('secondary save-delete', other.label, () => step(other.run))] : [main];
  });
  const sides = rows.some((r) => r.other);
  const d = dialog(
    'title',
    title,
    [el('div', { class: `menu-actions camp-list${sides ? ' save-list' : ''}` }, ...buttons.flat())],
    { onBack, note: el('span', { class: 'opt-keys' }, note) },
  );
  const row = buttons[Math.min(at, buttons.length - 1)];
  const focus = row?.[side ? 1 : 0] ?? row?.[0];
  focus?.focus();
  showSheet(d.overlay, {
    title,
    note,
    rows: rows.map(({ run, confirm, other, ...r }) => ({ ...r, side: !!other })),
  });
  focus?.scrollIntoView({ block: 'nearest' }); // the rows have their size now
}

const gambitFor = (h: GambitHero): Gambit => (h.member ? gambitOf(loadGambits(), h.member, h.job) : PRESETS[h.job]);

export function heroesWindow(heroes: () => GambitSwitch[], onBack: () => void, at = 0) {
  const reopen = (i: number) => () => heroesWindow(heroes, onBack, i);
  const rows = heroes().map((h, i): Row => {
    const stance = edit.stanceName(gambitFor(h).stance);
    const job = unitName(h.job);
    const { member } = h;
    return {
      face: h.def,
      name: h.name,
      sub: h.name === job ? stance : `${job} · ${stance}`,
      right: h.on ? t('Auto: ligado', 'Auto: on') : t('Auto: desligado', 'Auto: off'),
      run: () => {
        h.toggle();
        reopen(i)();
      },
      other: member ? { label: t('Editar', 'Edit'), run: () => editGambit({ ...h, member }, reopen(i)) } : undefined,
    };
  });
  const title = t('Heróis no automático', 'Auto heroes');
  listWindow(title, t('Vale do próximo turno', 'From the next turn'), rows, onBack, at);
}

// the expedition map's: the party in the dungeon, its life and mana as they are now and the bag it carries. The sheet
// window of the heroes where the 3D screen does not open (touch, a small page)
export function partyGambits(exp: Expedition, onBack: () => void) {
  const ids = exp.party.map((h) => h.id);
  const members = () => group().members.filter((m) => ids.includes(m.id));
  const heroes = members().map((m) => {
    const h = exp.party.find((x) => x.id === m.id)!;
    return memberGambit(
      { member: m.id, def: m.cls, name: m.name, job: m.cls },
      (unit) => ({
        hp: [h.hp, h.max],
        mana:
          unit.vars?.mana === undefined
            ? undefined
            : [h.mana ?? h.manaMax ?? unit.vars.mana, h.manaMax ?? unit.vars.mana],
        stamina: full(unit.vars?.stamina),
      }),
      exp.bag ?? {},
      t('Bolsa do grupo', 'Party bag'),
    );
  });
  if (looks3d.gambit?.({ heroes, first: 0, history: () => [], onBack })) return;
  const switches = () =>
    members().map((m): GambitSwitch => {
      const on = isAuto(loadGambits(), m.id);
      return {
        member: m.id,
        def: m.cls,
        name: m.name,
        job: m.cls,
        on,
        toggle: () => saveGambits(setAuto(loadGambits(), m.id, !on)),
      };
    });
  heroesWindow(switches, onBack);
}

const full = (n?: number): [number, number] | undefined => (n === undefined ? undefined : [n, n]);

// one member on the 3D screen: its saved lists and switch, its sheet with the gear worn, the pools `pools` gives it
function memberGambit(
  h: Member,
  pools: (unit: UnitDef) => GambitView['pools'],
  bag: Record<string, number>,
  bagName: string,
): GambitHero3d {
  return {
    key: h.member,
    data: () => {
      const unit = withGear(UNIT_DEFS[h.job], loadEquip()[h.member]);
      const saved = loadGambits();
      return {
        name: h.name,
        def: h.def,
        className: unitName(h.job),
        kit: unit.abilities,
        gambit: gambitOf(saved, h.member, h.job),
        auto: isAuto(saved, h.member),
        pools: pools(unit),
        bag,
        bagName,
      };
    },
    save: (g) => saveGambits(setGambit(loadGambits(), h.member, h.job, g)),
    restore: () => saveGambits(restoreGambit(loadGambits(), h.member, h.job)),
    toggleAuto: () => saveGambits(setAuto(loadGambits(), h.member, !isAuto(loadGambits(), h.member))),
  };
}

// what the town's 3D screen reads and changes (town3d/gambit3d.ts): the members `ids` in order, `first` shown first. In
// town the pools are full, with the gear worn, and the bag is the one a descent starts with
export function townGambit(ids: readonly string[], first: string, onBack: () => void): GambitOpen {
  const heroes = group()
    .members.filter((m) => ids.includes(m.id))
    .sort((a, b) => ids.indexOf(a.id) - ids.indexOf(b.id))
    .map((m) =>
      memberGambit(
        { member: m.id, def: m.cls, name: m.name, job: m.cls },
        (unit) => ({ hp: [unit.hp, unit.hp], mana: full(unit.vars?.mana), stamina: full(unit.vars?.stamina) }),
        START_BAG,
        t('Bolsa ao descer', 'Bag at the descent'),
      ),
    );
  return {
    heroes,
    first: Math.max(
      0,
      heroes.findIndex((h) => h.key === first),
    ),
    history: () => [],
    onBack,
  };
}

export function editGambit(h: Member, onBack: () => void, slot: ActionKind = 'main', at = 0, side = false) {
  const g = gambitFor(h);
  const lines = g[slot];
  const here =
    (row: number, list = slot, side = false) =>
    () =>
      editGambit(h, onBack, list, row, side);
  const save = (next: Gambit) => saveGambits(setGambit(loadGambits(), h.member, h.job, next));
  const other = slot === 'main' ? 'bonus' : 'main';
  const HEAD = 2; // the rows above the lines
  const rows: Row[] = [
    {
      name: t(`Lista: ${edit.listName(slot)}`, `List: ${edit.listName(slot)}`),
      sub: t(`Tocar: ver a ${edit.listName(other)}`, `Press: see ${edit.listName(other)}`),
      right: `${lines.length}/${edit.maxLines(slot)}`,
      run: here(0, other),
    },
    {
      name: t(`Postura: ${edit.stanceName(g.stance)}`, `Stance: ${edit.stanceName(g.stance)}`),
      sub: edit.stanceHelp(g.stance),
      run: () =>
        pick(
          t('Postura', 'Stance'),
          STANCES.map((s) => ({ value: s, name: edit.stanceName(s), sub: edit.stanceHelp(s) })),
          g.stance,
          (stance) => save({ ...g, stance }),
          here(1),
        ),
    },
    ...lines.map(
      (l, i): Row => ({
        name: `${i + 1}. ${edit.conditionName(l.when)}`,
        sub: `→ ${edit.actName(l.act)}`,
        run: () => editLine(h, slot, i, here(HEAD + i)),
        other: {
          label: l.on ? t('Ligada', 'On') : t('Desligada', 'Off'),
          run: () => {
            save(edit.toggleLine(g, slot, i));
            here(HEAD + i, slot, true)(); // the cursor stays on the switch
          },
        },
      }),
    ),
  ];
  if (lines.length < edit.maxLines(slot))
    rows.push({
      name: t('+ Nova linha', '+ New line'),
      run: () => {
        save(edit.addLine(g, slot, UNIT_DEFS[h.job].abilities));
        editLine(h, slot, lines.length, here(HEAD + lines.length));
      },
    });
  rows.push({
    name: t('Restaurar o padrão da classe', 'Restore the class preset'),
    confirm: t('Confirmar: troca as duas listas e a postura', 'Confirm: replaces both lists and the stance'),
    run: () => {
      saveGambits(restoreGambit(loadGambits(), h.member, h.job));
      here(0)();
    },
  });
  const title = `Gambit: ${h.name}`;
  listWindow(title, t('Age a 1ª linha que valer', 'The first line that holds acts'), rows, onBack, at, side);
}

function editLine(h: Member, slot: ActionKind, i: number, onBack: () => void, at = 0) {
  const g = gambitFor(h);
  const l = g[slot][i];
  if (!l) return onBack();
  const here =
    (row: number, n = i) =>
    () =>
      editLine(h, slot, n, onBack, row);
  const save = (next: Gambit) => saveGambits(setGambit(loadGambits(), h.member, h.job, next));
  const rows: Row[] = [
    {
      name: t(`Quando: ${edit.conditionName(l.when)}`, `When: ${edit.conditionName(l.when)}`),
      sub: t('Trocar a condição', 'Change the condition'),
      run: () =>
        pick(
          t('Quando', 'When'),
          CONDITIONS.map((c) => ({ value: c, name: edit.conditionName(c) })),
          l.when,
          (when) => save(edit.setLine(g, slot, i, { when })),
          here(0),
        ),
    },
    {
      name: t(`Fazer: ${edit.actName(l.act)}`, `Do: ${edit.actName(l.act)}`),
      sub: t('Trocar a ação', 'Change the action'),
      run: () =>
        pick(
          t('Fazer', 'Do'),
          edit.actionsFor(slot, UNIT_DEFS[h.job].abilities).map((a) => ({ value: a, name: edit.actName(a) })),
          l.act,
          (act) => save(edit.setLine(g, slot, i, { act })),
          here(1),
        ),
    },
  ];
  for (const [by, name] of [
    [-1, t('Subir', 'Move up')],
    [1, t('Descer', 'Move down')],
  ] as const) {
    if (!g[slot][i + by]) continue;
    const row = rows.length;
    rows.push({
      name,
      run: () => {
        save(edit.moveLine(g, slot, i, by));
        here(row, i + by)();
      },
    });
  }
  rows.push({
    name: t('Apagar a linha', 'Delete the line'),
    confirm: t('Confirmar: apagar esta linha', 'Confirm: delete this line'),
    run: () => {
      save(edit.removeLine(g, slot, i));
      onBack();
    },
  });
  const title = t(`${h.name}: linha ${i + 1}`, `${h.name}: line ${i + 1}`);
  listWindow(title, edit.listName(slot), rows, onBack, at);
}

// one choice of a list; the one in use is marked and takes the focus
function pick<T extends string>(
  title: string,
  options: { value: T; name: string; sub?: string }[],
  current: T,
  choose: (value: T) => void,
  onBack: () => void,
) {
  const rows = options.map(
    (o): Row => ({
      name: o.name,
      sub: o.sub,
      right: o.value === current ? t('✓ em uso', '✓ in use') : undefined,
      run: () => {
        choose(o.value);
        onBack();
      },
    }),
  );
  listWindow(
    title,
    '',
    rows,
    onBack,
    options.findIndex((o) => o.value === current),
  );
}
