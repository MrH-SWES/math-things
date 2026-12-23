// The first two fields double as the original apps/ slug and the accessible name.
// A board stands upright (a quarter turn about the floor's X axis) and floats above the floor.
const upright = Math.PI / 2;
// The picker groups tools by the kind of object they are, in this order (Will, Dec 19), and shows
// each group's tools in the order written here. Move an id to regroup it or reorder it.
export const sections = [
  ['Machines', ['addition-machine', 'subtraction-machine', 'multiplication-machine', 'division-machine', 'plates-and-bags', 'fair-share', 'fair-share-estimate', 'partial-quotients']],
  ['Measuring', ['the-dial', 'pan-balance', 'balance-scale', 'liquid-volume', 'money', 'protractor', 'measure-bench', 'bar-model-3d']],
  ['Number lines', ['number-line', 'zooming-number-line', 'fraction-number-line', 'coordinate-grid']],
  ['Boards and frames', ['ten-frame', 'rekenrek', 'number-bond', 'array-architect-3d', 'division-architect-3d', 'multiple-stacks', 'cardinality-table', 'volume-space', 'exponent-understander']],
  ['Base ten', ['place-value-blocks-original', 'hundred-chart', 'facts-table', 'place-value-cards', 'rounding-blocks', 'rounding-waves', 'line-up-the-ones', 'decimal-order']],
  ['Fractions', ['fraction-lab', 'fraction-pieces', 'fraction-tabletop', 'area-model']],
  ['Geometry', ['polygon-jig', 'geoboard', 'pattern-blocks', 'geo-lab', 'symmetry-fold', 'solids']],
  ['Data and chance', ['spinner-dice', 'color-sorter', 'pair-sorter', 'graph-builder', 'line-plot']],
];
// The Upper Garden (Will, Dec 22): grade 6 and 7 tools, Euclid and the Puzzle Cube run on the same engine
// but stay off the main menu. They show only at the Garden's address with ?upper on the end.
export const upperSections = [
  ['Tiles and lines', ['algebra-tiles', 'inequalities', 'double-number-line']],
  ['Shapes and solids', ['nets', 'circles', 'crossing-lines', 'slicing-solids', 'euclids-playground']],
  ['Chance and puzzles', ['chance-lab', 'puzzle-cube']],
];
// The picture on each group's jump button in the picker: strokes on a 20 by 20 square.
export const sectionIcons = {
  'Machines': '<rect x="3" y="3" width="14" height="14" rx="3.2"/><path d="M6 7.4h3.4M7.7 5.7v3.4M11.2 7.4h2.9M6.5 11.9l2.4 2.4M8.9 11.9l-2.4 2.4M11.2 13.1h2.9"/>',
  'Measuring': '<rect x="1.8" y="6.2" width="16.4" height="7.6" rx="1.6"/><path d="M5.1 6.4v3.4M8.4 6.4v2.2M11.7 6.4v3.4M15 6.4v2.2"/>',
  'Number lines': '<path d="M1.6 10h16.8M4 7.6 1.6 10 4 12.4M16 7.6l2.4 2.4-2.4 2.4M6.6 7.6v4.8M10 7.6v4.8M13.4 7.6v4.8"/>',
  'Boards and frames': '<rect x="1.8" y="5.2" width="16.4" height="9.6" rx="1.6"/><path d="M1.8 10h16.4M5.9 5.2v9.6M10 5.2v9.6M14.1 5.2v9.6"/>',
  'Base ten': '<path d="M10 2.4 16.6 6v8L10 17.6 3.4 14V6zM3.6 6.1 10 9.6l6.4-3.5M10 9.6v7.8"/>',
  'Fractions': '<circle cx="10" cy="10" r="7.4"/><path d="M10 2.6V10h7.4A7.4 7.4 0 0 0 10 2.6z" fill="currentColor"/>',
  'Geometry': '<path d="M7.4 3 13 12.6H1.8z"/><circle cx="13.2" cy="12.4" r="4.9"/>',
  'Data and chance': '<path d="M2.6 17.2h14.8M4.2 17V11h3v6M8.5 17V4h3v13M12.8 17V8h3v9"/>',
  'Tiles and lines': '<rect x="2.4" y="2.4" width="9" height="9" rx="1.2"/><rect x="14" y="2.4" width="3.6" height="9" rx="1"/><rect x="2.4" y="14" width="9" height="3.6" rx="1"/><rect x="14" y="14" width="3.6" height="3.6" rx="1"/>',
  'Shapes and solids': '<path d="M10 2.4 17.4 15 10 17.6 2.6 15zM10 2.4v15.2"/>',
  'Chance and puzzles': '<rect x="3" y="3" width="14" height="14" rx="3.2"/><path d="M6.9 6.9h.01M13.1 6.9h.01M10 10h.01M6.9 13.1h.01M13.1 13.1h.01" stroke-width="2.6"/>',
};
// Every tool has a short loop of itself at work in previews/ (Will, Dec 22), and this is how many seconds each lasts.
// Write a new tool's film in previews/films/, run previews/film.mjs, and add its id and its length here.
export const previews = new Map([
  // Machines
  ['addition-machine', 3.7], ['subtraction-machine', 4.2], ['multiplication-machine', 4.2], ['division-machine', 3.6], ['plates-and-bags', 3.6], ['fair-share', 4], ['fair-share-estimate', 3.6], ['partial-quotients', 3.6],
  // Measuring
  ['the-dial', 3.6], ['pan-balance', 3.8], ['balance-scale', 3.6], ['liquid-volume', 3.6], ['money', 3.6], ['protractor', 3.6], ['measure-bench', 3.2], ['bar-model-3d', 3.6],
  // Number lines
  ['number-line', 3.6], ['zooming-number-line', 4], ['fraction-number-line', 3.8], ['coordinate-grid', 3.6],
  // Boards and frames
  ['ten-frame', 3.6], ['rekenrek', 3.8], ['number-bond', 3.4], ['array-architect-3d', 3.4], ['division-architect-3d', 3.4], ['multiple-stacks', 3.3], ['cardinality-table', 3.4], ['volume-space', 3.6], ['exponent-understander', 3.6],
  // Base ten
  ['place-value-blocks-original', 3.8], ['hundred-chart', 3.2], ['facts-table', 3], ['place-value-cards', 3.6], ['rounding-blocks', 3.4], ['rounding-waves', 3.4], ['line-up-the-ones', 3.3], ['decimal-order', 3.3],
  // Fractions
  ['fraction-lab', 3.2], ['fraction-pieces', 3.6], ['fraction-tabletop', 3.7], ['area-model', 3.6],
  // Geometry
  ['polygon-jig', 3.8], ['geoboard', 3.6], ['pattern-blocks', 3.6], ['geo-lab', 3.8], ['symmetry-fold', 3.6], ['solids', 3.6],
  // Data and chance
  ['spinner-dice', 3.2], ['color-sorter', 3.6], ['pair-sorter', 3.6], ['graph-builder', 3.6], ['line-plot', 3.4],
  // Tiles and lines
  ['algebra-tiles', 3.6], ['inequalities', 3.7], ['double-number-line', 3.4],
  // Shapes and solids
  ['nets', 3.4], ['circles', 3.8], ['crossing-lines', 3.6], ['slicing-solids', 3.8], ['euclids-playground', 4.2],
  // Chance and puzzles
  ['chance-lab', 3.6], ['puzzle-cube', 3.6],
]);
export const upperIds = new Set(upperSections.flatMap(([, ids]) => ids));
const sectionOf = Object.fromEntries([...sections, ...upperSections].flatMap(([name, ids]) => ids.map((id) => [id, name])));
export const catalog = [
  ['volume-space', 'Volume Space', 0],
  ['array-architect-3d', 'Array Board', upright, true],
  ['division-architect-3d', 'Division Board', upright, true],
  ['bar-model-3d', 'Bar Model 3D', 0.49],
  ['multiple-stacks', 'Multiple Stacks', 0],
  ['exponent-understander', 'Exponent Understander', 0],
  ['fraction-number-line', 'Fraction & Decimal Space', 0],
  ['fraction-tabletop', 'Fraction & Decimal Tabletop', 0],
  ['fraction-pieces', 'Fraction Pieces', 0],
  ['fraction-lab', 'Fraction Bars', upright, true],
  ['partial-quotients', 'Partial Quotients', 0.49],
  ['fair-share', 'Fair Share', 0.12],
  ['fair-share-estimate', 'Fair Share Estimate', 0.12],
  ['zooming-number-line', 'Zooming Number Line', 0],
  ['number-line', 'Number Line', 0],
  ['ten-frame', 'Ten Frame', 0],
  ['rekenrek', 'Rekenrek', upright, true],
  ['plates-and-bags', 'Plates & Bags', 0],
  ['place-value-blocks-original', 'Place Value Blocks', 0],
  ['polygon-jig', 'Polygon Jig', upright, true],
  ['the-dial', 'The Dial', upright, true],
  ['addition-machine', 'Addition Machine', 0.49],
  ['subtraction-machine', 'Subtraction Machine', 0.49],
  ['multiplication-machine', 'Multiplication Machine', 0.49],
  ['protractor', 'Protractor', upright, true],
  ['pan-balance', 'Pan Balance', 0],
  ['measure-bench', 'Measure Bench', 0],
  ['number-bond', 'Number Bond', 0],
  ['hundred-chart', 'Hundred Chart', 0],
  ['liquid-volume', 'Liquid Volume', 0],
  ['money', 'Money', 0],
  ['balance-scale', 'Balance Scale', 0],
  ['place-value-cards', 'Place Value Cards', 0],
  ['rounding-blocks', 'Rounding Blocks', 0],
  ['rounding-waves', 'Rounding Waves', 0],
  ['line-up-the-ones', 'Line Up the Ones', 0],
  ['decimal-order', 'Decimal Order', 0],
  ['facts-table', 'Facts Table', 0],
  ['division-machine', 'Division Machine', 0],
  ['area-model', 'Area Model', 0],
  ['geoboard', 'Geoboard', 0],
  ['pattern-blocks', 'Pattern Blocks', 0],
  ['geo-lab', 'Geo Lab', 0],
  ['symmetry-fold', 'Symmetry Fold', 0],
  ['coordinate-grid', 'Coordinate Grid', 0],
  ['solids', 'Solids', 0],
  ['cardinality-table', 'Cardinality Table', 0],
  ['spinner-dice', 'Spinner & Dice', 0],
  ['color-sorter', 'Color Sorter', 0],
  ['pair-sorter', 'Pair Sorter', 0],
  ['graph-builder', 'Graph Builder', 0],
  ['line-plot', 'Line Plot', 0],
  ['algebra-tiles', 'Algebra Tiles', 0],
  ['inequalities', 'Inequalities', 0],
  ['double-number-line', 'Double Number Line', 0],
  ['nets', 'Nets', 0],
  ['circles', 'Circles', 0],
  ['crossing-lines', 'Crossing Lines', 0],
  ['slicing-solids', 'Slicing Solids', 0],
  ['chance-lab', 'Chance Lab', 0],
  ['euclids-playground', 'Euclid’s Playground', 0],
  ['puzzle-cube', 'Puzzle Cube', 0],
  // Temporarily hidden from the active Garden catalog until rework is complete.
  // Implementation remains in tools/prime-altar.js + altar-*.js; re-add entry to re-enable.
].map(([id, name, tilt, board = false]) => ({
  id, name, tilt, board,
  section: sectionOf[id],
  upper: upperIds.has(id),
  // A room-scale wall and loose blocks already use the whole room.
  dockable: !['zooming-number-line', 'place-value-blocks-original'].includes(id),
}));
