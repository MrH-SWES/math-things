// Room-scale version of apps/zooming-number-line/index.html. Local X is the
// number on the rail. Local Z is a length measured from the Garden floor.
import * as THREE from 'three';
import { UNIT } from '../units.js';
import { PLACE_COLORS, placeInk } from '../place-value.js';

const V3 = THREE.Vector3;
const clamp = THREE.MathUtils.clamp;
const LIMIT = 9999999;
const Y = -0.27,
  Z = 0.17,
  R = 0.13;
const LEFT = -2,
  END = 20;
const powers = Object.keys(PLACE_COLORS).map(Number).sort((a, b) => a - b);
const heights = powers.filter((p) => p >= 0);
// The view buttons: a wall height for each whole place, and the rail opened up to tenths and hundredths.
const views = powers.filter((p) => p >= -2);
const KNOB = 18; // the bead never grows past this many pixels, so it can't sit on its neighbours' marks
// the smallest place a number uses: 3.47 is written in hundredths, 60 in ones
const grain = (n) => [1, 0.1, 0.01].find((p) => Math.abs(n / p - Math.round(n / p)) < 1e-6) ?? 0.001;
const format = (n) => Number(n.toFixed(3)).toString();
const numerals = new Intl.NumberFormat('en-US', { maximumFractionDigits: 3 });
const print = (n) => numerals.format(n);
const railPoint = (n) => new V3(n * UNIT, Y, Z);

// Camera-facing ink. The anchor stays on the measured mark, even when
// its label is wider than the distance to the next mark.
function lettering(parent) {
  const sheet = document.createElement('canvas');
  const ink = sheet.getContext('2d');
  const map = new THREE.CanvasTexture(sheet);
  map.colorSpace = THREE.SRGBColorSpace;
  map.generateMipmaps = false;
  map.minFilter = THREE.LinearFilter;
  const material = new THREE.SpriteMaterial({ map, sizeAttenuation: false, toneMapped: false, depthWrite: false });
  const label = new THREE.Sprite(material);
  // Clip the glyph as a whole while the instrument rises through the floor.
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
  label.print = (text, color, px, kind, pixel, targetX) => {
    const key = [text, color, px, kind].join('|');
    const locator = kind === 'locator';
    const flag = kind === 'flag' || locator;
    const font = (flag ? '700 ' : '600 ') + px + 'px Lexend, sans-serif';
    if (key !== last) {
      ink.font = font;
      label.width = Math.ceil(ink.measureText(text).width) + (flag ? 22 : kind ? 16 : 6);
    }
    const width = label.width;
    // Slide the text away from either screen edge. The tip and its hit
    // target still point to the actual bead, even for a long decimal.
    const tip = flag
      ? clamp(Math.round(targetX - clamp(targetX - width / 2, 4, innerWidth - width - 4)), 7, width - 7)
      : width / 2;
    if (key !== last || label.tip !== tip) {
      last = key;
      label.tip = tip;
      const h = px + (flag ? 13 : kind ? 9 : 6);
      const height = h + (locator ? 19 : flag ? 9 : 0);
      // Canvas textures have a fixed size after first upload in Three.js.
      if (sheet.width !== width * 3 || sheet.height !== height * 3) {
        map.dispose();
        sheet.width = width * 3;
        sheet.height = height * 3;
      }
      ink.setTransform(3, 0, 0, 3, 0, 0);
      ink.clearRect(0, 0, width, height);
      if (kind) {
        ink.fillStyle = flag ? '#fffefa' : '#fffefaf5';
        ink.beginPath();
        ink.roundRect(0.7, 0.7, width - 1.4, h - 1.4, h / 2);
        ink.fill();
        if (flag) {
          ink.strokeStyle = '#34313e40';
          ink.lineWidth = 1;
          ink.stroke();
          ink.fillStyle = color;
          ink.beginPath();
          ink.moveTo(tip - 6, h - 4);
          ink.lineTo(tip + 6, h - 4);
          ink.lineTo(tip, h + 9);
          ink.fill();
          // A small printed ring locates a subpixel bead in distant views.
          // Its metal mesh and the point measured by the ray stay unchanged.
          if (locator) {
            ink.beginPath();
            ink.arc(tip, h + 13, 4.5, 0, Math.PI * 2);
            ink.fillStyle = '#fffefa';
            ink.fill();
            ink.lineWidth = 2.5;
            ink.strokeStyle = '#30343d';
            ink.stroke();
          }
        }
      }
      ink.font = font;
      ink.textAlign = 'center';
      ink.textBaseline = 'middle';
      ink.fillStyle = color;
      ink.fillText(text, width / 2, h / 2);
      map.needsUpdate = true;
    }
    label.height = sheet.height / 3;
    label.scale.set(label.width * pixel, label.height * pixel, 1);
  };
  return label;
}

// A translucent, unlit tint with a polished lip at the exact lower edge.
// UV derivatives keep the seam legible over several orders of magnitude.
// It never writes depth, casts a shadow or takes a pointer from the room.
function bandMaterial(place) {
  const material = new THREE.MeshBasicMaterial({
    color: PLACE_COLORS[place],
    side: THREE.DoubleSide,
    transparent: true,
    depthWrite: false,
    toneMapped: false,
    forceSinglePass: true,
  });
  material.defines = { USE_UV: '' };
  material.onBeforeCompile = (shader) => {
    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <color_fragment>',
      `
      vec2 px = max(fwidth(vUv), vec2(1e-8));
      float side = min(vUv.x, 1.0 - vUv.x) / px.x;
      float bottom = vUv.y / px.y;
      float top = (1.0 - vUv.y) / px.y;
      float lip = 1.0 - smoothstep(1.2, 2.6, bottom);
      float glint = 1.0 - smoothstep(0.0, 1.4, abs(bottom - 3.0));
      float edge = 1.0 - smoothstep(0.0, 1.5, side);
      float tint = 0.49 + 0.12 * exp(-vUv.y * 5.0) + 0.06 * exp(-top / 8.0);
      diffuseColor.rgb = mix(diffuseColor.rgb, vec3(1.0), glint * 0.42);
      diffuseColor.a *= mix(tint, 0.98, max(lip, edge * 0.64));
      if (!gl_FrontFacing) diffuseColor.a *= 0.55;`,
    );
  };
  return material;
}

export function mount(ctx) {
  const { group, on } = ctx;
  const ui = ctx.controls(
    `<div class="strip">
    <form id="pform" autocomplete="off"><input id="numberInput" type="text" inputmode="decimal"
      spellcheck="false" maxlength="13" value="1" enterkeyhint="go" aria-label="Bead value" />
      <button id="apply" type="submit" aria-label="Set bead value" title="Set bead value" hidden>
        <svg viewBox="0 0 24 24"><path d="M4 13l5 5L20 6"/></svg>
      </button>
    </form>
    <button id="findBtn" type="button" title="Find bead" aria-label="Find bead">
      <svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="7.5"/><circle cx="12" cy="12" r="2"/><path d="M12 1v5 M12 18v5 M1 12h5 M18 12h5"/></svg>
    </button>
    <button id="overview" type="button" title="Wall heights" aria-label="Wall heights" aria-expanded="false" aria-controls="heights">
      <svg viewBox="0 0 24 24"><path d="M4 3v18h16"/><path stroke="#dc143c" d="M4 17h12"/><path stroke="#4169e1" d="M4 11h12"/><path stroke="#e3b000" d="M4 4h12"/></svg>
      <svg viewBox="0 0 24 24"><path d="M9 4L3 10l6 6M4 10h10a6 6 0 0 1 6 6v3"/></svg>
    </button>
  </div>
  <div id="heights" class="pin" role="group" aria-label="View" hidden>
    ${views.map((p) => `<button type="button" data-power="${p}" aria-pressed="false"
      style="--color:${PLACE_COLORS[p]}" aria-label="${p < 0 ? 'Open up the marks of' : 'Show height'} ${print(10 ** p)}">${print(10 ** p)}</button>`).join('')}
  </div>`,
    `#pform{position:relative;display:flex;align-items:center}
    #numberInput{width:6.8em;font-size:17px;padding-inline:3px}
    #numberInput[aria-invalid=true]{color:#C8102E}
    #apply{position:absolute;right:0;top:calc(100% + 12px);width:46px;height:44px;
      background:#fff;color:#18723b;box-shadow:0 2px 6px #463f3228}
    .strip{flex-wrap:nowrap;gap:3px}
    .strip button{min-width:40px;height:40px}
    .strip button svg:not([width]){width:23px;height:23px}
    #overview[aria-expanded=true]{background:white;box-shadow:0 1px 4px #30251b23}
    #overview[aria-expanded=false] svg:last-child,#overview[aria-expanded=true] svg:first-child{display:none}
    :host([heights]:not([moving])) .accessory:not(.panel){
      top:max(8px,env(safe-area-inset-top))!important;left:50%!important;translate:-50% 0;transform-origin:top center}
    #heights{position:fixed;bottom:calc(var(--garden-footer-clearance, 30px) + 60px);left:50%;transform:translateX(-50%);
      display:flex;gap:3px;padding:5px;border-radius:17px;border:1px solid #fff9;background:#f9f9f8e8;
      box-shadow:0 2px 6px #463f3210,0 10px 27px #463f320c;backdrop-filter:blur(16px)}
    #heights button{color:#414047;font-size:15px;font-weight:600;min-width:48px;height:46px;
      padding:7px 10px 2px;position:relative;font-variant-numeric:tabular-nums}
    #heights button:before{content:"";position:absolute;inset:6px 8px auto;height:3px;background:var(--color);border-radius:2px}
    #heights button[aria-pressed=true]{color:#16161a;box-shadow:0 0 0 1.5px var(--color),0 2px 5px #463f321c}
    :host(:not([active])) #heights,:host([moving]) #heights{display:none}
    @media(min-width:720px) and (max-height:540px){
      #heights{bottom:var(--garden-footer-clearance,30px);left:calc(50% + 90px)}
    }
    @media(max-width:540px){
      .accessory .toolbar{gap:4px}.toolbar .move-grip,.toolbar .turn-grip{width:46px;height:46px}
      .toolbar .strip{gap:1px}.strip .put-away{margin:0}
      #heights{gap:1px}
      #heights button{min-width:43px;font-size:12px;padding-inline:5px}
    }
    @media(max-width:430px){
      #heights:not([hidden]){display:grid;grid-template-columns:repeat(20,1fr);width:min(330px,96vw)}
      #heights button{grid-column:span 4}
      #heights button:nth-child(n+6){grid-column:span 5}
    }
    @media(max-width:380px){
      #numberInput{width:6.1em}
    }`,
  );
  const $ = (id) => ui.getElementById(id);
  const input = $('numberInput');
  const menu = $('heights');
  const overview = $('overview');

  function add(geo, mat, x, y, z) {
    const part = new THREE.Mesh(geo, mat);
    part.position.set(x, y, z);
    group.add(part);
    return part;
  }
  const flat = (color) => new THREE.MeshBasicMaterial({ color, toneMapped: false });
  const metal = new THREE.MeshPhysicalMaterial({ color: 0xc6cbd2, metalness: 0.84, roughness: 0.28, clearcoat: 0.46 });
  // Only this end occupies floor space or enters the shadow calculation.
  // The upper glass and unrolled print are never used as a giant solid.
  const workArea = new THREE.Box3(new V3(LEFT * UNIT, -0.55, 0), new V3(END * UNIT, 0.025, 10.55 * UNIT));
  const sheet = new THREE.PlaneGeometry(1, 1).rotateX(Math.PI / 2);
  const bands = powers.map((place) => {
    const low = 10 ** place * UNIT;
    const high = 10 ** (place + 1) * UNIT;
    const face = add(sheet, bandMaterial(place), 0, 0, (low + high) / 2);
    face.scale.z = high - low;
    const number = lettering(group);
    number.material.depthTest = false;
    number.position.set(0, 0, low);
    return { place, face, number };
  });

  const rail = add(new THREE.CylinderGeometry(0.021, 0.021, 1, 24), metal, 0, Y, Z);
  rail.rotation.z = Math.PI / 2;
  rail.castShadow = true;
  for (const x of [0, 10, 20]) {
    add(new THREE.CylinderGeometry(0.028, 0.045, Z, 24), metal, x * UNIT, Y, Z / 2).rotation.x = Math.PI / 2;
  }
  const end = add(new THREE.SphereGeometry(0.046, 24, 12), metal, 0, Y, Z);
  const bead = add(
    new THREE.SphereGeometry(R, 48, 32),
    new THREE.MeshPhysicalMaterial({ color: 0xe3e6ec, metalness: 0.87, roughness: 0.23, clearcoat: 0.85 }),
    UNIT, Y, Z,
  );
  bead.castShadow = true;
  bead.scale.x = 0.54;
  const index = new THREE.Mesh(new THREE.TorusGeometry(R - 0.002, 0.008, 10, 48), flat(0x424652));
  index.rotation.y = Math.PI / 2;
  bead.add(index);
  const flag = lettering(group);
  flag.material.depthTest = false;
  flag.renderOrder = 8;
  let value = 1,
    drag = null,
    step = 1,
    slim = 1; // how far the bead, the rail and the marks' feet are drawn in, close up
  function resetField() {
    input.value = format(value);
    input.removeAttribute('aria-invalid');
    $('apply').hidden = true;
  }
  function moveBead(n) {
    value = Number(clamp(n, 0, LIMIT).toFixed(3));
    bead.position.x = value * UNIT;
    resetField();
    ctx.requestRender();
  }

  // Clip a horizontal section in homogeneous space. A million units away
  // we still only draw the marks that could appear on screen.
  const clip = new THREE.Matrix4();
  function visibleSpan(y, z, lo, hi, margin = 1) {
    const zero = new THREE.Vector4(0, y, z, 1).applyMatrix4(clip);
    const dx = new THREE.Vector4(1, 0, 0, 0).applyMatrix4(clip);
    for (const axis of ['x', 'y', 'z'])
      for (const sign of [-1, 1]) {
        const limit = axis === 'z' ? 1 : margin;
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
  const pixelPitch = (n) => {
    const a = ctx.screen(railPoint(n)),
      b = ctx.screen(railPoint(n + 0.1));
    return Math.hypot(b.x - a.x, b.y - a.y) * 10;
  };
  const hairline = new THREE.Line(
    new THREE.BufferGeometry().setFromPoints([new V3(-0.5, 0, 0), new V3(0.5, 0, 0)]),
    new THREE.LineBasicMaterial({ color: 0x454a54, toneMapped: false }),
  );
  group.add(hairline);
  const marks = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1).translate(0, 0, 0.5), flat(0x353942), 420);
  marks.frustumCulled = false;
  group.add(marks);
  const matrix = new THREE.Matrix4();
  const labels = [];
  const measure = document.createElement('canvas').getContext('2d');
  measure.font = '600 13px Lexend, sans-serif';
  function labelStride(hi, spacing) {
    const decimals = step < 1 ? '.' + '8'.repeat(Math.round(-Math.log10(step))) : '';
    const width = measure.measureText(print(Math.floor(hi)) + decimals).width + 6;
    const ratio = Math.max(1, width / spacing);
    const base = 10 ** Math.floor(Math.log10(ratio));
    return base * [1, 2, 5, 10].find((n) => n * base >= ratio);
  }
  let printed = [];
  function graduate(span, pixel) {
    let count = 0;
    printed = [];
    marks.count = 0;
    if (span) {
      const lo = span.lo / UNIT,
        hi = span.hi / UNIT;
      const px = Math.max(0.000001, pixelPitch(clamp(value, lo, hi)));
      // Even at the back of a narrow room, leave the first twenty whole
      // notches individually draggable. Thin the numerals independently.
      const gap = px >= 5 && px < 7.5 ? 5 : 7.5;
      step = Math.max(0.001, 10 ** Math.ceil(Math.log10(Math.max(gap / px, (hi - lo) / 400))));
      const stride = labelStride(hi, step * px);
      const first = Math.max(0, Math.ceil(lo / step - 1e-7));
      const last = Math.floor(hi / step + 1e-7);
      // Instance translations are floats. Anchor them near the visible
      // stretch, so adjacent tenths still differ at x = 9,999,998.
      marks.position.x = Math.floor(lo) * UNIT;
      for (let k = first; k <= last && marks.count < 420; k++) {
        const n = Number((k * step).toFixed(3));
        const major = k % 10 === 0,
          half = k % 5 === 0;
        const here = n === value; // the bead's own mark stands up past it, where it can be read
        const h = here ? (R * slim * px + 13) / px : (major ? 21 : half ? 15 : 10) / px + 0.024 * slim;
        const width = Math.min((here ? 2.6 : major ? 2 : 1.4) / px, step * 0.14);
        matrix.makeScale(width * UNIT, 0.009 * slim, h * UNIT);
        matrix.setPosition(n * UNIT - marks.position.x, Y, Z);
        marks.setMatrixAt(marks.count++, matrix);
        printed.push(n);
        if (k % stride !== 0 || n === value) continue;
        const label = labels[count] ?? (labels[count] = lettering(group));
        count++;
        label.material.depthTest = false;
        label.print(print(n), major ? '#30343d' : '#474950', major ? 15 : 13, n === 0 ? 'badge' : '', pixel);
        label.position.set(n * UNIT, Y, Z);
        label.center.set(0.5, 1 + Math.max(8, R * slim * px + 4) / label.height);
        const p = ctx.screen(label.position);
        // A number cut in half can read as a different number.
        label.visible = p.x > label.width / 2 && p.x < innerWidth - label.width / 2;
      }
    }
    marks.instanceMatrix.needsUpdate = true;
    for (let i = count; i < labels.length; i++) labels[i].visible = false;
  }

  let flagBox, beadBox;
  function prepareFlag(pixel) {
    const p = ctx.screen(bead.position);
    flag.visible = !p.behind && p.x >= 0 && p.x <= innerWidth;
    flagBox = beadBox = null;
    if (!flag.visible) return;
    const place = value ? Math.floor(Math.log10(value)) : 0;
    const depth = new THREE.Vector4(...bead.position, 1).applyMatrix4(clip).w;
    const radius = (R * slim) / (depth * pixel);
    flag.print(print(value), placeInk(place), 17, radius < 5 ? 'locator' : 'flag', pixel, p.x);
    const gap = radius < 5 ? -6 : radius + 14;
    flag.position.copy(bead.position);
    flag.center.set(flag.tip / flag.width, -gap / flag.height);
    const bottom = p.y - gap, left = p.x - flag.tip;
    flagBox = { left, right: left + flag.width, top: bottom - flag.height, bottom };
    const half = Math.max(6, radius * bead.scale.x);
    beadBox = { left: p.x - half, right: p.x + half, top: p.y - radius, bottom: p.y + radius };
  }

  // Find an exposed end of each boundary. When the left edge scrolls away,
  // the height stays pinned to the visible part of that same horizontal line.
  function prepareBands(left, right, pixel) {
    let lastY = -Infinity;
    for (let i = bands.length - 1; i >= 0; i--) {
      const { place, face, number } = bands[i];
      face.material.opacity = ctx.progress;
      face.position.x = (left + right) / 2;
      face.scale.x = right - left;
      number.visible = false;
      if (ctx.progress < 1) continue;
      const z = number.position.z;
      const span = visibleSpan(0, z, left, right);
      if (!span) continue;
      const a = ctx.screen(new V3(span.lo, 0, z)),
        b = ctx.screen(new V3(span.hi, 0, z));
      const p = a.x < b.x ? a : b;
      const anchor = a.x < b.x ? span.lo : span.hi;
      if (p.y < 16 || p.y > innerHeight - 16 || Math.abs(lastY - p.y) < 28) continue;
      if (Math.abs(p.y - ctx.screen(new V3(anchor, 0, 0)).y) < 3) continue;
      if (anchor > 0 && Math.abs(p.y - ctx.screen(new V3(anchor, Y, Z)).y) < 15) continue;
      number.print(print(10 ** place), placeInk(place), 15, 'badge', pixel);
      const x = p.x >= number.width + 12 ? p.x - number.width - 3 : p.x + 7;
      if (x + number.width > innerWidth - 4) continue;
      const covers = (box) => box && x < box.right + 4 && x + number.width + 4 > box.left &&
        p.y < box.bottom + 14 && p.y > box.top - 14;
      if (covers(flagBox) || covers(beadBox)) continue;
      number.visible = true;
      number.position.x = anchor;
      number.center.set((p.x - x) / number.width, 0.5);
      lastY = p.y;
    }
  }

  function prepare() {
    // A hand pan, orbit or zoom takes precedence over a selected view.
    // In particular a later screen rotation must not undo that gesture.
    const eye = ctx.eye(), view = ctx.view();
    if (preset && !ctx.framing && (eye.distanceTo(preset.eye) > 1e-5 || view.distanceTo(preset.view) > 1e-5)) {
      preset = null;
      for (const btn of menu.children) btn.setAttribute('aria-pressed', 'false');
    }
    clip.multiplyMatrices(ctx.camera.projectionMatrix, ctx.camera.matrixWorldInverse).multiply(group.matrixWorld);
    const pixel = 2 / (innerHeight * ctx.camera.projectionMatrix.elements[5]);
    const depth = view.length();
    const pitch = UNIT / (depth * pixel);
    const near = new THREE.Vector4(...bead.position, 1).applyMatrix4(clip).w;
    slim = near > 0 ? Math.min(1, (KNOB * near * pixel) / R) : 1;
    // Unroll more of the same ruler for large numbers and distant views.
    // The wall stops at the limits of the rail. Never scale X or Z of the tool.
    const extension = clamp((9 - pitch) / 5, 0, 1) * innerWidth / pitch * 0.51;
    const through = Math.min(LIMIT, Math.max(END, Math.ceil((value + 3) / 10) * 10, extension));
    end.position.x = through * UNIT;
    // Upload a short visible section near large values. The camera-relative
    // model-view translation is computed in double precision by Three.js.
    const eyeX = eye.x;
    const reach = Math.max(2 * END * UNIT, depth * (2 + ctx.camera.aspect));
    const left = Math.max((LEFT - extension * 0.07) * UNIT, eyeX - reach);
    const right = Math.min(through * UNIT, eyeX + reach);
    const start = Math.max(0, left);
    const length = Math.max(0, right - start);
    rail.visible = hairline.visible = length > 0;
    rail.position.x = start + length / 2;
    rail.scale.set(slim, length, slim);
    hairline.scale.x = length;
    bead.scale.set(0.54 * slim, slim, slim);
    end.scale.setScalar(slim);
    hairline.position.copy(rail.position);
    graduate(visibleSpan(Y, Z, start, right, 1.12), pixel);
    prepareFlag(pixel);
    prepareBands(left, Math.max(left, right), pixel);
  }

  // All views use the room's perspective camera. The height buttons store
  // the previous near view, independently of the bead and the tool's pose.
  let previousView = null,
    preset = null;
  function closeHeights() {
    previousView = null;
    preset = null;
    menu.hidden = true;
    ui.host.removeAttribute('heights');
    overview.setAttribute('aria-expanded', 'false');
    overview.title = 'Wall heights';
    overview.setAttribute('aria-label', overview.title);
  }
  function find() {
    closeHeights();
    ctx.frame(bead.position, closeness(grain(value)));
  }
  // How far off the eye is when one step of this place is a comfortable gap between marks.
  function closeness(place) {
    const focal = innerHeight * ctx.camera.projectionMatrix.elements[5] / 2;
    return (focal * UNIT * place) / (place < 1 ? clamp(innerWidth / 22, 44, 70) : 70);
  }
  function openHeights(place) {
    if (!previousView) {
      const v = ctx.view();
      previousView = [ctx.eye().sub(v), v.length(), Math.atan2(v.z, Math.hypot(v.x, v.y)), { heading: Math.atan2(v.x, -v.y) }];
    }
    ui.host.setAttribute('heights', '');
    menu.hidden = false;
    overview.setAttribute('aria-expanded', 'true');
    overview.title = 'Return to previous view';
    overview.setAttribute('aria-label', overview.title);
    for (const btn of menu.children) btn.setAttribute('aria-pressed', String(Number(btn.dataset.power) === place));
  }
  // Tenths and hundredths live between the marks on the rail, not up the wall: go in to the bead.
  function showParts(place, immediate = false) {
    openHeights(place);
    const angle = Math.PI / 6;
    const distance = closeness(10 ** place);
    const view = new V3(0, -Math.cos(angle), Math.sin(angle)).multiplyScalar(distance);
    preset = { place, view, eye: bead.position.clone().add(view) };
    ctx.frame(bead.position, distance, angle, { immediate });
  }
  const showView = (place, immediate) => (place < 0 ? showParts : showHeight)(place, immediate);
  function showHeight(place, immediate = false) {
    openHeights(place);
    // Solve the two perspective projections together: frame the named
    // boundary above a reachable rail, with the orbit target on the floor.
    const angle = Math.PI / 8;
    const c = Math.cos(angle), s = Math.sin(angle);
    const f = ctx.camera.projectionMatrix.elements[5] / 2;
    const above = 0.5 - clamp(94 / innerHeight, 0.2, 0.33);
    const clearance = place === 0 ? 40 + innerHeight * 0.1 : 56;
    // On a phone the buttons take two rows: keep the rail and its numbers above them.
    const cover = innerHeight - menu.getBoundingClientRect().top + 38;
    const below = 0.5 - clamp(Math.max(menu.offsetHeight + clearance, cover) / innerHeight, 0.245, 0.43);
    const correction = below * (Y * c - Z * s) + f * (Y * s + Z * c);
    const depth = (10 ** place * UNIT * (above * s + f * c) - correction) / (above + below);
    const y = (depth * below + correction) / (f * s);
    const railDepth = depth + Y * c - Z * s;
    const inset = clamp(116, innerWidth * 0.22, innerWidth * 0.4);
    const offset = ((innerWidth / 2 - inset) * railDepth) / (f * innerHeight);
    const x = clamp(value * UNIT, offset, LIMIT * UNIT - offset);
    const target = new V3(x, y, 0);
    const distance = depth + y * c;
    const view = new V3(0, -c, s).multiplyScalar(distance);
    preset = { place, view, eye: target.clone().add(view) };
    ctx.frame(target, distance, angle, { immediate });
  }
  on('resize', () => {
    if (preset && !drag && ui.activeElement !== input) showView(preset.place, true);
  });
  $('findBtn').onclick = find;
  overview.onclick = () => {
    if (!previousView) return showHeight(2);
    ctx.frame(...previousView);
    closeHeights();
  };
  for (const button of menu.children) button.onclick = () => showView(Number(button.dataset.power));

  // A partly typed number is a draft. Only Enter or the checkmark commits
  // it, so a view command (including Find bead) can never edit the model.
  function entry() {
    const raw = input.value.trim();
    if (!/^(?:(?:\d+|\d{1,3}(?:,\d{3})+)(?:\.\d{0,3})?|\.\d{1,3})$/.test(raw)) return null;
    const n = Number(raw.replace(/,/g, ''));
    return n <= LIMIT ? n : null;
  }
  input.addEventListener('focus', () => input.select());
  input.addEventListener('input', () => {
    input.setAttribute('aria-invalid', String(entry() === null));
    $('apply').hidden = false;
    $('apply').disabled = entry() === null;
  });
  input.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') input.blur();
  });
  $('apply').addEventListener('pointerdown', (e) => e.preventDefault());
  $('pform').addEventListener('focusout', (e) => {
    if (!e.currentTarget.contains(e.relatedTarget)) resetField();
  });
  $('pform').onsubmit = (e) => {
    e.preventDefault();
    const n = entry();
    if (n === null) return;
    moveBead(n);
    input.blur();
    find();
  };
  on('keydown', (e) => {
    if (e.key === '0') find();
    else if (e.key === 'ArrowRight') moveBead(value + step);
    else if (e.key === 'ArrowLeft') moveBead(value - step);
    else if (e.key === 'PageUp' || e.key === 'PageDown')
      showView(clamp((preset?.place ?? 1) + (e.key === 'PageUp' ? 1 : -1), views[0], views.at(-1)));
    else return;
    e.preventDefault();
  });

  // Pick only the bead or its flag. Empty glass belongs to the room even
  // when the whole view is tinted by one band.
  function pick(x, y) {
    const b = ctx.screen(bead.position);
    if (b.behind) return false;
    const r = R * slim * innerHeight * ctx.camera.projectionMatrix.elements[5] / (2 * ctx.eye().distanceTo(bead.position));
    return Math.hypot(x - b.x, y - b.y) <= Math.max(24, r + 5) ||
      !!(flagBox && x >= flagBox.left - 5 && x <= flagBox.right + 5 && y >= flagBox.top - 4 && y <= flagBox.bottom + 3);
  }
  const caster = new THREE.Raycaster();
  function coordinate(e) {
    ctx.localRay(caster, { x: (e.clientX * 2) / innerWidth - 1, y: 1 - (e.clientY * 2) / innerHeight });
    const { origin: o, direction: d } = caster.ray;
    const den = d.y * d.y + d.z * d.z;
    if (den < 0.00001) return null;
    return (o.x - (d.x * ((o.y - Y) * d.y + (o.z - Z) * d.z)) / den) / UNIT;
  }
  on('pointerdown', (e) => {
    const n = coordinate(e);
    if (n === null || !pick(e.clientX, e.clientY)) return;
    drag = { start: n, value, step };
    ctx.canvas.style.cursor = 'grabbing';
  });
  on('pointermove', (e) => {
    if (!drag) {
      ctx.canvas.style.cursor = pick(e.clientX, e.clientY) ? 'grab' : '';
      return;
    }
    const n = coordinate(e);
    if (n === null) return;
    const delta = n - drag.start;
    moveBead(Math.abs(delta) < drag.step / 2 ? drag.value : Math.round((drag.value + delta) / drag.step) * drag.step);
  });
  const release = () => {
    drag = null;
    ctx.canvas.style.cursor = '';
  };
  on('pointerup', release);
  on('pointercancel', release);

  return {
    bounds: () => workArea,
    workArea,
    wall: true,
    closest: 0.03, // near enough to part two thousandths
    cameraReach: 8 * 10 ** heights.at(-1) * UNIT,
    faceForward: true,
    roomPinch: true,
    find,
    prepare,
    includes: (ray, x, y) => pick(x, y),
    save: () => ({ value }),
    targets: () => ({ bead: bead.position, one: railPoint(1), ten: railPoint(10) }),
    inspect() {
      const world = (mesh) => mesh.getWorldPosition(new V3()).toArray();
      const positions = printed.map((n, i) => {
        marks.getMatrixAt(i, matrix);
        return [n, new V3().setFromMatrixPosition(matrix).applyMatrix4(marks.matrixWorld).toArray()];
      });
      return {
        floor: world(group.parent)[2],
        bead: world(bead),
        step,
        marks: positions,
        bands: bands.map(({ face, number, place }) => {
          const box = new THREE.Box3().setFromObject(face, true);
          return {
            place, low: box.min.z, high: box.max.z, color: face.material.color.getHexString(),
            opacity: face.material.opacity, shadow: face.castShadow,
            label: number.visible ? ctx.screen(number.position) : null,
          };
        }),
        flag: flagBox,
        dragging: !!drag,
      };
    },
  };
}
