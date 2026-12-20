"""Draw the picker thumbnail for Money.

Chromium is too slow here for a clean room screenshot, so, like the Hundred Chart and Liquid Volume
pictures, this is a flat drawing in the tool's own colours laid on the floor at the room's usual
oblique angle: the cash drawer behind, two felt trays in front, coins in one and bills in the other.
Coins and bills keep their true sizes against each other. Replace it with a room screenshot when
convenient.
    python3 garden/thumbnails/money-thumb.py
"""
import importlib.util
from pathlib import Path
from PIL import Image, ImageDraw

OUT = Path(__file__).resolve().parent
spec = importlib.util.spec_from_file_location('native_thumbs', OUT / 'native-thumbs.py')
native = importlib.util.module_from_spec(spec)
spec.loader.exec_module(native)
S = native.S

STEEL, WELL, DIV = (207, 210, 215), (59, 62, 68), (44, 47, 52)
FELT, ALU = (46, 74, 102), (217, 219, 224)
COPPER, NICKEL, SILVER = (196, 122, 76), (184, 184, 178), (205, 209, 215)
BILLS = [((223, 229, 213), (47, 90, 60)), ((229, 223, 233), (90, 63, 110)), ((237, 224, 207), (138, 74, 31)),
         ((227, 230, 210), (61, 107, 58)), ((236, 219, 224), (139, 58, 82)), ((219, 228, 234), (44, 86, 117))]


def money():
    x0, x1, y0, y1 = -3.92, 3.92, -2.72, 3.38  # the tool's footprint, in Garden units
    k = 46 * S
    flat = Image.new('RGBA', (int((x1 - x0) * k), int((y1 - y0) * k)), (0, 0, 0, 0))
    d = ImageDraw.Draw(flat)
    X = lambda x: (x - x0) * k
    Y = lambda y: (y1 - y) * k  # away from the viewer is up the picture
    box = lambda a, b, c, e: [X(a), Y(e), X(b), Y(c)]
    # the drawer
    d.rounded_rectangle(box(-2.75, 2.75, 0.5, 3.38), radius=0.1 * k, fill=STEEL)
    d.rectangle(box(-2.65, 2.65, 0.6, 3.28), fill=WELL)
    d.rectangle(box(-2.65, 2.65, 1.39, 1.45), fill=DIV)
    w = 5.26 / 6
    for b, (tint, ink) in enumerate(BILLS):
        bx = -2.63 + b * w + w / 2
        if b:
            d.rectangle(box(bx - w / 2 - 0.025, bx - w / 2 + 0.025, 1.48, 3.26), fill=DIV)
        d.rectangle(box(bx - 0.33, bx + 0.33, 1.6, 3.16), fill=tint, outline=ink, width=S)
        d.ellipse(box(bx - 0.18, bx + 0.18, 2.2, 2.56), outline=ink, width=S)
        d.rectangle(box(bx - 0.4, bx + 0.4, 2.68, 2.74), fill=(226, 228, 232))
    cw = 5.26 / 4
    for c, (col, r) in enumerate(((COPPER, 0.095), (NICKEL, 0.106), (SILVER, 0.09), (SILVER, 0.121))):
        cx = -2.63 + c * cw + cw / 2
        if c:
            d.rectangle(box(cx - cw / 2 - 0.025, cx - cw / 2 + 0.025, 0.62, 1.36), fill=DIV)
        for i, (dx, dy) in enumerate(((0, 0), (-0.25, 0.12), (0.22, 0.15), (-0.12, -0.18), (0.26, -0.12), (0.05, 0.22))):
            native.disc(d, X(cx + dx), Y(0.99 + dy), r * k, col)
    # the trays
    for a, b in ((-3.92, -0.1), (0.1, 3.92)):
        d.rounded_rectangle(box(a, b, -2.72, 0.4), radius=0.08 * k, fill=ALU)
        d.rectangle(box(a + 0.16, b - 0.16, -2.56, 0.24), fill=FELT)
    # left: two quarters, three dimes, two nickels, three pennies, row under row
    y = 0.05
    for col, r, n in ((SILVER, 0.121, 2), (SILVER, 0.09, 3), (NICKEL, 0.106, 2), (COPPER, 0.095, 3)):
        for i in range(n):
            native.disc(d, X(-3.62 + r + i * (2 * r + 0.012)), Y(y - r), r * k, col)
        y -= 2 * r + 0.05
    # right: two twenties fanned, a five, two ones fanned
    y = 0.0
    for (tint, ink), n in ((BILLS[3], 2), (BILLS[1], 1), (BILLS[0], 2)):
        for i in range(n):
            a = 0.36 + i * 0.21
            d.rectangle(box(a, a + 1.56, y - 0.663, y), fill=tint, outline=ink, width=S)
            d.ellipse(box(a + 0.6, a + 0.96, y - 0.5, y - 0.16), outline=ink, width=S)
        y -= 0.73
    native.lay_on_floor(flat, 'money')


if __name__ == '__main__':
    money()
