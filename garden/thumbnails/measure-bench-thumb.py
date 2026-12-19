"""Draw the picker thumbnail for the Measure Bench.

Chromium was not available where the tool was written, so, like the Protractor and Pan Balance
pictures, this is a drawing in the tool's own materials rather than a room screenshot.
    python3 garden/thumbnails/measure-bench-thumb.py
"""
from pathlib import Path
from PIL import Image, ImageDraw, ImageFilter, ImageFont

OUT = Path(__file__).resolve().parent
S = 4
W, H = 360, 220
INK = (30, 32, 38)
RED_INK = (196, 22, 40)


def font(px):
    for name in ('DejaVuSans-Bold.ttf', 'Arial Bold.ttf'):
        try:
            return ImageFont.truetype(name, int(px))
        except OSError:
            pass
    return ImageFont.load_default()


def shadow(img, box, alpha=60, blur=6):
    mask = Image.new('L', img.size, 0)
    ImageDraw.Draw(mask).rounded_rectangle(box, radius=4 * S, fill=alpha)
    mask = mask.filter(ImageFilter.GaussianBlur(blur * S))
    sh = Image.new('RGBA', img.size, (40, 36, 30, 0))
    sh.putalpha(mask)
    return Image.alpha_composite(img, sh)


def stick(img, x0, y0, length, h, top, bottom, edge, ticks, numbers, caps=None):
    img = shadow(img, [x0 + 2 * S, y0 + 5 * S, x0 + length + 4 * S, y0 + h + 7 * S])
    d = ImageDraw.Draw(img)
    for i in range(h):  # a soft vertical gradient for the material
        t = i / max(1, h - 1)
        c = tuple(int(top[k] + (bottom[k] - top[k]) * t) for k in range(3))
        d.line([x0, y0 + i, x0 + length, y0 + i], fill=c)
    d.rectangle([x0, y0, x0 + length, y0 + h], outline=edge, width=S)
    if caps:
        d.rectangle([x0, y0 - S, x0 + 5 * S, y0 + h + S], fill=caps)
        d.rectangle([x0 + length - 5 * S, y0 - S, x0 + length, y0 + h + S], fill=caps)
    for x, frac, wide in ticks:
        d.line([x0 + x, y0, x0 + x, y0 + frac * h], fill=INK, width=S * (2 if wide else 1))
    f = font(h * 0.3)
    for x, text, colour in numbers:
        d.text((x0 + x, y0 + h * 0.72), text, fill=colour, font=f, anchor='mm')
    return img


def bench():
    img = Image.new('RGBA', (W * S, H * S), (0, 0, 0, 0))
    left = 22 * S
    # the meter stick at the back, maple with brass caps, then the bars, then the steel ruler in front
    mlen = 316 * S
    cm = mlen / 100
    ticks = [(i * cm, 0.55 if i % 10 == 0 else 0.38 if i % 5 == 0 else 0.24, i % 10 == 0) for i in range(101)]
    nums = [(i * cm, str(i), RED_INK) for i in range(10, 100, 10)]
    img = stick(img, left, 30 * S, mlen, 30 * S, (240, 214, 166), (214, 172, 112), (150, 110, 60), ticks, nums, caps=(201, 162, 74))
    d = ImageDraw.Draw(img)
    # bars, from zero
    inch = 316 * S / 39.37
    for i, (colour, n) in enumerate([((220, 20, 60), 9.0), ((65, 105, 225), 16.0), ((232, 160, 46), 12.5)]):
        y = 82 * S + i * 22 * S
        img = shadow(img, [left, y + 3 * S, left + n * inch + 2 * S, y + 17 * S], alpha=50, blur=3)
        d = ImageDraw.Draw(img)
        d.rounded_rectangle([left, y, left + n * inch, y + 14 * S], radius=3 * S, fill=colour)
        d.line([left + 3 * S, y + 3 * S, left + n * inch - 3 * S, y + 3 * S], fill=(255, 255, 255, 110), width=2 * S)
    # a 12 in steel ruler in front, inches at the bars
    rlen = 12 * inch
    ticks = [(k * inch / 4, 0.5 if k % 4 == 0 else 0.34 if k % 2 == 0 else 0.22, k % 4 == 0) for k in range(49)]
    nums = [(i * inch, str(i), INK) for i in range(2, 12, 2)]
    img = stick(img, left, 152 * S, rlen, 34 * S, (246, 247, 249), (160, 166, 175), (110, 115, 124), ticks, nums)
    # the tape measure's yellow case and blade, to the right
    d = ImageDraw.Draw(img)
    bx = left + rlen + 16 * S
    d.rectangle([bx, 168 * S, bx + 58 * S, 178 * S], fill=(244, 194, 27), outline=(170, 128, 10), width=S)
    for k in range(0, 59, 4):
        d.line([bx + k * S, 168 * S, bx + k * S, (172 if k % 8 else 175) * S], fill=INK, width=S)
    cx = bx + 58 * S
    img = shadow(img, [cx, 150 * S, cx + 56 * S, 204 * S], alpha=70)
    d = ImageDraw.Draw(img)
    d.rounded_rectangle([cx, 146 * S, cx + 54 * S, 200 * S], radius=12 * S, fill=(36, 36, 38))
    d.ellipse([cx + 10 * S, 156 * S, cx + 44 * S, 190 * S], fill=(222, 224, 228), outline=(150, 152, 158), width=S)
    d.rectangle([cx + 8 * S, 141 * S, cx + 22 * S, 147 * S], fill=(244, 194, 27))
    return img.resize((W, H), Image.LANCZOS)


bench().save(OUT / 'measure-bench.webp', 'WEBP', quality=90)
print('wrote measure-bench.webp')
