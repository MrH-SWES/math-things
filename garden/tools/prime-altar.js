// Native Garden port of apps/prime-altar/index.html. A cold-vault instrument
// on the same floor. The room owns the renderer, view, gesture handoff and time.
import * as THREE from 'three';
import { Altar, GRID_MAX, primeDex } from '../altar-model.js';
import { altarPieces, BASE, DECK, PAGE, STAGE } from '../altar-pieces.js';
import { motions } from '../altar-motion.js';
import { UNIT } from '../units.js';

const V3 = THREE.Vector3;

export function mount(ctx) {
  const S = new Altar();
  const P = altarPieces(ctx, S);
  const M = motions(ctx, S, P, refresh, (on) => field.toggleAttribute('data-strike', on));
  const ui = ctx.controls(
    `<div class="strip cold">
      <button id="factor">Factor</button><button id="build">Build</button>
      <input id="altarTarget" aria-label="Target number" title="Target 1–144" inputmode="numeric" maxlength="3" value="10">
      <button id="fit" aria-label="Frame altar" title="Frame altar">
       <svg width="21" height="21" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round">
       <path d="M3 9V3h6m6 0h6v6m0 6v6h-6M9 21H3v-6M12 7v10M9 17h6"/></svg>
      </button></div>`,
    `.toolbar .cold,.toolbar .move-grip,.toolbar .turn-grip{
      backdrop-filter:none;background:#1a1b1a;color:#e9eef5;border-color:#3a3b37;
      box-shadow:inset 0 1px 0 #ffffff26,0 4px 9px #0002}
    .toolbar .cold{gap:2px;flex-wrap:nowrap}
    .cold button{font-size:14px;font-weight:700;color:#e9eef5}
    .cold button[aria-pressed="true"]{background:#e9eef5;color:#1a1b1a}
    .cold button:hover:not([aria-pressed="true"]){background:#3a3b37;color:#fff}
    .cold #altarTarget,.cold #altarTarget:hover{width:49px;height:36px;background:#0e0f0d;color:#fff;font-size:18px}
    .cold #altarTarget[data-solved]{color:#01B069}
    .cold #altarTarget[data-strike]{color:#ff4034;box-shadow:0 0 0 2px #ff4034}
    .cold #altarTarget:focus{box-shadow:0 0 0 2px #a9aeb6}
    .cold .put-away{margin-left:0}
    @media(max-width:430px){.accessory .toolbar{gap:5px}.cold button{font-size:13px;padding:0 5px}
      .toolbar .move-grip,.toolbar .turn-grip{width:44px;height:44px}
      .cold #altarTarget{width:43px}.toolbar .cold{padding:4px}}`,
  );
  const $ = (id) => ui.getElementById(id);
  const field = $('altarTarget');
  let drag = null,
    framed = false;
  function refresh() {
    field.toggleAttribute('data-solved', S.solved);
    if (ui.activeElement !== field) field.value = S.n;
    for (const mode of ['build', 'factor']) {
      $(mode).setAttribute('aria-pressed', S.mode === mode);
      $(mode).disabled = M.phase() !== 'idle';
    }
    field.disabled = M.phase() !== 'idle';
  }
  function enter(mode, n) {
    if (drag || M.phase() !== 'idle' || (S.mode === mode && S.n === n) || !S.enter(mode, n)) {
      field.value = S.n;
      return;
    }
    framed = false;
    $('fit').title = 'Frame altar';
    $('fit').setAttribute('aria-label', $('fit').title);
    if (mode === 'factor' && !S.folded) M.count(n);
    else M.settle();
  }
  $('factor').onclick = () => enter('factor', S.n);
  $('build').onclick = () => enter('build', Math.max(S.n, 2));
  field.onfocus = () => field.select();
  field.onchange = () => {
    const n = Number(field.value);
    enter(S.mode, n > GRID_MAX ? NaN : n);
  };
  field.onkeydown = (e) => {
    e.stopPropagation();
    if (e.key === 'Escape') field.value = S.n;
    if (e.key === 'Enter' || e.key === 'Escape') field.blur();
  };
  function frame() {
    // Only this explicit action moves the shared camera. The original auto-fit
    // would shrink each copy as the learner multiplies.
    const all = !framed;
    const top = all ? Math.max(DECK.max.z, BASE + S.n + 1) : DECK.max.z;
    const halfWidth = all && S.mode === 'factor' && S.folded ? Math.max(13, S.n / S.folded / 2) : 13;
    const angle = top > 22 ? 0.32 : 0.58;
    // Solve for the perspective distance that leaves the upper toolbar
    // and the foremost row of tokens clear, even on a landscape phone.
    const height = top * 0.5 + ((top + 6) * 30) / innerHeight;
    const focal = innerHeight / (2 * Math.tan(THREE.MathUtils.degToRad(ctx.camera.fov / 2)));
    let distance = 12;
    for (const y of [DECK.min.y, DECK.max.y])
      for (const z of [-height, top - height]) {
        const vertical = y * Math.sin(angle) + z * Math.cos(angle);
        const depth = y * Math.cos(angle) - z * Math.sin(angle);
        distance = Math.max(
          distance,
          (focal * halfWidth) / Math.max(25, innerWidth / 2 - 14) - depth,
          (focal * Math.abs(vertical)) / Math.max(25, innerHeight / 2 - (vertical > 0 ? 76 : 15)) - depth,
        );
      }
    ctx.frame(new V3(0, height / Math.tan(angle), 0), distance + height / Math.sin(angle), angle);
    framed = all;
    $('fit').title = all ? 'Return to tray' : 'Frame altar';
    $('fit').setAttribute('aria-label', $('fit').title);
  }
  $('fit').onclick = frame;
  const caster = new THREE.Raycaster();
  function ray(x, y) {
    ctx.localRay(caster, { x: (x * 2) / innerWidth - 1, y: 1 - (y * 2) / innerHeight });
    return caster.ray;
  }
  function pick(x, y) {
    if (M.phase() !== 'idle') return;
    const actions = P.actions();
    const items = actions.map((a) => a.object);
    ray(x, y);
    const hit = ctx.hits(caster, items)[0]?.object || ctx.nearest(items, x, y, 19);
    return hit && actions.find((a) => a.object === hit);
  }
  function includes(local, x, y) {
    if (pick(x, y)) return true;
    caster.ray.copy(local);
    return !!ctx.hits(caster, [P.base, P.desk, P.stage], true).length;
  }

  function slide(e) {
    const d = drag;
    if (!d) return;
    const dx = e.clientX - d.x,
      up = d.y - e.clientY;
    if (d.pull) {
      d.pull.drag((up + Math.max(0, dx * d.sign) * 0.4) / d.total);
    } else if (d.ghost) {
      const hit = ray(e.clientX, e.clientY).intersectPlane(d.plane, new V3());
      if (hit) d.ghost.position.copy(hit);
      ctx.requestRender();
    }
  }
  ctx.on('pointerdown', (e) => {
    const x = e.clientX,
      y = e.clientY;
    const target = pick(x, y);
    if (!target) return;
    const d = (drag = { ...target, x, y });
    if (d.action === 'unspool') {
      const from = ctx.screen(new V3(0, STAGE, BASE));
      const to = ctx.screen(new V3(0, STAGE, BASE + (S.n - S.folded) * UNIT));
      // Project the source's 1.2× travel and leave a little headroom for a
      // finger at the top edge when a very tall tower is out of view.
      d.total = Math.max(25, Math.min(y - 12, Math.hypot(to.x - from.x, to.y - from.y) * 1.2));
      d.sign = x < from.x ? 1 : -1;
      d.pull = M.beginUnspool();
    }
    if (d.action === 'prime' || d.action === 'saved' || d.action === 'last') {
      const normal = ctx.view().normalize();
      const at = ctx.group.worldToLocal(d.object.getWorldPosition(new V3())).addScaledVector(normal, 0.6);
      d.plane = new THREE.Plane().setFromNormalAndCoplanarPoint(normal, at);
      d.transient = P.group(ctx.group);
      d.ghost = P.trinket(d.transient, d.value ?? S.bStack.at(-1).p, 2.65);
      d.ghost.quaternion.setFromUnitVectors(new V3(0, 0, 1), normal);
      d.object.visible = false;
      slide(e);
    }
    ctx.canvas.style.cursor = 'grabbing';
  });
  ctx.on('pointermove', (e) => {
    if (drag) slide(e);
    else {
      const hit = pick(e.clientX, e.clientY);
      ctx.canvas.style.cursor = !hit
        ? ''
        : ['prime', 'saved', 'last', 'unspool'].includes(hit.action)
          ? 'grab'
          : 'pointer';
    }
  });
  function release(e, cancel = false) {
    const d = drag;
    if (!d) return;
    if (!cancel) slide(e);
    drag = null;
    ctx.canvas.style.cursor = '';
    if (d.ghost) {
      d.object.visible = true;
      P.clear(d.transient);
      ctx.group.remove(d.transient);
      ctx.requestRender();
    }
    if (d.pull) {
      d.pull.end(cancel);
      return;
    }
    if (cancel) return;
    const dx = e.clientX - d.x,
      up = d.y - e.clientY;
    const tap = Math.hypot(dx, up) < 10;
    const { action, value } = d;
    if (action === 'last' && up < -20) M.undo();
    if (action === 'undo' && tap) M.undo();
    if (action === 'fold' && tap) M.fold(value);
    if (action === 'page' && tap) {
      const pages = Math.ceil(primeDex.length / PAGE);
      S.page = (S.page + pages + value) % pages;
      M.settle();
    }
    if (action === 'saved' && tap && S.shelf.length > 1) {
      S.shelfIndex = (S.shelfIndex + 1) % S.shelf.length;
      M.settle();
    }
    if (action === 'prime' || action === 'saved') {
      const stage = ctx.screen(new V3(0, STAGE, BASE + 1));
      const delta = Math.hypot(stage.x - e.clientX, stage.y - e.clientY);
      if (!tap && (up > 24 || delta < 24)) M.place(value, action === 'saved');
    }
  }
  ctx.on('pointerup', (e) => release(e));
  ctx.on('pointercancel', (e) => release(e, true));

  function solids() {
    // Only the thin shaft and the target mark rise above the stepped vault.
    // Leave the air to either side available for neighbouring manipulatives.
    const boxes = [DECK];
    const folded = S.mode === 'factor' && S.folded;
    const w = folded ? ((S.n / S.folded) * UNIT) / 2 : UNIT / 2;
    const h = BASE + (folded || S.n) * UNIT;
    if (h > DECK.max.z || w > DECK.max.x)
      boxes.push(new THREE.Box3(new V3(-w, STAGE - 0.64, BASE), new V3(w, STAGE + 0.5, h)));
    if (S.mode === 'build' && h + 1 > DECK.max.z)
      boxes.push(new THREE.Box3(new V3(-6, STAGE - 1, h - 1), new V3(6, STAGE, h + 1)));
    return boxes;
  }

  M.settle();
  return {
    faceForward: true,
    roomPinch: true,
    workArea: DECK,
    includes,
    get surfaces() {
      return solids();
    },
    top: () => {
      const z = BASE + ((S.mode === 'factor' && S.folded) || S.n) * UNIT + 1;
      const heights = [];
      for (const x of [-13, 13]) for (const y of [-6.5, 6.5]) heights.push(ctx.screen(new V3(x, y, DECK.max.z)));
      for (const x of [-6, 6]) heights.push(ctx.screen(new V3(x, STAGE, z)));
      return Math.min(...heights.map((p) => (p.behind ? 0 : p.y)));
    },
    bounds: () => {
      const box = DECK.clone();
      if (S.mode === 'factor' && S.folded) {
        box.max.x = Math.max(box.max.x, S.n / S.folded / 2);
        box.min.x = -box.max.x;
      }
      box.max.z = Math.max(box.max.z, BASE + S.n * UNIT + 1);
      return box;
    },
    tick: M.tick,
    targets: P.targets,
    save: () => S.save(),
    inspect: () => ({ ...P.inspect(), phase: M.phase(), feedback: M.feedback(), drag: drag?.action ?? null }),
  };
}
