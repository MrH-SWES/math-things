import assert from 'node:assert/strict';
import { mkdir, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { chromium } from '@playwright/test';

const output=resolve('artifacts/prime-material');
const browser=await chromium.launch({executablePath:'/usr/bin/chromium',headless:true,
  args:['--no-sandbox','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
const errors=[];
try{
  await mkdir(output); // Never overwrite the single review capture.
  const page=await browser.newPage({viewport:{width:1600,height:1200},deviceScaleFactor:1.5});
  page.on('pageerror',error=>errors.push(error.message));
  page.on('console',message=>{if(message.type()==='error')errors.push(message.text());});
  await page.goto(`${process.env.ROOM6_CAPTURE_URL??'http://127.0.0.1:5173'}/?test&prototype=prime-material&tier=high`,{waitUntil:'domcontentloaded'});
  await page.waitForFunction(()=>window.__ROOM6__?.primeSpecimen,{timeout:60_000});
  const checks=await page.evaluate(()=>{
    const api=window.__ROOM6__, specimen=api.primeSpecimen;
    api.freeze();
    specimen.time(19.25);const advanced=specimen.snapshot();
    specimen.energyStrength(0);const withdrawn=specimen.snapshot();
    specimen.energyStrength(1);specimen.time(18);
    return {advanced,withdrawn,restored:specimen.snapshot(),factorState:api.state()};
  });
  assert.equal(checks.advanced.time,19.25);
  assert.equal(checks.withdrawn.lightIntensity,0);
  assert.equal(checks.restored.energyStrength,1);
  assert.equal(checks.factorState.phase,'standing');
  await page.screenshot({path:resolve(output,'desktop-high.png'),timeout:60_000});
  const metrics=await page.evaluate(()=>window.__ROOM6__.metrics());
  await writeFile(resolve(output,'smoke.json'),JSON.stringify({checks,metrics,errors,note:'One 2400×1800 desktop-high capture; SwiftShader, not a hardware benchmark.'},null,2));
  assert.deepEqual(errors,[]);
  console.log(`Prime material smoke passed. One capture: ${resolve(output,'desktop-high.png')}`);
}finally{await browser.close();}
