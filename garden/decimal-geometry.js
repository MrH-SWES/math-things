import { UNIT, INSET, CUBE_EDGE } from './units.js';
import { fractionColor } from './math-things-fractions.js';

// Shared physical decimal geometry in Tool Garden units (U = UNIT).
// Piece-local axes: X = width, Y = depth away along the floor, Z = height upright.
export const DECIMAL_UNIT_COLORS = Object.freeze({
  one: fractionColor(1),       // #DC143C
  tenth: fractionColor(10),    // #64D2FF
  hundredth: fractionColor(100), // #FF9F0A
});

export const DECIMAL_GEOMETRY = Object.freeze({
  one: Object.freeze({
    width: UNIT,
    height: UNIT,
    depth: UNIT,
    color: DECIMAL_UNIT_COLORS.one,
  }),
  tenth: Object.freeze({
    width: UNIT / 10,
    height: UNIT,
    depth: UNIT,
    color: DECIMAL_UNIT_COLORS.tenth,
  }),
  hundredth: Object.freeze({
    width: UNIT / 10,
    height: UNIT / 10,
    depth: UNIT,
    color: DECIMAL_UNIT_COLORS.hundredth,
  }),
});

/** Map logical (width, height, depth) to Garden local Three.js axes (X width, Y depth, Z height). */
export function decimalBoxDimensions(kind) {
  const spec = DECIMAL_GEOMETRY[kind];
  if (!spec) throw new RangeError('Unknown decimal unit kind: ' + kind);
  return { x: spec.width, y: spec.depth, z: spec.height };
}

/**
 * Physical enamel box size and cell-local center for a piece, inset from cell faces
 * so adjacent pieces keep crisp seams while 10 rods stack to a tenth and 10 slabs
 * sit side by side to make a whole.
 */
export function decimalEnamelBounds(kind, gap = 0.004) {
  const spec = DECIMAL_GEOMETRY[kind];
  if (!spec) throw new RangeError('Unknown decimal unit kind: ' + kind);
  if (kind === 'one') {
    return { x: CUBE_EDGE, y: CUBE_EDGE, z: CUBE_EDGE, cx: UNIT / 2, cy: UNIT / 2, cz: UNIT / 2 };
  }
  if (kind === 'tenth') {
    return { x: spec.width - gap, y: CUBE_EDGE, z: CUBE_EDGE, cx: spec.width / 2, cy: UNIT / 2, cz: UNIT / 2 };
  }
  return {
    x: spec.width - gap,
    y: CUBE_EDGE,
    z: CUBE_EDGE / 10 - gap,
    cx: spec.width / 2,
    cy: UNIT / 2,
    cz: CUBE_EDGE / 20,
  };
}

export function tenthPosition(tenthIndex) {
  return { x: tenthIndex * (UNIT / 10), y: 0, z: 0 };
}

export function hundredthPosition(tenthIndex, rodIndex) {
  return {
    x: tenthIndex * (UNIT / 10),
    y: 0,
    z: INSET + rodIndex * (CUBE_EDGE / 10),
  };
}

export function assertDecimalGeometry() {
  const eps = 1e-12;
  const { one, tenth, hundredth } = DECIMAL_GEOMETRY;
  const ok = (cond, msg) => {
    if (!cond) throw new Error('Decimal geometry assertion failed: ' + msg);
  };
  ok(one.color === '#DC143C', 'one color must be #DC143C');
  ok(tenth.color === '#64D2FF', 'tenth color must be #64D2FF');
  ok(hundredth.color === '#FF9F0A', 'hundredth color must be #FF9F0A');
  ok(one.width === UNIT && one.height === UNIT && one.depth === UNIT, 'one must be U^3');
  ok(
    Math.abs(tenth.width - UNIT / 10) < eps && tenth.height === UNIT && tenth.depth === UNIT,
    'tenth slab must be (U/10, U, U)',
  );
  ok(
    Math.abs(hundredth.width - UNIT / 10) < eps &&
      Math.abs(hundredth.height - UNIT / 10) < eps &&
      hundredth.depth === UNIT,
    'hundredth rod must be (U/10, U/10, U)',
  );
  ok(Math.abs(10 * hundredth.height - tenth.height) < eps, '10 rods stacked vertically must equal 1 tenth height');
  ok(Math.abs(10 * tenth.width - one.width) < eps, '10 slabs side by side must equal 1 whole width');
  const vol = (s) => s.width * s.height * s.depth;
  ok(Math.abs(10 * vol(hundredth) - vol(tenth)) < eps, '10 hundredths volume must equal 1 tenth');
  ok(Math.abs(10 * vol(tenth) - vol(one)) < eps, '10 tenths volume must equal 1 whole');
  const hBox = decimalBoxDimensions('hundredth');
  ok(hBox.x === hundredth.width && hBox.y === hundredth.depth && hBox.z === hundredth.height, 'axis mapping');
  return true;
}
