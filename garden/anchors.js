// Where each tool is held when it stacks with another (Will, Dec 19 and 20).
//
// "Tools stack at zero." Grids, blocks, bars, rulers and lines keep their zero at the front-left,
// and that IS their anchor. Pivots (The Dial, the Protractor) and symmetric tools (the Pan Balance's
// fulcrum, the Polygon Jig's middle) are held at their centre: "for symmetrical tools, zero is the
// midpoint." Two anchors meet zero to zero, pivot to pivot, or pivot to zero.
//
// Machines never stack: reference tools go on the next dock instead. The Zooming Number Line and the
// Place Value Blocks are loose objects and are never docked, so they have no anchor either.
//
// An anchor is a point in the tool's own (group-local) units. Only its x matters for lining up: the
// tools then rest edge to edge, in front of or behind one another, the way real objects would.
import * as THREE from 'three';

const V3 = THREE.Vector3;
// id -> [kind, local x of the anchor]. A tool may instead export zero() or pivot() itself.
export const ANCHORS = {
  'number-line': ['zero', 0],
  'measure-bench': ['zero', 0],
  'fraction-number-line': ['zero', 0],
  'array-architect-3d': ['zero', 0], // the times table's first cell starts at x = 0
  'bar-model-3d': ['zero', 0], // every bar starts against the aluminium stop at x = 0
  'ten-frame': ['zero', 0],
  'rekenrek': ['zero', 0],
  'hundred-chart': ['zero', 0], // the left edge of the first column: column c spans c − 1 to c, like the Number Line's cubes
  'fraction-lab': ['zero'], // its own zero() export: the left end of the whole bar
  'fraction-pieces': ['pivot'], // its own pivot() export: the middle of its row of circles (circles only, Dec 20)
  'volume-space': ['zero', 0], // the first cube starts at x = 0, where the x line's 0 is
  'exponent-understander': ['zero', 0],
  'multiple-stacks': ['zero', 0], // the mat's first column starts at x = 0
  'division-architect-3d': ['zero', 0], // the array's first cell starts at x = 0
  'fraction-tabletop': ['zero', 0], // the first cube's tray: the cube sits at 0 to 1
  'the-dial': ['pivot', 0],
  'protractor': ['pivot', 0],
  'pan-balance': ['pivot', 0], // the fulcrum, at the midpoint
  'polygon-jig': ['pivot', 0], // the middle of the board, where the grid crosses
  'number-bond': ['pivot', 0], // the bond's line of symmetry, through the middle of the whole
  'liquid-volume': ['pivot', 0], // the middle of the counter, like the Pan Balance's fulcrum
  'money': ['pivot', 0], // the middle of the drawer, between its two mirrored trays
  'balance-scale': ['pivot', 0], // the knife edge, at the middle of the beam
  'place-value-cards': ['pivot', 0], // the decimal point: whole places left, tenths right
  'rounding-blocks': ['zero', 0], // the mat's first block, front-left
  'rounding-waves': ['pivot', 0], // its own pivot(): the halfway peak, the track's middle
  'line-up-the-ones': ['zero', 0], // column c spans c to c + 1; the rail is at 6
  'decimal-order': ['zero', 0], // column c spans c to c + 1
  'facts-table': ['zero', 0], // the left edge of the 0 column; the metal edge numbers sit outside it
  'area-model': ['zero', 0], // the unit square's corner, where both factors start
  'geoboard': ['zero', 0], // the front-left peg
  'pattern-blocks': ['pivot', 0], // the middle of the mat, where every outline is centred
  'geo-lab': ['zero', 0], // the front-left grid point
  'symmetry-fold': ['pivot', 0], // the middle of the sheet, where the crease turns
  'coordinate-grid': ['zero', 0], // the origin, where the axes meet
  'solids': ['pivot', 0], // the middle of the mat
  'cardinality-table': ['pivot', 0], // the middle of the table, where the total rests
  'spinner-dice': ['pivot', 0], // the middle of the tray
  'color-sorter': ['pivot', 0], // the middle of the dish
  'pair-sorter': ['pivot', 0], // the middle of the dish
  'graph-builder': ['zero', 0], // the axes' corner, where the count starts at 0
  'line-plot': ['zero', 0], // 0 on the line
  'algebra-tiles': ['zero', 0], // the mat's front-left corner
  'inequalities': ['zero', 0], // 0 on the line
  'double-number-line': ['zero', 0], // 0 on the near line
  'nets': ['pivot', 0], // the middle of the solid's base
  'circles': ['pivot', 0], // the circle's middle at the start
  'crossing-lines': ['pivot', 0], // the middle, where the lines turn
  'slicing-solids': ['pivot', 0], // the middle of the turntable
  'chance-lab': ['pivot', 0], // the middle of the tray
  'euclids-playground': ['pivot', 0], // the middle of the board
  'puzzle-cube': ['pivot', 0], // the middle of the stand
};

export const canStack = (spec) => Object.hasOwn(ANCHORS, spec.id) && spec.dockable !== false && spec.section !== 'Machines';

// { kind: 'zero' | 'pivot', point: V3 } in the tool's group-local units, or null.
export function anchorOf(t) {
  const entry = ANCHORS[t.id];
  if (!canStack(t)) return null;
  const [kind, x] = entry;
  const own = kind === 'pivot' ? t.api?.pivot : t.api?.zero;
  if (own) return { kind, point: own() };
  if (x === undefined) return null;
  return { kind, point: new V3(x, 0, 0) };
}

// The floor-plane picture of a tool that zero-snap.js works with: its root's position and heading,
// its box and its anchor's x, both in root-local floor units (the group's tilt and offset applied).
export function shapeOf(t) {
  const a = anchorOf(t);
  if (!a) return null;
  t.group.updateMatrix();
  const box = t.api.bounds().clone().applyMatrix4(t.group.matrix);
  const p = a.point.clone().applyMatrix4(t.group.matrix);
  return {
    pos: { x: t.root.position.x, y: t.root.position.y },
    yaw: t.root.rotation.z,
    box: { min: { x: box.min.x, y: box.min.y }, max: { x: box.max.x, y: box.max.y } },
    anchor: p.x,
    kind: a.kind,
  };
}
