// Native Garden Fraction Bars, adapted from the Sync Equivalents tab in apps/fraction-lab/index.html.
import * as THREE from 'three';
import { makePane } from '../glass.js';
import { DISK_DEPTH, ONE_VOLUME } from '../units.js';
import { fractionColor, FRACTION_COLORS } from '../math-things-fractions.js';
import { newFractionBars, QUICK_DENOMINATORS, MAX_BARS, MAX_DENOMINATOR } from '../fraction-bar-model.js';

export function mount(ctx) {
  const { group, canvas, on, requestRender } = ctx;
  const model = newFractionBars();
  const H = Math.sqrt(ONE_VOLUME / DISK_DEPTH / (8 / 1.2));
  const W = H * (8 / 1.2);
  const STEP = H + 0.44;
  const LEFT = -W / 2;
  const LABEL_X = LEFT - 1.05;
  const V3 = THREE.Vector3;
  const guideZ = DISK_DEPTH + 0.036;
  const planeZ = DISK_DEPTH;
  const ui = ctx.controls(
    `<div class="strip fraction-bars-tools">
      <button type="button" id="sync-bars" aria-label="Sync equivalent fractions" title="Sync equivalent fractions" aria-pressed="true">Sync</button>
      <button type="button" id="add-piece" aria-label="Add one piece to the selected bar" title="Add one piece">+</button>
      <button type="button" id="remove-bar" aria-label="Remove selected bar" title="Remove selected bar">Remove bar</button>
      <button type="button" id="reset-bars" aria-label="Reset to a single whole bar" title="Reset to one whole">↺</button>
    </div>
    <div class="quantity unit-fraction-buttons" role="group" aria-label="Add a unit fraction bar">
      ${QUICK_DENOMINATORS.map(d=>`<button type="button" data-denominator="${d}" aria-label="Add 1/${d} bar">1/${d}</button>`).join('')}
      <div class="custom-denominator">
        <input type="number" id="bar-denominator" min="1" max="100" step="1" inputmode="numeric" placeholder="1–100" aria-label="Custom denominator (1 to 100)">
        <button type="button" id="add-bar" aria-label="Add custom denominator bar">Add bar</button>
      </div>
    </div>
    <div class="sr-only" id="bar-status" role="status" aria-live="polite"></div>`,
    `.custom-denominator {grid-column:1 / -1;display:flex;justify-content:center;gap:5px}
      .custom-denominator input {width:4.1em;font-size:14px;background:#fff9}
      .fraction-bars-tools :is(#sync-bars,#remove-bar) {font-size:13px;font-weight:700}
      .unit-fraction-buttons {display:grid;grid-template-columns:repeat(6, minmax(36px, 1fr));gap:3px;padding:5px 7px}
      .unit-fraction-buttons button {font-size:13px;font-weight:650;padding:0 4px;background:#fff9;color:#26393b}`,
  );
  const pane = makePane();
  group.add(pane.group);
  const marks = new THREE.Group();
  group.add(marks);
  const fillGeometry = new THREE.BoxGeometry(1, H, DISK_DEPTH);
  const lineMaterial = new THREE.LineBasicMaterial({ color: 0x444047, transparent: true, opacity: 0.77, depthWrite: false });
  const guideMaterial = new THREE.MeshBasicMaterial({color:0x35323d,toneMapped:false,depthWrite:false,transparent:true,opacity:.9});
  const guideGeometry = new THREE.PlaneGeometry(.035, 1);
  const colorMap = new Map();
  function colors(d) {
    if (!colorMap.has(d)) {
      const c = Object.hasOwn(FRACTION_COLORS,d)
        ? new THREE.Color(fractionColor(d))
        : new THREE.Color().setHSL((d * .381966) % 1, .29, .56);
      colorMap.set(d, {
        fill: new THREE.MeshPhysicalMaterial({color:c,roughness:.4,clearcoat:1,clearcoatRoughness:.12}),
        rest: new THREE.MeshStandardMaterial({color:c.clone().lerp(new THREE.Color(0xf6f3ed),.76),roughness:.66}),
      });
    }
    return colorMap.get(d);
  }
  function slab(n, total, x, y, material) {
    if (!n) return;
    const width = W * n / total;
    const mesh = new THREE.Mesh(fillGeometry, material);
    mesh.scale.x = width;
    mesh.position.set(x + width/2, y, DISK_DEPTH / 2);
    mesh.castShadow = mesh.receiveShadow = true;
    marks.add(mesh);
  }
  function label(value, y, emphasis, approximate) {
    const cv = document.createElement('canvas');
    cv.width = 320;
    cv.height = 112;
    const g = cv.getContext('2d');
    g.font = (emphasis ? '800' : '650') + ' 66px Lexend, sans-serif';
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.fillStyle = approximate ? '#655e56' : '#26393b';
    g.fillText(value, 160, 56, 303);
    const tex = new THREE.CanvasTexture(cv);
    tex.colorSpace = THREE.SRGBColorSpace;
    const geometry = new THREE.PlaneGeometry(1.84,.64);
    const material = new THREE.MeshBasicMaterial({map:tex,transparent:true,depthWrite:false,toneMapped:false});
    const m = new THREE.Mesh(geometry,material);
    m.position.set(LABEL_X,y,guideZ + .009);
    m.renderOrder=8;
    m.userData.cleanup = () => {geometry.dispose(); material.dispose(); tex.dispose();};
    marks.add(m);
  }
  function rebuild(tell = true) {
    for (const o of marks.children.slice()) {
      marks.remove(o);
      o.userData.cleanup?.();
    }
    const state = model.view();
    const bottom = -(Math.max(1,state.rows.length) - 1) * STEP;
    const boardWidth = W + 2.56;
    pane.resize(boardWidth, -bottom + H + .78);
    pane.group.position.set(-.95,bottom/2,-.065);
    for (const [i,r] of state.rows.entries()) {
      const y = -i*STEP;
      const {fill,rest}=colors(r.d);
      slab(r.n,r.d,LEFT,y,fill);
      slab(r.d-r.n,r.d,LEFT+W*r.n/r.d,y,rest);
      const coords=[];
      for(let k=0;k<=r.d;k++) {
        const x= LEFT + k*W/r.d;
        coords.push(x,y-H/2,guideZ-.012,x,y+H/2,guideZ-.012);
      }
      coords.push(LEFT,y-H/2,guideZ-.012,LEFT+W,y-H/2,guideZ-.012,LEFT,y+H/2,guideZ-.012,LEFT+W,y+H/2,guideZ-.012);
      const geometry = new THREE.BufferGeometry();
      geometry.setAttribute('position',new THREE.Float32BufferAttribute(coords,3));
      const lines=new THREE.LineSegments(geometry,lineMaterial);
      lines.userData.cleanup=()=>geometry.dispose();
      lines.renderOrder=6;
      marks.add(lines);
      label((r.exact ? '' : '≈ ') + r.n + '/' + r.d,y,r.d===state.selected,!r.exact);
    }
    if (state.linked && state.ratio && state.ratio.n > 0 && state.ratio.n < state.ratio.d) {
      const marker=new THREE.Mesh(guideGeometry,guideMaterial);
      marker.scale.y=-bottom+H+.22;
      marker.position.set(LEFT+W*state.ratio.n/state.ratio.d,bottom/2,guideZ);
      marker.renderOrder=9;
      marks.add(marker);
    }
    ui.getElementById('sync-bars').setAttribute('aria-pressed',String(state.linked));
    ui.getElementById('remove-bar').disabled=!state.rows.length;
    const active = state.rows.find(r=>r.d===state.selected);
    const plus = ui.getElementById('add-piece');
    plus.disabled=!active || active.n>=active.d;
    plus.title=active ? 'Add 1/'+active.d+' to the selected bar' : 'Add one piece';
    ui.getElementById('add-bar').disabled=state.rows.length>=MAX_BARS;
    const present = new Set(state.rows.map(r=>r.d));
    for (const button of ui.querySelectorAll('[data-denominator]')) button.disabled=present.has(Number(button.dataset.denominator));
    if (tell) ui.getElementById('bar-status').textContent=state.rows.map(r=>(r.exact?'':'Approximately ')+r.n+' over '+r.d).join(', ');
    requestRender();
  }
  const number = ui.getElementById('bar-denominator');
  const addCustom = () => {
    const d = Number(number.value);
    if (!Number.isInteger(d) || d<1 || d>MAX_DENOMINATOR) {
      ui.getElementById('bar-status').textContent='Choose a whole-number denominator from 1 to 100.';
      return;
    }
    if (model.add(d)) {number.value='';rebuild();}
  };
  for (const button of ui.querySelectorAll('[data-denominator]')) {
    button.onclick=()=>{if (model.add(Number(button.dataset.denominator))) rebuild();};
  }
  ui.getElementById('add-bar').onclick=addCustom;
  ui.getElementById('add-piece').onclick=()=>{if(model.addPiece()) rebuild();};
  number.addEventListener('keydown',e=>{if(e.key==='Enter'){e.preventDefault();addCustom();}});
  ui.getElementById('sync-bars').onclick=()=>{model.setLinked(!model.view().linked);rebuild();};
  ui.getElementById('remove-bar').onclick=()=>{model.remove(model.view().selected);rebuild();};
  ui.getElementById('reset-bars').onclick=()=>{model.reset();rebuild();};
  const caster=new THREE.Raycaster();
  const plane=new THREE.Plane(new V3(0,0,1),-planeZ);
  function hit(x,y) {
    const c=canvas.getBoundingClientRect();
    ctx.localRay(caster,new THREE.Vector2(2*(x-c.left)/c.width-1,1-2*(y-c.top)/c.height));
    const p=caster.ray.intersectPlane(plane,new V3());
    if (!p || caster.ray.direction.z>=0 || p.x<LEFT-2.02 || p.x>LEFT+W) return null;
    const i=Math.round(-p.y/STEP), row=model.view().rows[i];
    if (!row || Math.abs(p.y+i*STEP)>H/2+.13) return null;
    return {d:row.d,index:p.x<LEFT?null:Math.min(row.d-1,Math.floor((p.x-LEFT)*row.d/W))};
  }
  function act(h) {
    if (!h) return;
    if (h.index===null) model.select(h.d);
    else model.choose(h.d,h.index);
    rebuild();
  }
  let hand;
  on('pointerdown',e=>{ hand={id:e.pointerId,x:e.clientX,y:e.clientY}; });
  on('pointerup',e=>{
    if(hand?.id===e.pointerId&&Math.hypot(e.clientX-hand.x,e.clientY-hand.y)<10) act(hit(e.clientX,e.clientY));
    hand=null;
  });
  on('pointercancel',()=>{hand=null;});
  rebuild(false);
  return {
    // The whole bar's left end: stacked with a line, 0 meets 0.
    zero:()=>new V3(LEFT,0,0),
    bounds:()=>new THREE.Box3(new V3(LEFT-2.25,-(Math.max(1,model.view().rows.length)-1)*STEP-H/2-.36,-.15),new V3(LEFT+W+.42,H/2+.36,guideZ+.02)),
    directTap:(x,y)=>!!hit(x,y),
    bareGlass:(ray,x,y)=>!hit(x,y),
    revealTap:e=>act(hit(e.clientX,e.clientY)),
    save:()=>model.view(),
    targets:()=>Object.fromEntries(model.view().rows.flatMap((r,i)=>Array.from({length:r.d},(_,k)=>[r.d+':'+(k+1),new V3(LEFT+(k+.5)*W/r.d,-i*STEP,planeZ)]))),
  };
}
