"""Puts everything in this folder together into one file: ../index.html

Run:  python src/build.py
"""
import base64
import json
from pathlib import Path

SRC = Path(__file__).resolve().parent


def text(name):
    return (SRC / name).read_bytes().decode("utf-8")


def b64(name):
    return base64.b64encode((SRC / "assets" / name).read_bytes()).decode()


def picture(name):
    return "data:image/webp;base64," + b64(name)


assets = dict(
    sky=picture("sky.webp"),
    skyR=picture("sky_river.webp"),
    treeA=picture("trees_a.webp"),
    treeB=picture("trees_b.webp"),
    reeds=picture("reeds.webp"),
    grass=picture("grass.webp"),
    dirt=picture("dirt.webp"),
    man=json.loads((SRC / "assets" / "sailors.json").read_text()),
    manBin=b64("sailors.bin"),
)

sounds = {
    name: b64("sounds/%s.mp3" % name)
    for name in ["lap", "wash", "gurgle", "wind", "birds", "fx"]
}
sounds["items"] = json.loads((SRC / "assets" / "sounds" / "fx.json").read_text())

parts = {
    "THREE": text("vendor/three.min.js"),
    "ASSETS": "const ASSETS=" + json.dumps(assets) + ";",
    "SOUNDS": "const SOUNDS=" + json.dumps(sounds) + ";",
    "SIM": text("sim.js"),
    "RACE": text("race.js"),
    "GFX": text("gfx.js"),
    "APP": text("app.js"),
}

page = text("page.html")
for key, value in parts.items():
    mark = "/*%s*/" % key
    if page.count(mark) != 1:
        raise SystemExit("page.html must contain %s exactly once" % mark)
    page = page.replace(mark, value)

(SRC.parent / "index.html").write_bytes(page.encode("utf-8"))
print("Wrote index.html,", round(len(page) / 1e6, 1), "MB")
