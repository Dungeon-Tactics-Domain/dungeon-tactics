# The icons of Fernando's monsters' abilities (Nov 29: slime, wolf, mimic, bone boss), each an approved atlas cell
# recoloured to one hue so it keeps the pixel style. Appends the cells to public/ui/fft/atlas-32.png and its .json, in the
# order of ATLAS in src/client/icons.ts. Run once: python scripts/assets/ability-icons-nov29-monsters.py (refuses twice).
import colorsys
import json
import pathlib

from PIL import Image

ROOT = pathlib.Path(__file__).resolve().parents[2] / "public/ui/fft"
PNG, JSON = ROOT / "atlas-32.png", ROOT / "atlas-32.json"
C = 32
# new cell (the ability's Portuguese name, slugged), the cell it is drawn from, its hue (0..1) and saturation
CELLS = [
    ("mordida", "facada", 0.02, 0.75),  # bite: a blood-red blade
    ("respingo", "giro", 0.33, 0.8),  # splatter: a slime-green spin
    ("uivo", "focar", 0.1, 0.8),  # howl: an amber focus
    ("emboscada", "golpe-mortal", 0.78, 0.7),  # ambush: a purple deathblow
    ("agarrar", "escudada", 0.07, 0.6),  # grab: a brown bash
    ("garra-de-ossos", "golpe-pesado", 0.12, 0.2),  # bone claw: a bone-white heavy strike
    ("esmagar", "pancada", 0.12, 0.2),  # crush: a bone-white slam
    ("rugido", "onda-sombria", 0.0, 0.85),  # roar: a red shadow wave
]

atlas = Image.open(PNG).convert("RGBA")
meta = json.loads(JSON.read_text(encoding="utf-8"))
if CELLS[0][0] in meta["icones"]:
    raise SystemExit("already appended")

cols, n = meta["colunas"], len(meta["icones"])
rows = (n + len(CELLS) + cols - 1) // cols
out = Image.new("RGBA", (atlas.width, max(rows * C, atlas.height)))
out.paste(atlas, (0, 0))
for k, (name, source, hue, sat) in enumerate(CELLS):
    i = meta["icones"].index(source)
    x0, y0 = (i % cols) * C, (i // cols) * C
    im = atlas.crop((x0, y0, x0 + C, y0 + C))
    px = im.load()
    for y in range(C):
        for x in range(C):
            r, g, b, a = px[x, y]
            if not a:
                continue
            _, light, _ = colorsys.rgb_to_hls(r / 255, g / 255, b / 255)
            nr, ng, nb = colorsys.hls_to_rgb(hue, light, sat)
            px[x, y] = (round(nr * 255), round(ng * 255), round(nb * 255), a)
    at = n + k
    out.paste(im, ((at % cols) * C, (at // cols) * C))
    meta["icones"].append(name)
out.save(PNG)
JSON.write_text(json.dumps(meta, indent=1, ensure_ascii=False) + "\n", encoding="utf-8")
print("atlas", out.size, "icons", len(meta["icones"]))
