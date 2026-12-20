"""Draw the picker thumbnail for Liquid Volume.

A front view in the tool's own colours, like the Pan Balance picture: the counter with its sink and
faucet, the liter measure full in the sink, the fish tank with two liters in it, the bottle and the
6-liter jug with its liter lines. Every container is drawn at its true size (one unit, 10 cm).
    python3 garden/thumbnails/liquid-volume-thumb.py
"""
from pathlib import Path
from PIL import Image, ImageDraw, ImageFilter

OUT = Path(__file__).resolve().parent
S = 4
W, H = 360, 220
GLASS, EDGE = (222, 240, 250, 70), (128, 150, 164, 255)
WATER = (79, 163, 214, 235)
COUNTER, SINK, STEEL, INK, FRAME = (229, 229, 234, 255), (58, 61, 66, 255), (200, 203, 208, 255), (47, 51, 56, 255), (40, 44, 52, 255)

k = 26.5 * S  # pixels per Garden unit
x0, base = 9 * S, 172 * S  # left of the counter, counter top


def X(u):
    return x0 + u * k


def Z(u):
    return base - u * k


def main():
    im = Image.new('RGBA', (W * S, H * S), (0, 0, 0, 0))
    sh = Image.new('L', (W * S, H * S), 0)
    ImageDraw.Draw(sh).rounded_rectangle([X(0) + 6 * S, Z(0) + 10 * S, X(12.85) + 6 * S, Z(0) + 24 * S], radius=6 * S, fill=110)
    sh = sh.filter(ImageFilter.GaussianBlur(6 * S))
    shadow = Image.new('RGBA', im.size, (40, 36, 30, 0))
    shadow.putalpha(sh)
    im.alpha_composite(shadow)
    d = ImageDraw.Draw(im, 'RGBA')
    # the counter, the sink cut into it, the faucet behind
    d.rounded_rectangle([X(0), Z(0), X(12.85), Z(-0.55)], radius=3 * S, fill=COUNTER, outline=(205, 205, 212, 255), width=S)
    d.rectangle([X(0.3), Z(0) - S, X(3.4), Z(-0.25)], fill=SINK)
    d.rounded_rectangle([X(1.7), Z(4.1), X(1.95), Z(0)], radius=S * 2, fill=STEEL)
    d.rounded_rectangle([X(0.95), Z(4.15), X(1.95), Z(3.9)], radius=S * 2, fill=STEEL)
    d.rounded_rectangle([X(0.9), Z(3.95), X(1.15), Z(3.6)], radius=S, fill=STEEL)
    d.rounded_rectangle([X(1.82), Z(4.45), X(2.9), Z(4.25)], radius=S * 3, fill=STEEL)

    def glass(l, r, top, bottom=0.0, water=0.0, handle=False):
        # PIL replaces pixels rather than blending, so the glass goes down first and the water over it
        d.rounded_rectangle([X(l), Z(top), X(r), Z(bottom)], radius=2 * S, fill=GLASS)
        if water:
            d.rectangle([X(l) + S * 2, Z(bottom + 0.05 + water), X(r) - S * 2, Z(bottom + 0.05)], fill=WATER)
        d.rounded_rectangle([X(l), Z(top), X(r), Z(bottom)], radius=2 * S, outline=EDGE, width=int(1.5 * S))
        if handle:
            m = (top + bottom) / 2
            d.arc([X(r) - 0.35 * k, Z(m + 0.35), X(r) + 0.35 * k, Z(m - 0.35)], -90, 90, fill=EDGE, width=int(2.5 * S))

    # the liter measure, full, in the sink
    glass(1.3, 2.36, 1.05, -0.25, water=1.0, handle=True)
    for i in range(1, 10):
        y = Z(-0.2 + i * 0.1)
        d.line([X(1.4), y, X(1.4) + (0.26 if i == 5 else 0.13) * k, y], fill=INK, width=S)
    # the fish tank, two liters in (a quarter)
    glass(4.0, 8.06, 2.1, 0, water=0.5)
    for z in (0.02, 2.05):
        d.rectangle([X(3.95), Z(z + 0.08), X(8.11), Z(z - 0.02)], fill=FRAME)
    # the water bottle
    d.rounded_rectangle([X(8.55), Z(2.2), X(9.35), Z(0)], radius=6 * S, fill=GLASS, outline=EDGE, width=int(1.5 * S))
    d.polygon([(X(8.55), Z(2.2)), (X(8.8), Z(2.55)), (X(9.1), Z(2.55)), (X(9.35), Z(2.2))], fill=GLASS, outline=EDGE)
    d.rectangle([X(8.85), Z(2.85), X(9.05), Z(2.55)], fill=(43, 76, 140, 255))
    d.rectangle([X(8.55) + S, Z(1.35), X(9.35) - S, Z(0.75)], fill=(244, 244, 246, 255))
    d.rounded_rectangle([X(8.55), Z(2.2), X(9.35), Z(0)], radius=6 * S, outline=EDGE, width=int(1.5 * S))
    # the 6-liter jug, with three liters in it and its liter lines
    glass(10.2, 12.1, 2.5, 0, water=1.27, handle=True)
    for n in range(1, 7):
        z = 0.05 + 2.43 * (n / 6) ** 0.92
        y = Z(z)
        d.line([X(10.45), y, X(10.75), y], fill=INK, width=int(1.5 * S))
    im.resize((W, H), Image.LANCZOS).save(OUT / 'liquid-volume.webp', quality=88, method=6)


main()
