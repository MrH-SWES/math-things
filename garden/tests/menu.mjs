// The picker: groups, order, jump buttons, and the place it opens at.
//   node garden/tests/menu.mjs
//   GARDEN_URL="file://$PWD/garden/Tool-Garden.html" node garden/tests/menu.mjs   (packed file)
import assert from 'node:assert/strict';
import { fileURLToPath } from 'node:url';
import { existsSync } from 'node:fs';
import { catalog, previews, sections, sectionIcons, upperSections } from '../catalog.js';
import { films } from '../previews/films.mjs';
const { chromium } = await import(process.env.PLAYWRIGHT || 'playwright');
const base = new URL('../', import.meta.url);

// The lists themselves.
const grouped = [...sections, ...upperSections].flatMap(([, ids]) => ids);
assert.equal(new Set(grouped).size, grouped.length, 'no tool is in two groups');
assert.deepEqual([...grouped].sort(), catalog.map((c) => c.id).sort(), 'every tool is in a group, and every grouped tool exists');
for (const [name] of [...sections, ...upperSections]) assert.ok(sectionIcons[name], 'a picture for ' + name);
// Every tool has a loop, with its film on file so it can be shot again when the tool changes. By touch a tile
// has the screen for as long as its loop lasts.
assert.deepEqual([...previews.keys()].sort(), catalog.map((c) => c.id).sort(), 'a loop for every tool');
for (const [id, seconds] of previews) {
  assert.equal(films[id]?.length, seconds, 'the length of the film for ' + id);
  assert.ok(existsSync(new URL('previews/' + id + '.webp', base)), 'a loop for ' + id);
}

const browser = await chromium.launch({
  executablePath: process.env.CHROME || undefined,
  args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'],
});
async function run(width, height, touch, space = '') {
  const label = (touch ? 'touch ' : 'mouse ') + width + 'x' + height + space;
  const page = await browser.newPage({ viewport: { width, height }, hasTouch: touch, isMobile: touch, reducedMotion: 'reduce', offline: process.env.GARDEN_URL?.startsWith('file:') });
  page.setDefaultTimeout(20000);
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message.slice(0, 250)));
  if (!process.env.GARDEN_URL) await page.route('**/*', async (route) => {
    const u = new URL(route.request().url());
    if (u.origin !== 'http://garden.test') return route.abort();
    await route.fulfill({ path: fileURLToPath(new URL(u.pathname.slice(1) || 'index.html', base)) });
  });
  await page.goto((process.env.GARDEN_URL || 'http://garden.test/') + '?test&docks=on' + space);
  await page.waitForFunction(() => window.garden);
  const press = (s) => (touch ? page.locator(s).tap() : page.locator(s).click());
  const picker = page.locator('#picker');
  const settle = () => page.evaluate(() => new Promise((ok) => requestAnimationFrame(() => requestAnimationFrame(ok))));
  // What the open menu shows: each group with its visible tools, which is lit, and what is in view.
  const read = () => page.evaluate(() => {
    const list = document.querySelector('.picker-list'), box = list.getBoundingClientRect();
    const shown = (el) => !!el.offsetParent;
    return {
      top: list.scrollTop,
      lit: document.querySelector('.picker-jump[aria-current]')?.textContent,
      jumps: [...document.querySelectorAll('.picker-jump')].filter(shown).map((b) => { const r = b.getBoundingClientRect(); return { name: b.textContent, w: r.width, h: r.height, l: r.left, r: r.right }; }),
      groups: [...document.querySelectorAll('.picker-group')].filter(shown).map((g) => {
        const first = [...g.querySelectorAll('[data-id]')].find(shown).getBoundingClientRect();
        return { name: g.querySelector('.picker-section').textContent, ids: [...g.querySelectorAll('[data-id]')].filter(shown).map((b) => b.dataset.id), seen: first.top >= box.top && first.bottom <= box.bottom + 1 };
      }),
    };
  });
  const jump = async (name) => { await press('.picker-jump[title="' + name + '"]'); await settle(); };

  await press('#allTools');
  await picker.waitFor({ state: 'visible' });
  const wanted = [...(space ? upperSections : []), ...sections];
  let m = await read();
  assert.deepEqual(m.groups.map((g) => [g.name, g.ids]), wanted, 'groups and tools in the order written in catalog.js');
  assert.deepEqual(m.jumps.map((j) => j.name), wanted.map(([n]) => n));
  assert.equal(m.lit, wanted[0][0], 'it opens on the first group');
  for (const j of m.jumps) assert.ok(j.w >= 43 && j.h >= 44, 'a finger-sized jump button: ' + JSON.stringify(j));
  if (!space) assert.ok(m.jumps[0].l >= 0 && m.jumps.at(-1).r <= width, 'every group is in reach without scrolling');
  await page.waitForFunction(() => [...document.querySelectorAll('#picker img')].every((i) => i.complete));
  assert.deepEqual(await page.evaluate(() => [...document.querySelectorAll('#picker img')].filter((i) => !i.naturalWidth).map((i) => i.parentElement.dataset.id)), [], 'every picture loads');

  // Each button brings its group into view and lights up.
  for (const [name] of [...wanted].reverse()) {
    await jump(name);
    m = await read();
    assert.equal(m.lit, name);
    assert.ok(m.groups.find((g) => g.name === name).seen, name + ' is in view');
    const lit = m.jumps.find((j) => j.name === name);
    assert.ok(lit.l >= 0 && lit.r <= width, 'and so is its button');
  }
  // Scrolling by hand moves the light too.
  await page.evaluate(() => { const l = document.querySelector('.picker-list'); l.dispatchEvent(new Event('wheel')); l.scrollTop = l.scrollHeight; });
  await settle();
  await page.waitForFunction((name) => document.querySelector('.picker-jump[aria-current]').textContent === name, wanted.at(-1)[0]);

  // It opens where it was left, by the close button or by choosing a tool.
  await jump('Geometry');
  const at = await read();
  await press('#closePicker');
  assert.ok(await picker.isHidden());
  await press('#allTools');
  m = await read();
  assert.equal(m.top, at.top);
  assert.equal(m.lit, 'Geometry');
  await jump('Base ten');
  const { top } = await read();
  await press('#picker [data-id="hundred-chart"]');
  await page.waitForFunction(() => { const v = garden.inspect(); return !v.framing && v.tools.some((t) => t.id === 'hundred-chart' && !t.moving); });
  await page.keyboard.press('g');
  m = await read();
  assert.equal(m.top, top);
  assert.equal(await page.evaluate(() => document.activeElement.dataset.id), 'place-value-blocks-original', 'the keyboard starts in the same group');
  assert.ok(await page.locator('[data-away="hundred-chart"]').isVisible());
  await press('#closePicker');

  // Picking for a dock leaves out what cannot go there, and any group left empty.
  const pad = await page.evaluate(() => { const d = garden.docks(); const s = d.slots[garden.standing()]; const c = Math.cos(s.psi), n = Math.sin(s.psi), u = s.dims[0] / 2 - 1; return garden.world(s.pos[0] + c * u, s.pos[1] + n * u, s.pos[2]); });
  await (touch ? page.touchscreen.tap(pad.x, pad.y) : page.mouse.click(pad.x, pad.y));
  await picker.waitFor({ state: 'visible' });
  m = await read();
  const offered = m.groups.flatMap((g) => g.ids);
  assert.ok(offered.length > 0);
  for (const id of ['hundred-chart', 'zooming-number-line', 'place-value-blocks-original']) assert.ok(!offered.includes(id), id + ' is not offered');
  if (m.jumps.length) assert.deepEqual(m.jumps.map((j) => j.name), m.groups.map((g) => g.name));
  await page.keyboard.press('Escape');
  assert.ok(await picker.isHidden());
  assert.deepEqual(errors, []);
  await page.close();
  console.log('PASS menu ' + label);
}
// A tile plays its tool at work under a mouse. By touch the tiles on screen take turns, one at a time.
async function preview(width, height, touch, reducedMotion) {
  const page = await browser.newPage({ viewport: { width, height }, hasTouch: touch, isMobile: touch, reducedMotion });
  page.setDefaultTimeout(20000);
  const fetched = [];
  await page.route('**/*', async (route) => {
    const u = new URL(route.request().url());
    if (u.origin !== 'http://garden.test') return route.abort();
    if (u.pathname.startsWith('/previews/')) fetched.push(u.pathname);
    await route.fulfill({ path: fileURLToPath(new URL(u.pathname.slice(1) || 'index.html', base)) });
  });
  await page.goto('http://garden.test/?test&docks=on');
  await page.waitForFunction(() => window.garden);
  const press = (s) => (touch ? page.locator(s).tap() : page.locator(s).click());
  const playing = () => page.evaluate(() => [...document.querySelectorAll('.playing')].map((b) => b.dataset.id));
  const id = 'volume-space', group = catalog.find((c) => c.id === id).section;
  await press('#allTools');
  assert.deepEqual(fetched, [], 'nothing is fetched just by opening the menu');
  await press('.picker-jump[title="' + group + '"]');
  if (!touch) await page.locator('#picker [data-id="' + id + '"]').hover();
  const shows = (next) => page.waitForFunction((n) => { const b = document.querySelectorAll('.playing'); return b.length === 1 && b[0].dataset.id === n && document.querySelectorAll('.preview').length === 1; }, next);
  if (reducedMotion === 'reduce') {
    await page.waitForTimeout(1500);
    assert.deepEqual([await playing(), fetched], [[], []], 'no motion for someone who asked for none');
  } else {
    if (touch) {
      // The first two in the group, one after the other.
      const [first, second] = sections.find(([name]) => name === group)[1];
      await shows(first);
      const from = Date.now();
      await shows(second);
      assert.ok(Date.now() - from > previews.get(first) * 1000 - 400, first + ' plays once through');
      // The group the menu opened on may have had time for one of its own.
      assert.deepEqual(fetched.slice(-2), [first, second].map((n) => '/previews/' + n + '.webp'));
      assert.ok(fetched.length <= 3, 'only what has played is fetched: ' + fetched);
    } else {
      await shows(id);
      await page.locator('#picker [data-id="ten-frame"]').hover();
      await shows('ten-frame');
      await page.locator('#closePicker').hover();
      await page.waitForFunction(() => !document.querySelector('.preview'));
    }
  }
  await press('#closePicker');
  assert.equal(await page.locator('.preview').count(), 0);
  await page.close();
  console.log('PASS preview ' + (touch ? 'touch' : 'mouse') + ' ' + reducedMotion);
}
let failures = 0;
for (const size of [[1366, 768, false], [1920, 1080, true], [1024, 768, true], [390, 844, true], [360, 640, true], [844, 390, true], [1366, 768, false, '&upper'], [390, 844, true, '&upper']])
  await run(...size).catch((e) => { failures++; console.log('FAIL menu ' + size.join(' '), e); });
if (!process.env.GARDEN_URL) for (const args of [[1366, 768, false, 'no-preference'], [390, 844, true, 'no-preference'], [1366, 768, false, 'reduce'], [390, 844, true, 'reduce']])
  await preview(...args).catch((e) => { failures++; console.log('FAIL preview ' + args.join(' '), e); });
await browser.close();
process.exitCode = failures ? 1 : 0;
