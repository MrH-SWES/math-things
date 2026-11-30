import { chromium } from '@playwright/test';
import { mkdir, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';

const label = process.argv[2] ?? 'current';
if (!/^[a-z0-9-]+$/i.test(label)) throw new Error('Capture label must contain letters, digits, or hyphens.');
const flags = new Set(process.argv.slice(3));
for (const flag of flags) {
  if (!['--environment-only', '--raw-raf', '--atmosphere-drift'].includes(flag)) throw new Error(`Unknown capture flag: ${flag}`);
}
const baseURL = process.env.ROOM6_CAPTURE_URL ?? 'http://127.0.0.1:5173';
const output = resolve('artifacts/environment', label);
await mkdir(resolve('artifacts/environment'), { recursive: true });
// A new label is required: earlier review artifacts must not be overwritten.
await mkdir(output);

const browser = await chromium.launch({
  executablePath: '/usr/bin/chromium',
  headless: true,
  args: ['--no-sandbox', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'],
});
const reports = [];
let fatalError = null;
const devices = [
  { name: 'desktop', width: 1440, height: 900, touch: false },
  { name: 'tablet', width: 1180, height: 820, touch: true },
  { name: 'phone', width: 390, height: 844, touch: true },
];

try {
  for (const device of devices) {
    for (const tier of ['high', 'low']) {
      const name = `${device.name}-${tier}`;
      const context = await browser.newContext({
        viewport: { width: device.width, height: device.height },
        deviceScaleFactor: 1,
        isMobile: device.touch,
        hasTouch: device.touch,
        colorScheme: 'dark',
      });
      const page = await context.newPage();
      const errors = [];
      const warnings = [];
      page.on('pageerror', error => errors.push({ source: 'pageerror', message: error.message }));
      page.on('console', message => {
        const text = message.text();
        if (message.type() === 'error') errors.push({ source: 'console', message: text });
        else if (/shader\s+error|VALIDATE_STATUS\s+false|(?:WebGL|GL_)(?:.*(?:INVALID_OPERATION|INVALID_ENUM|INVALID_VALUE|OUT_OF_MEMORY))|program\s+not\s+valid/i.test(text)) {
          errors.push({ source: 'shader-or-webgl', message: text });
        } else if (message.type() === 'warning') warnings.push(text);
      });
      const started = performance.now();
      await page.goto(`${baseURL}/?test&tier=${tier}`, { waitUntil: 'domcontentloaded' });
      await page.waitForFunction(() => window.__ROOM6__?.ready, { timeout: 60_000 });
      await page.evaluate(() => {
        window.__ROOM6__.freeze(true);
        if (typeof window.__ROOM6__.atmosphereTime === 'function') window.__ROOM6__.atmosphereTime(18);
        window.__ROOM6__.seek(2, 0, 'standing');
      });
      await page.screenshot({ path: resolve(output, `${name}.png`), animations: 'disabled', timeout: 60_000 });
      const metrics = await page.evaluate(() => ({
        ...window.__ROOM6__.metrics(),
        state: window.__ROOM6__.state(),
        canvas: { width: document.querySelector('canvas').width, height: document.querySelector('canvas').height },
      }));
      let rawRaf = null;
      if (flags.has('--raw-raf') && device.name === 'phone') {
        rawRaf = await page.evaluate(() => new Promise(resolve => {
          const samples = [];
          let previous = null;
          function sample(now) {
            if (previous !== null) samples.push(now - previous);
            previous = now;
            if (samples.length < 20) requestAnimationFrame(sample);
            else {
              const sorted = [...samples].sort((a, b) => a - b);
              const elapsed = samples.reduce((sum, value) => sum + value, 0);
              resolve({
                samplesMs: samples,
                sampleCount: samples.length,
                elapsedMs: elapsed,
                averageFps: 1000 * samples.length / elapsed,
                p99FrameMs: sorted[Math.floor(sorted.length * 0.99)],
                worstFrameMs: sorted.at(-1),
                framesAtLeast250Ms: samples.filter(value => value >= 250).length,
                excludedSamples: 0,
              });
            }
          }
          requestAnimationFrame(sample);
        }));
      }
      let environmentDiagnostic = null;
      if ((flags.has('--environment-only') || flags.has('--atmosphere-drift')) && device.name === 'desktop' && tier === 'high') {
        await page.evaluate(() => {
          if (typeof window.__ROOM6__.environmentOnly !== 'function') throw new Error('The test-only environmentOnly(bool) diagnostic is unavailable.');
          window.__ROOM6__.environmentOnly(true);
          window.__ROOM6__.seek(2, 0, 'standing');
        });
        const filename = `${name}-environment-only.png`;
        await page.screenshot({ path: resolve(output, filename), animations: 'disabled', timeout: 60_000 });
        environmentDiagnostic = { filename, metrics: await page.evaluate(() => window.__ROOM6__.metrics()) };
        if (flags.has('--atmosphere-drift')) {
          await page.evaluate(() => {
            if (typeof window.__ROOM6__.atmosphereTime !== 'function') throw new Error('The test-only atmosphereTime(seconds) diagnostic is unavailable.');
            window.__ROOM6__.atmosphereTime(120);
            window.__ROOM6__.seek(2, 0, 'standing');
          });
          const driftFilename = `${name}-environment-only-t120.png`;
          await page.screenshot({ path: resolve(output, driftFilename), animations: 'disabled', timeout: 60_000 });
          environmentDiagnostic.drift = { filename: driftFilename, fromSeconds: 18, toSeconds: 120 };
          await page.evaluate(() => window.__ROOM6__.atmosphereTime(18));
        }
        await page.evaluate(() => window.__ROOM6__.environmentOnly(false));
      }
      reports.push({
        name, viewport: { width: device.width, height: device.height },
        elapsedMs: Math.round(performance.now() - started), errors, warnings,
        metrics, rawRaf, environmentDiagnostic,
      });
      console.log(`${name}: ${metrics.drawCalls} draws, ${metrics.triangles} triangles; captured`);
      await context.close();
    }
  }
} catch (error) {
  fatalError = error instanceof Error ? error.message : String(error);
} finally {
  await browser.close();
}
await writeFile(resolve(output, 'metrics.json'), JSON.stringify({
  label,
  capturedAt: new Date().toISOString(),
  scope: 'Environment presentation only; standing Room 6. No interaction or timing changes.',
  measurementNote: 'Chromium SwiftShader is a software rasterizer. Frame timings here are diagnostic and do not establish hardware device-tier performance. Optional rawRaf samples retain every interval, including all intervals >=250ms; they bypass application metric filtering.',
  validation: { passed: !fatalError && reports.every(report => report.errors.length === 0), fatalError },
  reports,
}, null, 2) + '\n');
console.log(`Environment captures written to ${output}`);
const errors = reports.flatMap(report => report.errors.map(error => `${report.name}: ${error.source}: ${error.message}`));
if (fatalError || errors.length) {
  console.error([fatalError, ...errors].filter(Boolean).join('\n'));
  process.exitCode = 1;
}
