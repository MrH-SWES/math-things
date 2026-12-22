// One cell is one scene unit. The enamel sits just inside both faces of
// each cell, including the two ends of a group of ten or a hundred.
export const UNIT = 1;
export const INSET = 0.05;
export const CUBE_EDGE = UNIT - 2 * INSET;

// Leaning in to a machine whose hundreds stand on edge. From straight above, a flat on its edge shows
// only its thin top and passes for a ten; from a little to one side and lower down its ten-by-ten face
// shows, and it is a hundred again (Will's app audit, Dec 22). The flats themselves stay on edge.
export const FLATS_VIEW = { focusHeading: -0.36, focusElevation: 0.72 };


/** Circular whole for both Fraction Pieces and Ten Frame. The radius is
 * shared by both tools; thickness sets the volume of the actual solid. */
export const ONE_VOLUME = UNIT ** 3;
export const DISK_RADIUS = 0.9 * UNIT;
export const DISK_ARC = 720;
const diskFaceArea = DISK_ARC * DISK_RADIUS ** 2 * Math.sin(2 * Math.PI / DISK_ARC) / 2;
export const DISK_DEPTH = ONE_VOLUME / diskFaceArea;
export const WELL_CLEARANCE = 0.05 * UNIT;
export const WELL_RADIUS = DISK_RADIUS + WELL_CLEARANCE;
export const WELL_SEGMENTS = 96;
