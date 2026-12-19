"""Draw the picker thumbnails for the Protractor and the Pan Balance.

Chromium was not available where these two tools were written, so, like the Ten Frame and
Rekenrek pictures, these are drawings in the tools' own colours rather than room screenshots.
Replace them with screenshots when convenient.
    python3 garden/thumbnails/protractor-balance-thumbs.py
"""
import math
from pathlib import Path
from PIL import Image, ImageDraw, ImageFilter, ImageFont

OUT = Path(__file__).resolve().parent
S = 4  # supersample
W, H = 360, 220
FONT = Path(__file__).resolve().parent.parent / 'vendor' / 'Lexend.woff2'

BEAD, BEAD_DARK, BEAD_LIGHT = (214, 215, 219), (150, 152, 158), (246, 246, 248)
INK = (38, 40, 46)
BLACK, WHITE, BRASS, BRASS_DARK = (29, 29, 31), (245, 245, 247), (201, 162, 74), (138, 101, 22)
STEEL, STEEL_DARK = (212, 214, 218), (142, 145, 152)
SHADE = (65, 105, 225, 46)


def font(px):
    for name in ('DejaVuSans-Bold.ttf', 'Arial Bold.ttf'):
        try:
            return ImageFont.truetype(name, int(px))
        except OSError:
            pass
    return ImageFont.load_default()


def shadow_under(img, box, alpha=70, blur=9):
    mask = Image.new('L', img.size, 0)
    ImageDraw.Draw(mask).ellipse(box, fill=alpha)
    mask = mask.filter(ImageFilter.GaussianBlur(blur * S))
    sh = Image.new('RGBA', img.size, (40, 36, 30, 0))
    sh.putalpha(mask)
    return Image.alpha_composite(sh, img)


def protractor():
    img = Image.new('RGBA', (W * S, H * S), (0, 0, 0, 0))
    d = ImageDraw.Draw(img)
    cx, cy, R = 180 * S, 192 * S, 165 * S
    band = R / 6
    # the band, the bar and the hub, in bead metal with a soft highlight
    d.pieslice([cx - R, cy - R, cx + R, cy + R], 180, 360, fill=BEAD, outline=BEAD_DARK, width=S)
    d.pieslice([cx - (R - band), cy - (R - band), cx + (R - band), cy + (R - band)], 180, 360, fill=(0, 0, 0, 0))
    d.rectangle([cx - R, cy, cx + R, cy + band * 0.45], fill=BEAD, outline=BEAD_DARK, width=S)
    d.arc([cx - R + 3 * S, cy - R + 3 * S, cx + R - 3 * S, cy + R - 3 * S], 200, 300, fill=BEAD_LIGHT, width=3 * S)
    # the shaded angle between the black and white arms
    shade = Image.new('RGBA', img.size, (0, 0, 0, 0))
    ImageDraw.Draw(shade).pieslice([cx - (R - band), cy - (R - band), cx + (R - band), cy + (R - band)], 360 - 55, 360 - 1, fill=SHADE)
    img = Image.alpha_composite(img, shade)
    d = ImageDraw.Draw(img)
    for deg in range(0, 181):
        a = math.radians(deg)
        ln = 0.42 if deg % 10 == 0 else 0.3 if deg % 5 == 0 else 0.2
        r1, r2 = R - S, R - ln * band
        d.line([cx + r1 * math.cos(a), cy - r1 * math.sin(a), cx + r2 * math.cos(a), cy - r2 * math.sin(a)], fill=INK, width=S * (2 if deg % 10 == 0 else 1))
    f = font(band * 0.3)
    for deg in range(0, 181, 30):
        a = math.radians(deg)
        r = R - 0.72 * band
        d.text((cx + r * math.cos(a), cy - r * math.sin(a)), str(deg), fill=INK, font=f, anchor='mm')
    d.line([cx - R, cy, cx + R, cy], fill=INK, width=2 * S)

    # arms: one degree wide, from the centre to the arc
    def arm(deg, colour, outline):
        # drawn two degrees wide so it reads at thumbnail size
        a0, a1 = math.radians(deg - 0.5), math.radians(deg + 1.5)
        pts = [(cx, cy), (cx + R * math.cos(a0), cy - R * math.sin(a0)), (cx + R * math.cos(a1), cy - R * math.sin(a1))]
        d.polygon(pts, fill=colour, outline=outline)

    arm(0.5, BLACK, BLACK)
    arm(55, WHITE, BEAD_DARK)
    arm(130, BRASS, BRASS_DARK)
    hr = 9 * S
    d.ellipse([cx - hr, cy - hr, cx + hr, cy + hr], fill=BEAD, outline=BEAD_DARK, width=S)
    d.ellipse([cx - hr * 0.5, cy - hr * 0.6, cx, cy - hr * 0.1], fill=BEAD_LIGHT)
    img = shadow_under(img, [cx - R * 0.95, cy + band * 0.2, cx + R * 0.95, cy + band * 0.9], alpha=60, blur=5)
    img.resize((W, H), Image.LANCZOS).save(OUT / 'protractor.webp', quality=88, method=6)


def pan_balance():
    img = Image.new('RGBA', (W * S, H * S), (0, 0, 0, 0))
    d = ImageDraw.Draw(img)
    cx = 180 * S
    piv = 50 * S
    A = 118 * S
    tilt = math.radians(5)  # the left pan, with the apple, is a little heavier
    base_y = 196 * S
    # base, column and beam
    d.rounded_rectangle([cx - 80 * S, base_y - 10 * S, cx + 80 * S, base_y + 4 * S], radius=6 * S, fill=STEEL, outline=STEEL_DARK, width=S)
    d.rectangle([cx - 5 * S, piv, cx + 5 * S, base_y - 10 * S], fill=STEEL, outline=STEEL_DARK, width=S)
    d.arc([cx - 34 * S, piv - 34 * S, cx + 34 * S, piv + 34 * S], 250, 290, fill=STEEL_DARK, width=2 * S)
    lx, ly = cx - A * math.cos(tilt), piv + A * math.sin(tilt) - 0
    rx, ry = cx + A * math.cos(tilt), piv - A * math.sin(tilt)
    ly, ry = piv + A * math.sin(tilt), piv - A * math.sin(tilt)
    d.line([lx, ly, rx, ry], fill=STEEL_DARK, width=9 * S)
    d.line([lx, ly - 2 * S, rx, ry - 2 * S], fill=STEEL, width=4 * S)
    d.line([cx, piv, cx - 30 * S * math.sin(tilt), piv - 30 * S * math.cos(tilt)], fill=INK, width=2 * S)
    d.ellipse([cx - 7 * S, piv - 7 * S, cx + 7 * S, piv + 7 * S], fill=BEAD, outline=STEEL_DARK, width=S)
    hang = 92 * S
    pw = 50 * S
    for (ex, ey) in ((lx, ly), (rx, ry)):
        py = ey + hang
        d.line([ex, ey, ex, ey + 16 * S], fill=STEEL_DARK, width=2 * S)
        d.ellipse([ex - pw * 0.96, ey + 13 * S, ex + pw * 0.96, ey + 19 * S], outline=STEEL_DARK, width=S)
        for k in (-0.95, 0, 0.95):
            d.line([ex + k * pw, ey + 16 * S, ex + k * pw, py], fill=STEEL_DARK, width=S)
        d.chord([ex - pw, py - 12 * S, ex + pw, py + 12 * S], 0, 180, fill=STEEL, outline=STEEL_DARK, width=S)
        d.ellipse([ex - pw, py - 5 * S, ex + pw, py + 5 * S], fill=(228, 230, 234), outline=STEEL_DARK, width=S)
    # an apple on the left pan, brass on the right
    ax, ay = lx, ly + hang
    d.ellipse([ax - 18 * S, ay - 34 * S, ax + 18 * S, ay + 1 * S], fill=(200, 40, 46))
    d.ellipse([ax - 10 * S, ay - 28 * S, ax - 3 * S, ay - 18 * S], fill=(232, 120, 124))
    d.line([ax, ay - 34 * S, ax + 3 * S, ay - 42 * S], fill=(91, 58, 30), width=2 * S)
    d.ellipse([ax + 3 * S, ay - 42 * S, ax + 14 * S, ay - 36 * S], fill=(78, 140, 47))
    bx, by = rx, ry + hang

    def mass(x, y, w):
        h = w * 0.95
        d.rectangle([x - w / 2, y - h, x + w / 2, y], fill=BRASS, outline=BRASS_DARK, width=S)
        d.ellipse([x - w / 2, y - h - w * 0.1, x + w / 2, y - h + w * 0.1], fill=(240, 214, 140), outline=BRASS_DARK, width=S)
        d.rectangle([x - w * 0.12, y - h - w * 0.28, x + w * 0.12, y - h], fill=BRASS)
        d.ellipse([x - w * 0.22, y - h - w * 0.38, x + w * 0.22, y - h - w * 0.2], fill=(240, 214, 140), outline=BRASS_DARK, width=S)

    mass(bx - 11 * S, by + 1 * S, 26 * S)
    mass(bx + 13 * S, by + 1 * S, 18 * S)
    img = shadow_under(img, [cx - 90 * S, base_y - 4 * S, cx + 90 * S, base_y + 12 * S], alpha=80, blur=6)
    img.resize((W, H), Image.LANCZOS).save(OUT / 'pan-balance.webp', quality=88, method=6)


if __name__ == '__main__':
    protractor()
    pan_balance()
