import { expect, test, type Page } from '@playwright/test';

type Factor = 2 | 3;
type Point = { x: number; y: number };
type Snapshot = {
  phase: string;
  factor: Factor | null;
  progress: number;
  captureProgress: number;
  discovered: number[];
  gesture: 'fold' | 'unspool' | null;
};
type Metrics = {
  tier: string; samples: number; readyMs: number; averageFps: number;
  p99FrameMs: number; renderCpuMs: number; reflectionCpuMs: number;
  drawCalls: number; triangles: number; geometries: number; textures: number;
  textureBudgetMiB: number; heapMiB: number | null; renderer: string;
};
type Harness = {
  ready: boolean;
  state(): Snapshot;
  command(type: 'arm' | 'preview' | 'commit' | 'cancel' | 'unspool', value?: number): boolean;
  seek(factor: Factor, progress: number, phase?: string, captureProgress?: number): void;
  step(seconds: number): void;
  freeze(value: boolean): void;
  targets(): { two: Point; three: Point; handle: Point };
  metrics(): Metrics;
  resetMetrics(): void;
  unitIds(): string[];
};
type RoomWindow = Window & { __ROOM6__: Harness };

async function enter(page: Page) {
  await page.goto('/?test');
  await page.waitForFunction(() => (window as unknown as RoomWindow).__ROOM6__?.ready);
  await page.evaluate(() => (window as unknown as RoomWindow).__ROOM6__.freeze(true));
  await expect(page.locator('#unavailable')).toBeHidden();
}

const snapshot = (page: Page) => page.evaluate(() => (window as unknown as RoomWindow).__ROOM6__.state());
const advance = (page: Page, seconds = 10) => page.evaluate((s) => (window as unknown as RoomWindow).__ROOM6__.step(s), seconds);
const targets = (page: Page) => page.evaluate(() => (window as unknown as RoomWindow).__ROOM6__.targets());

async function mouseFold(page: Page, factor: Factor, touchToleranceOffset = 0) {
  const target = (await targets(page))[factor === 2 ? 'two' : 'three'];
  const start = { x: target.x + touchToleranceOffset, y: target.y };
  await page.mouse.move(start.x, start.y);
  await page.mouse.down();
  expect((await snapshot(page)).phase).toBe('armed');
  await page.mouse.move(start.x + 55, start.y, { steps: 6 });
  expect((await snapshot(page)).phase).toBe('folding');
  await page.mouse.up();
  await advance(page);
  expect(await snapshot(page)).toMatchObject({ phase: 'folded', factor, progress: 1 });
}

async function mouseUnspool(page: Page) {
  const handle = (await targets(page)).handle;
  await page.mouse.move(handle.x, handle.y);
  await page.mouse.down();
  expect((await snapshot(page)).gesture).toBe('unspool');
  await page.mouse.move(handle.x, handle.y - 72, { steps: 6 });
  await page.mouse.up();
  await advance(page);
  expect(await snapshot(page)).toMatchObject({ phase: 'standing', factor: null, progress: 0 });
}

async function golden(page: Page, name: string, factor: Factor, progress: number, phase: string, captureProgress = 0) {
  await page.evaluate(({ factor, progress, phase, captureProgress }) => {
    (window as unknown as RoomWindow).__ROOM6__.seek(factor, progress, phase, captureProgress);
  }, { factor, progress, phase, captureProgress });
  await page.mouse.move(1, 1);
  // seek() renders one exact authored frame. Comparing that frame directly avoids
  // asking a software WebGL compositor for redundant stability screenshots.
  expect(await page.screenshot({ animations: 'disabled' })).toMatchSnapshot(`${name}.png`, {
    maxDiffPixelRatio: 0.004,
    threshold: 0.15,
  });
}

test('desktop canonical Room 6 goldens', async ({ page }) => {
  await enter(page);
  await golden(page, 'desktop-initial', 2, 0, 'standing');
  await golden(page, 'desktop-hinge-engaged', 2, 0.06, 'armed');
  await golden(page, 'desktop-fold2-midpoint', 2, 0.25, 'folding');
  await golden(page, 'desktop-fold2-upper-settle', 2, 0.5, 'folding');
  await golden(page, 'desktop-fold2-settled', 2, 1, 'folded');
  await golden(page, 'desktop-fold3-midpoint', 3, 0.5, 'folding');
  await golden(page, 'desktop-fold3-settled', 3, 1, 'folded');
  await golden(page, 'desktop-unspool-midpoint', 2, 0.75, 'unspooling');
  await golden(page, 'desktop-factor-capture', 2, 1, 'capturing', 0.55);
});

test('mouse discovers both factors, unspools, preserves units, and persists physical evidence', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  await enter(page);
  const ids = await page.evaluate(() => (window as unknown as RoomWindow).__ROOM6__.unitIds());
  expect(ids).toHaveLength(6);
  expect(new Set(ids).size).toBe(6);
  await mouseFold(page, 2, 22);
  await expect(page.locator('#description')).toHaveText('6 folded into 3 groups of 2. Factor 2 discovered.');
  await mouseUnspool(page);
  await mouseFold(page, 3, -22);
  await mouseUnspool(page);
  expect((await snapshot(page)).discovered).toEqual([1, 2, 3, 6]);
  expect(await page.evaluate(() => (window as unknown as RoomWindow).__ROOM6__.unitIds())).toEqual(ids);
  await enter(page);
  expect((await snapshot(page)).discovered).toEqual([1, 2, 3, 6]);
  expect(errors).toEqual([]);
});

test('short and cancelled drags restore their source pose without discovering evidence', async ({ page }) => {
  await enter(page);
  const hinge = (await targets(page)).two;
  await page.mouse.move(hinge.x, hinge.y);
  await page.mouse.down();
  await page.mouse.move(hinge.x + 15, hinge.y, { steps: 3 });
  expect((await snapshot(page)).progress).toBeGreaterThan(0);
  expect((await snapshot(page)).gesture).toBe('fold');
  await page.mouse.up();
  await advance(page, 1);
  expect(await snapshot(page)).toMatchObject({ phase: 'standing', progress: 0, discovered: [1, 6] });
  await page.mouse.move(hinge.x, hinge.y);
  await page.mouse.down();
  await page.mouse.move(hinge.x - 18, hinge.y);
  await page.dispatchEvent('#world', 'pointercancel', { pointerId: 1, pointerType: 'mouse', isPrimary: true });
  await page.mouse.up();
  await advance(page, 1);
  expect(await snapshot(page)).toMatchObject({ phase: 'standing', progress: 0, discovered: [1, 6] });
  await mouseFold(page, 2);
  const handle = (await targets(page)).handle;
  await page.mouse.move(handle.x, handle.y);
  await page.mouse.down();
  await page.mouse.move(handle.x, handle.y - 18);
  expect((await snapshot(page)).progress).toBeLessThan(1);
  await page.mouse.up();
  await advance(page, 1);
  expect(await snapshot(page)).toMatchObject({ phase: 'folded', factor: 2, progress: 1, discovered: [1, 2, 6] });
});

test('keyboard equivalents operate the physical hinges and handle', async ({ page }) => {
  await enter(page);
  await page.locator('#factor-three').focus();
  await page.keyboard.press('Enter');
  expect((await snapshot(page)).phase).toBe('folding');
  await advance(page);
  expect(await snapshot(page)).toMatchObject({ phase: 'folded', factor: 3 });
  await page.locator('#unspool').focus();
  await page.keyboard.press('Space');
  await advance(page);
  expect((await snapshot(page)).phase).toBe('standing');
});

test('twenty complete fold/unspool cycles retain six units and stable GPU allocations', async ({ page }, testInfo) => {
  await enter(page);
  const result = await page.evaluate(() => {
    const api = (window as unknown as RoomWindow).__ROOM6__;
    const ids = api.unitIds();
    const before = api.metrics();
    for (let cycle = 0; cycle < 20; cycle++) {
      api.command('arm', cycle % 2 === 0 ? 2 : 3);
      api.command('commit');
      api.step(10);
      if (api.state().phase !== 'folded') throw new Error(`Cycle ${cycle} did not fold`);
      api.command('unspool');
      api.command('commit');
      api.step(10);
      if (api.state().phase !== 'standing') throw new Error(`Cycle ${cycle} did not unspool`);
    }
    return { before, after: api.metrics(), ids, finalIds: api.unitIds(), state: api.state() };
  });
  expect(result.finalIds).toEqual(result.ids);
  expect(result.after.geometries).toBe(result.before.geometries);
  expect(result.after.textures).toBe(result.before.textures);
  expect(result.state).toMatchObject({ phase: 'standing', progress: 0, discovered: [1, 2, 3, 6] });
  expect(result.after.drawCalls).toBeLessThan(220);
  expect(result.after.triangles).toBeLessThan(250_000);
  await testInfo.attach('twenty-cycle-metrics', { body: JSON.stringify(result, null, 2), contentType: 'application/json' });
});

test.describe('phone portrait', () => {
  test.use({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });

  test('phone canonical goldens', async ({ page }) => {
    await enter(page);
    await golden(page, 'phone-initial', 2, 0, 'standing');
    await golden(page, 'phone-fold2-midpoint', 2, 0.25, 'folding');
    await golden(page, 'phone-fold2-settled', 2, 1, 'folded');
    await golden(page, 'phone-fold3-settled', 3, 1, 'folded');
  });

  test('real touch events fold at both hinges and pull the upper handle to unspool', async ({ page, context }) => {
    await enter(page);
    const session = await context.newCDPSession(page);
    const drag = async (start: Point, end: Point) => {
      await session.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ ...start, id: 0, radiusX: 10, radiusY: 10 }] });
      for (let step = 1; step <= 6; step++) {
        const x = start.x + (end.x - start.x) * step / 6;
        const y = start.y + (end.y - start.y) * step / 6;
        await session.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x, y, id: 0, radiusX: 10, radiusY: 10 }] });
      }
      await session.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
    };
    for (const factor of [2, 3] as const) {
      const hinge = (await targets(page))[factor === 2 ? 'two' : 'three'];
      await drag(hinge, { x: hinge.x + 55, y: hinge.y });
      expect((await snapshot(page)).phase).toBe('folding');
      await advance(page);
      expect(await snapshot(page)).toMatchObject({ phase: 'folded', factor });
      const handle = (await targets(page)).handle;
      await drag(handle, { x: handle.x, y: handle.y - 72 });
      expect((await snapshot(page)).phase).toBe('unspooling');
      await advance(page);
      expect((await snapshot(page)).phase).toBe('standing');
    }
    await session.detach();
  });
});

test.describe('reduced motion', () => {
  test.use({ contextOptions: { reducedMotion: 'reduce' } });
  test('retains intermediate articulated poses and exact reversible mathematics', async ({ page }) => {
    await enter(page);
    await page.evaluate(() => {
      const api = (window as unknown as RoomWindow).__ROOM6__;
      api.command('arm', 2);
      api.command('commit');
      api.step(0.7);
    });
    const middle = await snapshot(page);
    expect(middle.phase).toBe('folding');
    expect(middle.progress).toBeGreaterThan(0);
    expect(middle.progress).toBeLessThan(1);
    await advance(page);
    await mouseUnspool(page);
  });
});
