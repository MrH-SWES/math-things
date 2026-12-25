// A ten-sided die with 1 to 10 on it: ten kites, two points, and a zigzag round the middle. Its shape for the
// tumbling, and its look. Opposite sides add up to 11.
import * as THREE from 'three';
import { phys, V3 } from '../../garden/kit.js';

const TURN = Math.PI / 5;
// The ten corners round the middle go up and down by this much of the height of a point, which keeps every kite flat.
const ZIG = (1 - Math.cos(TURN)) / (1 + Math.cos(TURN));

// `r` is how far the points reach. No browser needed for this part.
export function tenShape(r) {
  const wide = r * 0.96,
    ring = [...Array(10).keys()].map((k) => new V3(Math.cos(k * TURN) * wide, Math.sin(k * TURN) * wide, (k % 2 ? 1 : -1) * r * ZIG)),
    tips = [new V3(0, 0, r), new V3(0, 0, -r)];
  // side k reaches from a point down to corner k: the low corners belong to the top, the high ones to the bottom
  const kites = ring.map((_, k) => [tips[k % 2], ring[(k + 9) % 10], ring[k], ring[(k + 1) % 10]]);
  const sides = kites.map(([a, b, c]) => {
    const n = b.clone().sub(a).cross(c.clone().sub(a)).normalize();
    return n.dot(a) < 0 ? n.negate() : n;
  });
  const rest = sides[0].dot(kites[0][0]);
  // the ten ways of turning it that leave it looking the same
  const same = [0, 1, 2, 3, 4].flatMap((k) => {
    const spin = new THREE.Quaternion().setFromAxisAngle(new V3(0, 0, 1), k * 2 * TURN);
    return [spin, spin.clone().multiply(new THREE.Quaternion().setFromAxisAngle(new V3(Math.cos(TURN / 2), Math.sin(TURN / 2), 0), Math.PI))];
  });
  // side k is straight across from side k + 5
  const numbers = [1, 9, 3, 7, 5, 10, 2, 8, 4, 6];
  return { points: [...ring, ...tips], kites, sides, rest, same, numbers, ball: r * 0.86, spin: 3.4 / (r * r) };
}

export function tenDie(r) {
  const shape = tenShape(r),
    { kites, sides, numbers } = shape;
  // one picture with a cell for each side
  const CELL = 200,
    c = document.createElement('canvas');
  c.width = CELL * 5;
  c.height = CELL * 2;
  const g = c.getContext('2d');
  g.fillStyle = '#ffffff';
  g.fillRect(0, 0, c.width, c.height);
  const pos = [],
    normal = [],
    uv = [];
  const up = new V3(),
    side = new V3(),
    middle = new V3();
  const frames = kites.map((kite, k) => {
    // upright on a side is with its point at the top
    middle.copy(kite[1]).add(kite[3]).multiplyScalar(0.5).lerp(kite[2], 0.12);
    up.copy(kite[0]).sub(kite[2]).normalize();
    side.copy(up).cross(sides[k]).normalize();
    return { up: up.clone(), side: side.clone(), middle: middle.clone() };
  });
  const span = r * 2.5;
  kites.forEach((kite, k) => {
    const { up, side, middle } = frames[k],
      col = k % 5,
      row = Math.floor(k / 5);
    const at = (p) => {
      const d = p.clone().sub(middle);
      return [(col + 0.5 + d.dot(side) / span) / 5, 1 - (row + 0.5 - d.dot(up) / span) / 2];
    };
    const [a, b, cc, d] = kite,
      flip = b.clone().sub(a).cross(cc.clone().sub(a)).dot(sides[k]) < 0;
    for (const t of flip ? [[a, cc, b], [a, d, cc]] : [[a, b, cc], [a, cc, d]])
      for (const p of t) pos.push(p.x, p.y, p.z), normal.push(sides[k].x, sides[k].y, sides[k].z), uv.push(...at(p));
    const size = (CELL / span) * r * (numbers[k] === 10 ? 0.7 : 0.86);
    g.save();
    g.translate((col + 0.5) * CELL, (row + 0.5) * CELL);
    // the edges, a little darker, so each side can be told from the next
    g.beginPath();
    [a, b, cc, d].forEach((p, i) => {
      const e = p.clone().sub(middle);
      g[i ? 'lineTo' : 'moveTo']((e.dot(side) / span) * CELL, (-e.dot(up) / span) * CELL);
    });
    g.closePath();
    g.lineJoin = 'round';
    g.strokeStyle = '#c9ced6';
    g.lineWidth = CELL * 0.022;
    g.stroke();
    g.fillStyle = '#1d1d1f';
    g.font = `800 ${size}px Lexend, system-ui, sans-serif`;
    g.textAlign = 'center';
    g.textBaseline = 'alphabetic';
    const m = g.measureText(numbers[k]);
    g.fillText(numbers[k], 0, (m.actualBoundingBoxAscent - m.actualBoundingBoxDescent) / 2);
    if (numbers[k] === 6 || numbers[k] === 9) g.fillRect(-size * 0.26, size * 0.44, size * 0.52, size * 0.075);
    g.restore();
  });
  const map = new THREE.CanvasTexture(c);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 8;
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geometry.setAttribute('normal', new THREE.Float32BufferAttribute(normal, 3));
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));

  const Z = new V3(0, 0, 1);
  const sideOf = (q) => {
    const u = Z.clone().applyQuaternion(q.clone().invert());
    let best = 0;
    sides.forEach((n, i) => n.dot(u) > sides[best].dot(u) && (best = i));
    return best;
  };
  // lying with side k on top and its number the right way up
  const lying = (k) => new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(frames[k].side, frames[k].up, sides[k])).invert();
  const valueOf = (q) => numbers[sideOf(q)];
  return {
    geometry,
    material: () => phys(0xffffff, { map, roughness: 0.28, clearcoat: 1, clearcoatRoughness: 0.1, emissive: 0xffffff, emissiveMap: map, emissiveIntensity: 0.16 }),
    shape,
    rest: shape.rest,
    valueOf,
    facing: (value) => lying(numbers.indexOf(value)),
    upright: (q) => lying(sideOf(q)),
    fair: (q) => q.clone().multiply(shape.same[Math.floor(Math.random() * 10)]),
  };
}
