"""Build this legacy page from the Tool Garden module, so the two never drift.

    python3 apps/fraction-tabletop/build.py            # writes index.html beside this file
    python3 apps/fraction-tabletop/build.py --preview OUT.html   # self-contained copy (palette inlined)

Source of truth: garden/tools/fraction-tabletop.js (plus garden/units.js and
garden/decimal-geometry.js, inlined). The page hosts the module in a one-tool
stand-in for the Garden's ctx, with the Garden room's light and camera.
"""
import json, re, sys
from pathlib import Path

HERE = Path(__file__).resolve().parent
REPO = HERE.parent.parent
GARDEN = REPO / 'garden'

def strip_module(src):
    src = re.sub(r"^import [^;]*?;\n", '', src, flags=re.M | re.S)
    return re.sub(r'^export ', '', src, flags=re.M)

module = strip_module((GARDEN / 'tools/fraction-tabletop.js').read_text())
shared = '\n'.join([
    '// garden/units.js', strip_module((GARDEN / 'units.js').read_text()),
    '// garden/decimal-geometry.js', strip_module((GARDEN / 'decimal-geometry.js').read_text()),
    'const GAP = INSET;',
])
css = (GARDEN / 'instruments.css').read_text()
host = (HERE / 'host.template').read_text()
PALETTE_IMPORT = "import { FRACTION_DENOMINATORS, fractionColor } from '../../math-things-fractions.js';"
palette_src = (REPO / 'math-things-fractions.js').read_text()

def build(palette, exit_link):
    h = host.replace('/*PALETTE*/', palette + '\n' + shared).replace('/*EXIT*/', exit_link)
    h = h.replace('const GAP = 0.05;\n', '')
    h = h.replace('/*INSTRUMENTS*/', json.dumps(css)).replace('/*MODULE*/', module)
    return h

if '--preview' in sys.argv:
    out = Path(sys.argv[sys.argv.index('--preview') + 1])
    out.write_text(build('// math-things-fractions.js\n' + strip_module(palette_src), ''))
else:
    (HERE / 'index.html').write_text(build(PALETTE_IMPORT, '<a class="exit" href="../../">All Math Things</a>'))
print('built')
