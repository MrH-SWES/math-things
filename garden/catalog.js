// The first two fields double as the original apps/ slug and the accessible name.
// A board stands upright (a quarter turn about the floor's X axis) and floats above the floor.
const upright = Math.PI / 2;
// The picker groups tools by the kind of object they are, in this order (Will, Dec 19).
// Move an id to another section to regroup it.
export const sections = [
  ['Machines', ['addition-machine', 'subtraction-machine', 'multiplication-machine', 'division-machine', 'plates-and-bags', 'fair-share', 'fair-share-estimate', 'partial-quotients']],
  ['Measuring', ['the-dial', 'pan-balance', 'balance-scale', 'liquid-volume', 'money', 'protractor', 'measure-bench', 'bar-model-3d', 'zooming-number-line']],
  ['Number lines', ['number-line', 'fraction-number-line', 'volume-space', 'exponent-understander', 'array-architect-3d', 'division-architect-3d', 'rekenrek', 'ten-frame', 'number-bond', 'coordinate-grid', 'multiple-stacks', 'cardinality-table']],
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
