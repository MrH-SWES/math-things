// Actual entry views in the packed garden. MOTION=1 verifies the camera flight.
import assert from 'node:assert/strict';
const { chromium } = await import(process.env.PLAYWRIGHT || 'playwright');
const browser = await chromium.launch({executablePath: process.env.CHROME || undefined, args:['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
const W = +process.env.WIDTH || 1280, H = +process.env.HEIGHT || 800;
const page = await browser.newPage({viewport:{width:W,height:H}, reducedMotion:process.env.MOTION ? 'no-preference' : 'reduce', hasTouch:!!process.env.TOUCH});
const errors = [];
page.on('pageerror', e => errors.push(e.message));
page.setDefaultTimeout(15000);
const url = process.env.GARDEN_URL || new URL('../Tool-Garden.html',import.meta.url);
const read = () => page.evaluate(() => garden.inspect());
async function toggle(id,out = true) {
  await page.keyboard.press('g');
  const choice = page.locator(`#picker button[data-${out ? 'id' : 'away'}="${id}"]`);
  await (process.env.TOUCH ? choice.tap() : choice.click());
  await page.waitForFunction(([id,out]) => {
    const s = garden.inspect(), t = s.tools.find(t=>t.id===id);
    return !s.framing && (out ? t?.out && !t.moving : !t);
  },[id,out]);
}
const near = (a,b) => a.every((v,i)=>Math.abs(v-b[i])<1e-7);
try {
  await page.goto(String(url) + '?test', {waitUntil:'domcontentloaded'});
  await page.waitForFunction(() => window.garden);
  const start = await read();
  await toggle('volume-space');
  const prism = await read();
  assert.ok(!near(prism.camera,start.camera));
  assert.deepEqual(prism.tools[0].scale,[1,1,1]);
  await toggle('number-line');
  const work = await read();
  assert.ok(!near(work.camera,prism.camera));
  const line = work.tools.find(t=>t.id==='number-line');
  assert.deepEqual(line.scale,[1,1,1]);
  assert.ok(line.rect.l >= 0 && line.rect.r <= W && line.rect.top >= 0 && line.rect.b <= H, 'line fits on screen');
  assert.ok(line.rect.w > W*0.44, 'line is readable at its own working scale');
  assert.equal(work.focused,null);
  const oldPrism = prism.tools[0];
  const retainedPrism = work.tools.find(t=>t.id==='volume-space');
  assert.deepEqual(retainedPrism.position,oldPrism.position);
  assert.deepEqual(retainedPrism.state,oldPrism.state);
  await toggle('number-line',false);
  assert.ok(near((await read()).camera,work.camera), 'parking does not reframe');
  await toggle('zooming-number-line');
  const wall = await read(), bead = wall.tools.find(t=>t.id==='zooming-number-line').targets.bead;
  assert.ok(bead.x > 0 && bead.x < W && bead.y > 0 && bead.y < H, 'the wall opens at a usable bead view');
  assert.ok(Math.hypot(wall.camera[0]-wall.camera[7],wall.camera[1]-wall.camera[8],wall.camera[2]-wall.camera[9])<100, 'not the million-unit overview');
  assert.deepEqual(errors,[]);
  console.log('PASS summon frames prism, number line and wall bead; geometry, neighbouring math and parked camera preserved');
} finally { await browser.close(); }
