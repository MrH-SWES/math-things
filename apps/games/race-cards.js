// Prime Race's cards: pictures only, no words. The filled runner is you and a hollow one is anybody else. A steel
// edge means keep it, a fiery one means it happens now.
import * as THREE from 'three';
import { box, mesh, phys, V3 } from '../../garden/kit.js';
import { INK, easeInOut, print, roundRect, write } from './parts.js';

export const CARD = { w: 1.46, h: 1.95, t: 0.06 };
const EMBER = '#e35a00',
  SOFT = '#9ba0aa';

function runner(g, x, y, r, you, color = INK) {
  g.beginPath();
  g.arc(x, y, r, 0, 7);
  g.lineWidth = r * 0.34;
  g.strokeStyle = color;
  if (you) (g.fillStyle = color), g.fill();
  else (g.fillStyle = '#fff'), g.fill(), g.stroke();
  g.beginPath();
  g.arc(x, y, r * 0.36, 0, 7);
  g.fillStyle = you ? '#fff' : color;
  g.fill();
}
// an arrow bowed by `bow`, from a to b
function arrow(g, ax, ay, bx, by, bow = 0, color = EMBER, w = 0.075) {
  const mx = (ax + bx) / 2 + (by - ay) * bow,
    my = (ay + by) / 2 - (bx - ax) * bow,
    a = Math.atan2(by - my, bx - mx),
    s = w * 3;
  g.strokeStyle = g.fillStyle = color;
  g.lineWidth = w;
  g.lineCap = 'round';
  g.beginPath();
  g.moveTo(ax, ay);
  g.quadraticCurveTo(mx, my, bx - Math.cos(a) * s * 0.8, by - Math.sin(a) * s * 0.8);
  g.stroke();
  g.beginPath();
  g.moveTo(bx, by);
  g.lineTo(bx - Math.cos(a - 0.5) * s, by - Math.sin(a - 0.5) * s);
  g.lineTo(bx - Math.cos(a + 0.5) * s, by - Math.sin(a + 0.5) * s);
  g.closePath();
  g.fill();
}
function step(g, x, y, s, n, color = '#e4e8ee', ink = INK) {
  roundRect(g, x - s / 2, y - s / 2, s, s, s * 0.16);
  g.fillStyle = color;
  g.fill();
  write(g, n, x, y, s * 0.56, ink, { most: s * 0.8 });
}
// the outline of a ten-sided die
export function kiteDie(g, x, y, r, n = '', fill = INK, ink = '#fff') {
  g.beginPath();
  [[0, -1], [0.96, -0.22], [0.96, 0.3], [0, 1], [-0.96, 0.3], [-0.96, -0.22]].forEach(([a, b], i) => g[i ? 'lineTo' : 'moveTo'](x + a * r, y + b * r));
  g.closePath();
  g.lineJoin = 'round';
  g.lineWidth = r * 0.16;
  g.strokeStyle = g.fillStyle = fill;
  g.fill();
  g.stroke();
  g.beginPath();
  [[0, -0.92], [0.6, 0.28], [0, 0.62], [-0.6, 0.28]].forEach(([a, b], i) => g[i ? 'lineTo' : 'moveTo'](x + a * r, y + b * r));
  g.closePath();
  g.lineWidth = r * 0.08;
  g.strokeStyle = ink;
  g.stroke();
  if (n) write(g, n, x, y + r * 0.02, r * 0.72, ink);
}

const DRAW = {
  by(g, w, h, c) {
    write(g, '+' + c.n, 0, -h * 0.225, h * 0.4, INK);
    write(g, '−' + c.n, 0, h * 0.225, h * 0.4, INK);
    g.fillStyle = '#d5d9df';
    g.fillRect(-w * 0.32, -0.015, w * 0.64, 0.03);
  },
  clear(g, w, h) {
    const y = -h * 0.17;
    for (const k of [-2, -1, 0, 1, 2]) roundRect(g, k * 0.235 - 0.1, y - 0.17, 0.2, 0.34, 0.05), (g.fillStyle = k ? '#ffd9b8' : '#e4e8ee'), g.fill();
    runner(g, 0, y, 0.115, true);
    for (const k of [-2, 1]) runner(g, k * 0.235, y, 0.095, false);
    for (const k of [-2, 1]) arrow(g, k * 0.235, y + 0.26, k * 0.12, h * 0.17, 0, EMBER, 0.055);
    step(g, 0, h * 0.31, 0.46, 0);
  },
  hold(g, w, h) {
    write(g, '−', -w * 0.2, h * 0.17, h * 0.42, INK);
    write(g, '÷', w * 0.2, h * 0.17, h * 0.42, INK);
    write(g, '+', -w * 0.2, -h * 0.21, h * 0.34, '#c3c7ce');
    write(g, '×', w * 0.2, -h * 0.21, h * 0.34, '#c3c7ce');
    g.strokeStyle = EMBER;
    g.lineWidth = 0.07;
    g.lineCap = 'round';
    g.beginPath();
    g.moveTo(-w * 0.36, -h * 0.21), g.lineTo(w * 0.36, -h * 0.21);
    g.stroke();
  },
  again(g, w, h) {
    kiteDie(g, -0.16, -0.1, 0.29, '');
    kiteDie(g, 0.2, 0.2, 0.25, '', SOFT);
    g.strokeStyle = g.fillStyle = EMBER;
    g.lineWidth = 0.075;
    g.lineCap = 'round';
    g.beginPath();
    g.arc(0, 0.02, 0.6, -0.8, 3.7);
    g.stroke();
    const a = -0.8,
      x = Math.cos(a) * 0.6,
      y = 0.02 + Math.sin(a) * 0.6;
    g.save();
    g.translate(x, y);
    g.rotate(a);
    g.beginPath(), g.moveTo(-0.15, 0.03), g.lineTo(0.15, 0.03), g.lineTo(0, -0.2), g.closePath(), g.fill();
    g.restore();
  },
  flip(g, w, h) {
    write(g, '37', 0, -h * 0.25, h * 0.36, INK);
    write(g, '73', 0, h * 0.26, h * 0.36, INK);
    // over and round, like turning a page
    arrow(g, -0.3, 0.07, 0.3, 0.07, 0.62);
  },
  swap(g, w, h) {
    runner(g, -0.36, 0, 0.23, false);
    runner(g, 0.36, 0, 0.23, false);
    arrow(g, -0.34, -0.33, 0.34, -0.33, 0.35);
    arrow(g, 0.34, 0.33, -0.34, 0.33, 0.35);
  },
  steal(g, w, h) {
    runner(g, -0.36, -0.42, 0.2, false);
    runner(g, 0.36, 0.42, 0.2, true);
    g.save();
    g.rotate(-0.12);
    roundRect(g, -0.19, -0.25, 0.38, 0.5, 0.06);
    g.fillStyle = '#fff';
    g.fill();
    g.lineWidth = 0.05;
    g.strokeStyle = SOFT;
    g.stroke();
    write(g, '±', 0, 0, 0.32, INK);
    g.restore();
    arrow(g, -0.42, -0.1, 0.06, 0.48, -0.42);
  },
  back: (g, w, h) => pounce(g, h, -1),
  ahead: (g, w, h) => pounce(g, h, 1),
  to64(g, w, h) {
    runner(g, 0, -h * 0.29, 0.21, false);
    arrow(g, 0, -h * 0.13, 0, h * 0.04, 0);
    step(g, 0, h * 0.24, 0.66, 64, INK, '#fff');
  },
};
// on to the nearest one that way, who goes to 0
function pounce(g, h, way) {
  const y = -h * 0.12;
  for (const k of [-1, 0, 1]) roundRect(g, k * 0.38 - 0.16, y - 0.2, 0.32, 0.4, 0.06), (g.fillStyle = '#e4e8ee'), g.fill();
  runner(g, -way * 0.38, y, 0.155, true);
  runner(g, way * 0.38, y, 0.135, false);
  arrow(g, -way * 0.38, y - 0.27, way * 0.38, y - 0.25, way * 0.34);
  arrow(g, way * 0.38, y + 0.27, way * 0.12, h * 0.27, way * -0.2, SOFT, 0.06);
  step(g, -way * 0.12, h * 0.31, 0.42, 0);
}
export const drawFace = (g, w, h, c) => DRAW[c.kind](g, w, h, c);

export const TELL = {
  by: (c) => `Keep it: add or take away ${c.n}`,
  clear: () => 'Keep it: everybody within two steps of a runner of yours goes back to 0',
  hold: () => 'Keep it: somebody may only take away and divide on their next turn',
  again: () => 'Roll again',
  flip: () => 'Turn your number back to front',
  swap: () => 'Two runners change places',
  steal: () => "Take somebody's kept card",
  back: () => 'Go back to the nearest runner behind you, who goes to 0',
  ahead: () => 'Go on to the nearest runner in front of you, who goes to 0',
  to64: () => 'Send any runner to 64',
};

// The 24 as things that can fly about: from the pack, up to your eyes, to a rack, and back.
export function raceCards({ parent, list, keeps, time, calm }) {
  const { w, h, t } = CARD,
    body = box(w, h, t, 0.028, 3),
    steel = phys(0xc9ced6, { metalness: 0.35, roughness: 0.35 }),
    fire = phys(0xe8701a, { roughness: 0.32, clearcoat: 1 });
  const back = print(w - 0.12, h - 0.12, 120);
  back.redraw((g, bw, bh) => {
    roundRect(g, -bw / 2, -bh / 2, bw, bh, 0.08);
    g.fillStyle = '#3c4149';
    g.fill();
    kiteDie(g, 0, 0, 0.36, '', '#ff9a1f', '#3c4149');
  });
  const faces = new Map();
  const faceOf = (c) => {
    const key = c.kind + (c.n ?? '');
    if (!faces.has(key)) {
      const p = print(w - 0.12, h - 0.12, 230);
      p.redraw((g, fw, fh) => {
        roundRect(g, -fw / 2, -fh / 2, fw, fh, 0.08);
        g.fillStyle = '#fff';
        g.fill();
        drawFace(g, fw, fh, c);
      });
      faces.set(key, p);
    }
    return faces.get(key);
  };
  const cards = list.map((c) => {
    const g = new THREE.Group(),
      front = new THREE.Mesh(faceOf(c).geometry, faceOf(c).material),
      rear = new THREE.Mesh(back.geometry, back.material);
    front.position.z = t / 2 + 0.004;
    rear.position.z = -t / 2 - 0.004;
    rear.rotation.y = Math.PI;
    front.renderOrder = rear.renderOrder = 3;
    g.add(mesh(body, keeps.includes(c.kind) ? steel : fire), front, rear);
    g.traverse((o) => (o.userData.pick = { card: c.id }));
    g.visible = false;
    parent.add(g);
    return { ...c, g };
  });
  const DOWN = new THREE.Quaternion().setFromAxisAngle(new V3(0, 1, 0), Math.PI);
  return {
    cards,
    of: (id) => cards.find((c) => c.id === id),
    DOWN,
    put(c, at, turn = new THREE.Quaternion(), size = 1) {
      time.stop(c.run);
      c.g.visible = true;
      c.g.position.copy(at);
      c.g.quaternion.copy(turn);
      c.g.scale.setScalar(size);
    },
    move(c, at, turn, size, ms, { high = 0, then, delay = 0 } = {}) {
      time.stop(c.run);
      const p0 = c.g.position.clone(),
        q0 = c.g.quaternion.clone(),
        s0 = c.g.scale.x;
      c.run = time.run(
        ms,
        (k) => {
          const e = easeInOut(k);
          c.g.position.lerpVectors(p0, at, e);
          c.g.position.z += Math.sin(Math.PI * k) * high;
          c.g.quaternion.slerpQuaternions(q0, turn, e);
          c.g.scale.setScalar(s0 + (size - s0) * e);
        },
        then,
        { calm: calm(), delay },
      );
    },
  };
}
