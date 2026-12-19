// The first two fields double as the original apps/ slug and the accessible name.
// A board stands upright (a quarter turn about the floor's X axis) and floats above the floor.
const upright = Math.PI / 2;
// The picker groups tools under Common Core domain codes, in this order. A tool that spans two
// domains is listed once, under the first one here; move its id to change that.
export const domains = [
  ['CC', ['ten-frame', 'rekenrek']],
  ['OA', ['plates-and-bags', 'multiple-stacks', 'array-architect-3d', 'division-architect-3d', 'bar-model-3d']],
  ['NBT', ['place-value-blocks-original', 'number-line', 'zooming-number-line', 'addition-machine', 'subtraction-machine', 'partial-quotients', 'fair-share', 'fair-share-estimate', 'exponent-understander']],
  ['NF', ['fraction-lab', 'fraction-pieces', 'fraction-number-line', 'fraction-tabletop']],
  ['MD', ['volume-space', 'the-dial', 'protractor', 'pan-balance']],
  ['G', ['quadrilateral-jig']],
];
const domainOf = Object.fromEntries(domains.flatMap(([code, ids]) => ids.map((id) => [id, code])));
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
  ['quadrilateral-jig', 'Quadrilateral Jig', upright, true],
  ['the-dial', 'The Dial', upright, true],
  ['addition-machine', 'Addition Machine', 0.49],
  ['subtraction-machine', 'Subtraction Machine', 0.49],
  ['protractor', 'Protractor', upright, true],
  ['pan-balance', 'Pan Balance', 0],
  // Temporarily hidden from the active Garden catalog until rework is complete.
  // Implementation remains in tools/prime-altar.js + altar-*.js; re-add entry to re-enable.
].map(([id, name, tilt, board = false]) => ({
  id, name, tilt, board,
  domain: domainOf[id],
  // A room-scale wall and loose blocks already use the whole room.
  dockable: !['zooming-number-line', 'place-value-blocks-original'].includes(id),
}));
