"""Make the portable, double-clickable Garden, and the site's front door, from the static source tree.

Tool-Garden.html holds everything in one file, so it opens from a desktop or a USB stick.
The front door is a small page that loads the source files beside it. A browser fetches the
room first and each tool when it is wanted, and keeps them for next time.
"""
import base64
import json
import re
from pathlib import Path

ROOT = Path(__file__).resolve().parent

def data(kind, content):
    return 'data:' + kind + ';base64,' + base64.b64encode(content).decode()

def text(path):
    return (ROOT / path).read_text(encoding='utf-8')

def asset(path, kind):
    return data(kind, (ROOT / path).read_bytes())

def module(path):
    source = text(path)
    # A data: module has no directory. Resolve sibling imports by name.
    source = re.sub(r"""(from\s+|import\(\s*)(["'])\.\.?/""", r'\1\2garden/', source)
    if path.name == 'garden.js':
        css = json.dumps(text('instruments.css'))
        source, found = re.subn(r"""fetch\(new URL\(["']\./instruments.css["'], import.meta.url\)\).*?styles.replace\(s\)\)""",
                        lambda _: 'styles.replace(' + css + ')', source, flags=re.S)
        thumbs = {p.stem: asset(p, 'image/webp') for p in sorted((ROOT / 'thumbnails').glob('*.webp'))}
        source, count = re.subn(r"img.src\s*=.*?;",lambda _: 'img.src=' + json.dumps(thumbs) + '[entry.id];',source)
        assert found == count == 1 and 'fetch(' not in source and 'import.meta' not in source
    return data('text/javascript', source.encode())

def used():
    """Every Garden file the room or a tool in the catalog reaches. Parked tools stay out."""
    ids = re.findall(r"^  \['([\w-]+)', '", text('catalog.js').split('export const catalog')[1], flags=re.M)
    todo, seen = [ROOT / 'garden.js', *(ROOT / 'tools' / (i + '.js') for i in ids)], set()
    while todo:
        file = todo.pop().resolve()
        if file in seen or 'vendor' in file.parts:
            continue
        seen.add(file)
        todo += [file.parent / ref for ref in re.findall(r"""^(?!\s*(?:\*|//)).*?from\s+["'](\.\.?/[^"']+)["']""", file.read_text(encoding='utf-8'), flags=re.M)]
    assert len(ids) > 20
    return sorted(seen)

imports = {'three': asset('vendor/build/three.module.min.js', 'text/javascript')}
addons = ROOT / 'vendor/examples/jsm'
for file in sorted(addons.rglob('*.js')):
    imports['three/addons/' + file.relative_to(addons).as_posix()] = module(file)
for file in used():
    imports['garden/' + file.relative_to(ROOT).as_posix()] = module(file)
html = text('index.html')
html = re.sub(r'<link rel="(?:module)?preload".*?>\n', '', html)
css = text('garden.css').replace('./vendor/Lexend.woff2',asset('vendor/Lexend.woff2','font/woff2'))
html = html.replace('<link rel="stylesheet" href="./garden.css">', '<style>'+css+'</style>')
html = re.sub(r'<script type="importmap">.*?</script>',lambda _: '<script type="importmap">'+
              json.dumps({'imports':imports})+'</script>',html,flags=re.S)
html = html.replace('<script type="module" src="./garden.js"></script>',
                    '<script type="module">import "garden/garden.js"</script>')
html = html.replace('</body>', '<!--\n' + text('vendor/LICENSE') + '\n' + text('vendor/OFL.txt')+'\n-->\n</body>')
(ROOT / 'Tool-Garden.html').write_text(html, encoding='utf-8')
# The site's front door is the source page seen from one folder up.
door = text('index.html')
assert door.count('href="../apps/"') == 1
door = door.replace('href="../apps/"', 'href="apps/"').replace('"./', '"./garden/')
# Only the front door installs as a phone app. The packed file has no site to install from.
assert door.count('<link rel="icon"') == 1
door = door.replace('<link rel="icon"', '<link rel="manifest" href="app.webmanifest">\n<link rel="icon"')
(ROOT.parent / 'index.html').write_text(door, encoding='utf-8')
