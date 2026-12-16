import assert from 'node:assert/strict';
const { chromium } = await import(process.env.PLAYWRIGHT || 'playwright');
const browser = await chromium.launch({ executablePath: process.env.CHROME || undefined,
  args: ['--no-sandbox','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader'] });
try {
for (const [width,height,hasTouch] of [[1200,780,false],[390,844,true],[844,390,true]]) {
  const page=await browser.newPage({viewport:{width,height},hasTouch, reducedMotion:'reduce', offline:true});
  const errors=[];
  page.on('pageerror', e=>errors.push(e.message));
  page.on('console', e=>{ if(e.type()==='error') errors.push(e.text()); });
  await page.goto(new URL('../Tool-Garden.html?test',import.meta.url).href);
  await page.waitForFunction(()=>window.garden?.inspect().tools.length===0);
  const state = id => page.evaluate(i=>window.garden.inspect().tools.find(t=>t.id===i),id);
  await page.keyboard.press('g');
  assert.equal(await page.locator('#picker button[data-id]').count(),22);
  for (const id of ['prime-altar','prime-altar-v2','number-bond'])
    assert.equal(await page.locator('#picker button[data-id="'+id+'"]').count(),0);
  async function pick(id){
    if (await page.locator('#picker').evaluate(e=>e.hidden)) await page.keyboard.press('g');
    const item=page.locator(`#picker button[data-id="${id}"]`);
    await (hasTouch?item.tap():item.click());
    await page.waitForFunction(i=>window.garden.inspect().tools.some(t=>t.id===i&&!t.moving),id);
  }
  const p='plates-and-bags';
  await pick(p);
  const s0=await state(p);
  assert.deepEqual([s0.state.mode,s0.state.N,s0.state.D],['P',12,3]);
  assert.deepEqual(s0.state.P.own,Array(12).fill(-1));
  assert.ok(s0.scale.every(v=>Math.abs(v-1)<1e-8));
  const unit = await page.evaluate(i=>window.garden.unit(i),p);
  assert.ok(unit.opaque && Math.abs(unit.edges[0]-.9)<1e-5 && Math.abs(unit.pitch-1)<1e-5);
  if (!hasTouch) {
    const {counter0,plate0} = s0.targets;
    await page.mouse.move(counter0.x,counter0.y);
    await page.mouse.down();
    await page.mouse.move(plate0.x,plate0.y,{steps:10});
    await page.mouse.up();
    assert.deepEqual((await state(p)).state.done.P.c,[1,0,0]);
  }
  const handle=page.locator('button#bB');
  await (hasTouch?handle.tap():handle.click());
  assert.equal((await state(p)).state.mode,'B');
  await page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(()=>resolve()))));
  const {x,y}=(await state(p)).targets.bag0;
  await (hasTouch?page.touchscreen.tap(x,y):page.mouse.click(x,y));
  const after=(await state(p)).state;
  assert.deepEqual(after.B.placed,[0]);
  assert.equal(after.done.B.r,9);
  assert.deepEqual(after.done.P.c,[hasTouch?0:1,0,0]);
  await pick('volume-space');
  assert.ok(await state(p));
  assert.ok((await state('volume-space')).scale.every(v=>Math.abs(v-1)<1e-8));
  assert.deepEqual(errors,[]);
  console.log(`PASS packed offline ${width}x${height}: picker, Plates & Bags state/unit, Volume Space coexistence`);
  if(process.env.GARDEN_SCREENSHOT && !hasTouch) await page.screenshot({path:process.env.GARDEN_SCREENSHOT});
  await page.close();
}
} finally { await browser.close(); }
