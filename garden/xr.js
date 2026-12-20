// The Tool Garden in a headset (Quest 3 first), through WebXR.
//
// One is one: a Garden unit is 10 cm, so the headset's metres are scaled by ten
// and a unit cube is a litre you can hold. The Garden is Z-up; WebXR is Y-up.
// A rig turns one into the other. Nothing in the room, the docks or any tool
// changes size or rules: the desktop and touchscreen controls are untouched.
//
// Hands and controllers point. Each ray drives the room's existing pointer
// path through a virtual camera fixed at the hand when the press starts, so
// every tool keeps the drags, taps and snapping it already has. A press on
// bare floor walks you there. The bead bracelet on your left wrist (or X/Y/A/B)
// opens the tools. The round grip beside the last tool you used moves it:
// point, hold, slide it along the floor and twist your wrist to turn it.
import * as THREE from 'three';
import { snapYaw, startSnap } from './yaw-snap.js';

const V3 = THREE.Vector3;
export const SCALE = 10; // Garden units per metre
// The virtual camera behind each press. Wide, so a small hand wobble moves a
// few pixels, not a tool's whole tap allowance.
export const POINTER_FOV = 80;
const DEAD_ZONE = (1.4 * Math.PI) / 180; // a press that turns less than this is still a tap
const DEAD_SLIDE = 0.15; // 1.5 cm of hand travel
const TELEPORT_MIN_MS = 150;
const REACH = 80; // 8 m: the farthest floor you can walk to in one step
const SNAP_TURN = Math.PI / 6;
// Zoom: you grow or shrink against the room. 0.05 = you are 8 cm tall,
// 20 = 32 m tall. True size pulls you in when you pass near it.
export const ZOOM_MIN = 0.05;
export const ZOOM_MAX = 20;
const ZOOM_SNAP = Math.log(1.08);
// The size of the room as you see it, said plainly.
export function zoomWords(k) {
  if (Math.abs(k - 1) < 1e-9) return 'True size';
  const f = k < 1 ? 1 / k : k;
  const n = f < 10 ? String(Math.round(f * 10) / 10) : String(Math.round(f));
  return k < 1 ? `Everything ${n}× bigger` : `Everything ${n}× smaller`;
}

const Z = new V3(0, 0, 1);
const qUp = new THREE.Quaternion().setFromAxisAngle(new V3(1, 0, 0), Math.PI / 2); // WebXR Y-up -> Garden Z-up

// The rig's pose: Garden yaw about world up, then the Y-up to Z-up quarter turn.
export function rigQuaternion(yaw, out = new THREE.Quaternion()) {
  return out.setFromAxisAngle(Z, yaw).multiply(qUp);
}
// A world point to a pixel on a virtual camera's own screen.
export function toPixel(point, cam, w, h) {
  const p = point.clone().project(cam);
  return { x: ((p.x + 1) * w) / 2, y: ((1 - p.y) * h) / 2, behind: p.z > 1 || p.z < -1 };
}
// Twist of a pointer about its own forward axis, against world up.
export function rollOf(matrixWorld) {
  const f = new V3(0, 0, -1).transformDirection(matrixWorld);
  const up = new V3(0, 1, 0).transformDirection(matrixWorld);
  const ref = Z.clone().addScaledVector(f, -f.dot(Z));
  if (ref.lengthSq() < 1e-6) return null; // pointing straight up or down
  ref.normalize();
  return Math.atan2(ref.clone().cross(up).dot(f), ref.dot(up));
}
function endSession(s) {
  try {
    Promise.resolve(s?.end()).catch(() => {});
  } catch {}
}
const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));
// Phones and tablets, but not headsets (whose browsers also say Android).
export function handheld(ua = '', touchPoints = 0) {
  if (/OculusBrowser|Quest|Pico|Wolvic|VR\b/i.test(ua)) return false;
  return /Android|iPhone|iPad|iPod|Mobile/i.test(ua) || (/Macintosh/.test(ua) && touchPoints > 1);
}

function label(text, w, h, draw) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const g = c.getContext('2d');
  draw(g, w, h, text);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  return { canvas: c, g, tex };
}
const FONT = (px, weight = 600) => `${weight} ${px}px Lexend, system-ui, sans-serif`;
const fixture = (o) => {
  o.userData.roomFixture = true; // kept out of the floor's contact shadows
  return o;
};

export function createXR(env) {
  const { renderer, room, scene, camera, controls, floor } = env;
  const state = { presenting: false, mode: null };
  if (!navigator.xr || !renderer) return state;
  const canvas = renderer.domElement;
  // A virtual pointer was never seen by the browser, so capture can refuse it.
  for (const name of ['setPointerCapture', 'releasePointerCapture']) {
    const native = canvas[name].bind(canvas);
    canvas[name] = (id) => {
      try {
        native(id);
      } catch {}
    };
  }

  // ── Buttons on the page ──
  const bar = document.createElement('div');
  bar.id = 'xr';
  bar.setAttribute('role', 'group');
  bar.setAttribute('aria-label', 'Headset');
  bar.hidden = true;
  const headset =
    '<svg aria-hidden="true" viewBox="0 0 28 18" width="26" height="17" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"><path d="M3 3h22a2 2 0 0 1 2 2v7a3 3 0 0 1-3 3h-5l-2.5-3h-5L9 15H4a3 3 0 0 1-3-3V5a2 2 0 0 1 2-2z"/></svg>';
  const vrButton = document.createElement('button');
  vrButton.type = 'button';
  vrButton.dataset.mode = 'immersive-vr';
  vrButton.title = 'Enter VR';
  vrButton.setAttribute('aria-label', 'Enter VR');
  vrButton.innerHTML = headset + '<span>VR</span>';
  vrButton.hidden = true;
  const arButton = vrButton.cloneNode(true);
  arButton.dataset.mode = 'immersive-ar';
  arButton.title = 'Enter VR with your own room around you';
  arButton.setAttribute('aria-label', arButton.title);
  arButton.querySelector('span').textContent = 'AR';
  bar.append(vrButton, arButton);
  document.body.append(bar);
  // A message about the headset, shown under its own buttons.
  const said = document.createElement('div');
  said.className = 'xr-said';
  said.setAttribute('role', 'status');
  bar.append(said);
  let saidTimer;
  function say(text) {
    said.textContent = text;
    clearTimeout(saidTimer);
    saidTimer = setTimeout(() => (said.textContent = ''), 4000);
  }
  // Phone browsers also report WebXR (phone-in-a-viewer VR and camera AR),
  // but these modes are built for a headset. Offer them on a headset, and on
  // a computer, where a headset emulator can drive them.
  const onHandheld = handheld(navigator.userAgent, navigator.maxTouchPoints);
  for (const [button, mode] of [[vrButton, 'immersive-vr'], [arButton, 'immersive-ar']]) {
    if (onHandheld) continue;
    navigator.xr
      .isSessionSupported(mode)
      .then((ok) => {
        button.hidden = !ok;
        bar.hidden = vrButton.hidden && arButton.hidden;
      })
      .catch(() => {});
    button.addEventListener('click', () => enter(mode));
  }
  async function enter(mode) {
    if (state.presenting || state.starting) return;
    state.starting = true;
    let session;
    try {
      // Requested straight from the click, while the browser still counts it as one.
      session = await navigator.xr.requestSession(mode, {
        requiredFeatures: ['local-floor'],
        optionalFeatures: ['hand-tracking', 'bounded-floor'],
      });
      state.mode = mode;
      renderer.xr.setReferenceSpaceType('local-floor');
      await renderer.xr.setSession(session);
    } catch (err) {
      console.error(err);
      // Leave nothing half-started: no open session, and the room as it was.
      endSession(session);
      leave();
      say(mode === 'immersive-ar' ? 'AR didn’t start on this device.' : 'VR didn’t start on this device.');
    } finally {
      state.starting = false;
    }
  }

  // ── The rig: you, in the room ──
  const rig = fixture(new THREE.Group());
  rig.name = 'Viewer';
  rig.scale.setScalar(SCALE);
  let rigYaw = 0;
  function setRig(x, y, yaw) {
    rigYaw = yaw;
    rig.position.set(x, y, floor);
    rigQuaternion(yaw, rig.quaternion);
    rig.updateMatrixWorld(true);
  }
  const eyes = new THREE.PerspectiveCamera(70, 1, 0.02, 500); // metres, inside the rig
  rig.add(eyes);
  renderer.xr.enabled = true;
  // The rig is scaled, so the room computes the eyes itself each frame (see sync).
  renderer.xr.cameraAutoUpdate = false;
  const head = { p: new V3(), q: new THREE.Quaternion(), s: new V3() };
  function headForward() {
    const f = new V3(0, 0, -1).applyQuaternion(head.q).setZ(0);
    return f.lengthSq() > 1e-6 ? f.normalize() : new V3(0, 1, 0);
  }
  // Turn the rig about your head, then slide it so your head is over `to`.
  function turnAbout(delta) {
    const p = rig.position.clone().sub(head.p).applyAxisAngle(Z, delta).add(head.p);
    setRig(p.x, p.y, rigYaw + delta); // your head stays put; the room turns about it
  }
  let zoom = 1; // you, relative to true size
  function setZoom(k, pivot = head.p) {
    k = THREE.MathUtils.clamp(k, ZOOM_MIN, ZOOM_MAX);
    // Keep the pivot's spot on the floor where it is; your feet stay on the floor.
    const local = rig.worldToLocal(pivot.clone());
    rig.scale.setScalar(SCALE * k);
    rig.updateMatrixWorld(true);
    const after = rig.localToWorld(local);
    setRig(rig.position.x + pivot.x - after.x, rig.position.y + pivot.y - after.y, rigYaw);
    zoom = k;
    eyes.far = Math.max(500, 600 / k);
    showZoom();
  }
  function walkTo(to) {
    setRig(rig.position.x + to.x - head.p.x, rig.position.y + to.y - head.p.y, rigYaw);
    head.p.x = to.x;
    head.p.y = to.y;
  }

  // ── Materials ──
  const bead = new THREE.MeshStandardMaterial({ color: 0xc9c4ba, metalness: 0.55, roughness: 0.32 });
  const enamel = new THREE.MeshStandardMaterial({ color: 0x2b2d31, metalness: 0.1, roughness: 0.4 });
  const glow = (color, opacity = 1) =>
    new THREE.MeshBasicMaterial({ color, transparent: opacity < 1, opacity, toneMapped: false, depthWrite: opacity === 1 });

  // ── Pointers: one per hand or controller ──
  const beam = new THREE.CylinderGeometry(0.0016, 0.0016, 1, 6).rotateX(Math.PI / 2).translate(0, 0, -0.5);
  const pointers = [0, 1].map((i) => {
    const ray = renderer.xr.getController(i);
    const grip = renderer.xr.getControllerGrip(i);
    const hand = renderer.xr.getHand(i);
    rig.add(ray, grip, hand);
    const line = new THREE.Mesh(beam, glow(0xffffff, 0.55));
    line.frustumCulled = false;
    line.visible = false;
    ray.add(line);
    const dot = fixture(new THREE.Mesh(new THREE.SphereGeometry(0.07, 16, 12), glow(0xffffff)));
    dot.frustumCulled = false;
    dot.visible = false;
    scene.add(dot);
    // A plain, chunky controller body until the hand is seen.
    const body = new THREE.Mesh(new THREE.CapsuleGeometry(0.018, 0.07, 6, 12).rotateX(Math.PI / 2), enamel);
    body.position.z = 0.02;
    body.visible = false;
    grip.add(body);
    const p = { i, ray, grip, hand, line, dot, body, source: null, press: null, pointerId: 1700 + i, joints: [] };
    ray.addEventListener('connected', (e) => {
      p.source = e.data;
      p.isHand = !!e.data.hand;
      body.visible = !p.isHand;
      line.visible = true;
      if (p.isHand) dressHand(p);
      if (e.data.handedness === 'left') wearBracelet(p);
    });
    ray.addEventListener('disconnected', () => {
      cancel(p);
      p.source = null;
      line.visible = dot.visible = body.visible = false;
      if (bracelet.parent && bracelet.userData.owner === p) bracelet.removeFromParent();
    });
    ray.addEventListener('selectstart', () => press(p, 'select'));
    ray.addEventListener('selectend', () => releasePress(p, 'select'));
    ray.addEventListener('squeezestart', () => press(p, 'squeeze'));
    ray.addEventListener('squeezeend', () => releasePress(p, 'squeeze'));
    return p;
  });
  // Tracked hands: one small bead per joint, sized to the joint.
  const knuckle = new THREE.SphereGeometry(1, 12, 8);
  function dressHand(p) {
    for (const joint of Object.values(p.hand.joints)) {
      if (joint.userData.bead) continue;
      const m = new THREE.Mesh(knuckle, bead);
      m.frustumCulled = false;
      joint.add(m);
      joint.userData.bead = m;
    }
  }
  // The bead bracelet: the tools button, worn on the left wrist.
  const bracelet = new THREE.Group();
  {
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.042, 0.009, 12, 40), bead);
    const beads = new THREE.InstancedMesh(new THREE.SphereGeometry(0.0115, 12, 8), glow(0xe8b44a), 8);
    const m = new THREE.Matrix4();
    for (let k = 0; k < 8; k++) {
      const a = (k / 8) * Math.PI * 2;
      beads.setMatrixAt(k, m.makeTranslation(Math.cos(a) * 0.042, Math.sin(a) * 0.042, 0));
    }
    ring.frustumCulled = beads.frustumCulled = false;
    bracelet.add(ring, beads);
    bracelet.userData.hit = new THREE.Mesh(new THREE.SphereGeometry(0.075, 12, 8), new THREE.MeshBasicMaterial({ visible: false }));
    bracelet.add(bracelet.userData.hit);
  }
  function wearBracelet(p) {
    bracelet.userData.owner = p;
    bracelet.position.set(0, 0, p.isHand ? 0.02 : 0.09);
    (p.isHand ? p.hand.joints.wrist ?? p.grip : p.grip).add(bracelet);
  }

  // ── The tool shelf: a picker you can point at ──
  const COLS = 7,
    CELL_W = 280,
    CELL_H = 290,
    HEAD = 150,
    PAD = 28;
  const entries = [...env.catalog, { id: 'truesize', name: 'True size' }, { id: 'leave', name: 'Leave VR' }];
  const special = (id) => id === 'leave' || id === 'truesize';
  const rows = Math.ceil(entries.length / COLS);
  const shelf = label('', COLS * CELL_W + 2 * PAD, HEAD + rows * CELL_H + PAD, () => {});
  const shelfWidth = 14; // 1.4 m
  const menu = fixture(
    new THREE.Mesh(
      new THREE.PlaneGeometry(shelfWidth, (shelfWidth * shelf.canvas.height) / shelf.canvas.width),
      new THREE.MeshBasicMaterial({ map: shelf.tex, transparent: true, toneMapped: false }),
    ),
  );
  menu.renderOrder = 10;
  menu.visible = false;
  const lit = fixture(
    new THREE.Mesh(
      new THREE.PlaneGeometry((CELL_W - 12) / shelf.canvas.width * shelfWidth, (CELL_H - 12) / shelf.canvas.width * shelfWidth),
      glow(0xe8b44a, 0.28),
    ),
  );
  lit.position.z = 0.01;
  lit.visible = false;
  menu.add(lit);
  scene.add(menu);
  function cellRect(k) {
    const c = k % COLS,
      r = Math.floor(k / COLS);
    return { x: PAD + c * CELL_W, y: HEAD + r * CELL_H, w: CELL_W, h: CELL_H };
  }
  function paintShelf() {
    const { g, canvas: c } = shelf;
    g.clearRect(0, 0, c.width, c.height);
    g.fillStyle = 'rgba(250,249,246,0.94)';
    g.beginPath();
    g.roundRect(0, 0, c.width, c.height, 48);
    g.fill();
    g.fillStyle = '#2b2d31';
    g.font = FONT(64, 700);
    g.textBaseline = 'middle';
    g.fillText('Math Things.', PAD + 12, 62);
    g.font = FONT(30, 400);
    g.fillStyle = '#5d5a54';
    g.fillText('Point and pull the trigger, or pinch, to bring a tool. A check means it is out; choose it again to put it away.', PAD + 12, 118);
    const out = new Set(env.live().filter((t) => t.out).map((t) => t.id));
    entries.forEach((entry, k) => {
      const { x, y, w, h } = cellRect(k);
      g.fillStyle = special(entry.id) ? '#2b2d31' : '#ffffff';
      g.beginPath();
      g.roundRect(x + 8, y + 8, w - 16, h - 16, 26);
      g.fill();
      if (!special(entry.id)) {
        const img = env.thumbnail(entry.id);
        if (img?.complete && img.naturalWidth) {
          const s = Math.min((w - 40) / img.naturalWidth, 170 / img.naturalHeight);
          const iw = img.naturalWidth * s,
            ih = img.naturalHeight * s;
          g.drawImage(img, x + (w - iw) / 2, y + 24 + (170 - ih) / 2, iw, ih);
        } else if (img) img.addEventListener('load', () => menu.visible && paintShelf(), { once: true });
      }
      g.fillStyle = special(entry.id) ? '#ffffff' : '#2b2d31';
      g.font = FONT(entry.name.length > 18 ? 25 : 29);
      g.textAlign = 'center';
      wrapText(g, entry.name, x + w / 2, special(entry.id) ? y + h / 2 - (entry.id === 'truesize' ? 18 : 0) : y + 226, w - 34, 32);
      if (entry.id === 'truesize') {
        g.font = FONT(22, 400);
        wrapText(g, zoomWords(zoom), x + w / 2, y + h / 2 + 30, w - 34, 26);
      }
      g.textAlign = 'left';
      if (out.has(entry.id)) {
        g.fillStyle = '#2f7d4f';
        g.beginPath();
        g.arc(x + w - 38, y + 38, 20, 0, Math.PI * 2);
        g.fill();
        g.strokeStyle = '#fff';
        g.lineWidth = 6;
        g.beginPath();
        g.moveTo(x + w - 48, y + 38);
        g.lineTo(x + w - 40, y + 46);
        g.lineTo(x + w - 27, y + 30);
        g.stroke();
      }
    });
    shelf.tex.needsUpdate = true;
  }
  function wrapText(g, text, cx, cy, width, line) {
    const words = text.split(' '),
      lines = [''];
    for (const word of words) {
      const next = lines.at(-1) ? lines.at(-1) + ' ' + word : word;
      if (g.measureText(next).width > width && lines.at(-1)) lines.push(word);
      else lines[lines.length - 1] = next;
    }
    lines.forEach((l, k) => g.fillText(l, cx, cy + (k - (lines.length - 1) / 2) * line));
  }
  function openShelf() {
    env.closePicker();
    paintShelf();
    const f = headForward();
    menu.scale.setScalar(zoom);
    menu.position.copy(head.p).addScaledVector(f, 12 * zoom);
    menu.position.z = Math.max(floor + 6 * zoom, head.p.z - 2 * zoom);
    menu.up.copy(Z);
    menu.lookAt(head.p.x, head.p.y, menu.position.z);
    menu.updateMatrixWorld(true);
    menu.visible = true;
  }
  const closeShelf = () => {
    menu.visible = false;
    lit.visible = false;
  };
  function shelfCell(hitPoint) {
    if (!hitPoint) return -1;
    const uv = hitPoint.uv;
    const px = uv.x * shelf.canvas.width,
      py = (1 - uv.y) * shelf.canvas.height;
    const k = entries.findIndex((_, i) => {
      const r = cellRect(i);
      return px >= r.x && px < r.x + r.w && py >= r.y && py < r.y + r.h;
    });
    return k;
  }
  function litCell(k) {
    lit.visible = k >= 0;
    if (k < 0) return;
    const r = cellRect(k);
    const W = shelf.canvas.width,
      H = shelf.canvas.height,
      s = shelfWidth / W;
    lit.position.set((r.x + r.w / 2 - W / 2) * s, (H / 2 - r.y - r.h / 2) * s, 0.01);
  }
  async function choose(k) {
    const entry = entries[k];
    if (!entry) return;
    if (entry.id === 'truesize') {
      closeShelf();
      easeZoom(1);
      return;
    }
    if (entry.id === 'leave') {
      closeShelf();
      renderer.xr.getSession()?.end();
      return;
    }
    const was = env.live().find((t) => t.id === entry.id && t.out);
    await env.summon(entry);
    const t = env.live().find((o) => o.id === entry.id);
    if (!was && t?.out) bringToYou(t);
    paintShelf();
  }
  // A new tool lands on the floor in front of you, its front toward you.
  function bringToYou(t) {
    env.release(t);
    t.root.updateMatrixWorld(true);
    const size = t.api.bounds().getSize(new V3());
    const reach = Math.max(7 * Math.min(1, zoom), 0.5 * Math.hypot(size.x, t.board ? 1 : size.y) + 4);
    const f = headForward();
    const at = head.p.clone().addScaledVector(f, reach);
    t.root.position.set(at.x, at.y, t.root.position.z);
    t.root.rotation.z = Math.atan2(-f.x, f.y);
    env.invalidate();
  }

  // ── Moving a whole tool: a grip on the floor beside the last tool you used ──
  const grip = fixture(new THREE.Group());
  {
    const puck = new THREE.Mesh(new THREE.CylinderGeometry(0.95, 1.05, 0.3, 48).rotateX(Math.PI / 2), bead);
    puck.position.z = 0.15;
    const icon = label('', 256, 256, (g, w, h) => {
      g.strokeStyle = '#2b2d31';
      g.lineWidth = 14;
      g.lineCap = g.lineJoin = 'round';
      const c = w / 2,
        r = 92,
        a = 26;
      g.beginPath();
      g.moveTo(c, c - r);
      g.lineTo(c, c + r);
      g.moveTo(c - r, c);
      g.lineTo(c + r, c);
      for (const [dx, dy] of [[0, -1], [0, 1], [-1, 0], [1, 0]]) {
        const tx = c + dx * r,
          ty = c + dy * r;
        g.moveTo(tx - dy * a - dx * a, ty - dx * a - dy * a);
        g.lineTo(tx, ty);
        g.lineTo(tx + dy * a - dx * a, ty + dx * a - dy * a);
      }
      g.stroke();
    });
    const top = new THREE.Mesh(
      new THREE.CircleGeometry(0.8, 48),
      new THREE.MeshBasicMaterial({ map: icon.tex, transparent: true, toneMapped: false }),
    );
    top.position.z = 0.31;
    grip.add(puck, top);
    grip.userData.hit = new THREE.Mesh(new THREE.CylinderGeometry(1.3, 1.3, 1.2, 16).rotateX(Math.PI / 2), new THREE.MeshBasicMaterial({ visible: false }));
    grip.userData.hit.position.z = 0.6;
    grip.add(grip.userData.hit);
    grip.visible = false;
    scene.add(grip);
  }
  function placeGrip() {
    const t = env.active();
    const busy = pointers.some((p) => p.press?.kind === 'move' && p.press.tool === t);
    if (!t?.out || t.animating || t.api.wall || t.api.find) {
      if (!busy) grip.visible = false;
      return;
    }
    if (busy) return;
    t.root.updateMatrixWorld(true);
    const box = t.api.bounds().clone().applyMatrix4(t.group.matrixWorld);
    const q = new V3(THREE.MathUtils.clamp(head.p.x, box.min.x, box.max.x), THREE.MathUtils.clamp(head.p.y, box.min.y, box.max.y), floor);
    const away = new V3(head.p.x - q.x, head.p.y - q.y, 0);
    if (away.lengthSq() < 1e-4) away.copy(headForward()).negate();
    away.normalize();
    grip.scale.setScalar(zoom);
    grip.position.copy(q).addScaledVector(away, 1.6 * zoom);
    grip.position.z = floor;
    grip.visible = true;
    grip.updateMatrixWorld(true); // a press can land before the next frame is drawn
  }

  // ── Floor target for walking ──
  const target = fixture(new THREE.Group());
  {
    const ring = new THREE.Mesh(new THREE.RingGeometry(2.1, 2.5, 48), glow(0xffffff, 0.85));
    const disc = new THREE.Mesh(new THREE.CircleGeometry(2.1, 48), glow(0xffffff, 0.18));
    ring.position.z = disc.position.z = 0.03;
    target.add(ring, disc);
    target.visible = false;
    scene.add(target);
  }

  // ── Rays, presses and the room's pointer path ──
  const caster = new THREE.Raycaster();
  const floorPlane = new THREE.Plane(new V3(0, 0, 1), -floor);
  function worldRay(p, out = caster.ray) {
    out.origin.setFromMatrixPosition(p.ray.matrixWorld);
    out.direction.set(0, 0, -1).transformDirection(p.ray.matrixWorld);
    return out;
  }
  function floorHit(ray) {
    const hit = ray.intersectPlane(floorPlane, new V3());
    if (!hit || hit.distanceTo(head.p) > REACH * zoom) return null;
    return hit;
  }
  // A camera at the hand, looking down the ray. The pointer sits at its middle.
  function pointerCamera(p) {
    const cam = new THREE.PerspectiveCamera(POINTER_FOV, innerWidth / innerHeight, 0.01, 6000);
    const s = new V3();
    p.ray.matrixWorld.decompose(cam.position, cam.quaternion, s);
    cam.updateMatrixWorld(true);
    cam.updateProjectionMatrix();
    return cam;
  }
  // The room reads `camera` for every ray and projection. During a virtual
  // pointer's event it looks through that pointer's camera, then back.
  const saved = { p: new V3(), q: new THREE.Quaternion(), s: new V3(), proj: new THREE.Matrix4(), inv: new THREE.Matrix4() };
  function through(cam, fn) {
    const { fov, aspect, near, far } = camera;
    saved.p.copy(camera.position);
    saved.q.copy(camera.quaternion);
    saved.s.copy(camera.scale);
    saved.proj.copy(camera.projectionMatrix);
    saved.inv.copy(camera.projectionMatrixInverse);
    camera.position.copy(cam.position);
    camera.quaternion.copy(cam.quaternion);
    camera.scale.set(1, 1, 1);
    Object.assign(camera, { fov: cam.fov, aspect: cam.aspect, near: cam.near, far: cam.far });
    camera.updateProjectionMatrix();
    camera.updateMatrixWorld(true);
    try {
      return fn();
    } finally {
      Object.assign(camera, { fov, aspect, near, far });
      camera.position.copy(saved.p);
      camera.quaternion.copy(saved.q);
      camera.scale.copy(saved.s);
      camera.projectionMatrix.copy(saved.proj);
      camera.projectionMatrixInverse.copy(saved.inv);
      camera.updateMatrixWorld(true);
    }
  }
  function event(type, p, x, y) {
    const pressed = type !== 'pointerup' && type !== 'pointercancel';
    return {
      type,
      clientX: x,
      clientY: y,
      pageX: x,
      pageY: y,
      offsetX: x,
      offsetY: y,
      screenX: x,
      screenY: y,
      pointerId: p.pointerId,
      // Neither a finger nor a mouse: no two-finger room gestures, no hover,
      // and the press reaches the math at once.
      pointerType: 'pen',
      isPrimary: true,
      button: 0,
      buttons: pressed ? 1 : 0,
      pressure: pressed ? 0.5 : 0,
      width: 1,
      height: 1,
      detail: 0,
      timeStamp: performance.now(),
      shiftKey: false,
      ctrlKey: false,
      metaKey: false,
      altKey: false,
      target: canvas,
      currentTarget: canvas,
      composedPath: () => [canvas, document.body, document],
      getCoalescedEvents: () => [],
      preventDefault() {},
      stopPropagation() {},
      stopImmediatePropagation() {},
    };
  }
  // How far along the ray the press landed on the tool, so later hand
  // positions can be turned into points at the same depth.
  function depthOn(tool, ray) {
    caster.ray.copy(ray);
    const hits = caster.intersectObject(tool.root, true).filter((h) => h.object.visible && h.object.material?.visible !== false);
    if (hits.length) return hits[0].distance;
    const local = ray.clone().applyMatrix4(tool.group.matrixWorld.clone().invert());
    const p = local.intersectBox(tool.api.bounds(), new V3());
    return p ? p.applyMatrix4(tool.group.matrixWorld).distanceTo(ray.origin) : 10;
  }
  const cx = () => innerWidth / 2,
    cy = () => innerHeight / 2;

  function press(p, kind) {
    if (!p.source || p.press) return;
    const ray = worldRay(p, new THREE.Ray());
    if (kind === 'select' && menu.visible) {
      caster.ray.copy(ray);
      const [hit] = caster.intersectObject(menu, false);
      if (hit) {
        p.press = { kind: 'shelf', via: kind, cell: shelfCell(hit) };
        return;
      }
    }
    if (bracelet.parent && bracelet.userData.owner !== p) {
      caster.ray.copy(ray);
      if (caster.intersectObject(bracelet.userData.hit, false).length) {
        p.press = { kind: 'bracelet', via: kind };
        return;
      }
    }
    if (grip.visible) {
      caster.ray.copy(ray);
      if (caster.intersectObject(grip.userData.hit, false).length) return startMove(p, env.active(), ray, kind);
    }
    const cam = pointerCamera(p);
    const tool = through(cam, () => env.hit(event('pointerdown', p, cx(), cy())));
    if (tool && kind === 'squeeze') {
      env.select(tool);
      return startMove(p, tool, ray, kind);
    }
    if (tool && kind === 'select') {
      if (env.owner()) return; // the other hand already holds the room's one pointer
      p.press = {
        kind: 'tool',
        via: kind,
        tool,
        cam,
        depth: depthOn(tool, ray),
        origin: ray.origin.clone(),
        dir: ray.direction.clone(),
        last: { x: cx(), y: cy() },
        moved: false,
      };
      through(cam, () => env.down(event('pointerdown', p, cx(), cy())));
      return;
    }
    // On bare floor: one hand walks; both hands at once zoom (see pinchZoom).
    if (kind === 'select') p.press = { kind: 'walk', via: kind, since: performance.now() };
    else p.press = { kind: 'grab', via: kind };
    startPinch();
  }
  function startMove(p, tool, ray, via) {
    if (!tool?.out || env.owner()) return;
    env.release(tool);
    const at = floorHit(ray) ?? tool.root.position.clone();
    p.press = {
      kind: 'move',
      via,
      tool,
      offset: tool.root.position.clone().sub(at).setZ(0),
      raw: tool.root.rotation.z,
      snap: startSnap(tool.root.rotation.z),
      roll: rollOf(p.ray.matrixWorld),
    };
  }
  function releasePress(p, kind) {
    const pr = p.press;
    // A trigger pull doesn't end a squeeze-grab, and the reverse.
    if (!pr || pr.via !== kind) return;
    p.press = null;
    if (pr.kind === 'tool') {
      const { x, y } = pr.last;
      through(pr.cam, () => env.up(event('pointerup', p, x, y)));
    } else if (pr.kind === 'shelf') {
      caster.ray.copy(worldRay(p, new THREE.Ray()));
      const [hit] = caster.intersectObject(menu, false);
      const k = shelfCell(hit);
      if (k >= 0 && k === pr.cell) choose(k);
    } else if (pr.kind === 'bracelet') {
      menu.visible ? closeShelf() : openShelf();
    } else if (pr.kind === 'walk') {
      if (target.visible && performance.now() - pr.since > TELEPORT_MIN_MS) walkTo(target.position);
      target.visible = false;
    } else if (pr.kind === 'move') {
      env.invalidate();
    } else if (pr.kind === 'zoom') {
      // Letting go with either hand ends the zoom; the other hand's press now does nothing.
      pinch = null;
      for (const q of pointers) if (q.press?.kind === 'zoom') q.press.kind = 'spent';
    }
  }
  function cancel(p) {
    const pr = p.press;
    p.press = null;
    if (pr?.kind === 'tool') through(pr.cam, () => env.up(event('pointercancel', p, pr.last.x, pr.last.y)));
    target.visible = false;
  }

  // ── Zoom: both hands on bare floor, then spread or close them ──
  let pinch = null,
    ease = null;
  const localMid = () => pointers[0].ray.position.clone().add(pointers[1].ray.position).multiplyScalar(0.5);
  const spread = () => pointers[0].ray.position.distanceTo(pointers[1].ray.position);
  function startPinch() {
    const [a, b] = pointers;
    const bare = (pr) => pr && (pr.kind === 'walk' || pr.kind === 'grab');
    if (!pinch && bare(a.press) && bare(b.press)) {
      // Hand positions are in your own space (metres), so they don't change as you scale.
      pinch = { d0: Math.max(0.02, spread()), k0: zoom };
      a.press.kind = b.press.kind = 'zoom';
      target.visible = false;
      ease = null;
    }
  }
  function pinchZoom() {
    startPinch();
    if (!pinch) return;
    rig.updateMatrixWorld(true);
    const pivot = rig.localToWorld(localMid());
    // Spread your hands and the room grows, so you shrink.
    let k = (pinch.k0 * pinch.d0) / Math.max(0.02, spread());
    if (Math.abs(Math.log(k)) < ZOOM_SNAP) k = 1;
    setZoom(k, pivot);
  }
  // Back to true size, smoothly, about where you stand.
  function easeZoom(k) {
    ease = { from: zoom, to: k, start: performance.now() };
  }
  function stepEase(now) {
    if (!ease) return;
    const t = Math.min(1, (now - ease.start) / 450);
    const s = t * t * (3 - 2 * t);
    setZoom(t === 1 ? ease.to : Math.exp(Math.log(ease.from) + (Math.log(ease.to) - Math.log(ease.from)) * s));
    if (t === 1) ease = null;
  }
  // A small readout above the bracelet, shown while you aren't at true size.
  const badge = label('', 640, 112, () => {});
  const badgeSprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: badge.tex, transparent: true, toneMapped: false, depthTest: false }));
  badgeSprite.scale.set(0.16, 0.028, 1);
  badgeSprite.position.set(0, 0, 0.09);
  badgeSprite.renderOrder = 20;
  badgeSprite.frustumCulled = false;
  badgeSprite.visible = false;
  bracelet.add(badgeSprite);
  let badgeText = '';
  function showZoom() {
    const text = zoomWords(zoom);
    badgeSprite.visible = text !== 'True size';
    if (text === badgeText) return;
    badgeText = text;
    const { g, canvas: c } = badge;
    g.clearRect(0, 0, c.width, c.height);
    g.fillStyle = 'rgba(250,249,246,0.94)';
    g.beginPath();
    g.roundRect(0, 0, c.width, c.height, 56);
    g.fill();
    g.fillStyle = '#2b2d31';
    g.font = FONT(48);
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.fillText(text, c.width / 2, c.height / 2 + 2);
    badge.tex.needsUpdate = true;
  }

  // ── Every frame ──
  const stick = new Map(); // per pointer: snap-turn latch, walk aim, button edges
  function poll(p, ray) {
    const pad = p.source?.gamepad;
    if (!pad || p.isHand) return;
    const s = stick.get(p) ?? { turned: false, aiming: false, buttons: [] };
    stick.set(p, s);
    const [, , x = 0, y = 0] = pad.axes;
    const moving = p.press?.kind === 'move';
    if (moving) {
      // While holding a tool, the stick turns it.
      if (Math.abs(x) > 0.2) turnHeld(p.press, -x * 0.05);
    } else if (!s.turned && Math.abs(x) > 0.7) {
      s.turned = true;
      turnAbout(-Math.sign(x) * SNAP_TURN);
    } else if (Math.abs(x) < 0.3) s.turned = false;
    // Stick forward: aim a step; let go to take it.
    if (!moving && y < -0.7 && !p.press) {
      s.aiming = true;
      const hit = floorHit(ray);
      target.visible = !!hit;
      if (hit) target.position.copy(hit), target.scale.setScalar(zoom);
    } else if (s.aiming && y > -0.3) {
      s.aiming = false;
      if (target.visible) walkTo(target.position);
      target.visible = false;
    }
    // X / Y / A / B open and close the shelf.
    for (const b of [4, 5]) {
      const down = !!pad.buttons[b]?.pressed;
      if (down && !s.buttons[b]) menu.visible ? closeShelf() : openShelf();
      s.buttons[b] = down;
    }
  }
  function turnHeld(pr, delta) {
    pr.raw += delta;
    env.turnTo(pr.tool, env.centreOf(pr.tool), snapYaw(pr.snap, pr.raw));
  }
  let hovered = -1,
    frames = 0;
  const inverse = new THREE.Matrix4();
  function toolHit(ray) {
    let best = null;
    for (const t of env.live()) {
      if (!t.out || t.animating || !t.root.visible) continue;
      inverse.copy(t.group.matrixWorld).invert();
      if (!ray.clone().applyMatrix4(inverse).intersectsBox(t.api.bounds())) continue;
      caster.ray.copy(ray);
      const [h] = caster.intersectObject(t.root, true).filter((x) => x.object.visible && x.object.material?.visible !== false);
      if (h && (!best || h.distance < best.distance)) best = h;
    }
    return best;
  }
  function track(p) {
    if (!p.source) return;
    const ray = worldRay(p, new THREE.Ray());
    let reach = 30;
    const pr = p.press;
    // What the ray rests on, for the dot at its end.
    let end = null;
    if (pr?.kind === 'tool') {
      const at = ray.origin.clone().addScaledVector(ray.direction, pr.depth);
      end = at;
      const turned = ray.direction.angleTo(pr.dir);
      if (!pr.moved && turned < DEAD_ZONE && ray.origin.distanceTo(pr.origin) < DEAD_SLIDE * zoom) {
        // Still a tap: hold the pointer still.
      } else {
        pr.moved = true;
        const px = toPixel(at, pr.cam, innerWidth, innerHeight);
        if (!px.behind && (px.x !== pr.last.x || px.y !== pr.last.y)) {
          pr.last = { x: px.x, y: px.y };
          through(pr.cam, () => env.move(event('pointermove', p, px.x, px.y)));
        }
      }
    } else if (pr?.kind === 'move') {
      const hit = floorHit(ray);
      if (hit) {
        const to = hit.add(pr.offset);
        pr.tool.root.position.set(to.x, to.y, floor);
        end = hit.sub(pr.offset);
      }
      const roll = rollOf(p.ray.matrixWorld);
      if (roll !== null && pr.roll !== null) turnHeld(pr, -wrap(roll - pr.roll));
      pr.roll = roll;
      grip.position.set(pr.tool.root.position.x - pr.offset.x, pr.tool.root.position.y - pr.offset.y, floor);
      env.invalidate();
    } else if (pr?.kind === 'walk') {
      const hit = floorHit(ray);
      target.visible = !!hit;
      if (hit) target.position.copy(hit), target.scale.setScalar(zoom);
      end = hit;
    } else {
      // Resting: show where a press would land.
      caster.ray.copy(ray);
      const near = [];
      if (menu.visible) near.push(...caster.intersectObject(menu, false));
      if (grip.visible) near.push(...caster.intersectObject(grip.userData.hit, false));
      // Tools are raycast every other frame per hand, and only past a box test.
      if ((frames + p.i) % 2 === 0) p.toolHit = toolHit(ray);
      if (p.toolHit) near.push(p.toolHit);
      near.sort((a, b) => a.distance - b.distance);
      if (near[0]?.object === menu) hovered = shelfCell(near[0]);
      end = near[0]?.point ?? floorHit(ray);
    }
    if (end) reach = end.distanceTo(ray.origin);
    p.line.scale.set(1, 1, reach / SCALE);
    p.dot.visible = !!end;
    if (end) {
      p.dot.position.copy(end);
      p.dot.scale.setScalar(Math.max(0.6 * zoom, reach / 12));
    }
    poll(p, ray);
  }
  function sync() {
    rig.updateMatrixWorld(true);
    renderer.xr.updateCamera(eyes);
    const both = renderer.xr.getCamera();
    // The union of both eyes is only used to cull. Three.js builds it in
    // metres and Garden units at once under a scaled rig, which can drop
    // anything held close. A wide, honest frustum culls nothing it shouldn't.
    const n = 0.01,
      t = Math.tan((70 * Math.PI) / 180) * n;
    both.projectionMatrix.makePerspective(-t, t, t, -t, n, eyes.far * 2);
    both.projectionMatrixInverse.copy(both.projectionMatrix).invert();
    both.matrixWorld.decompose(head.p, head.q, head.s);
    // The room's own camera follows your head, in Garden units.
    camera.position.copy(head.p);
    camera.quaternion.copy(head.q);
    camera.scale.set(1, 1, 1);
    camera.fov = 90;
    camera.aspect = innerWidth / innerHeight;
    camera.updateMatrixWorld(true);
    // The floor, the courts and the shadows centre on where you look.
    const f = headForward();
    controls.target.set(head.p.x + f.x * 15 * zoom, head.p.y + f.y * 15 * zoom, floor);
    for (const joint of pointers.flatMap((p) => (p.isHand ? Object.values(p.hand.joints) : []))) {
      const b = joint.userData.bead;
      if (b) b.scale.setScalar(joint.jointRadius ?? 0.008);
    }
  }
  let firstFrame = false;
  function frame(now) {
    sync();
    if (firstFrame) {
      firstFrame = false;
      const { to, dir } = state.start;
      turnAbout(Math.atan2(dir.y, dir.x) - Math.atan2(headForward().y, headForward().x));
      sync();
      walkTo(to);
      sync();
      if (!env.live().some((t) => t.out)) openShelf();
    }
    hovered = -1;
    frames++;
    pinchZoom();
    stepEase(now);
    for (const p of pointers) track(p);
    litCell(menu.visible ? hovered : -1);
    placeGrip();
    env.step(now);
    env.draw();
  }

  // ── Coming and going ──
  renderer.xr.addEventListener('sessionstart', () => {
    try {
      begin();
    } catch (err) {
      // Never leave the room stuck halfway into a headset.
      console.error(err);
      endSession(renderer.xr.getSession());
      leave();
      say('VR didn’t start on this device.');
    }
  });
  function begin() {
    state.pose = env.takePose();
    state.presenting = true;
    state.lens = { fov: camera.fov, aspect: camera.aspect, near: camera.near, far: camera.far };
    env.closePicker();
    controls.enabled = false;
    controls.settle?.();
    // Stand where the room was looking. With docks out, stand in their middle.
    const dockInfo = env.docks?.on ? env.docks.inspect() : null;
    let to, dir;
    if (dockInfo?.slots?.length) {
      to = dockInfo.slots.reduce((c, s) => c.add(new V3(...s.pos)), new V3()).divideScalar(dockInfo.slots.length);
      const facing = dockInfo.slots.find((s) => s.k === (dockInfo.here ?? 0)) ?? dockInfo.slots[0];
      dir = new V3(...facing.pos).sub(to).setZ(0);
    } else {
      dir = controls.target.clone().sub(camera.position).setZ(0);
      if (dir.lengthSq() < 1e-6) dir.set(0, 1, 0);
      to = controls.target.clone().addScaledVector(dir.normalize(), -16);
    }
    dir.normalize();
    state.start = { to: to.setZ(floor), dir };
    rig.scale.setScalar(SCALE);
    zoom = 1;
    pinch = ease = null;
    showZoom();
    setRig(to.x, to.y, 0);
    scene.add(rig);
    room.viewer.xr = eyes;
    // In AR your own room is the room: hide the Garden's floor and walls,
    // keep the tools and their shadows.
    room.architecture.group.visible = state.mode !== 'immersive-ar';
    document.body.dataset.xr = state.mode;
    firstFrame = true;
    renderer.setAnimationLoop(frame);
  }
  renderer.xr.addEventListener('sessionend', leave);
  // Back to the desktop or touchscreen view exactly as it was. Safe to call
  // more than once, and after a start that failed partway.
  function leave() {
    renderer.setAnimationLoop(null);
    const wasIn = state.presenting;
    state.presenting = false;
    room.viewer.xr = null;
    room.architecture.group.visible = true;
    delete document.body.dataset.xr;
    camera.scale.set(1, 1, 1);
    if (state.lens) Object.assign(camera, state.lens);
    if (state.pose) env.restorePose(state.pose);
    state.pose = state.lens = null;
    controls.enabled = true;
    if (!renderer.xr.isPresenting) room.resize();
    for (const p of pointers) {
      if (wasIn) cancel(p);
      p.press = null;
      p.dot.visible = false;
    }
    closeShelf();
    grip.visible = target.visible = false;
    scene.remove(rig);
    env.invalidate();
  }

  Object.assign(state, {
    enter,
    zoomTo: easeZoom,
    rig,
    pointers,
    // For tests: what the headset parts are doing now.
    inspect: () => ({
      zoom,
      presenting: state.presenting,
      mode: state.mode,
      rig: { position: rig.position.toArray(), yaw: rigYaw, scale: rig.scale.x },
      head: head.p.toArray(),
      shelf: menu.visible,
      grip: grip.visible ? grip.position.toArray() : null,
      presses: pointers.map((p) => p.press?.kind ?? null),
    }),
  });
  return state;
}
