"""Crop a shoot.mjs picture to its tool and write the 360×220 picker thumbnail.
    python3 garden/thumbnails/to-webp.py /tmp/<id>.png <id>"""
import sys
from pathlib import Path
from PIL import Image
src, name = sys.argv[1], sys.argv[2]
im = Image.open(src).convert('RGBA')
bb = im.getchannel('A').point(lambda a: 255 if a > 8 else 0).getbbox()
im = im.crop(bb)
W, H = 360, 220
k = min((W - 12) / im.width, (H - 12) / im.height)
im = im.resize((max(1, round(im.width * k)), max(1, round(im.height * k))), Image.LANCZOS)
out = Image.new('RGBA', (W, H), (0, 0, 0, 0))
out.alpha_composite(im, ((W - im.width) // 2, (H - im.height) // 2))
out.save(Path(__file__).resolve().parent / (name + '.webp'), quality=88, method=6)
