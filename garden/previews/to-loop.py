"""Join film.mjs frames into one looping 360×220 WebP: python3 to-loop.py <frames folder> <out.webp> <fps>"""
import sys
from pathlib import Path
from PIL import Image
folder, out, fps = Path(sys.argv[1]), Path(sys.argv[2]), int(sys.argv[3])
W, H = 360, 220
frames = [Image.open(p).convert('RGBA').resize((W, H), Image.LANCZOS) for p in sorted(folder.glob('*.png'))]
frames[0].save(out, save_all=True, append_images=frames[1:], duration=round(1000 / fps), loop=0, quality=72, method=6, minimize_size=True)
print(out.name, len(frames), 'frames', round(out.stat().st_size / 1024), 'KB')
