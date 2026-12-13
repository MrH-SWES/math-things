// Room-scale version of apps/zooming-number-line/index.html. X measures the number,
// Z measures height above the Garden floor. Neither coordinate is a view parameter.
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { UNIT } from '../units.js';
import { PLACE_COLORS, placeInk } from '../place-value.js';

const V3 = THREE.Vector3;
const clamp = THREE.MathUtils.clamp;
const LIMIT = 9999999;
const Y = -0.27,
  Z = 0.17,
  R = 0.098;
const LEFT = -4.75,
  END = 20;
const format = (n) => Number(n.toFixed(3)).toString();
const railPoint = (n) => new V3(n * UNIT, Y, Z);

// Camera-facing print is ink, not a second scale. Each label's anchor is the
// actual mark. Reuse the textures when moving through long stretches of line.
function lettering(parent) {
  const sheet = document.createElement('canvas');
  const ink = sheet.getContext('2d');
  const map = new THREE.CanvasTexture(sheet);
  map.colorSpace = THREE.SRGBColorSpace;
  map.generateMipmaps = false;
  map.minFilter = THREE.LinearFilter;
  const material = new THREE.SpriteMaterial({ map, sizeAttenuation: false, toneMapped: false, depthWrite: false });
  const label = new THREE.Sprite(material);
  // Clip a glyph as a whole at its anchor as the tool rises. The bottom
  // half of a camera-facing numeral can otherwise fall through the floor.
  material.onBeforeCompile = (shader) => {
    shader.vertexShader = shader.vertexShader.replace(
      '#include <clipping_planes_vertex>',
      `
      #if NUM_CLIPPING_PLANES > 0
        vClipPosition = -(modelViewMatrix * vec4(0.,0.,0.,1.)).xyz;
      #endif`,
    );
  };
  label.renderOrder = 6;
  parent.add(label);
  let last;
  label.print = (text, color, px, badge = false) => {
    const key = [text, color, px, badge].join('|');
    if (key !== last) {
      last = key;
      const font = '600 ' + px + 'px Lexend, sans-serif';
      ink.font = font;
      const width = Math.ceil(ink.measureText(text).width) + (badge ? 15 : 6);
      const height = px + (badge ? 9 : 6);
      // Canvas textures have a fixed size after first upload in Three.js.
      if (sheet.width !== width * 3 || sheet.height !== height * 3) {
        map.dispose();
        sheet.width = width * 3;
        sheet.height = height * 3;
      }
      ink.setTransform(3, 0, 0, 3, 0, 0);
      ink.clearRect(0, 0, width, height);
      if (badge) {
        ink.fillStyle = '#fffefaee';
        ink.beginPath();
        ink.roundRect(0, 0, width, height, height / 2);
        ink.fill();
      }
      ink.font = font;
      ink.textAlign = 'center';
      ink.textBaseline = 'middle';
      ink.fillStyle = color;
      ink.fillText(text, width / 2, height / 2);
      map.needsUpdate = true;
    }
    const unit = (2 * Math.tan(THREE.MathUtils.degToRad(35 / 2))) / innerHeight / 3;
    label.scale.set(sheet.width * unit, sheet.height * unit, 1);
    return label;
  };
  return label;
}

export function mount(ctx) {
  const { group, on } = ctx;
  const ui = ctx.controls(
    `<div class="strip">
    <form id="pform" autocomplete="off"><input id="numberInput" type="text" inputmode="decimal"
      spellcheck="false" maxlength="12" value="1" aria-label="Bead value" /></form>
    <button id="findBtn" type="button" title="Find bead" aria-label="Find bead">
      <svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="7.5"/><circle cx="12" cy="12" r="2"/><path d="M12 1v5 M12 18v5 M1 12h5 M18 12h5"/></svg>
    </button>
    <button id="overview" type="button" title="Show 1, 10 and 100" aria-label="Show 1, 10 and 100">
      <svg viewBox="0 0 24 24"><path d="M4 3v18h16"/><path stroke="#dc143c" d="M4 17h12"/><path stroke="#4169e1" d="M4 11h12"/><path stroke="#e3b000" d="M4 4h12"/></svg>
    </button>
  </div>`,
    `#numberInput{width:5.2em;font-size:17px;padding-inline:3px}
    #numberInput[aria-invalid=true]{color:#C8102E} .strip{flex-wrap:nowrap}
    svg{width:23px;height:23px;stroke:currentColor;stroke-width:1.9;stroke-linecap:round;fill:none}`,
  );
  const $ = (id) => ui.getElementById(id);
  const input = $('numberInput');
  const colors = PLACE_COLORS;
  const solid = (color) =>
    new THREE.MeshPhysicalMaterial({
      color,
      roughness: 0.3,
      metalness: 0.1,
      clearcoat: 0.9,
      clearcoatRoughness: 0.18,
    });
  const flat = (color, opacity = 1) =>
    new THREE.MeshBasicMaterial({
      color,
      opacity,
      transparent: opacity < 1,
      depthWrite: opacity === 1,
      side: THREE.DoubleSide,
      toneMapped: false,
    });
  function add(geo, mat, x, y, z) {
    const part = new THREE.Mesh(geo, mat);
    part.position.set(x, y, z);
    group.add(part);
    return part;
  }
  const metal = new THREE.MeshPhysicalMaterial({ color: 0xb3b9c3, metalness: 0.86, roughness: 0.28, clearcoat: 0.46 });
  // These two calibration pieces have full unit envelopes. The ten is one
  // piece with nine fine seams. Neither its size nor its position follows zoom.
  function reference(x, height, place) {
    const block = add(
      new RoundedBoxGeometry(UNIT, UNIT, height * UNIT, 3, 0.074),
      solid(colors[place]),
      x,
      -0.56,
      (height * UNIT) / 2,
    );
    block.castShadow = block.receiveShadow = true;
    return block;
  }
  const cube = reference(-1.38, 1, 0);
  const ten = reference(-3.05, 10, 1);
  const seam = flat(0x12266b, 0.58);
  for (let i = 1; i < 10; i++)
    add(
      new RoundedBoxGeometry(UNIT + 0.006, UNIT + 0.006, 0.035, 2, 0.008),
      seam,
      ten.position.x,
      ten.position.y,
      i * UNIT,
    );

  const zone = (h) => new THREE.Box3(new V3(LEFT, -1.06, 0), new V3(END, 0.025, h));
  const physical = zone(100 * UNIT);
  // Placement and lighting use the working end. The clear, non-shadowing
  // upper 90 units remain the same height, including while outside the view.
  const workArea = zone(10.55 * UNIT);
  const pane = add(new THREE.PlaneGeometry(1, 100 * UNIT), flat(0xb3cee3, 0.095), 0, 0, 50 * UNIT);
  pane.rotation.x = Math.PI / 2;
  const margin = flat(0x7996af, 0.38);
  const post = (x) => add(new THREE.BoxGeometry(0.026, 0.025, 100 * UNIT), margin, x, 0, 50 * UNIT);
  post(LEFT);
  const rightPost = post(END);
  const levels = [1, 10, 100].map((height, i) => {
    const stripe = add(new THREE.BoxGeometry(1, 0.026, 0.043), flat(colors[i]), 0, -0.021, height * UNIT);
    // The hairline keeps the exact centre of a distant boundary legible.
    const line = new THREE.Line(
      new THREE.BufferGeometry().setFromPoints([new V3(-0.5, 0, 0), new V3(0.5, 0, 0)]),
      new THREE.LineBasicMaterial({ color: colors[i], toneMapped: false }),
    );
    group.add(line);
    const number = lettering(group);
    number.center.set(1, 0.5);
    number.position.set(LEFT - 0.12, -0.07, height * UNIT);
    return { height, i, stripe, line, number };
  });

  const rail = add(new THREE.CylinderGeometry(0.016, 0.016, 1, 20), metal, 0, Y, Z);
  rail.rotation.z = Math.PI / 2;
  rail.castShadow = true;
  for (const x of [0, 10, 20]) {
    add(new THREE.CylinderGeometry(0.028, 0.045, Z, 24), metal, x, Y, Z / 2).rotation.x = Math.PI / 2;
  }
  const end = add(new THREE.SphereGeometry(0.062, 24, 12), metal, 0, Y, Z);
  const bead = add(
    new THREE.SphereGeometry(R, 48, 32),
    new THREE.MeshPhysicalMaterial({ color: 0xe3e6ec, metalness: 0.92, roughness: 0.2, clearcoat: 0.95 }),
    UNIT,
    Y,
    Z,
  );
  bead.castShadow = true;
  bead.scale.x = 0.52;
  const index = new THREE.Mesh(new THREE.TorusGeometry(R - 0.001, 0.009, 10, 48), solid(colors[0]));
  index.rotation.y = Math.PI / 2;
  bead.add(index);
  const pointer = add(new THREE.ConeGeometry(0.07, 0.12, 16), flat(colors[0]), UNIT, Y, Z + R + 0.09);
  pointer.rotation.x = -Math.PI / 2;
  const flag = lettering(group);
  flag.center.set(0.5, 0);
  let endValue;
  function lengthThrough(n) {
    // Grow only if the learner reaches the right end or enters a large
    // number. Already printed positions and the zero origin stay fixed.
    const through = Math.min(LIMIT, Math.max(END, Math.ceil((n + 3) / 10) * 10));
    if (through === endValue) return;
    endValue = through;
    const width = through * UNIT - LEFT;
    const cx = LEFT + width / 2;
    pane.scale.x = width;
    pane.position.x = cx;
    for (const { stripe, line } of levels) {
      stripe.scale.x = line.scale.x = width;
      stripe.position.x = cx;
      line.position.set(cx, -0.036, stripe.position.z);
    }
    rightPost.position.x = through * UNIT;
    rail.scale.y = through * UNIT;
    rail.position.x = (through * UNIT) / 2;
    end.position.x = through * UNIT;
  }

  let value = 1,
    drag = null,
    step = 1;
  function moveBead(n) {
    value = Number(clamp(n, 0, LIMIT).toFixed(3));
    lengthThrough(value);
    bead.position.x = pointer.position.x = flag.position.x = value * UNIT;
    input.value = format(value);
    input.removeAttribute('aria-invalid');
    ctx.requestRender();
  }
  moveBead(value);

  // Clip the fixed axis in homogeneous space. This limits the number of
  // marks drawn without sliding or scaling the ruler during a pan or zoom.
  function visibleSpan() {
    const view = new THREE.Matrix4().multiplyMatrices(ctx.camera.matrixWorldInverse, group.matrixWorld);
    const clip = new THREE.Matrix4().multiplyMatrices(ctx.camera.projectionMatrix, view);
    const zero = new THREE.Vector4(0, Y, Z, 1).applyMatrix4(clip);
    const dx = new THREE.Vector4(UNIT, 0, 0, 0).applyMatrix4(clip);
    let lo = 0,
      hi = endValue;
    for (const axis of ['x', 'y', 'z'])
      for (const sign of [-1, 1]) {
        const limit = axis === 'z' ? 1 : 1.12;
        const a = zero.w * limit + sign * zero[axis],
          b = dx.w * limit + sign * dx[axis];
        if (Math.abs(b) < 1e-12) {
          if (a < 0) return null;
        } else if (b > 0) lo = Math.max(lo, -a / b);
        else hi = Math.min(hi, -a / b);
      }
    if (hi < lo) return null;
    return { lo, hi };
  }
  const marks = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1).translate(0, 0, 0.5), flat(0x444454), 420);
  marks.frustumCulled = false;
  group.add(marks);
  const matrix = new THREE.Matrix4();
  const labels = [];
  let printed = [];
  const labelAt = (i) => labels[i] ?? (labels[i] = lettering(group));
  const pixelPitch = (n) => {
    const a = ctx.screen(railPoint(n)),
      b = ctx.screen(railPoint(n + 0.1));
    return Math.hypot(b.x - a.x, b.y - a.y) * 10;
  };
  function graduate() {
    let count = 0;
    printed = [];
    const span = visibleSpan();
    marks.count = 0;
    if (span) {
      const { lo, hi } = span;
      const px = Math.max(0.000001, pixelPitch(clamp(value, lo, hi)));
      // Use integral indices, including for fractional steps. Every tenth
      // belongs to one physical x throughout zoom, pan, orbit and dragging.
      step = Math.max(0.001, 10 ** Math.ceil(Math.log10(Math.max(7.5 / px, (hi - lo) / 400))));
      const spacing = step * px;
      let stride = 1;
      const need = Math.max(24, format(hi).split('.')[0].length * 7 + (step < 1 ? 18 : 6));
      while (stride * spacing < need) stride *= 10;
      if (stride >= 10 && (stride * spacing) / 2 >= need) stride /= 2;
      const first = Math.max(0, Math.ceil(lo / step - 1e-7));
      const last = Math.floor(hi / step + 1e-7);
      for (let k = first; k <= last && marks.count < 420; k++) {
        const n = Number((k * step).toFixed(3));
        const major = k % 10 === 0,
          half = k % 5 === 0;
        const h = clamp((major ? 20 : half ? 15 : 10) / px, 0.022, major ? 0.55 : 0.36);
        const width = clamp((major ? 2 : 1.35) / px, 0.001, step * UNIT * 0.12);
        matrix.makeScale(width, 0.009, h);
        matrix.setPosition(n * UNIT, Y, Z + 0.013);
        marks.setMatrixAt(marks.count++, matrix);
        printed.push(n);
        if (k % stride !== 0 || n === value) continue;
        const label = labelAt(count++);
        // The transparent shadow floor still writes depth. Render this
        // print over its shadow, with the sprite anchored to the mark.
        label.material.depthTest = false;
        label.visible = true;
        label.print(format(n), major ? '#353742' : '#585966', major ? 15 : 13, n === 0);
        label.position.set(n * UNIT, Y - 0.018, Z - 0.04);
        label.center.set(0.5, 1.16);
      }
    }
    marks.instanceMatrix.needsUpdate = true;
    for (let i = count; i < labels.length; i++) labels[i].visible = false;
  }
  function prepare() {
    graduate();
    const p = ctx.screen(bead.position);
    const pp = pixelPitch(value);
    const scale = clamp(86 / Math.max(1, pp), 0.09, 6);
    // A small pointer, large hit area and readable print at room distance.
    // Only the pointer is screen-sized. The metal bead never changes size.
    pointer.scale.setScalar(scale);
    pointer.position.z = Z + R + 0.1 * pointer.scale.x;
    flag.position.set(value * UNIT, Y, Z + R + 0.23 * pointer.scale.x);
    flag.visible = !p.behind;
    if (flag.visible) flag.print(format(value), placeInk(0), 16, true);
    let lastY = Infinity;
    for (const { number, i, height } of levels) {
      const screen = ctx.screen(number.position);
      number.visible = !screen.behind && Math.abs(lastY - screen.y) > 20;
      if (number.visible) {
        lastY = screen.y;
        number.print(format(height), placeInk(i), 15, true);
      }
    }
  }

  function find() {
    const worldPerScreen = 2 * Math.tan(THREE.MathUtils.degToRad(ctx.camera.fov / 2));
    ctx.frame(bead.position, innerHeight / (worldPerScreen * 70));
  }
  function overview() {
    // Aim through the middle of the wall, keeping the shared orbit target
    // on the floor so a later pinch can still reach floor-level pieces.
    const angle = Math.PI / 8;
    const height = 46 * UNIT;
    const distance = Math.max(204, 52 / ctx.camera.aspect);
    ctx.frame(new V3(6, height / Math.tan(angle), 0), distance + height / Math.sin(angle), angle);
  }
  $('findBtn').onclick = find;
  $('overview').onclick = overview;
  function apply() {
    const raw = input.value.trim().replace(/,/g, '');
    const n = Number(raw);
    if (!raw || !Number.isFinite(n) || n < 0 || n > LIMIT) {
      input.value = format(value);
      return;
    }
    if (n !== value) {
      moveBead(n);
      find();
    } else input.value = format(value);
  }
  input.addEventListener('focus', () => input.select());
  input.addEventListener('blur', apply);
  $('pform').onsubmit = (e) => {
    e.preventDefault();
    apply();
    input.blur();
  };
  on('keydown', (e) => {
    if (e.key === '0') find();
    else if (e.key === 'ArrowRight') moveBead(value + step);
    else if (e.key === 'ArrowLeft') moveBead(value - step);
    else return;
    e.preventDefault();
  });

  // The glass is deliberately absent from picking. Pick the bead by screen
  // distance and solve one-dimensional travel on the actual 3D rail.
  function overBead(x, y) {
    const b = ctx.screen(bead.position);
    if (b.behind) return false;
    const r =
      (R * innerHeight) /
      (2 * Math.tan(THREE.MathUtils.degToRad(ctx.camera.fov / 2)) * ctx.eye().distanceTo(bead.position));
    return Math.hypot(x - b.x, y - b.y) <= Math.max(24, r + 5);
  }
  const caster = new THREE.Raycaster();
  function coordinate(e) {
    ctx.localRay(caster, { x: (e.clientX * 2) / innerWidth - 1, y: 1 - (e.clientY * 2) / innerHeight });
    const { origin: o, direction: d } = caster.ray;
    const den = d.y * d.y + d.z * d.z;
    if (den < 0.00001) return null;
    return (o.x - (d.x * ((o.y - Y) * d.y + (o.z - Z) * d.z)) / den) / UNIT;
  }
  const pick = (x, y) => {
    const s = ctx.screen(flag.position);
    return overBead(x, y) || (flag.visible && Math.abs(s.x - x) < 18 && Math.abs(s.y - y - 10) < 15);
  };
  on('pointerdown', (e) => {
    const n = coordinate(e);
    if (n === null || !pick(e.clientX, e.clientY)) return;
    drag = { offset: value - n, step };
    ctx.canvas.style.cursor = 'grabbing';
  });
  on('pointermove', (e) => {
    if (!drag) {
      ctx.canvas.style.cursor = pick(e.clientX, e.clientY) ? 'grab' : '';
      return;
    }
    const n = coordinate(e);
    if (n !== null) moveBead(Math.round((n + drag.offset) / drag.step) * drag.step);
  });
  const release = () => {
    drag = null;
    ctx.canvas.style.cursor = '';
  };
  on('pointerup', release);
  on('pointercancel', release);

  return {
    bounds: () => physical,
    workArea,
    faceForward: true,
    roomPinch: true,
    find,
    prepare,
    includes: (ray, x, y) => pick(x, y),
    save: () => ({ value }),
    targets: () => ({ bead: bead.position, one: railPoint(1), ten: railPoint(10) }),
    inspect() {
      const extent = (piece) => {
        const box = new THREE.Box3().setFromObject(piece, true);
        return [box.min.z, box.max.z];
      };
      const world = (mesh) => mesh.getWorldPosition(new V3()).toArray();
      const positions = printed.map((n, i) => {
        marks.getMatrixAt(i, matrix);
        return [n, new V3().setFromMatrixPosition(matrix).applyMatrix4(marks.matrixWorld).toArray()];
      });
      return {
        floor: world(ctx.group.parent)[2],
        bead: world(bead),
        step,
        marks: positions,
        cube: extent(cube),
        ten: extent(ten),
        levels: levels.map(({ stripe }) => [world(stripe)[2], stripe.material.color.getHexString()]),
        dragging: !!drag,
      };
    },
  };
}
