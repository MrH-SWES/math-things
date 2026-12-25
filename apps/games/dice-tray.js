// Dice in a walled tray, for any game that rolls some: scoop them up, fling them, watch them land. Fair and flat
// every time, because dice-physics.js works the throw out first. The game decides when they may be rolled.
import * as THREE from 'three';
import { mesh, V3 } from '../../garden/kit.js';
import { SQUARE, faceUp, fairStart, poseAt, throwDice } from './dice-physics.js';
import { FACES, dieGeometry, dieMaterial, easeInOut } from './parts.js';
import { sfx } from './sound.js';

// What a kind of die has to know: its look, its number, how to lie with a number on top, and a fair way to start.
const cube = (size) => {
  const valueOf = (q) => {
    const { axis, sign } = faceUp(q);
    return FACES[axis + ',' + sign];
  };
  return {
    geometry: dieGeometry(size),
    material: dieMaterial,
    rest: size / 2,
    valueOf,
    // one of the four ways to sit square with this number on top, the way it already faces if it can
    facing(value, q = null) {
      const all = SQUARE.filter((s) => valueOf(s) === value);
      return q ? all.sort((a, b) => Math.abs(b.dot(q)) - Math.abs(a.dot(q)))[0].clone() : all[0].clone();
    },
    fair: (q) => fairStart(q, Math.random),
  };
};

// n dice this big, between these walls, on a felt this high. `rest(i)` is where die i waits before a roll. One that
// has been used goes pale, in whichever corner is furthest from the others.
// `kind` is for dice that aren't cubes (ten.js).
export function diceTray({ parent, n, size, walls, felt, time, calm, rest, landed, start = (i) => i + 1, kind = cube(size) }) {
  const { valueOf, facing } = kind,
    geo = kind.geometry,
    mat = kind.material(),
    used = kind.material();
  used.color.set(0xffffff);
  used.vertexColors = true;
  used.transparent = true;
  used.opacity = 0.34;
  used.depthWrite = false;
  const dice = [...Array(n).keys()].map((i) => {
    const m = mesh(geo, mat);
    m.userData.pick = { die: i };
    m.position.copy(rest(i));
    m.quaternion.copy(facing(start(i)));
    parent.add(m);
    return { i, m, value: start(i), spent: false, aside: null };
  });
  // the ones being thrown: all of them, unless a game has set some aside
  const live = () => dice.filter((d) => !d.aside);
  let hand = null,
    throwing = null;
  const middle = new V3((walls.x0 + walls.x1) / 2, (walls.y0 + walls.y1) / 2, 0);
  const inside = (p, room) => {
    p.x = Math.max(walls.x0 + room, Math.min(walls.x1 - room, p.x));
    p.y = Math.max(walls.y0 + room, Math.min(walls.y1 - room, p.y));
    return p;
  };
  // where scooped-up dice float: a loose handful round a point
  const huddle = (k) => (n === 1 ? new V3() : new V3(Math.cos((k / n) * Math.PI * 2 + 0.6), Math.sin((k / n) * Math.PI * 2 + 0.6), 0).multiplyScalar(size * (n === 2 ? 0.62 : 0.86)).setZ((k % 2) * 0.24));
  function to(d, place, turn, ms, high = 0.5, then) {
    const from = d.m.position.clone(),
      q0 = d.m.quaternion.clone();
    time.stop(d.run);
    d.run = time.run(
      ms,
      (k) => {
        const e = easeInOut(k);
        d.m.position.lerpVectors(from, place, e);
        d.m.position.z += Math.sin(Math.PI * k) * high;
        d.m.quaternion.slerpQuaternions(q0, turn, e);
      },
      then,
      { calm: calm() },
    );
  }
  function cast(flick) {
    let t = null;
    for (let tries = 0; tries < 14 && !t?.good; tries++) {
      const speed = flick ? flick.clone().clampLength(8, 19) : new V3((Math.random() < 0.5 ? -1 : 1) * (7 + Math.random() * 5), -4 + Math.random() * 8, 0);
      t = throwDice(
        live().map((d) => ({
          p: inside(d.m.position.clone(), size * 0.72).setZ(Math.max(size * 0.9, d.m.position.z - felt)),
          q: d.fair,
          v: new V3(speed.x + (Math.random() - 0.5) * 7, speed.y + (Math.random() - 0.5) * 7, -1 - Math.random() * 3),
          w: new V3((Math.random() - 0.5) * 22 - speed.y * 1.1, (Math.random() - 0.5) * 22 + speed.x * 1.1, (Math.random() - 0.5) * 14),
        })),
        { size, walls, shape: kind.shape },
      );
    }
    live().forEach((d, i) => ((d.frames = t.frames[i]), (d.end = t.rest[i]), (d.value = valueOf(d.end.q))));
    throwing = { t, from: performance.now(), knock: 0 };
    if (calm()) settle();
  }
  function settle() {
    throwing = null;
    for (const d of live()) {
      d.m.position.copy(d.end.p).setZ(felt + kind.rest);
      d.m.quaternion.copy(d.end.q);
    }
    // numbers written on a die are easier to read the right way up, so it turns where it lies
    if (kind.upright) for (const d of live()) to(d, d.m.position.clone(), kind.upright(d.m.quaternion), 240, 0);
    landed(live().map((d) => d.value));
  }
  const api = {
    dice,
    meshes: dice.map((d) => d.m),
    get busy() {
      return !!throwing;
    },
    get held() {
      return !!hand;
    },
    valueOf: (i) => valueOf(dice[i].m.quaternion),
    // back to where they wait, square and bright
    ready() {
      hand = throwing = null;
      dice.forEach((d) => {
        d.spent = false;
        d.home = null;
        d.m.material = mat;
        d.m.castShadow = true;
        to(d, d.aside ?? rest(d.i), facing(d.value, d.m.quaternion), 280, 0.7, () => sfx.put());
      });
    },
    // out of the throw, waiting at this place; null brings it back
    aside(i, place) {
      dice[i].aside = place;
      to(dice[i], place ?? rest(i), facing(dice[i].value, dice[i].m.quaternion), 280, 1.1, () => sfx.put());
    },
    // this one has been used
    spend(i) {
      const d = dice[i],
        room = size * 0.62;
      d.spent = true;
      const corners = [walls.x0 + room, walls.x1 - room].flatMap((x) => [walls.y0 + room, walls.y1 - room].map((y) => new V3(x, y, felt + kind.rest)));
      const near = (c) => Math.min(...dice.filter((o) => o !== d).map((o) => (o.home ?? o.m.position).distanceTo(c)));
      d.home = corners.reduce((a, b) => (Math.min(near(b), 2 * size) - b.distanceTo(d.m.position) * 0.1 > Math.min(near(a), 2 * size) - a.distanceTo(d.m.position) * 0.1 ? b : a));
      to(d, d.home, facing(d.value, d.m.quaternion), 240, 0.35, () => ((d.m.material = used), (d.m.castShadow = false)));
    },
    roll(flick = null) {
      live().forEach((d) => {
        d.spent = false;
        d.m.material = mat;
        d.m.castShadow = true;
        d.fair = kind.fair(d.m.quaternion);
      });
      if (hand || calm()) {
        live().forEach((d) => (time.stop(d.run), d.m.quaternion.copy(d.fair)));
        hand = null;
        return cast(flick);
      }
      let left = live().length;
      live().forEach((d) => to(d, middle.clone().setZ(felt + 2.1).add(huddle(d.i)), d.fair, 260, 0.4, () => --left === 0 && cast(flick)));
    },
    scoop() {
      hand = { trail: [], at: null, shake: 0 };
      live().forEach((d) => time.stop(d.run));
      sfx.pick();
    },
    // a finger at p, a point on the level the dice float at
    carry(p) {
      if (!hand || !p) return;
      const now = performance.now(),
        at = inside(p.clone(), size * 1.2);
      if (hand.at && hand.at.distanceTo(at) > 0.35 && now - hand.shake > 95) (hand.shake = now), sfx.clack(0.18);
      hand.at = at;
      hand.trail.push([now, p.clone()]);
      while (hand.trail.length > 2 && now - hand.trail[0][0] > 110) hand.trail.shift();
    },
    // let go: how they were moving, or null if they were never really held
    letGo() {
      if (!hand?.at) return (hand = null);
      const [t0, a] = hand.trail[0],
        [t1, b] = hand.trail.at(-1),
        v = b.clone().sub(a).multiplyScalar(1000 / Math.max(16, t1 - t0)).setZ(0);
      return v.length() > 3 && performance.now() - t1 < 90 ? v : new V3(Math.random() - 0.5, Math.random() - 0.5, 0).normalize().multiplyScalar(9);
    },
    putBack() {
      hand = null;
      api.ready();
    },
    stop() {
      hand = throwing = null;
    },
    tick(now) {
      if (throwing) {
        const { t, from } = throwing,
          at = now - from;
        while (throwing.knock < t.hits.length && t.hits[throwing.knock].t <= at) {
          const h = t.hits[throwing.knock++];
          sfx.clack(h.hard, h.kind === 'felt');
        }
        for (const d of live()) {
          poseAt(d.frames, at, d.m.position, d.m.quaternion);
          d.m.position.z += felt;
        }
        if (at >= t.ms) settle();
        return true;
      }
      if (!hand?.at) return false;
      live().forEach((d, i) => {
        const p = hand.at.clone().add(huddle(i));
        p.x += Math.sin(now / 47 + i * 2) * 0.05;
        p.z += Math.sin(now / 39 + i) * 0.06;
        d.m.position.lerp(p, 0.32);
        d.m.quaternion.multiply(new THREE.Quaternion().setFromAxisAngle(new V3(Math.sin(i + 1), Math.cos(i * 2), 0.4).normalize(), 0.09));
      });
      return true;
    },
  };
  return api;
}
