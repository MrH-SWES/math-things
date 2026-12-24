// What a hand carries in Money and Liquid Volume, with no browser: nothing passes through anything, and no jug pours
// over its own handle.
//   node garden/tests/carried.mjs
import { load, check, done, assert, THREE, V3 } from './native-kit.mjs';
globalThis.window ??= globalThis;
const at = (t, p) => { const { x, y } = t.screen(p); return { clientX: x, clientY: y }; };

await check('money: a coin or a row carried to the drawer and out of it stays clear of the piles and the dividers', async () => {
  const t = await load('money');
  const all = () => { t.group.updateMatrixWorld(true); const out = []; t.group.traverse((o) => { if (o.isMesh && o.visible && o.geometry.type !== 'PlaneGeometry') out.push(o); }); return out; };
  const box = (o) => new THREE.Box3().setFromObject(o);
  let over = 0;
  const carry = (from, to) => {
    const was = new Set(all());
    t.fire('pointerdown', at(t, from));
    for (let k = 1; k <= 30; k++) {
      t.fire('pointermove', at(t, from.clone().lerp(to, k / 30)));
      const now = all(), held = now.filter((o) => o.parent?.position.z > 0.3 && o.parent !== t.group && o.userData.run), still = now.filter((o) => !held.includes(o) && was.has(o));
      for (const h of held.map(box)) for (const s of still) {
        const b = box(s);
        if (h.max.x < b.min.x || h.min.x > b.max.x || h.max.y < b.min.y || h.min.y > b.max.y) continue;
        over++;
        assert.ok(h.min.z > b.max.z - 0.002, `${h.min.z.toFixed(3)} is under ${b.max.z.toFixed(3)} at ${k}`);
      }
    }
    t.fire('pointerup', at(t, to));
  };
  const cup = (k) => t.tg(k).clone();
  carry(cup('quarter'), new V3(-2, -1, 0.1));
  carry(cup('penny'), new V3(-1, -1, 0.1));
  carry(cup('dime'), new V3(-2.8, -2, 0.1));
  for (let k = 0; k < 4; k++) t.tap('nickel');
  carry(new V3(-2, -1, 0.1), cup('penny'));
  assert.ok(over > 40, 'and they were over things: ' + over);
});

await check('liquid volume: a jug with a handle pours away from it, whichever side the other stands on; one without leans toward it', async () => {
  for (const [key, dirs] of [['liter', [-1, -1]], ['jar', null]]) {
    const t = await load('liquid-volume');
    const g = {};
    t.group.traverse((o) => { const v = o.userData.vessel; if (v) g[v.key] = v; });
    const v = g[key];
    if (!v) continue;
    for (const [i, x] of [2, 8].entries()) {
      v.amt = Math.min(v.cap, 0.5);
      v.spot.x = v.g.position.x = g.vase.g.position.x + (i ? 1.6 : -1.6);
      v.spot.y = v.g.position.y = -2.6;
      const from = t.tg(key).clone(), mouth = t.tg('vaseMouth').clone();
      t.fire('pointerdown', at(t, from));
      for (let k = 1; k <= 8; k++) t.fire('pointermove', at(t, from.clone().lerp(mouth, k / 8)));
      assert.equal(v.target?.key, 'vase', key + ' is over the vase');
      assert.equal(v.dir.x, dirs ? dirs[i] : i ? -1 : 1, `${key} from the ${i ? 'right' : 'left'}`);
      t.fire('pointercancel', at(t, from));
    }
  }
});
done();
