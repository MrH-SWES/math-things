import assert from 'node:assert/strict';
import { mkdir, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { chromium } from '@playwright/test';

// Deliberately one viewport, one screenshot, one implementation review.
const output = resolve('artifacts/build-3x2');
const browser = await chromium.launch({
  executablePath: '/usr/bin/chromium', headless: true,
  args: ['--no-sandbox', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'],
});
const errors = [];
try {
  await mkdir(output); // Refuse to overwrite an earlier proof.
  const page = await browser.newPage({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 1, isMobile: true, hasTouch: true });
  page.on('pageerror', error => errors.push(error.message));
  page.on('console', message => { if (message.type() === 'error') errors.push(message.text()); });
  await page.goto(`${process.env.ROOM6_CAPTURE_URL ?? 'http://127.0.0.1:5173'}/?test&prototype=build-3x2&tier=high`, { waitUntil: 'domcontentloaded' });
  await page.waitForFunction(() => window.__ROOM6__?.buildProof, { timeout: 60_000 });
  await page.evaluate(() => window.__ROOM6__.freeze());
  const start = await page.evaluate(() => window.__ROOM6__.buildProof.snapshot());
  assert.equal(start.phase, 'three');
  await page.touchscreen.tap(190, 420);
  const end = await page.evaluate(() => { window.__ROOM6__.step(2.6); return window.__ROOM6__.buildProof.snapshot(); });
  assert.equal(end.phase, 'six');
  assert.equal(end.copy.y, 3);
  assert.equal(end.solidity, 1);
  assert.equal(end.originalId, start.originalId);
  await page.touchscreen.tap(190, 420);
  const undo = await page.evaluate(() => { window.__ROOM6__.step(2.6); return window.__ROOM6__.buildProof.snapshot(); });
  assert.equal(undo.phase, 'three');
  assert.equal(undo.visible, false);
  assert.equal(undo.copyId, start.copyId);
  await page.evaluate(() => { window.__ROOM6__.buildProof.placeTwo(); window.__ROOM6__.buildProof.seek(.57); });
  await page.screenshot({ path: resolve(output, 'phone-high.png'), timeout: 60_000 });
  const capture = await page.evaluate(() => ({ sample: window.__ROOM6__.buildProof.snapshot(), metrics: window.__ROOM6__.metrics() }));
  await writeFile(resolve(output, 'smoke.json'), JSON.stringify({ start, end, undo, capture, errors, note: 'Single SwiftShader phone-high smoke capture; not a hardware performance benchmark.' }, null, 2));
  assert.deepEqual(errors, []);
  console.log(`Touch place/remove smoke passed. One capture: ${resolve(output, 'phone-high.png')}`);
} finally {
  await browser.close();
}
