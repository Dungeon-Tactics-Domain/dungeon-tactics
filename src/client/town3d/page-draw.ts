// The drawing of a town page (page.ts) as meshes of the shared 3D layer: its paper, flat fills, texts, faces and pictures,
// under them a plate per button, and the colours of all of it (split from town3d.ts)
import {
  CanvasTexture,
  type Group,
  Mesh,
  NearestFilter,
  ShaderMaterial,
  type Texture,
  TextureLoader,
  Vector4,
} from 'three';
import { battleFace } from '../battle-face.ts';
import { GLYPH_PX, type GlyphKey, glyphPixels } from '../gambit-glyphs.ts';
import { atlasCell } from '../icons.ts';
import { portraitUrl } from '../markers.ts';
import { ATLAS_URL, cellUv } from '../ui3d/atlas.ts';
import type { Ui3dLayer } from '../ui3d/layer.ts';
import { pageText, textPx } from '../ui3d/layout.ts';
import { bandMaterial, paintTexture, paperMaterial, QUAD, QUAD_VERT, quad, type Rgb } from '../ui3d/panel.ts';
import { dropText, textMesh, textWidth } from '../ui3d/text.ts';
import { FACE_FRAG } from './map-draw.ts';
import type { Box, Glyph, Hit, Ink, Item, Page, Tone } from './page.ts';

const rgb = (hex: string): Rgb => [1, 3, 5].map((i) => Number.parseInt(hex.slice(i, i + 2), 16) / 255) as Rgb;

// a drawn piece: its full opacity and, inside the list, its row
export interface Part {
  mesh: Mesh;
  a: number;
  row?: number;
}
export interface Drawn {
  parts: Part[];
  plates: { mesh: Mesh; hit: Hit }[];
  more: Mesh[]; // the list's ▲ and ▼, shown while there is more list past that edge
}
// where the reference lands on the page (townFrame): its scale across and down, and a box of it in page px
export interface Frame {
  s: number;
  sy: number;
  box(b: Box): Box;
}

export class PageDraw {
  readonly lit: Record<'gold' | 'picked' | 'plate' | 'paper' | 'band', Rgb>; // the plates' colours, set each frame
  private readonly inks: Record<Ink, string>;
  private readonly tones: Record<Tone, Rgb>;
  private readonly paint = paintTexture();
  private readonly pictures = new Map<string, Texture>();

  // what scrolls goes in `list`, the rest in `flat`
  constructor(
    private readonly layer: Ui3dLayer,
    private readonly flat: Group,
    private readonly list: Group,
  ) {
    const css = getComputedStyle(layer.root);
    const token = (name: string) => css.getPropertyValue(`--ui3d-${name}`).trim();
    const { theme } = layer;
    this.inks = {
      ink: theme.ink,
      soft: theme.inkSoft,
      off: theme.inkOff,
      light: token('result-text'),
      dim: token('result-soft'),
      gold: token('result-title'),
      up: token('town-up'),
      down: token('town-down'),
    };
    this.tones = {
      veil: rgb(token('result-veil')),
      bar: rgb(token('result-band')),
      plate: rgb(token('result-plate')),
      line: rgb(token('result-line')),
      band: theme.band,
      track: rgb(token('town-track')),
      hp: rgb(token('town-hp')),
      mp: rgb(token('town-mp')),
      sp: rgb(token('town-sp')),
      stat: rgb(token('town-stat')),
      shade: theme.shade,
      lit: theme.lit,
      edge: theme.edge,
      foe: rgb(token('gambit-foe')),
      ally: rgb(token('gambit-ally')),
      self: rgb(token('gambit-self')),
      foeTint: rgb(token('gambit-foe-tint')),
      allyTint: rgb(token('gambit-ally-tint')),
      selfTint: rgb(token('gambit-self-tint')),
    };
    this.lit = {
      gold: rgb(token('town-gold')),
      picked: rgb(token('town-picked')),
      plate: this.tones.plate,
      paper: theme.lit,
      band: theme.band,
    };
  }

  build(page: Page | undefined, frame: Frame): Drawn {
    const out: Drawn = { parts: [], plates: [], more: [] };
    const { layer } = this,
      { s, sy } = frame;
    const add = (mesh: Mesh, order: number, a = 1, row?: number) => {
      mesh.renderOrder = order;
      (row === undefined ? this.flat : this.list).add(mesh);
      out.parts.push({ mesh, a, row });
      return mesh;
    };
    const band = (b: Box, c: Rgb) => quad(bandMaterial(b.w, b.h, s, c), b.x, b.y, b.w, b.h, 0);
    const draw = (it: Item) => {
      if (it.k === 'paper') {
        const b = frame.box(it.box),
          pad = 44 * s;
        const mat = paperMaterial(this.paint, layer.theme, {
          w: b.w,
          h: b.h,
          pad,
          unit: s,
          head: it.head && (it.head * sy) / s,
          seed: it.box.x,
        });
        return add(quad(mat, b.x - pad, b.y - pad, b.w + 2 * pad, b.h + 2 * pad, 0), 61, 1, it.row);
      }
      if (it.k === 'fill')
        return add(band(frame.box(it.box), this.tones[it.tone]), it.tone === 'veil' ? 60 : 63, it.a, it.row);
      if (it.k === 'face') return add(this.face(it.def, frame.box(it.box), frame), 64, 1, it.row);
      if (it.k === 'icon') {
        const cell = atlasCell(it.ability);
        if (!cell) return; // an ability with no picture yet: its name beside it says it
        const uv = new Vector4();
        const sized = (w: number, h: number) => uv.set(...cellUv(cell, w, h));
        return add(this.picture(ATLAS_URL, uv, sized, frame.box(it.box), frame), 64, it.a, it.row);
      }
      if (it.k === 'glyph') {
        const whole = new Vector4(0, 0, 1, 1);
        return add(
          this.picture(this.glyph(it), whole, () => {}, frame.box(it.box), frame),
          64,
          it.a,
          it.row,
        );
      }
      if (!it.str && !it.keys) return;
      const px = textPx(it.size, s),
        font = layer.theme.font;
      // a line past `max` breaks in two on a tablet where the item gives a height, rather than shrinking under 14 px
      const fold = !!(pageText() && it.max && it.maxH && textWidth(it.str, px, font) > it.max * s),
        wrap = it.wrap ?? (fold ? it.max : undefined);
      const m = textMesh(
        it.keys ? layer.keysLine(it.keys) : it.str,
        { size: px, color: this.inks[it.ink], font, width: wrap && wrap * s, line: wrap && px * 1.3 },
        layer.dpr,
      );
      m.scale.multiplyScalar(
        Math.min(1, ((it.max ?? Infinity) * s) / m.scale.x, ((it.maxH ?? Infinity) * sy) / m.scale.y),
      );
      const at = frame.box({ x: it.x, y: it.y, w: 0, h: 0 });
      const left = it.align === 'r' ? at.x - m.scale.x : it.align === 'c' ? at.x - m.scale.x / 2 : at.x;
      m.position.set(left + m.scale.x / 2, -(at.y + (it.wrap && !it.mid ? m.scale.y / 2 : 0)), 0);
      add(m, 64, 1, it.row);
    };
    // each button's plate first: lit by the frame for the one in focus and the picked one
    for (const hit of page?.hits ?? [])
      out.plates.push({ hit, mesh: add(band(frame.box(hit.box), this.lit.plate), 62, 1, hit.row) });
    page?.items.forEach(draw);
    const L = page?.list;
    if (L && L.rows * L.rowH > L.box.h + 1) {
      const x = L.box.x + L.box.w - 26;
      draw({ k: 'text', str: '▲', x, y: L.box.y + 16, size: 20, ink: 'soft', align: 'c' });
      draw({ k: 'text', str: '▼', x, y: L.box.y + L.box.h - 16, size: 20, ink: 'soft', align: 'c' });
      out.more = out.parts.slice(-2).map((p) => p.mesh);
    }
    return out;
  }

  // the pieces of a page no longer shown; called after the new ones are made, so a text both show keeps its texture
  drop(parts: Part[]) {
    for (const { mesh } of parts) {
      if (mesh.userData.label) dropText(mesh);
      else {
        mesh.removeFromParent();
        (mesh.material as ShaderMaterial).dispose();
      }
    }
  }

  // a unit's painted face on its neutral frame, else the top of its rendered portrait
  private face(def: string, b: Box, frame: Frame) {
    const f = battleFace(def),
      url = f ? `/chars/${f.sheet}` : portraitUrl(def),
      uv = new Vector4(0, 0, f ? 1 / f.frames : 1, 1);
    const sized = (w: number, h: number) => {
      if (!f && h > w) uv.set(0, 1 - w / h, 1, w / h);
    };
    return this.picture(url, uv, sized, b, frame);
  }

  // one of our pictures painted on a canvas of its own size, kept by name, tint and fill
  private glyph({ name, tint, level = 1 }: Glyph) {
    const key = `glyph:${name}:${tint}:${level}`;
    if (!this.pictures.has(key)) {
      const canvas = document.createElement('canvas');
      canvas.width = canvas.height = GLYPH_PX;
      const pen = canvas.getContext('2d')!,
        { edge, lit, band, foe, stat } = this.tones;
      const paints: Record<Exclude<GlyphKey, '.'>, Rgb> = {
        k: edge,
        w: lit,
        s: rgb(this.inks.off),
        e: band,
        g: stat,
        r: foe,
        x: this.tones[tint],
      };
      glyphPixels(name, level).forEach((row, y) => {
        row.forEach((c, x) => {
          if (c === '.') return;
          pen.fillStyle = `rgb(${paints[c].map((v) => Math.round(v * 255)).join(' ')})`;
          pen.fillRect(x, y, 1, 1);
        });
      });
      const tex = new CanvasTexture(canvas);
      tex.magFilter = NearestFilter; // pixel art, kept crisp
      this.pictures.set(key, tex);
    }
    return key;
  }

  // a square cut from a picture (`uv`), `sized` once the picture's size is known
  private picture(url: string, uv: Vector4, sized: (w: number, h: number) => void, b: Box, frame: Frame) {
    const mat = new ShaderMaterial({
      vertexShader: QUAD_VERT,
      fragmentShader: FACE_FRAG,
      transparent: true,
      depthTest: false,
      depthWrite: false,
      uniforms: { uMap: { value: null }, uUv: { value: uv }, uAlpha: { value: 1 } },
    });
    const crop = (tex: Texture) => {
      const { width, height } = tex.image as HTMLImageElement;
      sized(width, height);
      this.layer.wake();
    };
    // one texture per picture; one asked for while its picture still loads is fitted when it lands
    let tex = this.pictures.get(url);
    // no rendered portrait (Fernando's monsters, Nov 29): an empty face, not a request for a missing file
    if (!tex && url) {
      const made = (tex = new TextureLoader().load(url, () => made.dispatchEvent({ type: 'ready' } as never)));
      if (url === ATLAS_URL) made.magFilter = NearestFilter; // pixel art, kept crisp
      this.pictures.set(url, tex);
    }
    if (tex?.image) crop(tex);
    else tex?.addEventListener('ready' as never, () => crop(tex!));
    mat.uniforms.uMap.value = tex ?? null;
    const m = new Mesh(QUAD, mat);
    m.scale.set(b.w, (b.h * frame.s) / frame.sy, 1); // not stretched down with the window (townFrame)
    m.position.set(b.x + b.w / 2, -(b.y + b.h / 2), 0);
    return m;
  }

  dispose() {
    this.paint.dispose();
    for (const tex of this.pictures.values()) tex.dispose();
  }
}
