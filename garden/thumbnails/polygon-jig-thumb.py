"""Draw the picker thumbnail for the Polygon Jig: the frosted board, its one-unit grid crossing at the
middle, and a regular hexagon frame with equal-side ticks and equal-angle arcs, in the tool's colours.
Chromium was not available where this was written, so this is a drawing rather than a room screenshot.
    python3 garden/thumbnails/polygon-jig-thumb.py
"""
import math
from pathlib import Path
from PIL import Image, ImageDraw, ImageFilter

OUT = Path(__file__).resolve().parent
S = 4
W, H = 360, 220
ENAMEL, ENAMEL_DARK = (49, 95, 114), (30, 62, 76)
STEEL, STEEL_DARK = (174, 180, 185), (110, 116, 121)
CHALK = (248, 230, 181)
GRID = (73, 61, 42, 52)


def warp(x, y):
    """A gentle perspective: the board seen a little from the left and above."""
    cx, cy = W * S / 2, H * S / 2
    k = 0.93 + 0.06 * (x - cx) / (W * S / 2)  # the right edge comes a little closer
    return cx + (x - cx) * 0.98, cy + (y - cy) * k


def main():
    img = Image.new('RGBA', (W * S, H * S), (0, 0, 0, 0))
    # the frosted pane, with a soft shadow beneath
    bx0, by0, bx1, by1 = 16 * S, 14 * S, (W - 16) * S, (H - 14) * S
    corners = [warp(bx0, by0), warp(bx1, by0), warp(bx1, by1), warp(bx0, by1)]
    sh = Image.new('L', img.size, 0)
    ImageDraw.Draw(sh).polygon([(x + 6 * S, y + 8 * S) for x, y in corners], fill=70)
    sh = sh.filter(ImageFilter.GaussianBlur(7 * S))
    shadow = Image.new('RGBA', img.size, (40, 36, 30, 0))
    shadow.putalpha(sh)
    img = Image.alpha_composite(img, shadow)
    d = ImageDraw.Draw(img)
    d.polygon(corners, fill=(236, 238, 238, 242), outline=(150, 152, 160, 255))
    edge = Image.new('RGBA', img.size, (0, 0, 0, 0))
    ImageDraw.Draw(edge).line(corners[:2], fill=(255, 255, 255, 200), width=2 * S)
    img = Image.alpha_composite(img, edge)
    # one-unit grid, crossing at the middle of the board
    grid = Image.new('RGBA', img.size, (0, 0, 0, 0))
    g = ImageDraw.Draw(grid)
    cell = 18.5 * S
    mx, my = W * S / 2, H * S / 2
    for k in range(-9, 10):
        x = mx + k * cell
        if bx0 < x < bx1:
            g.line([warp(x, by0), warp(x, by1)], fill=GRID, width=S)
    for k in range(-6, 7):
        y = my + k * cell
        if by0 < y < by1:
            g.line([warp(bx0, y), warp(bx1, y)], fill=GRID, width=S)
    img = Image.alpha_composite(img, grid)
    # the hexagon frame, centred on the anchor, flat side down
    n, R = 6, 3.95 * cell
    pts = [warp(mx + R * math.cos(math.pi / 2 - math.pi / n + 2 * math.pi * k / n), my + R * math.sin(math.pi / 2 - math.pi / n + 2 * math.pi * k / n)) for k in range(n)]
    fill = Image.new('RGBA', img.size, (0, 0, 0, 0))
    ImageDraw.Draw(fill).polygon(pts, fill=ENAMEL + (30,))
    img = Image.alpha_composite(img, fill)
    d = ImageDraw.Draw(img)
    for k in range(n):
        a, b = pts[k], pts[(k + 1) % n]
        d.line([a, b], fill=ENAMEL_DARK, width=int(9.5 * S))
        d.line([a, b], fill=ENAMEL, width=int(7 * S))
        d.line([(a[0], a[1] - 1.6 * S), (b[0], b[1] - 1.6 * S)], fill=(92, 140, 160), width=int(1.6 * S))
    # chalk marks: a tick on every side, an arc in every corner
    for k in range(n):
        a, b, p = pts[k], pts[(k + 1) % n], pts[(k - 1) % n]
        m = ((a[0] + b[0]) / 2, (a[1] + b[1]) / 2)
        L = math.dist(a, b)
        ux, uy = (b[0] - a[0]) / L, (b[1] - a[1]) / L
        t = 7 * S
        d.line([(m[0] - uy * t, m[1] + ux * t), (m[0] + uy * t, m[1] - ux * t)], fill=CHALK, width=int(2.2 * S))
        r = 15 * S
        a0 = math.atan2(p[1] - a[1], p[0] - a[0])
        a1 = math.atan2(b[1] - a[1], b[0] - a[0])
        span = (a1 - a0) % (2 * math.pi)
        if span > math.pi:
            a0, a1, span = a1, a0, 2 * math.pi - span
        arc = [(a[0] + r * math.cos(a0 + span * s / 16), a[1] + r * math.sin(a0 + span * s / 16)) for s in range(17)]
        d.line(arc, fill=CHALK, width=int(2 * S), joint='curve')
    # steel joints
    for x, y in pts:
        jr = 7.5 * S
        d.ellipse([x - jr, y - jr, x + jr, y + jr], fill=STEEL, outline=STEEL_DARK, width=S)
        d.ellipse([x - jr * 0.45, y - jr * 0.45, x + jr * 0.45, y + jr * 0.45], fill=(126, 133, 138))
    img.resize((W, H), Image.LANCZOS).save(OUT / 'polygon-jig.webp', quality=88, method=6)


if __name__ == '__main__':
    main()
