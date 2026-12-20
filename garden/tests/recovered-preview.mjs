import { strict as assert } from 'node:assert';
import { pathToFileURL } from 'node:url';
import { resolve } from 'node:path';
const { chromium } = await import(process.env.PLAYWRIGHT || 'playwright');
const browser = await chromium.launch({
  executablePath: process.env.CHROME || undefined,
  args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'],
});
const URL = process.env.GARDEN_URL || pathToFileURL(resolve('garden/Tool-Garden.html')).href;
const id = 'place-value-blocks-original';
const touch = !!process.env.TOUCH;
const width = +(process.env.WIDTH || (touch ? 390 : 1366));
const height = +(process.env.HEIGHT || (touch ? 844 : 768));
const page = await browser.newPage({viewport:{width,height},hasTouch:touch,reducedMotion:'reduce',offline:URL.startsWith('file:')});
page.setDefaultTimeout(9000);
const errors = [];
page.on('pageerror', e => errors.push(e.message));
const inspect = () => page.evaluate(() => window.garden.inspect());
const tool = async () => (await inspect()).tools.find(t => t.id === id);
const press = loc => touch ? loc.tap() : loc.click();
const tap = ({x,y}) => touch ? page.touchscreen.tap(x,y) : page.mouse.click(x,y);
const control = s => page.locator('[data-tool="' + id + '"] ' + s);
const point = (x,y,z) => page.evaluate(([i,a,b,c]) => window.garden.point(i,a,b,c),[id,x,y,z]);
const distance = c => Math.hypot(c[0]-c[7],c[1]-c[8],c[2]-c[9]);
async function summon() {
  await page.keyboard.press('g');
  await press(page.locator('#picker button[data-id="' + id + '"]'));
  await page.waitForFunction(i => window.garden.inspect().tools.some(t => t.id === i && !t.moving), id);
}
async function place(power,x,y) {
  const n=(await tool()).state.blocks.length;
  await press(control('[data-p="' + power + '"]'));
  const floor = await page.evaluate(([x,y]) => {
    const rects = window.garden.inspect().tools.filter(t => t.state?.blocks?.length).map(t => t.rect);
    const options = [{x,y}];
    for (const v of [0.83,0.72,0.9,0.64,0.51])
      for (const u of [0.2,0.76,0.12,0.86,0.4]) options.push({x:innerWidth*u,y:innerHeight*v});
    return options.find(({x,y}) => document.elementFromPoint(x,y)?.tagName==='CANVAS' &&
      !rects.some(r => x>r.l-4 && x<r.r+4 && y>r.top-4 && y<r.b+4));
  },[x,y]);
  assert.ok(floor,'placeable exposed floor at the current zoom');
  await tap(floor);
  await page.waitForFunction(([i,n]) => window.garden.inspect().tools.find(t=>t.id===i).state.blocks.length===n+1,[id,n]);
  const t=await tool();
  assert.equal(t.state.blocks.at(-1).p,power);
  return t.state.blocks.at(-1);
}
try {
  await page.goto(URL + '?test');
  await page.waitForFunction(() => !!window.garden);
  const measured = await page.evaluate(async () => {
    const THREE=await import('three');
    const frames=await import('garden/tools/ten-frame.js');
    const fractions=await import('garden/tools/fraction-pieces.js');
    function make(module) {
      const group = new THREE.Group();
      const ui = document.createElement('div');
      module.mount({group,canvas:document.querySelector('canvas'),camera:new THREE.PerspectiveCamera(),on(){},
        requestRender(){},controls(html){ui.innerHTML=html;return {getElementById:id=>ui.querySelector('#'+id)};}});
      return group;
    }
    const volume = geo => {
      const a=geo.attributes.position;
      let v=0;
      for(let i=0;i<a.count;i+=3) {
        const [p,q,r]=[0,1,2].map(j=>new THREE.Vector3().fromBufferAttribute(a,i+j));
        v+=p.dot(q.cross(r))/6;
      }
      return Math.abs(v);
    };
    const frame = make(frames), fraction = make(fractions);
    const wells = group => {const a=[];
      group.traverse(o=>{
        const p=o.geometry?.parameters;
        if (p?.shapes?.holes?.[0]?.curves?.[0]?.xRadius) a.push({r:p.shapes.holes[0].curves[0].xRadius,d:p.options.depth});
      });
      return a;
    };
    const solids=[];
    fraction.traverse(o=>{ if(o.userData.mini) solids.push({...o.userData.mini, volume:volume(o.geometry)}); });
    return {frame:wells(frame),fraction:wells(fraction),solids};
  });
  assert.ok(measured.frame.length >= 2 && measured.fraction.length >= 1);
  for (const well of measured.frame) assert.deepEqual(well, measured.fraction[0]);
  assert.ok(measured.solids.length>=10);
  assert.ok(measured.solids.every(s=>s.kind==='wedge'),'Fraction Pieces is circles only');
  for (const {kind,d,volume} of measured.solids) assert.ok(Math.abs(volume*d-1)<1e-6, kind+' '+d+' solid volume '+volume);
  console.log('PASS: actual fraction wedge volumes, circles only, and identical circle/Ten Frame wells');

  const home=(await inspect()).camera;
  await summon();
  assert.equal(await control('.tier').count(),16);
  const cube=await place(0,width*0.35,height*0.55);
  assert.ok(distance((await inspect()).camera)<distance(home)/3,'one-scale focus');
  await press(control('#doneBtn'));
  const pixel=await point(cube.x,cube.y,0.5);
  if (touch) {await tap(pixel); await tap(pixel);}
  else await page.mouse.dblclick(pixel.x,pixel.y);
  await page.waitForFunction(i=>window.garden.inspect().tools.find(t=>t.id===i).state.blocks.length===0,id);
  await press(control('#resetBtn'));
  assert.ok(Math.abs(distance((await inspect()).camera)-distance(home))<1e-6,'reset to unit view');
  console.log('PASS: floor placement, magnitude focus, double tap removal, and reset');
  const stick=await place(1,width*0.35,height*0.55);
  await press(control('#doneBtn'));
  await press(control('#standBtn'));
  assert.equal((await tool()).state.blocks.find(b=>b.id===stick.id).up,1);
  await press(control('#standBtn'));
  assert.notEqual((await tool()).state.blocks.find(b=>b.id===stick.id).up,1);
  await press(control('#resetBtn'));
  await place(12,width*0.74,height*0.62);
  assert.ok(distance((await inspect()).camera)>10000,'trillion gets magnitude framing');
  assert.equal((await tool()).state.blocks.length,2);
  assert.deepEqual(errors,[]);
  console.log('PASS: stick stands and lays down; trillion and ten stay in the same room');
} finally { await browser.close(); }
