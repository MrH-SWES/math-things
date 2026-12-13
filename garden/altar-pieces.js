import * as THREE from 'three';
import { isPrime, primeDex, properFactors } from './altar-model.js';
import { UNIT } from './units.js';
import { surfaces } from './altar-surfaces.js';

const V3 = THREE.Vector3;
export const BASE = 3;
export const STAGE = 2.4;
export const DECK = new THREE.Box3(new V3(-13, -6.5, 0), new V3(13, 6.5, 13.6));
export const PAGE = 5;
const dark = '#141513',
  solved = '#01B069';
const faces = (sides, front) => [sides, sides, sides, sides, front, sides];

// Z measures height above the Garden floor. The obelisk grows in real units
// from a raised plinth. Only its silver/steel trinkets are miniature tokens.
export function altarPieces(ctx, S) {
  const { paint, animate, mesh, box, plane, group, print, clear, loaded } = surfaces(ctx);
  const base = group(ctx.group);
  const desk = group(ctx.group);
  const stage = group(ctx.group, 0, STAGE, BASE);
  const effects = group(ctx.group, 0, STAGE, BASE);
  const vault = group(base, 0, 5.8, 1.6, Math.PI / 2);
  const obeliskMat = (n) => (n === 1 ? 'unity52' : isPrime(n) ? 'ember' + (n <= 3 ? n : n === 5 ? 5 : 11) : 'steel');
  const flashMat = new THREE.MeshBasicMaterial({
    color: 0xffffff,
    transparent: true,
    opacity: 0,
    depthWrite: false,
    toneMapped: false,
  });
  const rim = paint('rim');

  // Splayed slab, recessed dark vault and a round stone plinth. The room
  // floor remains visible all the way around this free-standing instrument.
  box(base, 25.6, 12.4, 1.35, 'front', 0, 0, 0.675, 0.28).castShadow = true;
  box(base, 26, 13, 0.38, 'stone', 0, 0, 1.46, 0.12).castShadow = true;
  box(base, 24.8, 7.8, 0.18, 'vault', 0, 2.22, 1.67, 0.09);
  box(vault, 13.8, 9.7, 1.24, faces('front', 'vault'), 0, 4.83, 0, 0.24).castShadow = true;
  box(vault, 14, 0.24, 1.44, 'stone', 0, 9.64, 0, 0.1);
  plane(vault, 12.8, 9.2, 'beam', 0, 4.8, 0.63);
  plane(base, 19, 5.4, 'pool', 0, STAGE, 1.77);
  for (const side of [-1, 1]) {
    box(vault, 3.3, 6.85, 1.14, faces('front', 'vault'), side * 8.54, 3.38, 0, 0.17).castShadow = true;
    box(vault, 3.36, 0.22, 1.25, 'stone', side * 8.54, 6.8, 0, 0.07);
    box(vault, 1.86, 3.7, 1.17, faces('front', 'vault'), side * 11.1, 1.81, 0, 0.15).castShadow = true;
    box(vault, 1.9, 0.22, 1.27, 'stone', side * 11.1, 3.64, 0, 0.07);
  }
  const disk = (radius, h, at, side, top) => {
    const o = mesh(base, new THREE.CylinderGeometry(radius, radius, h, 64), [side, top, side], 0, STAGE, at);
    o.rotation.x = Math.PI / 2;
    o.castShadow = true;
  };
  disk(2.95, 0.33, 1.9, 'front', 'plinth');
  disk(2.6, 0.71, 2.4, rim, 'plinth');
  disk(2.78, 0.25, 2.875, 'stone', 'plinth');
  // Both tiers tilt out of the block. Their centres are also the ray targets.
  box(base, 25.2, 3.5, 1.6, faces('front', dark), 0, -4.3, 1.72, 0.18).rotation.x = 0.69;
  box(base, 25, 3.2, 1.44, 'front', 0, -1.53, 2.27, 0.15);

  let actions = [],
    stagePieces = [],
    tower,
    markers;
  function link(key, object, action, value) {
    actions.push({ key, object, action, value });
  }

  function trinket(parent, p, size, x = 0, y = 0, z = 0) {
    const kind = p === 1 ? 'unity52' : isPrime(p) ? 'mirror' + p : 'composite';
    const token = box(parent, size, size, 0.27, faces('rim', kind), x, y, z, 0.115);
    token.castShadow = true;
    token.name = kind;
    if (!isPrime(p))
      print(token, String(p), 0, 0, 0.145, size * (p === 1 ? 0.38 : 0.42), size * 0.88, 'rgba(34,36,42,.9)');
    return token;
  }

  function renderTray() {
    clear(desk);
    actions = [];
    const choosing = S.mode === 'build';
    const bank = group(desk, 0, -4.82, 2.36, 0.69);
    box(bank, 25.5, 3.48, 0.27, faces('front', dark), 0, 0, 0, 0.12).castShadow = true;
    for (let i = 0; i < PAGE; i++) {
      const p = primeDex[S.page * PAGE + i];
      const x = -8.64 + i * 3.3;
      box(bank, 3.06, 3.06, 0.15, 'slot', x, 0, 0.14, 0.07);
      if (!p) continue;
      const t = trinket(bank, p, 2.67, x, 0, 0.31);
      if (choosing) link('prime' + p, t, 'prime', p);
    }
    for (const direction of [-1, 1]) {
      const key = direction === -1 ? 'prevPage' : 'nextPage';
      const button = box(bank, 1.86, 2.8, 0.16, '#262724', direction === -1 ? -11.41 : 7.43, 0, 0.21, 0.07);
      for (const side of [-1, 1])
        box(button, 0.74, 0.145, 0.05, '#e9eef5', 0, side * 0.245, 0.09).rotation.z = -side * direction * 0.8;
      link(key, button, 'page', direction);
    }
    const slot = box(bank, 3.14, 3.14, 0.19, 'slot', 10.46, 0, 0.16, 0.085);
    if (S.saved) {
      const t = trinket(bank, S.saved.value, 2.66, 10.46, 0, 0.32);
      if (choosing) link('saved' + S.saved.value, t, 'saved', S.saved.value);
      if (S.shelf.length > 1) {
        for (let i = 0; i < S.shelf.length && i < 10; i++)
          box(
            slot,
            0.15,
            0.075,
            0.02,
            S.shelfIndex === i ? '#e9eef5' : '#4c4e49',
            (i - (Math.min(S.shelf.length, 10) - 1) / 2) * 0.24,
            -1.44,
            0.11,
          );
      }
    } else {
      // A shallow steel pocket is ready for the first completed composite.
      for (let i = 0; i < 3; i++) box(slot, 1.56, 0.13, 0.02, '#4c4e49', 0, (i - 1) * 0.34, 0.11);
    }
    const tray = group(desk, 0, -1.98, 3.38, 0.7);
    box(tray, 25.2, 2.55, 0.3, faces('front', 'stone'), 0, 0, 0, 0.13);
    const trayValues = choosing ? S.bStack.map((e) => e.p) : S.fDiscMap[S.n];
    const eq = S.ledger;
    const span = eq ? 13 : 23.4;
    const pitch = Math.min(2.34, span / Math.max(1, trayValues.length));
    for (const [i, value] of trayValues.entries()) {
      const x = (i - (trayValues.length - 1) / 2) * pitch - (eq ? 5.58 : 0);
      const token = trinket(tray, value, pitch * 0.89, x, 0, 0.31);
      if (choosing && i === trayValues.length - 1) link('last', token, 'last');
    }
    if (eq) {
      box(tray, 10.2, 1.92, 0.13, dark, 6.77, 0, 0.15, 0.06);
      print(tray, eq, 6.77, 0, 0.23, 1.03, 9.64, '#e9eef5', 'rgba(190,214,255,.55)');
    }
    if (choosing) {
      markers = group(desk, 0, STAGE, BASE + S.n * UNIT);
      const face = group(markers, 0, 0, 0, Math.PI / 2);
      box(face, 12, 0.114, 0.086, 'ceiling', 0, 0, 0.57);
      box(face, 2.9, 1.53, 0.42, faces('rim', dark), 4.46, 0, 0.6, 0.11);
      print(face, String(S.n), 4.46, 0, 0.82, 1.12, 2.47, S.solved ? solved : '#e9eef5');
    } else markers = null;
  }

  function pillar(parent, n, x = 0, bottom = 0, options = {}) {
    const h = n * UNIT;
    const key = options.unity ?? obeliskMat(n);
    const g = group(parent, x, 0, bottom);
    const face = group(g, 0, 0, h / 2, Math.PI / 2);
    const solid = box(face, UNIT, h, UNIT, key, 0, 0, 0, 0.042);
    solid.castShadow = true;
    solid.name = key;
    const isHot = isPrime(n);
    // Batch the original paired dark/light engraved grooves in one strip.
    if (n > 1) {
      const seam = new THREE.InstancedMesh(
        new THREE.BoxGeometry(UNIT + 0.004, 0.023, UNIT + 0.004),
        paint('#22242a'),
        n - 1,
      );
      const light = new THREE.InstancedMesh(seam.geometry, paint(isHot ? '#764a28' : '#c3c8cf'), n - 1);
      const matrix = new THREE.Matrix4();
      for (let i = 1; i < n; i++) {
        seam.setMatrixAt(i - 1, matrix.makeTranslation(0, i * UNIT - h / 2 + 0.012, 0));
        light.setMatrixAt(i - 1, matrix.makeTranslation(0, i * UNIT - h / 2 - 0.012, 0));
      }
      face.add(seam, light);
    }
    print(
      face,
      String(n),
      0,
      0.025,
      UNIT / 2 + 0.009,
      n === 1 ? 0.42 : isHot ? 0.6 : 0.55,
      0.92,
      isHot ? '#fff' : 'rgba(34,36,42,.9)',
      isHot ? 'rgba(255,206,125,.95)' : '',
    );
    return { g, solid, face, h };
  }
  function countUnits(n) {
    const levels = [0, 12, 25, 37, 52, 62, 75, 87, 100];
    return Array.from({ length: n }, (_, i) => {
      const y = n === 1 ? 52 : levels[Math.round(8 * (1 - i / (n - 1)))];
      return pillar(stage, 1, 0, i * UNIT, { unity: 'unity' + y }).g;
    });
  }

  function clearStage() {
    clear(stage);
    clear(effects);
    tower = undefined;
    stagePieces = [];
    actions = actions.filter((a) => ['page', 'prime', 'saved', 'last'].includes(a.action));
  }

  function rest() {
    clearStage();
    renderTray();
    if (S.mode === 'factor' && S.folded) {
      const count = S.n / S.folded;
      const end = (count - 1) % 2 ? 0 : count - 1;
      for (let i = 0; i < count; i++) {
        const p = pillar(stage, S.folded, (i - (count - 1) / 2) * UNIT);
        stagePieces.push(p);
        if (i === end) {
          box(p.face, UNIT, 0.094, UNIT + 0.025, solved, 0, p.h / 2, 0.006);
          link('handle', p.solid, 'unspool');
        }
      }
    } else {
      const n = S.mode === 'factor' ? S.n : S.bProduct;
      if (n === 0) return;
      tower = pillar(stage, n);
      stagePieces.push(tower);
      if (S.mode === 'factor') {
        for (const f of properFactors(n)) {
          const pin = group(stage, -0.5, -0.54, (n - f) * UNIT, Math.PI / 2);
          const body = mesh(pin, new THREE.CylinderGeometry(0.275, 0.275, 0.13, 32), ['rim', 'hinge', 'rim'], 0, 0, 0);
          body.rotation.x = Math.PI / 2;
          // The source hinge is the central half of a 28px hit zone.
          const disk = mesh(pin, new THREE.CircleGeometry(0.263, 32), 'hinge', 0, 0, 0.071);
          const uv = disk.geometry.attributes.uv;
          for (let i = 0; i < uv.count; i++) uv.setXY(i, 0.25 + 0.5 * uv.getX(i), 0.25 + 0.5 * uv.getY(i));
          if (!S.fDiscMap[n].includes(f)) {
            mesh(pin, new THREE.RingGeometry(0.284, 0.325, 32), solved, 0, 0, 0.06);
          }
          link('hinge' + f, disk, 'fold', f);
        }
      } else {
        const previous = S.bStack.at(-1).prevProduct;
        if (previous) {
          const mark = box(tower.face, 0.78, 0.081, 0.02, 'rim', 0, tower.h / 2 - previous * UNIT, 0.511);
          link('undo', mark, 'undo');
        }
      }
    }
  }

  function targets() {
    const set = { stage: new V3(0, STAGE, BASE + 1.3), top: new V3(0, STAGE, BASE + S.n * UNIT) };
    for (const a of actions) set[a.key] = ctx.group.worldToLocal(a.object.getWorldPosition(new V3()));
    return set;
  }
  function inspect() {
    const parts = stagePieces.map((p) => {
      const b = p.solid.geometry;
      if (!b.boundingBox) b.computeBoundingBox();
      const bot = p.solid.localToWorld(new V3(0, b.boundingBox.min.y, 0));
      const top = p.solid.localToWorld(new V3(0, b.boundingBox.max.y, 0));
      return { height: top.distanceTo(bot), bottom: bot.z, top: top.z, surface: p.solid.name };
    });
    return {
      parts,
      plinth: stage.getWorldPosition(new V3()).z,
      ceiling: markers?.getWorldPosition(new V3()).z,
      materials: Array.from(loaded).sort(),
      bank: actions.filter((a) => ['saved', 'prime'].includes(a.action)).map((a) => a.object.name),
    };
  }
  return {
    base,
    stage,
    effects,
    desk,
    flashMat,
    box,
    group,
    clear,
    animate,
    rest,
    renderTray,
    clearStage,
    pillar,
    countUnits,
    trinket,
    targets,
    inspect,
    actions: () => actions,
  };
}
