// Debug › Bestiary (Fernando, Nov 29; the layout of the mockup he approved the same day): the monsters in a column,
// each version a tab over the 3D stage, a playback bar, the clips and the game sheet in a column at the right, and a
// side-by-side compare of two versions. A window over the battle: keys and pad go to the window (battle-input.ts skips
// the battle while one is open), the arrows and the d-pad walk straight (the stage is a focus stop), Esc and B close
// it. What it lists and picks is pure (bestiary.ts), the stage bestiary-stage.ts, the pieces bestiary-parts.ts.
import { BESTIARY } from '../../content/bestiary.ts';
import {
  catalogue,
  clipLabel,
  clipRows,
  gameMonsters,
  hasTwins,
  type Pick,
  pickMonster,
  pickVersion,
  rowClip,
  seconds,
} from '../bestiary.ts';
import { choice, dialog } from '../dialog.ts';
import { t } from '../i18n.ts';
import { button, el } from '../icons.ts';
import { hint } from '../key-hints.ts';
import { keyAction } from '../keyboard.ts';
import { optionRow, pick as pickOption } from '../option-row.ts';
import { keyHint, monsterRow, sheet, versionKind } from './bestiary-parts.ts';
import { drawPlates } from './bestiary-plates.ts';
import { BestiaryStage } from './bestiary-stage.ts';

const TURN = Math.PI / 8; // one press of R: an eighth of a half turn, fine enough to line two panes up by eye
const SPEEDS: [number, string][] = [
  [0.25, '¼×'],
  [0.5, '½×'],
  [1, '1×'],
  [2, '2×'],
];

export function openBestiary() {
  const cat = catalogue(gameMonsters(), BESTIARY);
  let pick: Pick = pickMonster(cat, 0);
  let other = 0; // side B's version (compare)
  let clip: string | null = null;
  let at12 = false;
  const sizes = new Map<string, number | null>(); // each version's file size, asked once (HEAD) for its tab
  const entry = () => cat[pick.monster];
  const files = () => [entry().versions[pick.version], entry().versions[other]];

  const ac = new AbortController();
  const canvas = el('canvas', { class: 'bestiary-canvas' });
  const input = button('bestiary-input', [], (e) => (e as MouseEvent).detail === 0 && togglePlay(), {
    'aria-label': t(
      'Palco 3D: arraste para girar, roda para aproximar, Enter toca ou pausa',
      '3D stage: drag to turn, wheel to zoom, Enter plays or pauses',
    ),
  });
  const plates = el('div', { class: 'bestiary-plates', 'aria-live': 'polite' });
  const list = el('nav', { class: 'bestiary-list', 'aria-label': t('Monstros', 'Monsters') });
  const top = el('div', { class: 'bestiary-top' });
  const clips = el('div', { class: 'bestiary-clips' });
  const rate = el('div', { class: 'bestiary-rate' });
  const clipCount = el('span');
  const sheetSlot = el('div', { class: 'bestiary-sheet-slot' });
  const toggle = button('bestiary-toggle', [], () => setCompare(!stage.compare));

  // the playback bar: frame back, play or pause, frame forward, the scrub, Repeat and the speeds
  const playBtn = button('bestiary-play', [], togglePlay);
  const scrub = el('input', {
    type: 'range',
    min: 0,
    max: 1,
    step: 1 / 30,
    value: 0,
    'aria-label': t('Tempo', 'Time'),
  });
  scrub.addEventListener('input', () => {
    stage.playing = false;
    stage.time = Number(scrub.value);
  });
  const clock = el('output', { class: 'bestiary-time' });
  const repeatBtn = button('bestiary-repeat', t('Repetir', 'Repeat'), () => setRepeat(!stage.repeat));
  const speeds = choice(t('Velocidade', 'Speed'), SPEEDS, 1, (s) => {
    stage.speed = s;
  });
  speeds.classList.add('bestiary-speeds');
  const fps = () => (at12 ? 12 : 30); // one frame of the playing clip: its 12 fps twin steps by 1/12 s
  const transport = el(
    'div',
    { class: 'bestiary-transport' },
    button('bestiary-step', '⏮', () => stage.step(-1, fps()), { 'aria-label': t('Quadro anterior', 'Previous frame') }),
    playBtn,
    button('bestiary-step', '⏭', () => stage.step(1, fps()), { 'aria-label': t('Próximo quadro', 'Next frame') }),
    el('div', { class: 'bestiary-scrub' }, scrub, clock),
    repeatBtn,
    el('span', { class: 'bestiary-sep', 'aria-hidden': 'true' }),
    speeds,
  );

  const total = cat.reduce((n, e) => n + e.versions.length, 0);
  const d = dialog(
    'bestiary',
    t('Bestiário', 'Bestiary'),
    [
      el(
        'div',
        { class: 'bestiary-main arrow-walk walk-straight' },
        list,
        el(
          'section',
          { class: 'bestiary-center' },
          top,
          el('div', { class: 'bestiary-stage' }, canvas, input, plates),
          transport,
        ),
        el(
          'aside',
          { class: 'bestiary-side' },
          el(
            'section',
            { class: 'bestiary-anims' },
            el('h3', {}, t('Animações', 'Animations'), clipCount),
            rate,
            clips,
          ),
          sheetSlot,
        ),
      ),
      el(
        'footer',
        { class: 'bestiary-foot' },
        keyHint('move', t('Foco', 'Focus')),
        keyHint('confirm', t('Escolher', 'Choose')),
        keyHint('monster', t('Monstro', 'Monster')),
        keyHint('info', t('Tocar / pausar', 'Play / pause')),
        keyHint('repeat', t('Repetir', 'Repeat')),
        keyHint('status', t('Comparar', 'Compare')),
        el('span', { class: 'grow' }),
        keyHint('cancel', t('Fechar', 'Close')),
      ),
    ],
    {
      note: el(
        'span',
        { class: 'bestiary-sub' },
        t(
          `Ferramenta de desenvolvimento · ${cat.length} monstros · ${total} versões`,
          `Developer tool · ${cat.length} monsters · ${total} versions`,
        ),
      ),
    },
  );
  // the window's ✕ reads as the mockup's Close: its key, the cross and the word
  const close = d.overlay.querySelector<HTMLElement>('.dialog-head > button');
  close?.classList.add('bestiary-close');
  close?.prepend(hint('cancel', 'bestiary-keys'));
  close?.append(` ${t('Fechar', 'Close')}`);
  const isTop = () => [...document.querySelectorAll('.overlay')].at(-1) === d.overlay;
  // the window closes by ✕, Esc, the pad's B or a tap outside: whichever it was, the stage frees itself on its next frame
  const live = () => {
    if (!d.overlay.isConnected) ac.abort();
    return d.overlay.isConnected;
  };
  const stage = new BestiaryStage(canvas, input, live, isTop, tick);

  // a box drawn again keeps the focus it held: on its picked item, else at the same place
  function refill(box: HTMLElement, ...kids: HTMLElement[]) {
    const had = box.contains(document.activeElement);
    const at = [...box.querySelectorAll('button')].indexOf(document.activeElement as HTMLButtonElement);
    box.replaceChildren(...kids);
    if (!had) return;
    const all = [...box.querySelectorAll<HTMLElement>('button, input')];
    (box.querySelector<HTMLElement>('[aria-pressed="true"]') ?? all[Math.min(at, all.length - 1)])?.focus();
  }

  const rows = cat.map((e, i) => monsterRow(e, () => setMonster(i)));
  // the game's enemies, the monsters that left it (Nov 29), then the bestiary's own; an empty group is left out
  const ends = [cat.filter((e) => e.def).length, cat.filter((e) => e.def || e.old).length, cat.length];
  const group = (name: string, from: number, to: number) =>
    to > from
      ? [el('div', { class: 'bestiary-group' }, name, el('span', {}, String(to - from))), ...rows.slice(from, to)]
      : [];
  list.append(
    ...group(t('Inimigos do jogo', 'Game enemies'), 0, ends[0]),
    ...group(t('Monstros antigos', 'Old monsters'), ends[0], ends[1]),
    ...group(t('Só no Bestiário', 'Bestiary only'), ends[1], ends[2]),
  );

  function setMonster(i: number) {
    pick = pickMonster(cat, i);
    other = Math.min(1, entry().versions.length - 1);
    for (const v of entry().versions)
      if (!sizes.has(v.file)) {
        sizes.set(v.file, null);
        void fetch(`/${v.file}`, { method: 'HEAD' })
          .then((r) => Number(r.headers.get('content-length')) || null)
          .then((n) => {
            sizes.set(v.file, n);
            drawTop();
          })
          .catch(() => {});
      }
    rows.forEach((r, j) => r.setAttribute('aria-pressed', String(j === pick.monster)));
    rows[pick.monster].scrollIntoView({ block: 'nearest' });
    drawTop();
    refill(sheetSlot, sheet(entry()));
    void show();
  }

  // the version tabs, or in compare the two ‹ A › ‹ B › rows, and the Compare switch
  function drawTop() {
    const vs = entry().versions;
    toggle.replaceChildren(
      el('span', { class: 'box', 'aria-hidden': 'true' }, stage.compare ? '✓' : ''),
      t('Comparar', 'Compare'),
      hint('status', 'bestiary-keys'),
    );
    toggle.setAttribute('aria-pressed', String(stage.compare));
    const line = (i: number) => `${vs[i].name}\n${versionKind(vs[i], sizes.get(vs[i].file))}`;
    const side = (label: string, get: () => number, set: (i: number) => void) =>
      optionRow(
        pickOption(
          label,
          '',
          vs.map((_, i): [number, string] => [i, line(i)]),
          get,
          (i) => {
            set(i);
            void show();
          },
        ),
        () => {},
      );
    const tabs = stage.compare
      ? [
          side(
            'A',
            () => pick.version,
            (i) => (pick = pickVersion(cat, pick, i)),
          ),
          side(
            'B',
            () => other,
            (i) => (other = i),
          ),
        ]
      : vs.map((v, i) =>
          button(
            'bestiary-tab',
            [
              el('span', { class: 'tab-name' }, v.name),
              el('span', { class: 'tab-kind' }, versionKind(v, sizes.get(v.file))),
            ],
            () => {
              pick = pickVersion(cat, pick, i);
              drawTop();
              void show();
            },
            { 'aria-pressed': String(i === pick.version) },
          ),
        );
    refill(top, el('div', { class: stage.compare ? 'bestiary-pickers' : 'bestiary-tabs' }, ...tabs), toggle);
  }

  let asked = 0; // the last pick: an older download landing late does not take the stage
  async function show() {
    const mine = ++asked;
    const [a, b] = files();
    drawPlates(plates, stage, entry(), [a, b], clip, t('Carregando…', 'Loading…'));
    const [ma, mb] = await Promise.all([stage.load(a.file), stage.compare ? stage.load(b.file) : null]);
    if (mine !== asked || !d.overlay.isConnected) return;
    const names = ma?.clips.map((c) => c.name) ?? [];
    clip = names.includes(clip ?? '') ? clip : (clipRows(names)[0]?.[0] ?? null);
    if (clip && at12) clip = rowClip(clipRows(names).find((r) => r.includes(clip!)) ?? [clip], true);
    stage.put(1, mb, clip);
    stage.put(0, ma, clip);
    drawClips(names);
    drawPlates(plates, stage, entry(), [a, b], clip, ma ? '' : t(`Não encontrado: ${a.file}`, `Not found: ${a.file}`));
  }

  function setClip(name: string) {
    clip = name;
    stage.time = 0;
    stage.playing = true;
    stage.play(name);
    drawClips(stage.sides[0]?.clips.map((c) => c.name) ?? []);
    drawPlates(plates, stage, entry(), files(), clip, '');
  }
  // the clip column: one row per clip and its 12 fps twin, the Rhythm switch picks which one plays
  function drawClips(names: string[]) {
    const all = clipRows(names);
    const twins = hasTwins(names);
    clipCount.textContent =
      all.length === 1 ? t('1 clipe', '1 clip') : t(`${all.length} clipes`, `${all.length} clips`);
    const r = choice(
      t('Ritmo', 'Rhythm'),
      [
        [false, t('Normal', 'Normal')],
        [true, '12 fps'],
      ],
      at12 && twins,
      (v) => {
        at12 = v;
        const row = all.find((x) => x.includes(clip ?? ''));
        if (row) setClip(rowClip(row, at12));
      },
    );
    const twelve = r.querySelectorAll('button')[1];
    if (!twins) twelve.disabled = true;
    refill(
      rate,
      r,
      ...(twins
        ? []
        : [el('p', { class: 'rate-why' }, t('Sem clipes a 12 fps neste arquivo', 'No 12 fps clips in this file'))]),
    );
    const durations = new Map(stage.sides[0]?.clips.map((c) => [c.name, c.duration]));
    refill(
      clips,
      ...all.map((row) => {
        const name = rowClip(row, at12 && twins);
        const on = row.includes(clip ?? '');
        return button(
          'bestiary-clip',
          [
            el('span', { class: 'ic', 'aria-hidden': 'true' }, on ? '♪' : ''),
            el('span', { class: 'clip-name', title: row[0] }, clipLabel(row[0])),
            el('span', { class: 'clip-len' }, seconds(durations.get(name) ?? 0)),
          ],
          () => setClip(name),
          { 'aria-pressed': String(on) },
        );
      }),
    );
  }

  function togglePlay() {
    if (!stage.playing && stage.time >= stage.duration()) stage.time = 0; // played to its end: Play starts over
    stage.playing = !stage.playing;
  }
  function setRepeat(on: boolean) {
    stage.repeat = on;
    repeatBtn.setAttribute('aria-pressed', String(on));
  }
  function setCompare(on: boolean) {
    stage.compare = on;
    drawTop();
    void show();
  }

  // what moves every frame: the scrub, the time and the Play button's word
  let shown = '';
  function tick() {
    const dur = stage.duration();
    const now = `${stage.playing}|${stage.time.toFixed(3)}|${dur}|${fps()}`;
    if (now === shown) return;
    shown = now;
    scrub.max = String(dur || 1);
    scrub.step = String(1 / fps());
    if (document.activeElement !== scrub || stage.playing) scrub.value = String(stage.time);
    clock.textContent = `${seconds(stage.time).replace(' s', '')} / ${seconds(dur)}`;
    playBtn.replaceChildren(
      el('span', { class: 'g', 'aria-hidden': 'true' }, stage.playing ? '❚❚' : '▶'),
      stage.playing ? t('Pausar', 'Pause') : t('Tocar', 'Play'),
    );
  }

  // the window's keys, by the game's own table (keyboard.ts): PgUp and PgDn the monster, R turns, Q and E zoom, F
  // recentres, I plays or pauses, C compares, L repeats; the arrows, Enter and Esc stay with the window (dialog.ts)
  addEventListener(
    'keydown',
    (e) => {
      if (!isTop() || e.defaultPrevented) return;
      const a = keyAction(e);
      if (!a) return;
      if (a.k === 'turns') setMonster(pick.monster + a.dir);
      else if (a.k === 'rotate') stage.turn(a.dir * TURN);
      else if (a.k === 'zoom') stage.zoom(a.factor);
      else if (a.k === 'recenter') stage.recenter();
      else if (e.repeat) return;
      else if (a.k === 'info') togglePlay();
      else if (a.k === 'status') setCompare(!stage.compare);
      else if (a.k === 'fold') setRepeat(!stage.repeat);
      else return;
      e.preventDefault();
    },
    { signal: ac.signal },
  );
  // the pad (dialog.ts padDialog): the shoulders change the monster, X compares, Y plays or pauses
  d.overlay.addEventListener('shoulder', (e) => setMonster(pick.monster + (e as CustomEvent<1 | -1>).detail));
  d.overlay.addEventListener('padkey', (e) => {
    const k = (e as CustomEvent<'status' | 'info'>).detail;
    if (k === 'status') setCompare(!stage.compare);
    else togglePlay();
  });

  setRepeat(true);
  setMonster(0);
}
