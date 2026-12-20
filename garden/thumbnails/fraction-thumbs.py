"""Picker thumbnails for the fraction tools after the Dec 20 changes (Will: Fraction
Pieces is circles only; fraction colours are candy pastels, revision 3).

Chromium was not available where this was written, so:
  * Fraction Pieces is a flat drawing laid on the floor at the room's usual angle
    (the same method as native-thumbs.py): one whole circle holding a half, a
    fourth and an eighth, with the ten wedge dispensers on the shelf beneath.
  * Fraction & Decimal Space and Fraction Bars keep their room screenshots, with
    every revision 2 fraction colour swapped for its revision 3 colour and the
    shading kept. Run this once only: the swap reads the old colours.
Replace them with screenshots when convenient.
    python3 garden/thumbnails/fraction-thumbs.py
"""
import math, sys
from pathlib import Path
from PIL import Image, ImageDraw

sys.path.insert(0, str(Path(__file__).resolve().parent))
OUT = Path(__file__).resolve().parent
native = __import__('native-thumbs')
S = native.S

OLD = {2: '#B47AA3', 3: '#8DB596', 4: '#D1AE6C', 5: '#7E93C2', 6: '#CF8E70', 8: '#A898D3', 9: '#8B6A58', 12: '#8C9A4E', 16: '#4F8A8B'}
NEW = {2: '#FF94C6', 3: '#6EDDA0', 4: '#94A8FF', 5: '#FFC8A8', 6: '#D7B4FF', 8: '#8EE8E2', 9: '#FF7C86', 12: '#CDEE8A', 16: '#FFF0B0'}
DENS = [2, 3, 4, 5, 6, 8, 9, 10, 12, 16]
TENTHS = '#64D2FF'
rgb = lambda h: tuple(int(h[i:i + 2], 16) for i in (1, 3, 5))
TABLE, WELL, SHELF, SEAM = (229, 229, 234), (209, 209, 214), (220, 219, 223), (64, 47, 64)


def wedge(d, cx, cy, r, start, frac, colour, seam=True):
    """A sector from `start` turns clockwise from 12 o'clock, `frac` of a turn wide."""
    pts = [(cx, cy)]
    n = max(8, int(160 * frac))
    for i in range(n + 1):
        a = (start + frac * i / n) * 2 * math.pi
        pts.append((cx + r * math.sin(a), cy - r * math.cos(a)))
    d.polygon(pts, fill=colour)
    if seam:
        d.line(pts + [pts[0]], fill=SEAM, width=max(2, int(r * 0.018)))


def fraction_pieces():
    k = 70 * S
    pw, ph = 6.2, 6.4
    flat = Image.new('RGBA', (int(pw * k), int(ph * k)), (0, 0, 0, 0))
    d = ImageDraw.Draw(flat)
    d.rounded_rectangle([0, 0, pw * k, ph * k], radius=0.3 * k, fill=TABLE)
    cx, cy, R = pw / 2 * k, 2.05 * k, 1.55 * k
    d.ellipse([cx - R * 1.06, cy - R * 1.06, cx + R * 1.06, cy + R * 1.06], fill=WELL)
    s = 0
    for den in (2, 4, 8):
        wedge(d, cx, cy, R, s, 1 / den, rgb(NEW[den]))
        s += 1 / den
    # the shelf of dispensers
    x0, x1, y0, y1 = 0.35 * k, (pw - 0.35) * k, 4.0 * k, (ph - 0.3) * k
    d.rounded_rectangle([x0, y0, x1, y1], radius=0.2 * k, fill=SHELF)
    for i, den in enumerate(DENS):
        x = (0.95 + (i % 5) * 1.07) * k
        y = (4.55 + (i // 5) * 0.95) * k
        colour = rgb(TENTHS if den == 10 else NEW[den])
        r = 0.5 * k
        c = 4 * r * math.sin(math.pi / den) / (3 * 2 * math.pi / den)  # centroid from the apex
        wedge(d, x, y + c, r, -0.5 / den, 1 / den, colour)
    native.lay_on_floor(flat, 'fraction-pieces')


def recolour(name, only):
    """Swap the revision 2 colours in `only` for revision 3, matched by hue (screenshots
    wash enamel out, so exact colours drift), keeping each pixel's light and shade."""
    import colorsys
    path = OUT / (name + '.webp')
    im = Image.open(path).convert('RGBA')
    px = im.load()
    hsv = lambda c: colorsys.rgb_to_hsv(*(v / 255 for v in c))
    olds = {den: hsv(rgb(OLD[den])) for den in only}
    changed = 0
    for y in range(im.height):
        for x in range(im.width):
            r, g, b, a = px[x, y]
            if a == 0:
                continue
            h, sat, v = hsv((r, g, b))
            if sat < 0.13 or v < 0.12:
                continue
            best = min(olds, key=lambda den: abs((h - olds[den][0] + 0.5) % 1 - 0.5))
            if abs((h - olds[best][0] + 0.5) % 1 - 0.5) > 0.07:
                continue
            nh, ns, nv = hsv(rgb(NEW[best]))
            # the brightest face of the enamel takes the new colour; shaded faces darken with it
            k = min(1.0, v / max(olds[best][2], 1e-6) * 1.12)
            nr, ng, nb = colorsys.hsv_to_rgb(nh, ns * min(1, sat / max(olds[best][1], 1e-6)) ** 0.3, nv * k)
            px[x, y] = (round(nr * 255), round(ng * 255), round(nb * 255), a)
            changed += 1
    im.save(path, quality=88, method=6)
    print(name, changed, 'pixels recoloured')


if __name__ == '__main__':
    which = sys.argv[1:] or ['fraction-pieces', 'fraction-number-line', 'fraction-lab']
    if 'fraction-pieces' in which:
        fraction_pieces()
    # the number line shows fourths; Fraction Bars shows halves, thirds and fifths
    if 'fraction-number-line' in which:
        recolour('fraction-number-line', [4])
    if 'fraction-lab' in which:
        recolour('fraction-lab', [2, 3, 5])
