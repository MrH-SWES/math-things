// A pack of cards: our own faces, big enough to read on a phone. A card is a number from 0 to 51 (cribbage-rules.js).
// Every face is cut from one picture, so a table full of cards costs little.
import * as THREE from 'three';
import { V3, mesh, phys } from '../../garden/kit.js';
import { easeInOut, write } from './parts.js';
import { RANKS, SUITS, rank, suit, value } from './cribbage-rules.js';

export const CARD = { w: 1.46, h: 2.04, t: 0.035 };
const RED = '#d0112f',
  INK = '#26282d',
  CW = 146,
  CH = 204,
  BORDER = 0.05;
// on a 100 by 100 square, middle at 0
const HEART = 'M0 46C-32 22 -48 4 -48 -16C-48 -34 -35 -44 -22 -44C-11 -44 -3 -37 0 -28C3 -37 11 -44 22 -44C35 -44 48 -34 48 -16C48 4 32 22 0 46Z';
const SHAPES = {
  hearts: HEART,
  diamonds: 'M0 -50Q14 -22 38 0Q14 22 0 50Q-14 22 -38 0Q-14 -22 0 -50Z',
  spades: 'M0 -50C30 -22 47 -8 47 12C47 26 36 34 25 34C16 34 9 30 5 23C6 34 10 42 17 48L-17 48C-10 42 -6 34 -5 23C-9 30 -16 34 -25 34C-36 34 -47 26 -47 12C-47 -8 -30 -22 0 -50Z',
  clubs: 'M0 -48C13 -48 23 -38 23 -26C23 -19 20 -14 16 -9C20 -11 24 -12 28 -12C40 -12 49 -2 49 9C49 21 40 31 28 31C18 31 9 25 5 17C6 32 10 42 17 48L-17 48C-10 42 -6 32 -5 17C-9 25 -18 31 -28 31C-40 31 -49 21 -49 9C-49 -2 -40 -12 -28 -12C-24 -12 -20 -11 -16 -9C-20 -14 -23 -19 -23 -26C-23 -38 -13 -48 0 -48Z',
};
export function drawSuit(g, s, x, y, size, color = s === 1 || s === 3 ? RED : INK) {
  g.save();
  g.translate(x, y);
  g.scale(size / 100, size / 100);
  g.fillStyle = color;
  g.fill(new Path2D(SHAPES[SUITS[s]]));
  g.restore();
}
function sheet() {
  const c = document.createElement('canvas');
  c.width = CW * 13;
  c.height = CH * 4 + CH; // the last row holds the back
  const g = c.getContext('2d');
  g.fillStyle = '#fffefb';
  g.fillRect(0, 0, c.width, c.height);
  for (let id = 0; id < 52; id++) {
    const r = rank(id),
      s = suit(id),
      color = s === 1 || s === 3 ? RED : INK;
    g.setTransform(100, 0, 0, 100, ((id % 13) + 0.5) * CW, (s + 0.5) * CH);
    write(g, RANKS[r - 1], -0.27, -0.52, 0.95, color, { most: 0.78 });
    drawSuit(g, s, 0.26, 0.44, 0.78);
    drawSuit(g, s, 0.5, -0.76, 0.22);
    // what it counts for, on the ones that don't say
    if (r === 1 || r > 10) write(g, value(id), -0.46, 0.76, 0.27, '#8d9097', { weight: 700 });
  }
  g.setTransform(100, 0, 0, 100, CW / 2, CH * 4.5);
  g.fillStyle = '#eef0f3';
  g.beginPath();
  g.rect(-CW / 200, -CH / 200, CW / 100, CH / 100);
  g.fill();
  g.clip();
  g.strokeStyle = '#bcc3cd';
  g.lineWidth = 0.035;
  for (let k = -16; k <= 16; k++)
    for (const d of [-1, 1]) {
      g.beginPath();
      g.moveTo(k * 0.22 - 2, -2 * d);
      g.lineTo(k * 0.22 + 2, 2 * d);
      g.stroke();
    }
  g.setTransform(1, 0, 0, 1, 0, 0);
  const map = new THREE.CanvasTexture(c);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 8;
  return map;
}
function rounded(w, h, r) {
  const s = new THREE.Shape(),
    x = w / 2,
    y = h / 2;
  return s.moveTo(-x + r, -y).lineTo(x - r, -y).quadraticCurveTo(x, -y, x, -y + r).lineTo(x, y - r).quadraticCurveTo(x, y, x - r, y).lineTo(-x + r, y).quadraticCurveTo(-x, y, -x, y - r).lineTo(-x, -y + r).quadraticCurveTo(-x, -y, -x + r, -y);
}
const cell = (geo, col, row) => {
  const p = geo.attributes.position,
    uv = geo.attributes.uv,
    w = CARD.w - BORDER * 2,
    h = CARD.h - BORDER * 2;
  for (let i = 0; i < p.count; i++) uv.setXY(i, (col + 0.5 + (p.getX(i) / w) * 0.98) / 13, 1 - (row + 0.5 - (p.getY(i) / h) * 0.98) / 5);
  uv.needsUpdate = true;
};

export function pack({ parent, count, time, calm }) {
  const map = sheet(),
    paper = { roughness: 0.55, clearcoat: 0.25, map, emissive: 0xffffff, emissiveMap: map, emissiveIntensity: 0.14 },
    bright = phys(0xffffff, paper),
    dim = phys(0x8f949c, { ...paper, emissiveIntensity: 0 });
  const body = new THREE.ExtrudeGeometry(rounded(CARD.w, CARD.h, 0.16), { depth: CARD.t, bevelEnabled: false, curveSegments: 5 }).translate(0, 0, -CARD.t / 2),
    flat = new THREE.ShapeGeometry(rounded(CARD.w - BORDER * 2, CARD.h - BORDER * 2, 0.12), 5),
    backGeo = flat.clone();
  cell(backGeo, 0, 4);
  backGeo.rotateY(Math.PI);
  const rims = {};
  const rim = (color) => (rims[color] ??= phys(color, { roughness: 0.4, clearcoat: 0.5 }));
  const cards = [...Array(count).keys()].map((i) => {
    const g = new THREE.Group(),
      edge = mesh(body, rim('#d5d9df')),
      front = mesh(flat.clone(), bright, false),
      back = mesh(backGeo, bright, false);
    front.position.z = CARD.t / 2 + 0.003;
    back.position.z = -CARD.t / 2 - 0.003;
    g.add(edge, front, back);
    parent.add(g);
    const c = { i, g, edge, front, id: null, up: false, turn: Math.PI, tilt: 0, spin: 0, lift: 0 };
    g.traverse((o) => (o.userData.pick = { card: i }));
    return c;
  });
  const pose = (c) => c.g.rotation.set(c.tilt, 0, c.spin, 'ZXY') && (c.g.quaternion.multiply(new THREE.Quaternion().setFromAxisAngle(new V3(0, 1, 0), c.turn)));
  return {
    cards,
    // which card it is, and whose
    set(c, id, color = '#d5d9df') {
      if (id !== null && id !== c.id) cell(c.front.geometry, id % 13, suit(id));
      c.id = id;
      c.edge.material = rim(color);
    },
    own: (c, color) => (c.edge.material = rim(color)),
    dim: (c, on) => (c.front.material = on ? dim : bright),
    put(c, { x, y, z, tilt = 0, spin = 0, up = c.up }) {
      time.stop(c.run);
      c.g.position.set(x, y, z);
      Object.assign(c, { tilt, spin, up, turn: up ? 0 : Math.PI });
      pose(c);
    },
    // slide, turn over, or both
    move(c, { x, y, z, tilt = 0, spin = 0, up = c.up }, ms = 260, { delay = 0, high = 0.5, then } = {}) {
      time.stop(c.run);
      const from = c.g.position.clone(),
        to = new V3(x, y, z),
        [t0, s0, u0] = [c.tilt, c.spin, c.turn],
        u1 = up ? 0 : Math.PI,
        flips = Math.abs(u1 - u0) > 0.01;
      c.up = up;
      c.run = time.run(
        ms,
        (k) => {
          const e = easeInOut(k);
          c.g.position.lerpVectors(from, to, e);
          c.g.position.z += Math.sin(Math.PI * k) * (flips ? Math.max(high, 0.85) : Math.min(high, 0.1 + from.distanceTo(to) * 0.3));
          c.tilt = t0 + (tilt - t0) * e;
          c.spin = s0 + (spin - s0) * e;
          c.turn = u0 + (u1 - u0) * e;
          pose(c);
        },
        then,
        { delay, calm: calm() },
      );
    },
  };
}
