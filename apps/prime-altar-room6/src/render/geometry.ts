import {
  BufferAttribute,
  BufferGeometry,
  ExtrudeGeometry,
  Group,
  Mesh,
  MeshStandardMaterial,
  Path,
  Shape,
  ShapeGeometry,
  type Material,
} from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

export type RoomNumeral = 1 | 2 | 3 | 6;

const geometryCache = new Map<string, BufferGeometry>();
const fallbackRecess = new MeshStandardMaterial({
  color: 0x45494b, metalness: 0.82, roughness: 0.48,
});

/** Dimensions describe the complete outer envelope; the radius is tiny and physical. */
export function bevelBox(
  width: number,
  height: number,
  depth: number,
  material: Material,
  radius = 0.012,
): Mesh {
  radius = Math.min(radius, width / 6, height / 6, depth / 6);
  const key = `box/${width}/${height}/${depth}/${radius}`;
  let geometry = geometryCache.get(key);
  if (!geometry) {
    geometry = new RoundedBoxGeometry(width, height, depth, 2, radius);
    geometryCache.set(key, geometry);
  }
  const mesh = new Mesh(geometry, material);
  mesh.castShadow = mesh.receiveShadow = true;
  return mesh;
}

/** Original rounded, instrument-like outlines. Unit glyph height is approximately 1. */
function numeral(n: RoomNumeral): Shape {
  const s = new Shape();
  if (n === 6) {
    s.moveTo(0.2, 0.48);
    s.bezierCurveTo(0, 0.54, -0.2, 0.37, -0.28, 0.16);
    s.bezierCurveTo(-0.35, -0.02, -0.34, -0.27, -0.19, -0.42);
    s.bezierCurveTo(-0.08, -0.54, 0.15, -0.54, 0.27, -0.41);
    s.bezierCurveTo(0.4, -0.28, 0.37, -0.07, 0.25, 0.05);
    s.bezierCurveTo(0.12, 0.19, -0.07, 0.17, -0.17, 0.08);
    s.bezierCurveTo(-0.12, 0.26, 0.01, 0.36, 0.15, 0.34);
    s.lineTo(0.2, 0.48);
    const counter = new Path();
    counter.absellipse(0.018, -0.217, 0.142, 0.145, 0, Math.PI * 2, false, 0);
    s.holes.push(counter);
  } else if (n === 2) {
    s.moveTo(-0.29, 0.27);
    s.bezierCurveTo(-0.27, 0.56, 0.2, 0.6, 0.31, 0.32);
    s.bezierCurveTo(0.39, 0.1, 0.15, -0.1, -0.09, -0.32);
    s.lineTo(0.3, -0.32);
    s.quadraticCurveTo(0.33, -0.32, 0.33, -0.35);
    s.lineTo(0.33, -0.46);
    s.quadraticCurveTo(0.33, -0.49, 0.3, -0.49);
    s.lineTo(-0.3, -0.49);
    s.quadraticCurveTo(-0.33, -0.49, -0.33, -0.46);
    s.lineTo(-0.33, -0.36);
    s.bezierCurveTo(-0.21, -0.17, 0.06, 0.04, 0.12, 0.15);
    s.bezierCurveTo(0.26, 0.36, -0.08, 0.45, -0.12, 0.24);
    s.lineTo(-0.29, 0.27);
  } else if (n === 3) {
    s.moveTo(-0.28, 0.35);
    s.bezierCurveTo(-0.13, 0.57, 0.21, 0.57, 0.3, 0.35);
    s.bezierCurveTo(0.38, 0.18, 0.28, 0.05, 0.15, 0);
    s.bezierCurveTo(0.35, -0.05, 0.39, -0.22, 0.3, -0.36);
    s.bezierCurveTo(0.19, -0.57, -0.15, -0.57, -0.31, -0.36);
    s.lineTo(-0.2, -0.24);
    s.bezierCurveTo(-0.03, -0.4, 0.17, -0.39, 0.17, -0.22);
    s.bezierCurveTo(0.17, -0.1, 0.03, -0.08, -0.06, -0.08);
    s.lineTo(-0.06, 0.08);
    s.bezierCurveTo(0.04, 0.08, 0.15, 0.12, 0.15, 0.23);
    s.bezierCurveTo(0.15, 0.39, -0.06, 0.38, -0.17, 0.24);
    s.lineTo(-0.28, 0.35);
  } else {
    s.moveTo(-0.21, 0.27);
    s.lineTo(-0.04, 0.47);
    s.quadraticCurveTo(-0.02, 0.49, 0.02, 0.49);
    s.lineTo(0.12, 0.49);
    s.lineTo(0.12, -0.32);
    s.lineTo(0.26, -0.32);
    s.lineTo(0.26, -0.49);
    s.lineTo(-0.23, -0.49);
    s.lineTo(-0.23, -0.32);
    s.lineTo(-0.06, -0.32);
    s.lineTo(-0.06, 0.21);
    s.lineTo(-0.12, 0.15);
    s.lineTo(-0.21, 0.27);
  }
  s.closePath();
  return s;
}

function trianglesWhere(
  source: BufferGeometry,
  keep: (offset: number, positions: BufferAttribute, normals: BufferAttribute) => boolean,
): BufferGeometry {
  const flat = source.index ? source.toNonIndexed() : source;
  const position = flat.getAttribute('position') as BufferAttribute;
  const normal = flat.getAttribute('normal') as BufferAttribute;
  const uv = flat.getAttribute('uv') as BufferAttribute;
  const positions: number[] = [];
  const normals: number[] = [];
  const uvs: number[] = [];
  for (let i = 0; i < position.count; i += 3) {
    if (!keep(i, position, normal)) continue;
    for (let j = i; j < i + 3; j++) {
      positions.push(position.getX(j), position.getY(j), position.getZ(j));
      normals.push(normal.getX(j), normal.getY(j), normal.getZ(j));
      uvs.push(uv.getX(j), uv.getY(j));
    }
  }
  const result = new BufferGeometry();
  result.setAttribute('position', new BufferAttribute(new Float32Array(positions), 3));
  result.setAttribute('normal', new BufferAttribute(new Float32Array(normals), 3));
  result.setAttribute('uv', new BufferAttribute(new Float32Array(uvs), 2));
  if (flat !== source) flat.dispose();
  return result;
}

function planarUV(geometry: BufferGeometry, width: number, height: number): void {
  const position = geometry.getAttribute('position');
  const uv = geometry.getAttribute('uv');
  for (let i = 0; i < position.count; i++) {
    uv.setXY(i, position.getX(i) / width + 0.5, position.getY(i) / height + 0.5);
  }
}

/**
 * A milled cavity, not text placed over a complete front face. The body front is
 * removed and rebuilt around a glyph-shaped hole. The counter is solid metal;
 * perpendicular cut walls reach a separate occluded floor 0.025–0.035 units back.
 * Every part moves rigidly with the same unit. No decals, raster fonts or CSG.
 */
export function engravedTile(
  n: RoomNumeral,
  width: number,
  height: number,
  depth: number,
  material: Material,
  recessMaterial: Material = fallbackRecess,
): Group {
  const key = `engraved/${n}/${width}/${height}/${depth}`;
  let bodyGeometry = geometryCache.get(key);
  let floorGeometry = geometryCache.get(`${key}/floor`);
  if (!bodyGeometry || !floorGeometry) {
    const radius = Math.min(0.012, width * 0.025, depth * 0.06);
    const front = depth / 2;
    const cutDepth = Math.min(0.035, depth * 0.12);
    const glyphScale = Math.min(height * 0.53, width * 0.69);
    const glyph = numeral(n);
    const outline = new Shape(glyph.getPoints(16));
    outline.holes = glyph.holes.map((hole) => new Path(hole.getPoints(16)));
    // Work directly in world-sized contours so wall thickness and UVs agree.
    const scaled = new Shape(outline.getPoints().map((p) => p.multiplyScalar(glyphScale)));
    scaled.holes = outline.holes.map((hole) => (
      new Path(hole.getPoints().map((p) => p.multiplyScalar(glyphScale)))
    ));
    const halfWidth = width / 2 - radius;
    const halfHeight = height / 2 - radius;
    const face = new Shape();
    face.moveTo(-halfWidth, -halfHeight);
    face.lineTo(halfWidth, -halfHeight);
    face.lineTo(halfWidth, halfHeight);
    face.lineTo(-halfWidth, halfHeight);
    face.closePath();
    face.holes.push(new Path(scaled.getPoints()));
    const faceShapes = [face, ...scaled.holes.map((hole) => new Shape(hole.getPoints()))];
    const faceGeometry = new ShapeGeometry(faceShapes).toNonIndexed();
    faceGeometry.translate(0, 0, front);
    planarUV(faceGeometry, width, height);

    const rounded = new RoundedBoxGeometry(width, height, depth, 2, radius);
    const shell = trianglesWhere(rounded, (i, positions, normals) => !(
      [i, i + 1, i + 2].every((j) => (
        positions.getZ(j) >= front - 0.000001 && normals.getZ(j) > 0.9999
      ))
    ));
    const extruded = new ExtrudeGeometry(scaled, {
      depth: cutDepth,
      steps: 1,
      bevelEnabled: false,
      curveSegments: 1,
    });
    // The removed glyph's boundary normals face out; cavity walls face inward.
    const walls = trianglesWhere(extruded, (i, _p, normals) => Math.abs(normals.getZ(i)) < 0.9);
    const wallPositions = walls.getAttribute('position');
    const wallNormals = walls.getAttribute('normal');
    const wallUVs = walls.getAttribute('uv');
    for (let i = 0; i < wallPositions.count; i += 3) {
      for (const attribute of [wallPositions, wallNormals, wallUVs]) {
        for (let axis = 0; axis < attribute.itemSize; axis++) {
          const value = attribute.array[(i + 1) * attribute.itemSize + axis];
          attribute.array[(i + 1) * attribute.itemSize + axis] = attribute.array[(i + 2) * attribute.itemSize + axis];
          attribute.array[(i + 2) * attribute.itemSize + axis] = value;
        }
      }
    }
    for (let i = 0; i < wallNormals.count; i++) {
      wallNormals.setXYZ(i, -wallNormals.getX(i), -wallNormals.getY(i), -wallNormals.getZ(i));
    }
    walls.translate(0, 0, front - cutDepth);
    planarUV(walls, width, height);
    bodyGeometry = mergeGeometries([shell, faceGeometry, walls], false)!;
    bodyGeometry.computeBoundingSphere();
    floorGeometry = new ShapeGeometry(scaled);
    floorGeometry.translate(0, 0, front - cutDepth);
    planarUV(floorGeometry, width, height);
    geometryCache.set(key, bodyGeometry);
    geometryCache.set(`${key}/floor`, floorGeometry);
    for (const temporary of [rounded, shell, faceGeometry, extruded, walls]) temporary.dispose();
  }
  const result = new Group();
  result.name = `engraved-${n}`;
  const body = new Mesh(bodyGeometry, material);
  body.castShadow = body.receiveShadow = true;
  const floor = new Mesh(floorGeometry, recessMaterial);
  floor.receiveShadow = true;
  result.add(body, floor);
  return result;
}

export function engravedUnit(material: Material, recessMaterial?: Material): Group {
  return engravedTile(6, 0.82, 0.994, 0.62, material, recessMaterial);
}

/** Call only at whole-room teardown: the unit geometry is deliberately shared. */
export function disposeGeometryCache(): void {
  geometryCache.forEach((geometry) => geometry.dispose());
  geometryCache.clear();
  fallbackRecess.dispose();
}
