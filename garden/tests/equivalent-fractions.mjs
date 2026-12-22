import { strict as assert } from 'node:assert';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { newFractionBars, projection, QUICK_DENOMINATORS } from '../fraction-bar-model.js';

const start = newFractionBars();
assert.deepEqual(start.view().rows,[{n:1,d:1,exact:true}]);
assert.deepEqual(QUICK_DENOMINATORS,[2,3,4,5,6,8,9,10,12,16,20,100]);
for (const d of QUICK_DENOMINATORS) assert.equal(start.add(d),true);
assert.equal(start.add(7),true);
assert.equal(start.add(101),false);
assert.equal(start.add(2.5),false);
assert.equal(start.view().rows.length,14);
start.reset();
assert.deepEqual(start.view().rows,[{n:1,d:1,exact:true}]);
const bars = newFractionBars([1,5,6,10,15]);
assert.equal(bars.choose(5,1),true);
let v = bars.view();
assert.deepEqual(v.ratio,{n:2,d:5});
assert.deepEqual(v.rows.filter(x=>[5,6,10,15].includes(x.d)),[
  {n:2,d:5,exact:true},{n:0,d:6,exact:false},{n:4,d:10,exact:true},{n:6,d:15,exact:true},
]);
bars.add(20);
assert.deepEqual(bars.view().rows.at(-1),{d:20,n:8,exact:true});
assert.deepEqual(projection(1,3,99),{n:33,exact:true});
assert.deepEqual(projection(1,3,100),{n:33,exact:false});
bars.setLinked(false);
bars.choose(6,2);
assert.equal(bars.view().rows.find(r=>r.d===6).n,3);
assert.equal(bars.view().rows.find(r=>r.d===15).n,6);
// 3/4 never fills the halves: they stay empty and the line cuts through the second half.
const three = newFractionBars([1,2,4,8]);
three.choose(4,2);
assert.deepEqual(three.view().rows,[{d:1,n:1,exact:true},{d:2,n:0,exact:false},{d:4,n:3,exact:true},{d:8,n:6,exact:true}]);
three.add(3);
assert.deepEqual(three.view().rows.find(r=>r.d===3),{d:3,n:0,exact:false});
three.choose(4,2); // tap the third fourth again: back to 2/4
assert.deepEqual(three.view().rows.find(r=>r.d===2),{d:2,n:1,exact:true});
bars.reset();
assert.deepEqual(bars.view().rows,[{n:1,d:1,exact:true}]);
const step = newFractionBars([1,5,10]);
assert.equal(step.addPiece(),false);
step.choose(5,1);
assert.equal(step.addPiece(),true);
assert.deepEqual(step.view().ratio,{n:3,d:5});
assert.deepEqual(step.view().rows,[{n:1,d:1,exact:true},{n:3,d:5,exact:true},{n:6,d:10,exact:true}]);
step.setLinked(false);
assert.equal(step.addPiece(),true);
assert.equal(step.addPiece(),true);
assert.equal(step.addPiece(),false);
assert.equal(step.view().rows.find(r=>r.d===10).n,6);
console.log('PASS: exact and approximate fractions, adding denominators, independent mode and reset.');
if(process.argv.includes('--model-only')) process.exit(0);

const { chromium }=await import(process.env.PLAYWRIGHT || 'playwright');
const browser=await chromium.launch({executablePath:process.env.CHROME||undefined,args:['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
const touch=!!process.env.TOUCH;
const width=+(process.env.WIDTH||(touch?390:1920));
const height=+(process.env.HEIGHT||(touch?844:1080));
const url=process.env.GARDEN_URL||pathToFileURL(resolve('garden/Tool-Garden.html')).href;
const page=await browser.newPage({viewport:{width,height},hasTouch:touch,reducedMotion:'reduce',offline:url.startsWith('file:')});
page.setDefaultTimeout(12000);
const errors=[];
page.on('pageerror',e=>errors.push(e.message));
const inspect=()=>page.evaluate(()=>window.garden.inspect());
const read=async id=>(await inspect()).tools.find(t=>t.id===id);
const BAR='fraction-lab', ARRAY='array-architect-3d';
const canvasTap=p=>touch?page.touchscreen.tap(p.x,p.y):page.mouse.click(p.x,p.y);
const press=loc=>touch?loc.tap():loc.click();
const button=(id,selector)=>page.locator('[data-tool="'+id+'"] '+selector);
async function summon(id, out=true){
  await page.keyboard.press('g');
  await press(page.locator('#picker button[data-id="'+id+'"]'));
  await page.waitForFunction(([i,out])=>{
    const t=window.garden.inspect().tools.find(t=>t.id===i);
    return out?t&&!t.moving:!t;
  },[id,out]);
}
try{
  await page.goto(url+'?test');
  await page.waitForFunction(()=>!!window.garden);
  const cam=(await inspect()).camera;
  await summon(BAR);
  assert.deepEqual((await read(BAR)).state.rows.map(r=>r.d),[1]);
  const pick = d => button(BAR,'[data-denominator="'+d+'"]');
  const presets = await button(BAR,'[data-denominator]').evaluateAll(buttons=>buttons.map(b=>Number(b.dataset.denominator)));
  assert.deepEqual(presets,QUICK_DENOMINATORS);
  await press(button(BAR,'#more-bars'));
  for (const d of [100,5]) await press(pick(d));
  assert.deepEqual((await read(BAR)).state.rows.map(r=>r.d),[1,5,100]);
  assert.equal(await pick(100).isDisabled(),true);
  await press(button(BAR,'#reset-bars'));
  assert.deepEqual((await read(BAR)).state.rows.map(r=>r.d),[1]);
  for (const d of [5,6,10]) await press(pick(d));
  assert.equal(await pick(5).isDisabled(),true);
  const denominator=button(BAR,'#bar-denominator');
  await denominator.fill('101');
  await press(button(BAR,'#add-bar'));
  assert.deepEqual((await read(BAR)).state.rows.map(r=>r.d),[1,5,6,10]);
  await denominator.fill('15');
  await press(button(BAR,'#add-bar'));
  assert.deepEqual((await read(BAR)).state.rows.map(r=>r.d),[1,5,6,10,15]);
  await page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve))));
  const t=await read(BAR);
  const p=t.targets['5:2'];
  assert.ok(p&&!p.behind&&p.x>0&&p.x<width&&p.y>0&&p.y<height);
  await canvasTap(p);
  await page.waitForFunction(i=>window.garden.inspect().tools.find(t=>t.id===i).state.ratio?.n===2,BAR);
  const marked=(await read(BAR)).state;
  assert.deepEqual(marked.ratio,{n:2,d:5});
  assert.deepEqual(marked.rows.filter(x=>[5,6,10,15].includes(x.d)),[
    {n:2,d:5,exact:true},{n:0,d:6,exact:false},{n:4,d:10,exact:true},{n:6,d:15,exact:true},
  ]);
  await press(button(BAR,'#add-piece'));
  const advanced=(await read(BAR)).state;
  assert.deepEqual(advanced.ratio,{n:3,d:5});
  assert.equal(advanced.rows.find(r=>r.d===1).n,1);
  assert.equal(advanced.rows.find(r=>r.d===10).n,6);
  assert.equal(advanced.rows.length,5);
  await button(BAR,'#bar-denominator').fill('20');
  await press(button(BAR,'#add-bar'));
  assert.deepEqual((await read(BAR)).state.rows.at(-1),{n:12,d:20,exact:true});
  console.log('PASS: real segment tap fills 2/5, 4/10, 6/15 and leaves sixths alone.');
  await summon(ARRAY);
  const original=(await read(ARRAY)).state;
  await press(button(ARRAY,'#maskBtn'));
  for (const axis of ['row','column']){
    const plural=axis==='row'?'rows':'columns';
    await press(button(ARRAY,'button[aria-label="Hide all '+plural+'"]'));
    const cap=axis[0].toUpperCase()+axis.slice(1);
    await press(button(ARRAY,'button[aria-label="'+cap+' 2"]'));
    await press(button(ARRAY,'button[aria-label="'+cap+' 5"]'));
    const s=(await read(ARRAY)).state;
    assert.deepEqual(s[axis==='row'?'visibleRows':'visibleColumns'],[2,5]);
  }
  const intersection=(await read(ARRAY)).state;
  assert.deepEqual(intersection.visibleRows,[2,5]);
  assert.deepEqual(intersection.visibleColumns,[2,5]);
  // Compare along one full axis for the 2/5 lesson.
  await press(button(ARRAY,'button[aria-label="Show all rows"]'));
  await press(button(ARRAY,'#maskBtn'));
  const masked=(await read(ARRAY)).state;
  assert.deepEqual(masked.visibleColumns,[2,5]);
  assert.equal(masked.visibleRows.length,12);
  assert.deepEqual({x:masked.x,y:masked.y,lock:masked.lock,notation:masked.notation},original);
  assert.deepEqual((await read(BAR)).state.rows.at(-1),{n:12,d:20,exact:true});
  assert.deepEqual((await inspect()).camera,cam);
  if(process.env.OUTPUT) await page.screenshot({path:resolve(process.env.OUTPUT,'equivalent-'+(touch?'touch':'desktop')+'.png')});
  await summon(ARRAY,false);
  await summon(ARRAY);
  assert.deepEqual((await read(ARRAY)).state,masked);
  assert.deepEqual((await inspect()).camera,cam);
  assert.deepEqual(errors,[]);
  console.log('PASS: rows and columns isolate independently, and parking preserves the filter and fraction state.');
} finally { await browser.close(); }
