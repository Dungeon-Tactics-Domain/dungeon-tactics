# The bat's Combo icon (Nov 29: two bites and a stomp), drawn from the approved atlas's Stab cell so it keeps its pixel
# style: the blade in blood red with three claw marks across it. Appends the cell to public/ui/fft/atlas-32.png and its .json.
# Run once: python scripts/assets/ability-icons-nov29.py (it refuses to run twice).
import colorsys
import json
import pathlib

from PIL import Image

ROOT = pathlib.Path(__file__).resolve().parents[2] / "public/ui/fft"
PNG, JSON = ROOT / "atlas-32.png", ROOT / "atlas-32.json"
C = 32
atlas = Image.open(PNG).convert("RGBA")
meta = json.loads(JSON.read_text(encoding="utf-8"))
if "combo" in meta["icones"]:
    raise SystemExit("already appended")

i = meta["icones"].index("facada")
x0, y0 = (i % meta["colunas"]) * C, (i // meta["colunas"]) * C
im = atlas.crop((x0, y0, x0 + C, y0 + C))
px = im.load()
for y in range(C):
    for x in range(C):
        r, g, b, a = px[x, y]
        if not a:
            continue
        _, l, s = colorsys.rgb_to_hls(r / 255, g / 255, b / 255)
        nr, ng, nb = colorsys.hls_to_rgb(0.0, l, min(1, s * 0.8 + 0.45))
        px[x, y] = (round(nr * 255), round(ng * 255), round(nb * 255), a)
# three claw marks, dark outline under a pale stroke, slanting the other way from the blade
for k in range(3):
    for t in range(9):
        x, y = 6 + k * 5 + t // 2, 18 + t
        if x + 1 < C and y < C:
            px[x + 1, y] = (40, 10, 10, 255)
            px[x, y] = (255, 214, 200, 255)

n = len(meta["icones"])
rows = (n + 1 + meta["colunas"] - 1) // meta["colunas"]
out = Image.new("RGBA", (atlas.width, max(rows * C, atlas.height)))
out.paste(atlas, (0, 0))
out.paste(im, ((n % meta["colunas"]) * C, (n // meta["colunas"]) * C))
out.save(PNG)
meta["icones"].append("combo")
JSON.write_text(json.dumps(meta, indent=1, ensure_ascii=False) + "\n", encoding="utf-8")
print("atlas", out.size, "icons", len(meta["icones"]))
