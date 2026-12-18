// Run: node tests/play.mjs URL [mouse|touch]  (Playwright + Chromium)
// URL can be a local HTTP app or an offline file URL. PLAYWRIGHT and CHROME
// optionally select an installed Playwright module and Chromium executable.
// No test hooks for actions, save injection, accelerated timers or WebGL stubs.
import assert from 'node:assert/strict';
import { mkdir } from 'node:fs/promises';
import { join } from 'node:path';
const { chromium } = await import(process.env.PLAYWRIGHT || 'playwright');
const [, , url, only] = process.argv;
assert(url && (!only || ['mouse', 'touch'].includes(only)), 'Expected URL [mouse|touch]');
const output = process.env.OUTPUT;
if (output) await mkdir(output, { recursive: true });

const browser = await chromium.launch({
  executablePath: process.env.CHROME, headless: true,
  args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--disable-dev-shm-usage'],
});
try {
  for (const device of only ? [only] : ['touch', 'mouse']) await play(device);
} finally { await browser.close(); }

async function play(device) {
  const touch = device === 'touch';
  const [width, height] = touch ? [390, 844] : [1280, 720];
  const page = await browser.newPage({ viewport: { width, height }, hasTouch: touch, isMobile: touch });
  const cdp = touch ? await page.context().newCDPSession(page) : null;
  const errors = [];
  page.on('pageerror', e => errors.push(e.message.slice(0, 350)));
  page.on('console', m => { if (m.type() === 'error') errors.push(m.text().slice(0, 350)); });
  page.setDefaultTimeout(60000);

  async function snapshot(name) {
    if (output) await page.screenshot({ path: join(output, device + '-' + name + '.png') });
  }
  async function pass(name) {
    // Save completed poses after the equation, camera and Dex have settled.
    // Intermediate copy rows have their own capture inside place().
    if (output) await page.waitForFunction(() => {
      const p = __PA;
      const ledger = document.getElementById('ledger');
      const visible = ledger.classList.contains('show');
      const still = Math.abs(p.camera.position.x - p.camTargetX) * innerHeight / p.camInfo.V < 1.5;
      return still && Number(getComputedStyle(ledger).opacity) === Number(visible) &&
        Number(getComputedStyle(document.getElementById('fade')).opacity) === 0 &&
        Number(getComputedStyle(document.getElementById('flash')).opacity) === 0 &&
        [...p.S.primeDex].every(n => p.shelf.trayGroup.children.some(
          o => o.userData.kind === 'prime' && o.userData.slotNumber === n));
    });
    assert.deepEqual(errors, []);
    await snapshot(name);
    console.log('PASS', device, name);
  }
  const press = locator => touch ? locator.tap() : locator.click();
  const tap = (x, y) => touch ? page.touchscreen.tap(x, y) : page.mouse.click(x, y);
  async function drag(x0, y0, x1, y1, cancel = false) {
    const dispatch = (type, x, y) => cdp.send('Input.dispatchTouchEvent', {
      type, touchPoints: x == null ? [] : [{ x, y, id: 0, radiusX: 2, radiusY: 2 }],
    });
    if (touch) await dispatch('touchStart', x0, y0);
    else { await page.mouse.move(x0, y0); await page.mouse.down(); }
    for (let i = 1; i <= 5; i++) {
      const x = x0 + (x1 - x0) * i / 5, y = y0 + (y1 - y0) * i / 5;
      if (touch) await dispatch('touchMove', x, y);
      else await page.mouse.move(x, y);
    }
    if (touch) await dispatch(cancel ? 'touchCancel' : 'touchEnd');
    else await page.mouse.up();
  }
  const waitReady = () => page.waitForFunction(() => window.__PA_READY && __PA.ctx && !__PA.ctx.busy);
  const grid = () => page.locator('#grid-screen');
  const cell = n => page.locator('#num-grid .nc').nth(n - 1);
  async function home() {
    await press(page.locator('#home-btn'));
    await grid().waitFor({ state: 'visible' });
  }
  async function open(mode, n) {
    if (!await grid().isVisible()) await home();
    await press(page.locator('#gmt-' + mode));
    assert(!await cell(n).evaluate(e => e.classList.contains('locked')), mode + ' ' + n + ' locked');
    await press(cell(n));
    await page.waitForFunction(([m, v]) => __PA.ctx?.mode === m && __PA.ctx.n === v && !__PA.ctx.busy, [mode, n]);
  }
  const state = () => page.evaluate(() => {
    const p = __PA, c = p.ctx, ob = c?.ob;
    if (!c) return { room: 'grid' };
    return {
      room: c.n, solved: c.solved, proved: c.proved, primes: [...p.S.primeDex],
      block: c.block?.group.name, uuid: c.block?.group.uuid, state: ob?.getState(),
      tried: [...(c.tried ?? [])], slots: c.slots.map(s => s.kind), overshoot: c.overshoot,
      product: c.product, stack: c.stack?.map(s => s.p),
      labels: p.room.trinketLayer.children.map(g => g.userData.value),
      ledger: document.getElementById('ledger').innerText.replace(/\s/g, ''),
    };
  });
  async function swipe(d, expected = true) {
    const { x, y, u } = await page.evaluate(d => {
      const p = __PA, pin = p.trialPins()[0];
      const u = p.ctx.u * innerHeight / p.camInfo.V;
      return { x: pin.x, y: pin.y + (d - pin.divisor) * u, u };
    }, d);
    const reach = Math.max(33, u);
    await drag(x - reach, y, x + reach, y);
    if (!expected) { assert.equal((await state()).state, 'intact'); return; }
    await page.waitForFunction(d => __PA.ctx.ob?.getState() === 'folded' && __PA.ctx.foldD === d, d);
    // Read real world coordinates, not just an arithmetic prediction.
    const { groups, loose, pitch, value } = await page.evaluate(() => {
      const p = __PA, c = p.ctx, pitch = c.u * c.ob.group.scale.y;
      const origin = p.room.stageAnchor.getWorldPosition(new p.THREE.Vector3());
      const point = g => {
        const v = g.getWorldPosition(new p.THREE.Vector3()).sub(origin);
        return { x: v.x / pitch, y: v.y / pitch, units: g.userData.units, shown: g.visible };
      };
      return { groups: c.ob.getGroups().map(point), loose: c.ob.getRemainders().map(point), pitch, value: c.n };
    });
    assert(pitch > 0);
    assert.equal(groups.length, Math.floor(value / d));
    assert(groups.every((g, i) => g.shown && g.units === d && Math.abs(g.y - d / 2) < 1e-5 &&
      (i === 0 || groups[i - 1].x - g.x >= 1)));
    assert.equal(loose.length, value % d);
    assert(loose.every(one => one.shown && one.units === 1 && one.x > 1 && Math.abs(one.y - 0.5) < 1e-5));
  }
  async function lift() {
    const { x, y } = await page.evaluate(() => {
      const p = __PA;
      return p.worldToPx(p.ctx.ob.getInteractiveObjects()[0].getWorldPosition(new p.THREE.Vector3()));
    });
    assert(x >= 0 && x < width && y > 0 && y < height);
    await drag(x, y, x, Math.max(18, y - 195));
    await page.waitForFunction(() => !__PA.ctx.busy && (!__PA.ctx.ob || __PA.ctx.ob.getState() === 'intact'));
  }
  async function place(n, product, byTap = false, inspectRow = false) {
    const { x, y } = await page.evaluate(n => {
      const p = __PA, h = p.hudInfo;
      const well = p.shelf.trayGroup.children.find(o => o.userData.slotNumber === n);
      const pos = well.getWorldPosition(new p.THREE.Vector3());
      return { x: innerWidth / 2 + pos.x, y: innerHeight / 2 - pos.y };
    }, n);
    assert(x > 0 && x < width && y > 0 && y < height);
    if (byTap) await tap(x, y);
    else await drag(x, y, x, height * 0.54);
    if (inspectRow) {
      // Observe the real intermediate arrangement before the hinges lift.
      await page.waitForFunction(([n, product]) => {
        const p = __PA, c = p.ctx, rack = c.assembly;
        if (!rack || rack.segments.length !== n || c.product * n !== product) return false;
        const base = p.room.stageAnchor.getWorldPosition(new p.THREE.Vector3());
        const u = c.u * rack.group.scale.y;
        return rack.segments.every((g, i) => {
          const pos = g.getWorldPosition(new p.THREE.Vector3());
          const pixel = p.worldToPx(pos);
          pos.sub(base);
          return g.visible && g.scale.x === 1 && g.children[0].userData.units === c.product &&
            (i !== 0 || g.children[0] === c.block.group) &&
            Math.abs(pos.y / u - c.product / 2) < 1e-4 && Math.abs(pos.x / u + i * 1.09) < 1e-4 &&
            pixel.x > 0 && pixel.x < innerWidth;
        });
      }, [n, product], {timeout: 20000});
      await snapshot('build-row-' + product / n + '-by-' + n);
    }
    await page.waitForFunction(p => !__PA.ctx.busy && __PA.ctx.product === p, product);
  }
  const trinket = i => page.evaluate(i => {
    const p = __PA;
    const item = p.room.trinketLayer.children.filter(g => g.userData.kind === 'prime').at(i);
    const pos = item.getWorldPosition(new p.THREE.Vector3());
    return { x: innerWidth / 2 + pos.x, y: innerHeight / 2 - pos.y };
  }, i);
  async function undo(product) {
    const { x, y } = await trinket(-1);
    await drag(x, y, x, height - 28);
    await page.waitForFunction(p => !__PA.ctx.busy && __PA.ctx.product === p && !__PA.ctx.overshoot, product);
  }

  try {
    await page.goto(url);
    await waitReady();
    await page.evaluate(() => {
      window.observedPointers = [];
      __PA.canvas.addEventListener('pointerdown', e => window.observedPointers.push([e.pointerType, e.isTrusted]));
    });
    assert.equal(await page.evaluate(() => !!__PA.renderer.getContext().getParameter), true);
    assert.deepEqual((await state()).primes, []);
    assert.equal((await state()).room, 12);
    await pass('12-cold-open');
    await home();
    assert(await cell(13).evaluate(e => e.classList.contains('locked')));
    await press(page.locator('#gmt-build'));
    assert(await cell(6).evaluate(e => e.classList.contains('locked')));
    await open('factor', 1);
    const one = await state();
    assert(one.solved && !one.proved && !one.state && one.block === 'MirrorUnit');
    assert.deepEqual(one.slots, ['one']);
    assert.deepEqual(one.primes, []);
    await pass('1-mirror');
    for (const n of [2, 3]) {
      await open('factor', n);
      const s = await state();
      assert(s.proved && s.solved && !s.state && s.primes.includes(n) && !s.primes.includes(1));
      assert.deepEqual(s.slots, ['one', 'prime']);
      assert.deepEqual(s.tried, []);
      await pass(n + '-proof');
    }

    await open('factor', 9);
    assert.deepEqual(await page.evaluate(() => __PA.trialPins().map(p => p.divisor)), [2, 3]);
    assert(await page.evaluate(() => {
      const { ob, u } = __PA.ctx;
      const ring = ob.getBoundary().position.y;
      return ring === ob.getInteractiveObjects()[1].position.y && Math.abs(ring / u - 6) < 1e-9;
    }));
    await swipe(1, false);
    await swipe(4, false);
    assert.deepEqual((await state()).tried, []);
    await pass('9-ring');
    await swipe(3);
    const square = await state();
    assert(square.solved && !square.proved && square.ledger === '9=3×3');
    assert.deepEqual(square.labels, [1, 3, 9]);
    await pass('9-square');
    await lift();

    await open('factor', 11);
    assert.deepEqual((await state()).slots, ['one', 'stone']);
    await swipe(3);
    const miss = await state();
    assert(!miss.proved && !miss.solved && !miss.primes.includes(11));
    assert.equal(miss.ledger, '11=3×3+2');
    assert.deepEqual(miss.slots, ['one', 'stone']);
    await pass('11-remainder');
    await lift();
    await open('factor', 11);
    assert.deepEqual((await state()).tried, [3]);
    assert(await page.evaluate(() => {
      let found = false;
      __PA.ctx.ob.group.traverse(o => { if (o.userData.kind === 'scratch' && o.userData.divisor === 3 && o.visible) found = true; });
      return found;
    }));
    await pass('11-scratch');
    await swipe(2);
    const prime = await state();
    assert(prime.solved && prime.proved && prime.primes.includes(11));
    await pass('11-last-trial');
    await lift();
    assert.equal((await state()).block, 'PrimeBlock_11');

    await open('factor', 12);
    await swipe(2);
    const firstPair = await state();
    assert(!firstPair.solved && firstPair.ledger === '12=2×6');
    assert.deepEqual(firstPair.slots, ['one', 'prime', 'empty', 'empty', 'comp', 'stone']);
    await pass('12-pair');
    await lift();
    await swipe(3);
    const secondPair = await state();
    assert(secondPair.solved && secondPair.ledger === '12=3×4');
    assert.deepEqual(secondPair.labels, [1, 2, 3, 4, 6, 12]);
    assert.deepEqual(secondPair.primes, [2, 3, 11]);
    await pass('12-complete');

    await open('build', 1);
    await place(1, 1);
    assert.deepEqual((await state()).stack, []);
    await pass('build-one');
    await open('build', 6);
    await place(3, 3);
    const source = await state();
    await place(1, 3);
    const identity = await state();
    assert.deepEqual(identity.stack, [3]);
    assert.equal(identity.uuid, source.uuid);
    assert.equal(identity.ledger, '3×1=3');
    await pass('build-identity');
    await place(3, 9, false, true);
    await page.waitForTimeout(1100);
    const over = await state();
    assert(over.overshoot && !over.solved && over.ledger === '3×3=9');
    assert.deepEqual(over.stack, [3, 3]);
    assert(await page.evaluate(() => {
      const p = __PA, c = p.ctx, a = c.assembly, { segments } = a;
      const base = p.room.stageAnchor.getWorldPosition(new p.THREE.Vector3());
      const u = a.group.scale.y * c.u;
      return segments.length === 3 && segments.every((g, i) => {
        const v = g.getWorldPosition(new p.THREE.Vector3()).sub(base);
        return g.children[0].name === 'PrimeBlock_3' && g.visible && Math.abs(v.y / u - 3 * (i + 0.5)) < 1e-4;
      }) && Math.abs(c.laser.position.y / u - 6) < 1e-5;
    }));
    await pass('build-overshoot');
    const first = await trinket(0), last = await trinket(-1);
    await tap(last.x, last.y);
    await drag(first.x, first.y, first.x, height - 28);
    await drag(last.x, last.y, last.x, last.y - 70);
    if (touch) await drag(last.x, last.y, last.x, height - 28, true);
    assert.deepEqual((await state()).stack, [3, 3]);
    await undo(3);
    assert.equal((await state()).uuid, source.uuid);
    await pass('build-undo');
    await place(2, 6, true);
    assert((await state()).solved);
    assert.deepEqual((await state()).labels, [3, 2]);
    await pass('build-exact');
    await undo(3);
    assert(!(await state()).solved);
    await undo(1);
    await place(2, 2);
    await place(2, 4);
    await place(2, 8, false, true);
    assert(await page.evaluate(() => __PA.ctx.assembly.segments.every(g =>
      g.children[0].name === 'CompositeBlock_4' && g.children[0].children.some(part => part.userData.kind === 'joint'))));
    await pass('build-copied-fours');
    await undo(4);
    await open('build', 2);
    await place(3, 3);
    assert((await state()).overshoot);
    await undo(1);
    assert.deepEqual((await state()).stack, []);
    await pass('first-overshoot-returned');
    const observed = await page.evaluate(() => window.observedPointers);
    assert(observed.length > 16 && observed.every(([type, trusted]) => type === device && trusted));
    console.log(device, width, height, observed.length, 'trusted gestures');
    await page.reload();
    await grid().waitFor({ state: 'visible' });
    await open('factor', 11);
    assert((await state()).proved);
    assert.deepEqual((await state()).tried.slice().sort(), [2, 3]);
    await pass('11-proof-after-reload');
  } catch (e) {
    console.error(device, errors, await state().catch(() => null));
    if (!page.isClosed()) await snapshot('failure').catch(() => {});
    throw e;
  } finally {
    await page.close();
  }
}
