// Debug › Bestiary (Fernando, Nov 29): a 3D model viewer, one entry per monster with each version under test, its
// clips by name, orbited with the mouse (drag turns, wheel zooms) on a patch of the game's own crypt (its mood,
// walls, torches and sun from ambience.ts and scene/lights.ts, the crypt floor blocks). A window over the battle:
// keys and pad go to the window (battle-input.ts skips the battle while one is open), Esc and the pad's B close it.
// What it lists and picks is pure (bestiary.ts).
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { BESTIARY } from '../../content/bestiary.ts';
import { parseGrid } from '../../shared/battle/grid.ts';
import { type Ambience, loadAmbience } from '../ambience.ts';
import { catalogue, clipAfter, clipRows, gameMonsters, type Pick, pickMonster, pickVersion } from '../bestiary.ts';
import { choice, dialog } from '../dialog.ts';
import { t } from '../i18n.ts';
import { el } from '../icons.ts';
import { LOOK } from '../scene/board-looks.ts';
import { SceneLights } from '../scene/lights.ts';
import { STEP } from '../scene/space.ts';
import { letGo, prepare } from '../three-util.ts';

const N = 5; // tiles of crypt floor around the monster
const TALL = 1.1; // every model fitted to this height in tiles, whatever scale its GLB was made in

interface Loaded {
  root: THREE.Object3D;
  mixer: THREE.AnimationMixer;
  clips: THREE.AnimationClip[];
}

const clipLabel = (name: string) => (name.endsWith('_12') ? `${name.slice(0, -3)} · 12 fps` : name);

export function openBestiary() {
  const cat = catalogue(gameMonsters(), BESTIARY);
  let pick: Pick = pickMonster(cat, 0);
  let clip: string | null = null;

  const canvas = el('canvas', {
    class: 'bestiary-stage',
    'aria-label': t('Modelo 3D: arraste para girar, roda para aproximar', '3D model: drag to turn, wheel to zoom'),
  });
  const status = el('p', { class: 'bestiary-status', 'aria-live': 'polite' });
  const seal = el(
    'p',
    { class: 'bestiary-seal', hidden: true },
    el('strong', {}, t('Placeholder interno', 'Internal placeholder')),
    ' ',
    t(
      'Textura não comercial (FLUX.2 Klein) e design com referência de jogos de terceiros.',
      'Non-commercial texture (FLUX.2 Klein) and a design that references third-party games.',
    ),
  );
  const slot = { monster: el('div'), version: el('div'), clips: el('div') };
  const d = dialog('bestiary', t('Bestiário', 'Bestiary'), [
    el('div', { class: 'bestiary-view' }, canvas, seal, status),
    el('div', { class: 'arrow-walk' }, slot.monster, slot.version, slot.clips),
  ]);

  // a renderer of its own, freed with the window: a perspective scene with shadows under the mouse's orbit, which
  // neither the battle's renderer (drawing the battle under the window) nor the orthographic HUD layer can host
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
  renderer.shadowMap.enabled = true;
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(); // the crypt mood sets it (Ambience.setDaylight)
  const lights = new SceneLights(scene);
  const camera = new THREE.PerspectiveCamera(35, 1, 0.05, 200);
  camera.position.set(2.6, STEP + 1.6, 2.6);
  const orbit = new OrbitControls(camera, canvas);
  orbit.target.set(0, STEP + TALL / 2, 0);
  orbit.enableDamping = true;
  const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder); // the game's models are meshopt-compressed
  let ambience: Ambience | null = null;

  // the crypt: the game's surroundings round an N x N floor of its stone blocks (LOOK.stone), tops at level 0
  const grid = parseGrid(Array(N).fill('.'.repeat(N)), Array(N).fill('0'.repeat(N)));
  void Promise.all([
    loadAmbience(grid, 'crypt'),
    loader.loadAsync(`/models/${LOOK.stone.top}.gltf`),
    loader.loadAsync(`/models/${LOOK.stone.side}.gltf`),
  ]).then(([a, top, side]) => {
    if (!d.overlay.isConnected) return a.dispose();
    ambience = a;
    lights.remount(a);
    for (let i = 0; i < N; i++)
      for (let j = 0; j < N; j++) {
        const x = i - N / 2 + 0.5,
          z = j - N / 2 + 0.5;
        block(top.scene, x, z, 0, STEP);
        block(side.scene, x, z, -1, 0);
      }
  });
  // a block piece stretched to one tile wide and from `low` to `high`
  function block(src: THREE.Object3D, x: number, z: number, low: number, high: number) {
    const o = prepare(src.clone());
    const s = new THREE.Box3().setFromObject(src).getSize(new THREE.Vector3());
    o.scale.set(1 / s.x, (high - low) / s.y, 1 / s.z);
    const b = new THREE.Box3().setFromObject(o);
    o.position.set(x - (b.min.x + b.max.x) / 2, low - b.min.y, z - (b.min.z + b.max.z) / 2);
    scene.add(o);
  }

  // each file loads once while the window is open; null: it could not be read
  const cache = new Map<string, Loaded | null>();
  async function load(file: string): Promise<Loaded | null> {
    try {
      const g = await loader.loadAsync(`/${file}`);
      const root = g.scene;
      root.traverse((o) => {
        o.castShadow = true;
        if ((o as THREE.SkinnedMesh).isSkinnedMesh) o.frustumCulled = false; // its bind box is not where it moves
      });
      root.scale.setScalar(TALL / new THREE.Box3().setFromObject(root).getSize(new THREE.Vector3()).y);
      const b = new THREE.Box3().setFromObject(root);
      root.position.set(-(b.min.x + b.max.x) / 2, STEP - b.min.y, -(b.min.z + b.max.z) / 2);
      scene.add(root);
      return { root, mixer: new THREE.AnimationMixer(root), clips: g.animations };
    } catch {
      return null;
    }
  }

  let shown: Loaded | null = null;
  let asked = 0; // the last pick: an older download landing late does not take the stage
  async function show() {
    const v = cat[pick.monster].versions[pick.version];
    const mine = ++asked;
    seal.hidden = !v.placeholder;
    status.textContent = t('Carregando…', 'Loading…');
    if (!cache.has(v.file)) cache.set(v.file, await load(v.file));
    if (mine !== asked || !d.overlay.isConnected) return;
    if (shown) shown.root.visible = false;
    shown = cache.get(v.file) ?? null;
    if (!shown) {
      status.textContent = t(`Não encontrado: ${v.file}`, `Not found: ${v.file}`);
      return clipsRow([]);
    }
    shown.root.visible = true;
    const names = shown.clips.map((c) => c.name);
    clip = clipAfter(clip, names);
    play();
    clipsRow(names);
    status.textContent = '';
  }
  function play() {
    if (!shown) return;
    shown.mixer.stopAllAction();
    const c = shown.clips.find((x) => x.name === clip);
    if (c) shown.mixer.clipAction(c).reset().play();
  }

  function monsterRow() {
    slot.monster.replaceChildren(
      choice(
        t('Monstro', 'Monster'),
        cat.map((m, i): [number, string] => [i, m.name]),
        pick.monster,
        (i) => {
          pick = pickMonster(cat, i);
          versionRow();
          void show();
        },
      ),
    );
  }
  function versionRow() {
    slot.version.replaceChildren(
      choice(
        t('Versão', 'Version'),
        cat[pick.monster].versions.map((v, i): [number, string] => [i, v.name]),
        pick.version,
        (i) => {
          pick = pickVersion(cat, pick, i);
          void show();
        },
      ),
    );
  }
  function clipsRow(names: string[]) {
    slot.clips.replaceChildren(
      names.length
        ? choice(
            t('Animação', 'Animation'),
            clipRows(names)
              .flat()
              .map((n): [string, string] => [n, clipLabel(n)]),
            clip,
            (n) => {
              clip = n;
              play();
            },
          )
        : el('p', { class: 'choice-label' }, t('Sem animações', 'No animations')),
    );
  }

  const sized = new ResizeObserver(() => {
    const w = canvas.clientWidth,
      h = canvas.clientHeight;
    if (!w || !h) return;
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
  });
  sized.observe(canvas);

  const clock = new THREE.Clock();
  // the window closes by ✕, Esc, the pad's B or a tap outside: whichever it was, the next frame frees everything
  renderer.setAnimationLoop(() => {
    if (!d.overlay.isConnected) return dispose();
    shown?.mixer.update(Math.min(clock.getDelta(), 0.1));
    ambience?.update(clock.elapsedTime * 1000, camera);
    orbit.update();
    renderer.render(scene, camera);
  });
  function dispose() {
    renderer.setAnimationLoop(null);
    sized.disconnect();
    orbit.dispose();
    for (const m of cache.values()) m?.mixer.stopAllAction();
    letGo(renderer, scene);
    ambience?.dispose();
    lights.dispose();
    renderer.dispose();
    renderer.forceContextLoss(); // the context goes now, not when the page drops the canvas
  }

  monsterRow();
  versionRow();
  void show();
}
