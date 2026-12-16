// Room finishes: render matching views in satin ivory stone and polished dark
// terrazzo, and prove that switching finish changes nothing but materials.
//   OUTPUT=/tmp/shots node garden/tests/finishes.mjs                 1920 x 1080 mouse and 390 x 844 touch
//   ONLY=desktop|phone  SCENES=empty,inuse,docks,trillion,one,million
//   GARDEN_URL="file://$PWD/garden/Tool-Garden.html" ...             the packed file, offline
// Each scene is set up once; both finishes are shot from that same live state.
import { strict as assert } from 'node:assert';
import { fileURLToPath } from 'node:url';
import { resolve } from 'node:path';
import { mkdirSync } from 'node:fs';
const { chromium } = await import(process.env.PLAYWRIGHT || 'playwright');
const base = new URL('../', import.meta.url);
const out = process.env.OUTPUT;
if (out) mkdirSync(out, { recursive: true });
const layouts = { desktop: [1920, 1080, false], phone: [390, 844, true] };
const scenes = (process.env.SCENES || 'empty,inuse,docks,trillion,one,million').split(',');
const FINISHES = ['ivory', 'terrazzo'];
const browser = await chromium.launch({
  executablePath: process.env.CHROME || undefined,
  args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'],
});
let checks = 0;
const ok = (m) => {
  checks++;
  console.log('ok  ', m);
};

async function session(name, [W, H, touch]) {
  const page = await browser.newPage({
    viewport: { width: W, height: H },
    hasTouch: touch,
    isMobile: touch,
    deviceScaleFactor: 1,
    reducedMotion: 'reduce',
    offline: !!process.env.GARDEN_URL,
  });
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.stack?.slice(0, 400)));
  page.on('console', (m) => m.type() === 'error' && errors.push(m.text().slice(0, 300)));
  page.setDefaultTimeout(20000);
  if (!process.env.GARDEN_URL) {
    await page.route('**/*', async (route) => {
      const u = new URL(route.request().url());
      if (u.origin !== 'http://garden.test') return route.abort();
      const file = new URL(u.pathname.slice(1) || 'index.html', base);
      assert.ok(file.href.startsWith(base.href));
      await route.fulfill({ path: fileURLToPath(file) });
    });
  }
  const wait = (ms) => page.waitForTimeout(ms);
  const inspect = () => page.evaluate(() => window.garden.inspect());
  const press = (loc) => (touch ? loc.tap() : loc.click());
  const tap = ({ x, y }) => (touch ? page.touchscreen.tap(x, y) : page.mouse.click(x, y));
  const tool = async (id) => (await inspect()).tools.find((t) => t.id === id);
  const control = (id, s) => page.locator('[data-tool="' + id + '"] ' + s);
  async function load() {
    await page.goto((process.env.GARDEN_URL || 'http://garden.test/') + '?test');
    await page.waitForFunction(() => !!window.garden);
    await page.evaluate(() => document.querySelector('#hint')?.setAttribute('hidden', ''));
    await wait(400);
  }
  async function summon(id) {
    if (await page.locator('#picker').isHidden()) {
      await page.keyboard.press('g');
      await page.locator('#picker').waitFor({ state: 'visible' });
    }
    await press(page.locator('#picker button[data-id="' + id + '"]'));
    await page.waitForFunction((i) => window.garden.inspect().tools.some((t) => t.id === i && !t.moving), id);
    await wait(200);
  }
  // Everything a finish switch must leave alone.
  const snapshot = () =>
    page.evaluate(() => {
      const g = window.garden;
      const i = g.inspect();
      return {
        camera: i.camera,
        active: i.active,
        tools: i.tools.map((t) => ({ id: t.id, state: t.state, position: t.position, yaw: t.yaw, extent: t.extent, scale: t.scale })),
        docks: g.docks(),
        room: g.room(),
        courts: g.architecture().courts,
      };
    });
  // Wait until nothing in the room is still moving: identical snapshots across
  // several real frames. A software GPU can take longer than any fixed delay
  // to draw one frame, so count frames rather than milliseconds.
  const frames = (n) =>
    page.evaluate(
      (n) =>
        new Promise((done) => {
          window.garden.redraw();
          const step = () => (--n <= 0 ? done() : (window.garden.redraw(), requestAnimationFrame(step)));
          requestAnimationFrame(step);
        }),
      n,
    );
  async function settled() {
    await frames(4);
    let prev = JSON.stringify(await snapshot());
    let same = 0;
    for (let i = 0; i < 80; i++) {
      await frames(6);
      await wait(100);
      const now = JSON.stringify(await snapshot());
      same = now === prev ? same + 1 : 0;
      if (same >= 2) return JSON.parse(now);
      prev = now;
    }
    throw new Error('room never settled');
  }
  async function shoot(scene) {
    let before = await settled();
    for (const f of FINISHES) {
      await page.evaluate((f) => window.garden.finish(f), f);
      await frames(4);
      assert.deepEqual(await snapshot(), before, scene + ': switching to ' + f + ' changed the room state');
      if (out) await page.screenshot({ path: resolve(out, `${name}-${scene}-${f}.png`) });
    }
    // And back, through the visible control. A wide tool toolbar may sit over
    // it (the Zooming Number Line on a phone); then hide the controls first, as
    // a person would, and compare against the room with controls hidden.
    const swatch = page.locator('#finish [data-finish="ivory"]');
    const covered = await swatch.evaluate((b) => {
      const r = b.getBoundingClientRect();
      return !b.contains(document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2));
    });
    if (covered) {
      await page.keyboard.press('Escape');
      await frames(4);
      before = { ...before, active: null };
    }
    await press(swatch);
    await frames(4);
    assert.equal(await page.evaluate(() => window.garden.finish()), 'ivory');
    assert.deepEqual(await snapshot(), before);
    ok(`${name} ${scene}: both finishes, camera, tools, docks and math unchanged`);
  }
  async function placeBlock(power) {
    const id = 'place-value-blocks-original';
    await summon(id);
    const n = (await tool(id)).state.blocks.length;
    await press(control(id, '[data-p="' + power + '"]'));
    const floor = await page.evaluate(() => {
      const rects = window.garden.inspect().tools.map((t) => t.rect);
      for (const v of [0.62, 0.7, 0.55, 0.78])
        for (const u of [0.5, 0.4, 0.6, 0.3, 0.7]) {
          const x = innerWidth * u, y = innerHeight * v;
          if (document.elementFromPoint(x, y)?.tagName === 'CANVAS' && !rects.some((r) => x > r.l - 4 && x < r.r + 4 && y > r.top - 4 && y < r.b + 4))
            return { x, y };
        }
    });
    assert.ok(floor, 'exposed floor');
    await tap(floor);
    await page.waitForFunction(([i, n]) => window.garden.inspect().tools.find((t) => t.id === i).state.blocks.length === n + 1, [id, n]);
    await press(control(id, '#doneBtn'));
    await page.keyboard.press('Escape');
    await wait(500);
  }

  for (const scene of scenes) {
    await load();
    if (scene === 'empty') {
      await shoot(scene);
    } else if (scene === 'inuse' || scene === 'docks') {
      if (scene === 'docks') await press(page.locator('#dockToggle'));
      const seat = async (id) => {
        if (scene !== 'docks') return;
        await press(control(id, '.seat-dock'));
        await wait(250);
      };
      await summon('array-architect-3d');
      await control('array-architect-3d', '#dialNum').fill('24');
      await control('array-architect-3d', '#dialNum').press('Enter');
      const a = (await tool('array-architect-3d')).state;
      assert.deepEqual([a.x, a.y], [4, 6]);
      await seat('array-architect-3d');
      await summon('number-line');
      await control('number-line', '#fx').fill('24');
      assert.equal((await tool('number-line')).state.n, 24);
      await seat('number-line');
      await page.locator('canvas').focus();
      if (scene === 'docks') {
        const d = await page.evaluate(() => window.garden.docks());
        assert.equal(d.slots.filter((s) => s.tool).length, 2, 'both tools seated');
      }
      await shoot(scene);
    } else if (scene === 'trillion') {
      await placeBlock(12);
      const c = (await inspect()).camera;
      assert.ok(Math.hypot(c[0] - c[7], c[1] - c[8], c[2] - c[9]) > 10000, 'trillion framing');
      await shoot(scene);
    } else if (scene === 'one') {
      await placeBlock(0);
      await shoot(scene);
    } else if (scene === 'million') {
      await summon('zooming-number-line');
      await press(control('zooming-number-line', '#overview'));
      await press(control('zooming-number-line', '[data-power="6"]'));
      await wait(700);
      assert.equal(await control('zooming-number-line', '[data-power="6"]').getAttribute('aria-pressed'), 'true');
      await shoot(scene);
    }
  }
  assert.deepEqual(errors, []);
  await page.close();
}

try {
  for (const [name, layout] of Object.entries(layouts)) if (!process.env.ONLY || process.env.ONLY === name) await session(name, layout);
  console.log(`PASS ${checks} finish checks`);
} finally {
  await browser.close();
}
