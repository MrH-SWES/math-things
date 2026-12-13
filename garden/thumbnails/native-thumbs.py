"""Draw the picker thumbnails for the two hand-built tools (Ten Frame, Rekenrek).

The other thumbnails are screenshots of the room. Chromium was not available where these
two tools were written, so these are flat drawings laid on the floor at the room's usual
oblique angle, in the tools' own colours. Replace them with screenshots when convenient.
    python3 garden/thumbnails/native-thumbs.py
"""
from pathlib import Path
from PIL import Image, ImageDraw, ImageFilter

OUT = Path(__file__).resolve().parent
S = 4  # supersample
W, H = 360, 220

RED, SILVER, WHITE = (220, 20, 60), (233, 234, 238), (245, 245, 247)
FRAME, DIMPLE, RIM = (164, 168, 177), (112, 116, 125), (201, 204, 211)
TRAY, ROD = (163, 167, 176), (110, 112, 120)


def disc(d, cx, cy, r, colour):
    shade = tuple(int(c * 0.72) for c in colour)
    d.ellipse([cx - r, cy - r, cx + r, cy + r], fill=shade)
    d.ellipse([cx - r, cy - r, cx + r * 0.9, cy + r * 0.9], fill=colour)
    hl = tuple(min(255, c + 70) for c in colour)
    d.ellipse([cx - r * 0.55, cy - r * 0.6, cx - r * 0.05, cy - r * 0.15], fill=hl)


def coeffs(dst, src):
    import numpy as np
    rows, rhs = [], []
    for (x, y), (u, v) in zip(dst, src):
        rows += [[x, y, 1, 0, 0, 0, -u * x, -u * y], [0, 0, 0, x, y, 1, -v * x, -v * y]]
        rhs += [u, v]
    return np.linalg.solve(np.array(rows, float), np.array(rhs, float)).tolist()


def lay_on_floor(flat, name):
    """Perspective-map a top view onto the floor as the room's camera sees it."""
    w, h = flat.size
    dst = [(0.16 * W * S, 0.20 * H * S), (0.90 * W * S, 0.07 * H * S), (0.99 * W * S, 0.80 * H * S), (0.05 * W * S, 0.96 * H * S)]
    # a shadow that follows the footprint
    mask = Image.new('L', (W * S, H * S), 0)
    ImageDraw.Draw(mask).polygon([(x + 8 * S, y + 10 * S) for x, y in dst], fill=90)
    mask = mask.filter(ImageFilter.GaussianBlur(7 * S))
    shadow = Image.new('RGBA', (W * S, H * S), (40, 36, 30, 0))
    shadow.putalpha(mask)
    warped = flat.transform((W * S, H * S), Image.PERSPECTIVE, coeffs(dst, [(0, 0), (w, 0), (w, h), (0, h)]), Image.BICUBIC)
    shadow.alpha_composite(warped)
    shadow.resize((W, H), Image.LANCZOS).save(OUT / (name + '.webp'), quality=88, method=6)


def ten_frame():
    pw, ph = 5.8, 2 * 2.8 + 0.5
    k = 62 * S
    flat = Image.new('RGBA', (int(pw * k), int(ph * k)), (0, 0, 0, 0))
    d = ImageDraw.Draw(flat)
    spots = []
    y0 = 0.0
    for _ in range(2):
        d.rounded_rectangle([0, y0 * k, pw * k, (y0 + 2.8) * k], radius=0.16 * k, fill=FRAME)
        for r in range(2):
            for c in range(5):
                spots.append((int((0.4 + c + 0.5) * k), int((y0 + 0.4 + r + 0.5) * k)))
        y0 += 3.3
    for i, (x, y) in enumerate(spots):
        rr = 0.48 * k
        d.ellipse([x - rr, y - rr, x + rr, y + rr], fill=DIMPLE, outline=RIM, width=int(0.05 * k))
    # seven counters: five in the first frame (red), two silver in the second
    for i in range(5):
        disc(d, *spots[i], 0.45 * k, RED)
    for i in (10, 11, 13):
        disc(d, *spots[i], 0.45 * k, SILVER)
    for i in (5, 6):
        disc(d, *spots[i], 0.45 * k, RED)
    lay_on_floor(flat, 'ten-frame')


def rekenrek():
    import math
    R = (3 / (4 * math.pi)) ** (1 / 3)  # a bead is a whole sphere of volume 1
    bp, pitch = 2 * R + 0.04, 2 * R + 0.3  # bead pitch along a rod, rod pitch
    L, rows = 14 * bp, 4
    k = 34 * S * 14 / L  # keep the picture the same size as the tool grows
    pw, ph = L + 1.6, (rows - 1) * pitch + 2 * (R + 0.2)
    flat = Image.new('RGBA', (int(pw * k), int(ph * k)), (0, 0, 0, 0))
    d = ImageDraw.Draw(flat)
    d.rounded_rectangle([0, 0, pw * k, ph * k], radius=0.25 * k, fill=TRAY)
    left = [4, 7, 0, 10]
    for r in range(rows):
        y = (R + 0.2 + r * pitch) * k
        d.rounded_rectangle([0.55 * k, y - 0.07 * k, (pw - 0.55) * k, y + 0.07 * k], radius=0.07 * k, fill=ROD)
        for x in (0.62, pw - 0.62):
            d.rectangle([(x - 0.15) * k, y - R * 0.7 * k, (x + 0.15) * k, y + R * 0.7 * k], fill=(92, 92, 96))
        for i in range(10):
            slot = (i + 0.5) * bp if i < left[r] else L - (10 - i) * bp + 0.5 * bp
            first_five = i < 5
            red = first_five if r < 5 else not first_five
            disc(d, (0.8 + slot) * k, y, R * k, RED if red else WHITE)
    lay_on_floor(flat, 'rekenrek')


if __name__ == '__main__':
    import sys
    which = sys.argv[1:] or ['ten-frame', 'rekenrek']
    if 'ten-frame' in which:
        ten_frame()
    if 'rekenrek' in which:
        rekenrek()
