"""Make the portable, double-clickable Garden from the static source tree."""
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
        source = re.sub(r"""fetch\(["']\./instruments.css["']\).*?styles.replace\(s\)\)""",
                        lambda _: 'styles.replace(' + css + ')', source, flags=re.S)
        thumbs = {p.stem: asset(p, 'image/webp') for p in sorted((ROOT / 'thumbnails').glob('*.webp'))}
        source, count = re.subn(r"img.src\s*=.*?;",lambda _: 'img.src=' + json.dumps(thumbs) + '[entry.id];',source)
        assert count == 1 and 'fetch(' not in source
    return data('text/javascript', source.encode())

imports = {'three': asset('vendor/build/three.module.min.js', 'text/javascript')}
addons = ROOT / 'vendor/examples/jsm'
for file in sorted(addons.rglob('*.js')):
    imports['three/addons/' + file.relative_to(addons).as_posix()] = module(file)
for file in sorted([*ROOT.glob('*.js'), *ROOT.glob('tools/*.js')]):
    imports['garden/' + file.relative_to(ROOT).as_posix()] = module(file)
html = text('index.html')
html = re.sub(r'<link rel="preload".*?>', '', html)
css = text('garden.css').replace('./vendor/Lexend.woff2',asset('vendor/Lexend.woff2','font/woff2'))
html = html.replace('<link rel="stylesheet" href="./garden.css">', '<style>'+css+'</style>')
html = re.sub(r'<script type="importmap">.*?</script>',lambda _: '<script type="importmap">'+
              json.dumps({'imports':imports})+'</script>',html,flags=re.S)
html = html.replace('<script type="module" src="./garden.js"></script>',
                    '<script type="module">import "garden/garden.js"</script>')
html = html.replace('</body>', '<!--\n' + text('vendor/LICENSE') + '\n' + text('vendor/OFL.txt')+'\n-->\n</body>')
(ROOT / 'Tool-Garden.html').write_text(html, encoding='utf-8')
# The same page is the site's front door. From the site root the app list is apps/, not ../apps/.
assert html.count('href="../apps/"') == 1
(ROOT.parent / 'index.html').write_text(html.replace('href="../apps/"', 'href="apps/"'), encoding='utf-8')
