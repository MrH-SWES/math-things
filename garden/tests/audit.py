"""Recheck the v1 roster and flag changes to the source environment for review."""
from pathlib import Path
import re

garden = Path(__file__).resolve().parents[1]
apps = garden.parent / "apps"

# Use the shared rendering setup as evidence. Three alone also finds the
# solids apps, Puzzle Cube and the bundled Prime Altar experiment.
def volume_room(source):
    compact = re.sub(r"\s+", "", source.lower())
    markers = (
        "volumespace", "neutraltonemapping", "pmremgenerator",
        "hemispherelight(0xffffff,0xd6cfc4", "directionallight(0xfff8ee",
        "pcfsoftshadowmap", "#fbfaf8", "#f3f1ed", "#e7e3dc",
    )
    return (all(m in compact for m in markers)
            and re.search(r"fromscene\(newroomenvironment\(\),0?\.04\)", compact)
            and re.search(r"environmentintensity=0?\.36\b", compact))


def roster():
    return set(re.findall(r"""\[\s*['"]([a-z0-9-]+)['"]\s*,""",
                          (garden / "catalog.js").read_text(encoding="utf8")))


three = re.compile(r"WebGLRenderer|RoomEnvironment|three@|\bTHREE\.")
included, excluded = set(), set()
for path in sorted(apps.rglob("*")):
    if path.suffix not in (".html", ".js", ".mjs", ".tsx", ".jsx"):
        continue
    src = path.read_text(encoding="utf8")
    if not three.search(src):
        continue
    slug = path.relative_to(apps).parts[0]
    if volume_room(src):
        included.add(slug)
        print("IN  ", path.relative_to(apps.parent))
    else:
        excluded.add(slug)
        print("OUT ", path.relative_to(apps.parent))

reviewed = {"nets", "puzzle-cube", "slicing-solids", "solids", "prime-altar-preview"}
assert excluded == reviewed, f"Review changes in Three.js candidates: {excluded ^ reviewed}"
# Apps whose source has no Three.js of its own and were built by hand as native Garden tools.
# They share the room, the unit and the camera; they are not evidence about the studio.
native = {"number-line", "ten-frame", "rekenrek", "plates-and-bags", "place-value-blocks-original", "quadrilateral-jig", "fraction-lab"}
for slug in native & roster():
    assert (apps / slug / "index.html").is_file(), slug
    assert slug not in included | excluded, f"{slug} now has its own renderer: review"
assert included | (native & roster()) == roster(), f"Check Garden catalog: {(included | native) ^ roster()}"
instruments = list((garden / "tools").glob("*.js"))
# Prime Altar is intentionally parked but its complete native source is kept.
parked = {"prime-altar"}
assert roster().isdisjoint(parked)
assert roster() | parked == {p.stem for p in instruments}
for path in instruments:
    src = path.read_text(encoding="utf8")
    assert f"apps/{path.stem}/index.html" in src, path
    assert (garden / "thumbnails" / (path.stem + ".webp")).is_file(), path
    assert "export function mount(ctx)" in src, path
    assert not re.search(r"new (?:THREE\.)?(?:WebGLRenderer|Scene|\w+Camera|OrbitControls)\(|"
                         r"requestAnimationFrame\(|<iframe|canvas.addEventListener\(", src), path

print(f"{len(list(apps.rglob('index.html')))} entry points, {len(roster())} Garden tools ({len(native & roster())} native)")
