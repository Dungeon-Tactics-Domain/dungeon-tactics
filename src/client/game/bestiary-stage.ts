// Debug › Bestiary's 3D stage (Fernando, Nov 29): one renderer of its own on a patch of the game's crypt, one or two
// panes (compare: two viewports of the same canvas sharing the camera, the clip and the time), the playback clock
// (pause, frame step, scrub, repeat, speed) and the facts measured from each loaded GLB. The window is bestiary-view.ts.
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { parseGrid } from '../../shared/battle/grid.ts';
import { type Ambience, loadAmbience } from '../ambience.ts';
import { clipAfter, type ModelFacts } from '../bestiary.ts';
import { LOOK } from '../scene/board-looks.ts';
import { SceneLights } from '../scene/lights.ts';
import { STEP } from '../scene/space.ts';
import { letGo, prepare } from '../three-util.ts';

const N = 5; // tiles of crypt floor around the monster
const TALL = 1.1; // every model fitted to this height in tiles, whatever scale its GLB was made in
const HOME = new THREE.Vector3(2.6, STEP + 1.6, 2.6);
const AIM = new THREE.Vector3(0, STEP + TALL / 2, 0);
const PAD_DEAD = 0.25; // the right stick turns the model past this; less is the stick's rest noise
const PAD_TURN = 2.4; // radians a second at full tilt: a full turn in under 3 s
const ZOOM_STEP = 1.15; // one press of Q or E, as in battle (keyboard.ts)

export interface Loaded {
  root: THREE.Object3D;
  mixer: THREE.AnimationMixer;
  clips: THREE.AnimationClip[];
  facts: ModelFacts;
}

export class BestiaryStage {
  compare = false;
  time = 0;
  playing = true;
  repeat = true;
  speed = 1;
  readonly sides: (Loaded | null)[] = [null, null];
  private readonly actions: (THREE.AnimationAction | null)[] = [null, null];
  private readonly renderer: THREE.WebGLRenderer;
  private readonly scene = new THREE.Scene();
  private readonly lights: SceneLights;
  private readonly camera = new THREE.PerspectiveCamera(35, 1, 0.05, 200);
  private readonly orbit: OrbitControls;
  private readonly loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder); // the game's models are meshopt-compressed
  private readonly cache = new Map<string, Promise<Loaded | null>>(); // each file loads once while the window is open
  private readonly roots = new Set<THREE.Object3D>(); // every model loaded: only the pane's own shows while it draws
  private readonly clock = new THREE.Clock();
  private ambience: Ambience | null = null;
  private gone = false;

  // `input`: the element the mouse drags and wheels over (the stage's focus stop); `live`: false once the window is
  // gone (the next frame frees everything); `top`: the window is the topmost, so the pad's stick is its own
  constructor(
    private readonly canvas: HTMLCanvasElement,
    input: HTMLElement,
    private readonly live: () => boolean,
    private readonly top: () => boolean,
    private readonly onTick: () => void,
  ) {
    // a perspective scene with shadows under the mouse's orbit, which neither the battle's renderer (drawing the battle
    // under the window) nor the orthographic HUD layer can host
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
    this.renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
    this.renderer.shadowMap.enabled = true;
    this.scene.background = new THREE.Color(); // the crypt mood sets it (Ambience.setDaylight)
    this.lights = new SceneLights(this.scene);
    this.camera.position.copy(HOME);
    this.orbit = new OrbitControls(this.camera, input);
    this.orbit.target.copy(AIM);
    this.orbit.enableDamping = true;
    this.crypt();
    this.renderer.setAnimationLoop(() => this.frame());
  }

  // the crypt: the game's surroundings round an N x N floor of its stone blocks (LOOK.stone), tops at level 0
  private crypt() {
    const grid = parseGrid(Array(N).fill('.'.repeat(N)), Array(N).fill('0'.repeat(N)));
    void Promise.all([
      loadAmbience(grid, 'crypt'),
      this.loader.loadAsync(`/models/${LOOK.stone.top}.gltf`),
      this.loader.loadAsync(`/models/${LOOK.stone.side}.gltf`),
    ]).then(([a, top, side]) => {
      if (this.gone) return a.dispose();
      this.ambience = a;
      this.lights.remount(a);
      for (let i = 0; i < N; i++)
        for (let j = 0; j < N; j++) {
          const x = i - N / 2 + 0.5,
            z = j - N / 2 + 0.5;
          this.block(top.scene, x, z, 0, STEP);
          this.block(side.scene, x, z, -1, 0);
        }
    });
  }
  // a block piece stretched to one tile wide and from `low` to `high`
  private block(src: THREE.Object3D, x: number, z: number, low: number, high: number) {
    const o = prepare(src.clone());
    const s = new THREE.Box3().setFromObject(src).getSize(new THREE.Vector3());
    o.scale.set(1 / s.x, (high - low) / s.y, 1 / s.z);
    const b = new THREE.Box3().setFromObject(o);
    o.position.set(x - (b.min.x + b.max.x) / 2, low - b.min.y, z - (b.min.z + b.max.z) / 2);
    this.scene.add(o);
  }

  // a file, read whole so its size is the bytes that came (no header to trust); null: it could not be read
  load(file: string): Promise<Loaded | null> {
    let p = this.cache.get(file);
    if (!p) this.cache.set(file, (p = this.read(file)));
    return p;
  }
  private async read(file: string): Promise<Loaded | null> {
    try {
      const res = await fetch(`/${file}`);
      if (!res.ok) return null;
      const bytes = await res.arrayBuffer();
      const g = await this.loader.parseAsync(bytes, `/${file.slice(0, file.lastIndexOf('/') + 1)}`);
      if (this.gone) return null; // the window closed while it came: nothing joins a freed scene
      const json = g.parser.json as {
        skins?: { joints: number[] }[];
        meshes?: { primitives: { attributes: { POSITION: number } }[] }[];
        accessors: { count: number }[];
        images?: unknown[];
      };
      const root = g.scene;
      root.traverse((o) => {
        o.castShadow = true;
        if ((o as THREE.SkinnedMesh).isSkinnedMesh) o.frustumCulled = false; // its bind box is not where it moves
      });
      root.scale.setScalar(TALL / new THREE.Box3().setFromObject(root).getSize(new THREE.Vector3()).y);
      const b = new THREE.Box3().setFromObject(root);
      root.position.set(-(b.min.x + b.max.x) / 2, STEP - b.min.y, -(b.min.z + b.max.z) / 2);
      root.visible = false;
      this.roots.add(root);
      this.scene.add(root);
      const facts: ModelFacts = {
        clips: g.animations.map((c) => c.name),
        bones: json.skins?.[0]?.joints.length ?? 0,
        vertices: (json.meshes ?? [])
          .flatMap((m) => m.primitives)
          .reduce((n, p) => n + json.accessors[p.attributes.POSITION].count, 0),
        textures: json.images?.length ?? 0,
        bytes: bytes.byteLength,
      };
      return { root, mixer: new THREE.AnimationMixer(root), clips: g.animations, facts };
    } catch {
      return null;
    }
  }

  // puts a loaded model (or none) on side 0 (A, the single view) or 1 (B), playing the shared clip
  put(side: 0 | 1, m: Loaded | null, clip: string | null) {
    this.sides[side] = m;
    this.play(clip);
  }
  // the clip on each side: the same name where that model has it, else its first
  play(clip: string | null) {
    this.sides.forEach((m, i) => {
      m?.mixer.stopAllAction();
      const name =
        m &&
        clipAfter(
          clip,
          m.clips.map((c) => c.name),
        );
      const c = m?.clips.find((x) => x.name === name);
      this.actions[i] = c ? m!.mixer.clipAction(c).play() : null;
    });
    this.time = Math.min(this.time, this.duration());
  }
  // the time line follows side A's clip
  duration = () => this.actions[0]?.getClip().duration ?? 0;
  // one frame back or forth at `fps`, on the frame grid, paused
  step(dir: -1 | 1, fps: number) {
    this.playing = false;
    this.time = Math.max(0, Math.min(this.duration(), (Math.round(this.time * fps) + dir) / fps));
  }

  // the battle's camera moves: a turn round the model, a zoom (factor > 1 comes closer), back to the start
  turn(rad: number) {
    const off = this.camera.position.clone().sub(this.orbit.target).applyAxisAngle(THREE.Object3D.DEFAULT_UP, rad);
    this.camera.position.copy(this.orbit.target).add(off);
  }
  zoom(factor: number) {
    const off = this.camera.position.clone().sub(this.orbit.target);
    off.setLength(Math.min(12, Math.max(0.8, off.length() / factor)));
    this.camera.position.copy(this.orbit.target).add(off);
  }
  recenter() {
    this.camera.position.copy(HOME);
    this.orbit.target.copy(AIM);
  }
  // the pad's right stick turns the model and its triggers zoom, smoothly (the shoulders change the monster)
  private pad(dt: number) {
    if (!this.top()) return;
    const gp = navigator.getGamepads?.().find((p) => p);
    if (!gp) return;
    const x = gp.axes[2] ?? 0;
    if (Math.abs(x) > PAD_DEAD) this.turn(-x * PAD_TURN * dt);
    const pull = (gp.buttons[6]?.value ?? 0) - (gp.buttons[7]?.value ?? 0);
    if (Math.abs(pull) > 0.1) this.zoom(ZOOM_STEP ** (pull * dt * 6));
  }

  private frame() {
    if (!this.live()) return this.dispose();
    const dt = Math.min(this.clock.getDelta(), 0.1);
    const dur = this.duration();
    if (this.playing && dur > 0) {
      this.time += dt * this.speed;
      if (this.time >= dur) {
        if (this.repeat) this.time %= dur;
        else {
          this.time = dur;
          this.playing = false;
        }
      }
    }
    // a delta of 0 samples the pose at the set time and never wraps it
    this.actions.forEach((a, i) => {
      if (!a) return;
      a.time = Math.min(this.time, a.getClip().duration);
      this.sides[i]!.mixer.update(0);
    });
    this.pad(dt);
    this.ambience?.update(this.clock.elapsedTime * 1000, this.camera);
    this.orbit.update();
    this.draw();
    this.onTick();
  }

  private draw() {
    const w = this.canvas.clientWidth,
      h = this.canvas.clientHeight;
    if (!w || !h) return;
    const r = this.renderer;
    if (r.domElement.width !== Math.floor(w * r.getPixelRatio())) r.setSize(w, h, false);
    const panes = this.compare ? 2 : 1;
    const pw = w / panes;
    this.camera.aspect = pw / h;
    this.camera.updateProjectionMatrix();
    r.setScissorTest(panes > 1);
    for (let i = 0; i < panes; i++) {
      // every other model hides while this pane draws (both sides can be one file)
      for (const o of this.roots) o.visible = false;
      if (this.sides[i]) this.sides[i]!.root.visible = true;
      r.setViewport(i * pw, 0, pw, h);
      r.setScissor(i * pw, 0, pw, h);
      r.render(this.scene, this.camera);
    }
  }

  private dispose() {
    this.gone = true;
    const r = this.renderer;
    r.setAnimationLoop(null);
    this.orbit.dispose();
    void Promise.all(this.cache.values()).then((all) => {
      for (const m of all) m?.mixer.stopAllAction();
    });
    letGo(r, this.scene);
    this.ambience?.dispose();
    this.lights.dispose();
    r.dispose();
    r.forceContextLoss(); // the context goes now, not when the page drops the canvas
  }
}
