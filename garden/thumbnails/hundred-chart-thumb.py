"""Draw the picker thumbnail for the Hundred Chart.

Chromium was not available where the tool was written, so, like the Ten Frame and Measure Bench
pictures, this is a flat drawing in the tool's own colours laid on the floor at the room's usual
oblique angle. Replace it with a room screenshot when convenient.
    python3 garden/thumbnails/hundred-chart-thumb.py
"""
import importlib.util
from pathlib import Path
from PIL import Image, ImageDraw, ImageFont

OUT = Path(__file__).resolve().parent
spec = importlib.util.spec_from_file_location('native_thumbs', OUT / 'native-thumbs.py')
native = importlib.util.module_from_spec(spec)
spec.loader.exec_module(native)
S = native.S

PLATE, RIM, GROOVE = (217, 219, 224), (200, 203, 209), (85, 88, 95)
TILE, INK, BOLD = (251, 250, 247), (58, 61, 66), (29, 29, 31)
TEAL, PLUM, GOLD = (18, 148, 139), (138, 61, 151), (201, 154, 18)
COVER, KNOB = (207, 210, 215), (142, 145, 151)


def font(px, bold=False):
    names = ('Inter-Bold.otf', 'DejaVuSans-Bold.ttf') if bold else ('Inter-Medium.otf', 'DejaVuSans.ttf')
    for name in names:
        for d in ('/usr/share/fonts/opentype/inter/', '/usr/share/fonts/truetype/dejavu/', ''):
            try:
                return ImageFont.truetype(d + name, int(px))
            except OSError:
                pass
    return ImageFont.load_default()


def chart():
    k = 44 * S  # pixels per Garden unit
    m = 0.4
    side = 10 + 2 * m
    flat = Image.new('RGBA', (int(side * k), int(side * k)), (0, 0, 0, 0))
    d = ImageDraw.Draw(flat)
    d.rounded_rectangle([0, 0, side * k, side * k], radius=0.25 * k, fill=RIM)
    d.rectangle([(m - 0.04) * k, (m - 0.04) * k, (side - m + 0.04) * k, (side - m + 0.04) * k], fill=PLATE)
    d.rectangle([(m + 5 - 0.035) * k, m * k, (m + 5 + 0.035) * k, (side - m) * k], fill=GROOVE)
    d.rectangle([m * k, (m + 5 - 0.035) * k, (side - m) * k, (m + 5 + 0.035) * k], fill=GROOVE)
    regular, bold = font(0.4 * k), font(0.42 * k, True)
    teal = {n for n in range(7, 98, 10)}  # ten more, down a column
    plum = {n for n in range(5, 101, 5)}  # counting by fives
    covered = {34}
    for i in range(100):
        n, r, c = i + 1, i // 10, i % 10
        x0, y0 = (m + c + 0.05) * k, (m + r + 0.05) * k
        d.rounded_rectangle([x0, y0, x0 + 0.9 * k, y0 + 0.9 * k], radius=0.06 * k, fill=TILE)
        cx, cy = x0 + 0.45 * k, y0 + 0.45 * k
        if n in covered:
            d.rounded_rectangle([x0 - 0.02 * k, y0 - 0.02 * k, x0 + 0.92 * k, y0 + 0.92 * k], radius=0.06 * k, fill=COVER, outline=(110, 112, 118), width=S)
            d.ellipse([cx - 0.1 * k, cy - 0.1 * k, cx + 0.1 * k, cy + 0.1 * k], fill=KNOB)
            continue
        f, ink = (bold, BOLD) if n % 10 == 0 else (regular, INK)
        d.text((cx, cy), str(n), font=f, fill=ink, anchor='mm')
        on = [col for col, s in ((TEAL, teal), (PLUM, plum)) if n in s]
        if on:
            layer = Image.new('RGBA', flat.size, (0, 0, 0, 0))
            ld = ImageDraw.Draw(layer)
            rr = 0.38 * k
            span = 360 / len(on)
            for j, col in enumerate(on):
                box = [cx - rr, cy - rr, cx + rr, cy + rr]
                if len(on) == 1:
                    ld.ellipse(box, fill=col + (140,), outline=col + (230,), width=int(0.04 * k))
                else:
                    ld.pieslice(box, -90 + j * span + 2, -90 + (j + 1) * span - 2, fill=col + (150,))
            flat.alpha_composite(layer)
    native.lay_on_floor(flat, 'hundred-chart')


if __name__ == '__main__':
    chart()
