// Pieces more than one game is made of. White porcelain and brushed aluminium for whatever holds the game,
// candy enamel for what you play with (Will's pick for the chess set: "Slim, white & silver").
import * as THREE from 'three';
import { V3, FONT, aluminium, box, lathe, mesh, phys, porcelain } from '../../garden/kit.js';

export { V3, FONT };
export const INK = '#2f3136',
  PALE = '#b4b2ac',
  WHITE = '#ffffff';
export const easeOut = (k) => 1 - (1 - k) ** 3;
export const easeInOut = (k) => k * k * (3 - 2 * k);
export const clamp01 = (k) => Math.max(0, Math.min(1, k));

// A flat print w by h units, drawn on its own canvas. `redraw((g, w, h) => …)` works in units, from the middle.
export function print(w, h, dots = 200, { lit = false } = {}) {
  const c = document.createElement('canvas');
  c.width = Math.round(w * dots);
  c.height = Math.round(h * dots);
  const g = c.getContext('2d'),
    t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  const m = new THREE.Mesh(
    new THREE.PlaneGeometry(w, h),
    lit
      ? new THREE.MeshStandardMaterial({ map: t, transparent: true, depthWrite: false, roughness: 0.5, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 })
      : new THREE.MeshBasicMaterial({ map: t, transparent: true, depthWrite: false, toneMapped: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }),
  );
  m.renderOrder = 3;
  m.redraw = (fn) => {
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.clearRect(0, 0, c.width, c.height);
    g.setTransform(dots, 0, 0, dots, c.width / 2, c.height / 2);
    fn(g, w, h);
    t.needsUpdate = true;
  };
  return m;
}
// Words and figures on a print. Shrinks to fit `most` units across.
export function write(g, text, x, y, size, color = INK, { align = 'center', weight = 800, most = Infinity } = {}) {
  // Units are far smaller than a pixel, and a browser rounds letters that small into blobs. Write big, shrink it.
  const big = 100 / size;
  g.save();
  g.translate(x, y + size * 0.04);
  g.scale(1 / big, 1 / big);
  g.fillStyle = color;
  g.textAlign = align;
  g.textBaseline = 'middle';
  g.font = `${weight} 100px ${FONT}`;
  const wide = g.measureText(String(text)).width ?? 0,
    fit = Math.min(1, (most * big) / (wide || 1));
  g.scale(fit, fit);
  g.fillText(String(text), 0, 0);
  g.restore();
}
export function roundRect(g, x, y, w, h, r) {
  g.beginPath();
  g.moveTo(x + r, y);
  g.arcTo(x + w, y, x + w, y + h, r);
  g.arcTo(x + w, y + h, x, y + h, r);
  g.arcTo(x, y + h, x, y, r);
  g.arcTo(x, y, x + w, y, r);
  g.closePath();
}

// ── DICE ── red enamel, because ones are red all over Math Things, with white dots standing a hair proud.
export const PIPS = {
  1: [[0, 0]],
  2: [[-1, 1], [1, -1]],
  3: [[-1, 1], [0, 0], [1, -1]],
  4: [[-1, -1], [1, -1], [-1, 1], [1, 1]],
  5: [[-1, -1], [1, -1], [0, 0], [-1, 1], [1, 1]],
  6: [[-1, -1], [1, -1], [-1, 0], [1, 0], [-1, 1], [1, 1]],
};
export const DIE_RED = '#DC143C';
// Opposite faces make seven. Which number is on which side: [axis, sign] → number.
export const FACES = { '0,1': 3, '0,-1': 4, '1,1': 2, '1,-1': 5, '2,1': 1, '2,-1': 6 };
export function dieGeometry(size, seg = 5) {
  const rounded = box(size, size, size, size * 0.17, seg),
    body = rounded.index ? rounded.toNonIndexed() : rounded,
    pos = [...body.attributes.position.array],
    nor = [...body.attributes.normal.array],
    col = [];
  const red = new THREE.Color(DIE_RED),
    white = new THREE.Color('#fffdf8');
  for (let i = 0; i < pos.length / 3; i++) col.push(red.r, red.g, red.b);
  const r = size * 0.088,
    gap = size * 0.245,
    n = 20;
  for (const [key, v] of Object.entries(FACES)) {
    const [axis, sign] = key.split(',').map(Number);
    const out = new V3().setComponent(axis, sign),
      across = new V3().setComponent((axis + 1) % 3, 1),
      up = new V3().setComponent((axis + 2) % 3, sign);
    for (const [px, py] of PIPS[v]) {
      const c = out.clone().multiplyScalar(size / 2 + size * 0.004).addScaledVector(across, px * gap).addScaledVector(up, py * gap);
      const rim = (k) => c.clone().addScaledVector(across, Math.cos((k * 2 * Math.PI) / n) * r).addScaledVector(up, Math.sin((k * 2 * Math.PI) / n) * r);
      for (let k = 0; k < n; k++)
        for (const p of [c, rim(k), rim(k + 1)]) {
          pos.push(p.x, p.y, p.z);
          nor.push(out.x, out.y, out.z);
          col.push(white.r, white.g, white.b);
        }
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  return geo;
}
export const dieMaterial = () => new THREE.MeshPhysicalMaterial({ vertexColors: true, roughness: 0.28, clearcoat: 1, clearcoatRoughness: 0.1 });
// A little printed die for a card or a sign.
export function drawDie(g, x, y, s, value, { fill = DIE_RED, dot = '#fff', line = null } = {}) {
  roundRect(g, x - s / 2, y - s / 2, s, s, s * 0.22);
  if (fill) (g.fillStyle = fill), g.fill();
  if (line) (g.strokeStyle = line), (g.lineWidth = s * 0.07), g.stroke();
  if (!value) return;
  g.fillStyle = dot;
  for (const [px, py] of PIPS[value]) g.beginPath(), g.arc(x + px * s * 0.26, y + py * s * 0.26, s * 0.1, 0, 7), g.fill();
}

// A round button to push: an aluminium collar, a porcelain cap with a picture on it, and a soft light under the
// rim when it's waiting for you.
export function pushButton(r, pick) {
  const g = new THREE.Group();
  const collar = mesh(lathe([[r * 0.8, 0], [r, 0], [r, 0.12], [r * 0.96, 0.17], [r * 0.84, 0.17], [r * 0.84, 0.02]], 64), aluminium());
  const cap = new THREE.Group();
  const top = mesh(lathe([[0, -0.2], [r * 0.82, -0.2], [r * 0.82, 0.16], [r * 0.76, 0.22], [0, 0.225]], 64), porcelain());
  const face = print(r * 1.5, r * 1.5, 256 / (r * 1.5));
  face.position.z = 0.232;
  cap.add(top, face);
  const glow = new THREE.Mesh(new THREE.RingGeometry(r * 0.99, r * 1.13, 64), new THREE.MeshBasicMaterial({ color: 0x34c759, transparent: true, opacity: 0, depthWrite: false, toneMapped: false }));
  glow.position.z = 0.02;
  g.add(collar, cap, glow);
  g.traverse((o) => (o.userData.pick = pick));
  return Object.assign(g, { cap, face, glow, top });
}
export const picture = {
  // a die with the marks of a tumble round it
  roll(g, r, ink = INK) {
    g.save();
    g.rotate(-0.22);
    drawDie(g, 0, 0, r * 0.86, 5, { fill: ink, dot: '#fff' });
    g.restore();
    g.strokeStyle = ink;
    g.lineWidth = r * 0.1;
    g.lineCap = 'round';
    for (const a of [-0.55, 2.6]) g.beginPath(), g.arc(0, 0, r * 0.82, a, a + 1.05), g.stroke();
  },
  again(g, r, ink = INK) {
    g.strokeStyle = g.fillStyle = ink;
    g.lineWidth = r * 0.17;
    g.lineCap = 'round';
    g.beginPath();
    g.arc(0, 0, r * 0.52, -0.9, 3.9);
    g.stroke();
    g.save();
    g.rotate(-0.9);
    g.beginPath();
    g.moveTo(r * 0.52 - r * 0.3, r * 0.06);
    g.lineTo(r * 0.52 + r * 0.3, r * 0.06);
    g.lineTo(r * 0.52, -r * 0.36);
    g.closePath();
    g.fill();
    g.restore();
  },
};

// A shower of enamel beads for a winner. They fall on whatever is below and are gone.
export function confetti(colors, { width = 7, top = 9, count = 90 } = {}) {
  const mesh = new THREE.InstancedMesh(new THREE.BoxGeometry(0.17, 0.17, 0.05), new THREE.MeshPhysicalMaterial({ roughness: 0.35, clearcoat: 0.8 }), count);
  mesh.castShadow = false;
  mesh.frustumCulled = false;
  mesh.visible = false;
  const bits = [],
    m = new THREE.Matrix4(),
    q = new THREE.Quaternion(),
    one = new V3(1, 1, 1),
    p = new V3();
  let begin = null;
  return {
    mesh,
    burst(now) {
      begin = now;
      bits.length = 0;
      for (let i = 0; i < count; i++) {
        bits.push({ x: (Math.random() - 0.5) * width, y: (Math.random() - 0.5) * 3, z: top + Math.random() * 4, axis: new V3(Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5).normalize(), spin: 3 + Math.random() * 8, fall: 3 + Math.random() * 2.4, sway: Math.random() * 6 });
        mesh.setColorAt(i, new THREE.Color(colors[i % colors.length]));
      }
      mesh.instanceColor.needsUpdate = true;
      mesh.visible = true;
    },
    end: () => ((begin = null), (mesh.visible = false)),
    tick(now) {
      if (begin === null) return false;
      const t = (now - begin) / 1000;
      bits.forEach((b, i) => {
        p.set(b.x + Math.sin(t * 2 + b.sway) * 0.35, b.y, b.z - b.fall * t);
        q.setFromAxisAngle(b.axis, b.spin * t);
        mesh.setMatrixAt(i, m.compose(p, q, one.setScalar(p.z < 0.25 ? 0.0001 : 1)));
      });
      mesh.instanceMatrix.needsUpdate = true;
      if (t > 4.6) this.end();
      return true;
    },
  };
}

// Things that happen after a moment, one after another. Nothing runs by itself: the game's tick does, so a game
// that is put away or started again leaves nothing behind.
export function clock() {
  let list = [];
  const runs = new Set();
  return {
    after: (ms, fn) => list.push({ at: performance.now() + ms, fn }),
    // step(k) with k from 0 to 1 over `ms`, then done(). Calm people get only the end of it.
    run(ms, step, done, { delay = 0, calm = false } = {}) {
      const r = { from: performance.now() + delay, ms, step, done };
      if (calm || ms <= 0) return step(1), done?.(), r;
      runs.add(r);
      return r;
    },
    stop: (r) => runs.delete(r),
    clear() {
      list = [];
      runs.clear();
    },
    get busy() {
      return runs.size > 0;
    },
    tick(now) {
      const due = list.filter((e) => e.at <= now);
      if (due.length) list = list.filter((e) => e.at > now);
      due.forEach((e) => e.fn());
      for (const r of [...runs]) {
        if (now < r.from) continue;
        const k = Math.min(1, (now - r.from) / r.ms);
        r.step(k);
        if (k >= 1 && runs.delete(r)) r.done?.();
      }
      return due.length > 0 || runs.size > 0;
    },
  };
}

// Pale wood with a grain, for pieces that mustn't look like anybody's color.
let grain = null;
export function wood() {
  if (grain) return grain;
  const c = document.createElement('canvas');
  c.width = c.height = 256;
  const g = c.getContext('2d');
  g.fillStyle = '#d9a566';
  g.fillRect(0, 0, 256, 256);
  let seed = 5;
  const rand = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  for (let i = 0; i < 46; i++) {
    const x = rand() * 256,
      bend = (rand() - 0.5) * 26;
    g.beginPath();
    g.moveTo(x, -4);
    g.bezierCurveTo(x + bend, 80, x - bend, 170, x + bend * 0.4, 260);
    g.strokeStyle = rand() < 0.5 ? '#b67f3f' : '#c48d4c';
    g.globalAlpha = 0.25 + rand() * 0.5;
    g.lineWidth = 1 + rand() * 4;
    g.stroke();
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return (grain = t);
}
