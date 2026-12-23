"""Join film.mjs frames into a tile's loop and its still picture, 360 by 220.
    python3 to-loop.py loop <frames folder> <loop.webp> <frames a second> <frame of the still> <still.webp>
    python3 to-loop.py sheet <frames folder> <sheet.png>     a contact sheet at the size of a phone's tile, and below it a Chromebook's"""
import sys
from pathlib import Path
from PIL import Image, ImageChops, ImageDraw
kind, folder, out = sys.argv[1], Path(sys.argv[2]), Path(sys.argv[3])
W, H = 360, 220
FADE = 4  # the last frames melt into the first, so the loop comes round without a jump
CORNER = 16  # a board that runs off the picture gets round corners, like the tile it sits on
files = sorted(folder.glob('*.png'))
def edge(w, h):
    m = Image.new('L', (w * 4, h * 4))
    ImageDraw.Draw(m).rounded_rectangle((0, 0, w * 4 - 1, h * 4 - 1), CORNER * 4 * w // W, fill=255)
    return m.resize((w, h), Image.LANCZOS)
masks = {}
def small(p, size=(W, H)):
    # Colours are weighed by how solid they are, or a clear background would bleed into every edge.
    im = Image.open(p).convert('RGBA').convert('RGBa').resize(size, Image.LANCZOS)
    mask = masks.get(size) or masks.setdefault(size, edge(*size))
    return Image.merge('RGBa', [ImageChops.multiply(c, mask) for c in im.split()])
if kind == 'loop':
    fps, still, picture = int(sys.argv[4]), int(sys.argv[5]), Path(sys.argv[6])
    frames = [small(p) for p in files]
    frames[still].convert('RGBA').save(picture, quality=88, method=6)
    for i in range(FADE):
        k = len(frames) - FADE + i
        frames[k] = Image.blend(frames[k], frames[0], (i + 1) / (FADE + 1))
    # See-through glass and shadow are rounded to fewer steps. That halves the file, and the eye can't tell.
    steps = [255 if a >= 244 else round(a / k) * k for a in range(256) for k in [4 if a < 64 else 8]]
    frames = [f.convert('RGBA') for f in frames]
    for f in frames:
        f.putalpha(f.getchannel('A').point(steps))
    frames[0].save(out, save_all=True, append_images=frames[1:], duration=round(1000 / fps), loop=0, quality=72, alpha_quality=50, method=4, minimize_size=True)
    print(out.name, len(frames), 'frames', round(out.stat().st_size / 1024), 'KB, still', round(picture.stat().st_size / 1024), 'KB')
else:
    cols = min(4, len(files))
    rows = -(-len(files) // cols)
    w, h = 140, 86
    line = max(1, cols * W // (w + 8))
    o = Image.new('RGB', (cols * W, rows * (H + 14) + -(-len(files) // line) * (h + 6)), '#faf9f6')
    d = ImageDraw.Draw(o)
    for i, p in enumerate(files):
        x, y = i % cols * W, i // cols * (H + 14)
        f = small(p).convert('RGBA')
        o.paste(f, (x, y), f)
        d.text((x + 5, y + 2), p.stem.lstrip('0') or '0', fill='#888')
        t = small(p, (w, h)).convert('RGBA')
        o.paste(t, (i % line * (w + 8), rows * (H + 14) + i // line * (h + 6)), t)
    o.save(out)
    print(out)
