import assert from 'node:assert/strict';
const { chromium } = await import(process.env.PLAYWRIGHT || 'playwright');
const browser = await chromium.launch({ executablePath: process.env.CHROME || undefined, args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const touch = !!process.env.TOUCH;
let page, cdp;
const errors = [];
async function openGarden() {
  page = await browser.newPage({ viewport: {width: 1200, height: 780}, hasTouch: touch, reducedMotion: 'reduce' });
  cdp = await page.context().newCDPSession(page);
  page.on('pageerror', e => errors.push(e.message));
  page.setDefaultTimeout(12000);
  await page.goto(String(url) + '?test', {waitUntil:'domcontentloaded'});
  await page.waitForFunction(() => window.garden);
}
const url = process.env.GARDEN_URL || new URL('../Tool-Garden.html', import.meta.url);
const getPicker = () => page.locator('#picker');
const option = id => getPicker().locator(`button[data-id="${id}"]`);
const press = loc => touch ? loc.tap() : loc.click();
const tap = ({x,y}) => touch ? page.touchscreen.tap(x,y) : page.mouse.click(x,y);
const state = () => page.evaluate(() => garden.inspect());
const seats = () => page.evaluate(() => garden.docks().slots);
const tool = async id => (await state()).tools.find(t => t.id === id);
const LINE = 'number-line', BENCH = 'measure-bench', TEN = 'ten-frame', BLOCKS = 'place-value-blocks-original';
const waitTool = id => page.waitForFunction(id => garden.inspect().tools.some(t => t.id === id && !t.moving), id);
const world = (x,y) => page.evaluate(([x,y]) => garden.world(x,y,-0.12), [x,y]);
function offset(slot,u,v) {
  const c = Math.cos(slot.psi), s = Math.sin(slot.psi);
  return world(slot.pos[0] + c*u-s*v,slot.pos[1] + s*u+c*v);
}
async function rim(slot) {
  const [w, d] = slot.dims;
  for (const [u,v] of [[-w/2+0.7,0],[w/2-0.7,0],[-w/4,-d/2+0.7],[w/4,-d/2+0.7],[0,-d/2+0.7]]) {
    const p = await offset(slot,u,v);
    if (!p.behind && await page.evaluate(({x,y}) => document.elementFromPoint(x,y)?.tagName === 'CANVAS',p)) return p;
  }
  throw new Error('No exposed dock rim in the test view');
}
async function swipe(p, q) {
  if (touch) {
    await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[p]});
    for (let i=1;i<=6;i++)
      await cdp.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[{x:p.x+(q.x-p.x)*i/6,y:p.y+(q.y-p.y)*i/6}]});
    await cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
  } else {
    await page.mouse.move(p.x,p.y); await page.mouse.down();
    await page.mouse.move(q.x,q.y,{steps:8}); await page.mouse.up();
  }
}
try {
  if (!process.env.FLOOR_ONLY) {
    await openGarden();
    const picker = getPicker();
    await press(page.locator('#dockToggle'));
    const cam = (await state()).camera;
    await tap(await offset((await seats())[0],0,0));
    await press(option(LINE));
    await waitTool(LINE);
    const base = await tool(LINE);
    // The room is for standing: a tool that lands on a dock in view does not move you.
    const inView = async id => { const r = (await tool(id)).rect; return r.l >= 0 && r.r <= 1200 && r.top >= 0 && r.b <= 780; };
    assert.deepEqual((await state()).camera,cam);
    assert.ok(await inView(LINE));
    for (const [id, prior] of [[BENCH, []], [TEN, [BENCH]]]) {
      const slot = (await seats())[0];
      assert.deepEqual(slot.tool.stack, prior);
      await tap(await rim(slot));
      await picker.waitFor({state:'visible',timeout:3000});
      assert.equal(await picker.getAttribute('aria-label'),'Add a tool to this dock');
      assert.ok(await option(LINE).isHidden());
      assert.ok(await option('addition-machine').isHidden());
      assert.ok(await option(BLOCKS).isHidden());
      await press(option(id));
      await waitTool(id);
      assert.equal((await tool(id)).seat,0);
      assert.deepEqual((await seats())[0].tool.stack, [...prior,id]);
      assert.deepEqual((await tool(LINE)).state,base.state);
      assert.deepEqual((await tool(LINE)).scale,base.scale);
      assert.ok(await inView(id), id + ' lands in view');
      assert.equal((await state()).focused,null);
    }
    assert.equal((await seats()).filter(s=>s.tool).length,1);
    const slot = (await seats())[0];
    await tap(await rim(slot));
    await press(page.locator('#dockControls'));
    assert.equal((await state()).active,LINE);
    await press(page.locator('#dockToggle'));
    assert.deepEqual((await seats())[0].tool.stack,[BENCH,TEN]);
    console.log('PASS picker adds two tools to the same occupied dock and frames the group without changing scale or math');
    await page.close();
  }
  if (!process.env.DOCK_ONLY) {
    await openGarden();
    await page.keyboard.press('g');
    await press(option(BLOCKS)); await waitTool(BLOCKS);
    // The blocks open with a one already in hand.
    assert.equal((await tool(BLOCKS)).state.selected,0);
    const before = (await state()).camera;
    const a = {x:200,y:420}, b = {x:320,y:435};
    await swipe(a,b);
    await page.waitForTimeout(150);
    assert.deepEqual((await tool(BLOCKS)).state.blocks,[]);
    assert.notDeepEqual((await state()).camera,before,'floor drag actually moves the camera');
    if (touch) {
      await cdp.send('Input.dispatchTouchEvent', {type:'touchStart', touchPoints:[{x:170,y:410,id:0}]});
      await cdp.send('Input.dispatchTouchEvent', {type:'touchStart', touchPoints:[{x:170,y:410,id:0},{x:260,y:410,id:1}]});
      await cdp.send('Input.dispatchTouchEvent', {type:'touchMove', touchPoints:[{x:140,y:410,id:0},{x:290,y:410,id:1}]});
      await cdp.send('Input.dispatchTouchEvent', {type:'touchEnd', touchPoints:[]});
      assert.deepEqual((await tool(BLOCKS)).state.blocks,[], 'a pinch does not place a block');
    }
    await tap(a);
    await page.waitForFunction(id=>garden.inspect().tools.find(t=>t.id===id).state.blocks.length===1,BLOCKS);
    await swipe(b,{x:380,y:470});
    assert.equal((await tool(BLOCKS)).state.blocks.length,1);
    console.log('PASS armed blocks: floor drag pans without placing, floor tap places exactly one');
  }
  assert.deepEqual(errors,[]);
} finally { await browser.close(); }
