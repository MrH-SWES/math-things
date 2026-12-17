// Runs inside the smoke page (see smoke.mjs). Writes JSON to <pre id="out">.
const checks = [], errors = [];
const out = (extra = {}) => { document.getElementById('out').textContent = JSON.stringify({ viewport: `${innerWidth}x${innerHeight}`, checks, errors, ...extra }); };
const check = (name, ok, detail = '') => checks.push({ name, ok: !!ok, detail: String(detail) });
addEventListener('error', (e) => errors.push('error: ' + e.message));
addEventListener('unhandledrejection', (e) => errors.push('rejection: ' + (e.reason && e.reason.stack || e.reason)));
const ce = console.error; console.error = (...a) => { errors.push('console.error: ' + a.map((x) => (x && x.stack) || x).join(' ')); ce(...a); };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
async function until(fn, label, ms = 60000) {
  const t0 = performance.now();
  while (!fn()) { if (performance.now() - t0 > ms) throw new Error('timeout waiting for ' + label); await sleep(40); }
}

(async () => {
  try {
    await until(() => window.__PA_READY, 'boot');
    const P = window.__PA, V3 = P.THREE.Vector3, L = await import('../logic.js');
    const W = innerWidth, H = innerHeight;
    const idle = (label) => until(() => P.ctx && !P.ctx.busy, label);
    const px = (x, y, z) => P.worldToPx(new V3(x, y, z));

    // framing as actually applied by the app (camera position/fov come from the real glue, projection from the stub)
    function framing(name, n) {
      const u = L.unitFor(n), Ht = n * u;
      const base = px(0, L.ANCHOR.y, L.ANCHOR.z), top = px(0, L.ANCHOR.y + Ht, L.ANCHOR.z);
      const hudTopY = H - P.hudInfo.hudTop;
      check(`${name}: tower base on screen & above HUD`, base.y > 0 && base.y < hudTopY, `base y=${base.y.toFixed(0)} hudTop=${hudTopY.toFixed(0)}`);
      check(`${name}: tower top visible (${Ht.toFixed(2)} tall)`, top.y > 0 && top.y < base.y, `top y=${top.y.toFixed(0)}`);
      return { base, top, u };
    }
    function anchored(name, obj, n, u, centered) {
      const g = obj.group || obj;
      const worldBase = g.getWorldPosition(new V3()).y - (centered ? (n * u) / 2 : 0);
      check(`${name}: base stays anchored on the stage`, Math.abs(worldBase - L.ANCHOR.y) < 1e-6 && Math.abs(g.position.x) < 1e-9, `base y=${worldBase}`);
    }
    // synthetic pointer gestures (fake DOM in smoke-node, real PointerEvents in a browser)
    const cvs = P.canvas;
    const fire = (type, x, y) => {
      const e = { pointerId: 7, clientX: x, clientY: y, preventDefault() {} };
      if (cvs._l) (cvs._l[type] || []).forEach((f) => f(e));
      else cvs.dispatchEvent(new PointerEvent(type, { pointerId: 7, clientX: x, clientY: y, bubbles: true }));
    };
    async function gesture(path) {
      fire('pointerdown', path[0][0], path[0][1]);
      for (let i = 1; i < path.length; i++) { fire('pointermove', path[i][0], path[i][1]); await sleep(16); }
      const end = path[path.length - 1];
      fire('pointerup', end[0], end[1]);
    }
    const hingePx = (d) => { const pin = P.ctx.ob.getInteractiveObjects().find((q) => q.userData.divisor === d); return pin && P.worldToPx(pin.getWorldPosition(new V3())); };
    async function foldAndLift(name, d, { nudge = false } = {}) {
      const ob = P.ctx.ob;
      const p = hingePx(d);
      if (!p) { check(`${name}: hinge pin ${d} exists`, false, 'missing'); return; }
      await gesture([[p.x - 22, p.y + 4], [p.x, p.y + 4], [p.x + 26, p.y + 4]]);
      check(`${name}: chop swipe across hinge ${d} starts fold`, ob.getState() === 'folding' && P.ctx.foldD === d, ob.getState());
      const camAtStart = P.camTargetX;
      check(`${name}: camera target decided at fold start = foldCamX(${P.ctx.n / d})`, Math.abs(camAtStart - P.foldCamX(P.ctx.n / d, P.ctx.u)) < 1e-9, camAtStart);
      await until(() => ob.getState() === 'folded', `fold ${d}`);
      check(`${name}: camera does not move after the slam`, P.camTargetX === camAtStart, `${camAtStart} → ${P.camTargetX}`);
      check(`${name}: fold ${d} → factor discovered`, P.ctx.disc.has(d));
      check(`${name}: folding surfaces ${d} on the bench`, P.ctx.slots.some((s) => s.v === d && s.kind !== 'empty') || (isPrimeN(d) && P.ctx.pending.has(d)), JSON.stringify(P.ctx.slots.map((s) => s.kind)));
      if (nudge) await nudgeCheck(name, ob);
      anchored(`${name} folded by ${d}`, ob, P.ctx.n, P.ctx.u, false);
      const h = ob.getInteractiveObjects()[0];
      const hp = P.worldToPx(h.getWorldPosition(new V3()));
      check(`${name}: green handle offered after fold`, !!h);
      check(`${name}: tap handle → LIFO unspool`, P.factorTap(hp.x, hp.y) === true);
      await until(() => ob.getState() === 'intact' && !P.ctx.busy, `lift ${d}`);
      anchored(`${name} lifted`, ob, P.ctx.n, P.ctx.u, false);
    }

    const isPrimeN = L.isPrime;
    async function nudgeCheck(name, ob) {
      // idle ~3.5s, then a hop of ~0.20 rad that settles; repeats every ~4s; never leaves 'folded'
      let max = 0, hops = 0, prev = 0, firstHopAt = null, stayed = true, t = 0;
      const t0 = performance.now();      // (virtual) clock: sleep(20) can last longer than 20ms
      while (t < 9000) {
        await sleep(20); t = performance.now() - t0;
        const lift = ob.getNudgeLift();
        if (lift > max) max = lift;
        if (lift > 0.02 && prev <= 0.02) { hops++; if (firstHopAt === null) firstHopAt = t; }
        prev = lift;
        if (ob.getState() !== 'folded') stayed = false;
      }
      check(`${name}: idle nudge first hops after ~3.5s`, firstHopAt !== null && firstHopAt >= 3300 && firstHopAt <= 3900, firstHopAt);
      check(`${name}: nudge lifts ≈0.20 rad`, max > 0.15 && max <= 0.2001, max.toFixed(3));
      check(`${name}: nudge repeats every ~4s`, hops >= 2, hops);
      check(`${name}: nudge never leaves 'folded'`, stayed);
      check(`${name}: nudge settles back to rest`, ob.getNudgeLift() < 0.21);
    }

    check('dpr cap ≤ 2', P.dpr <= 2, P.dpr);
    check('renderer is drawing frames (scene + HUD pass)', P.renderer.calls === undefined || P.renderer.calls > 0, P.renderer.calls);

    // ── Room 12 (fresh profile starts here) ──
    await until(() => P.ctx && P.ctx.n === 12, 'cold open Room 12');
    check('Cold open: Room 12 with an empty PrimeDex (only the mirror 1)', P.S.primeDex.size === 0 && !P.shelf.dispensePrime(2) && !P.shelf.dispensePrime(3) && !!P.shelf.dispensePrime(1));
    check('Cold open: bench is empty before anything is stacked', !P.ctx.oneShown && P.ctx.slots.every((s) => s.kind === 'empty'), JSON.stringify(P.ctx.slots));
    check('Cold open: Mirror reflection cavern is in the scene (layered, so the main camera never draws it)', P.scene.children.some((c) => c.name === 'MirrorReflectionRig'));
    await until(() => P.ctx.oneShown, '1 stacked');
    check('Count-in: 1 appears on the bench once stacked; n is still hidden', P.ctx.slots[0].kind === 'one' && P.ctx.slots.slice(1).every((s) => s.kind === 'empty') && !P.ctx.ob, JSON.stringify(P.ctx.slots.map((s) => s.kind)));
    await until(() => P.ctx.ob, 'room 12 obelisk');
    check('Fusion: n (12) appears on the bench', P.ctx.slots[P.ctx.slots.length - 1].kind === 'comp' && P.ctx.slots[P.ctx.slots.length - 1].v === 12, JSON.stringify(P.ctx.slots.map((s) => s.kind)));
    check('Fusion: exit numeral stays dark until every factor is surfaced', P.ctx.solved === false);
    await idle('room 12 idle');
    framing('Room 12', 12); anchored('Room 12', P.ctx.ob, 12, P.ctx.u, false);
    check('Room 12: altar has all 6 factor slots', P.ctx.altarCount === 6, P.ctx.altarCount);
    {   // a plain tap or a wrong-way swipe on a hinge must NOT fold; only the left→right chop does
      const p = hingePx(4);
      await gesture([[p.x, p.y]]);
      check('Hinge tap does not fold (factorTap is programmatic only)', P.ctx.ob.getState() === 'intact');
      await gesture([[p.x + 26, p.y], [p.x, p.y], [p.x - 22, p.y]]);
      check('Right→left swipe does not fold', P.ctx.ob.getState() === 'intact');
      const low = hingePx(6);       // lowest hinge; 110px below it is clear of every hinge band
      await gesture([[low.x - 22, low.y + 110], [low.x, low.y + 110], [low.x + 26, low.y + 110]]);
      check('Swipe well away from every hinge does not fold', P.ctx.ob.getState() === 'intact');
      await gesture([[p.x - 8, p.y], [p.x, p.y + 18], [p.x + 6, p.y + 36]]);
      check('Steep swipe (dx < 28) does not fold', P.ctx.ob.getState() === 'intact');
    }
    for (const d of [2, 3, 4, 6]) {
      await foldAndLift('Room 12', d, { nudge: d === 2 });
      if (d !== 6) check(`Room 12: exit not green until all factors surfaced (after ${d})`, P.ctx.solved === false);
    }
    check('Room 12: solved after all factors found', P.S.fDone.has(12) && P.ctx.solved);
    await until(() => P.S.primeDex.has(2) && P.S.primeDex.has(3), 'primes 2,3 registered in dex');
    check('Room 12: prime factors 2 and 3 dropped into the PrimeDex', true);

    // ── Room 13 (prime) ──
    await P.go('factor', 13);
    await until(() => P.ctx && P.ctx.n === 13 && !P.ctx.busy, 'room 13');
    framing('Room 13', 13);
    check('Room 13: prime block (no fold pins)', !!P.ctx.block && !P.ctx.ob);
    await until(() => P.ctx.solved, 'room 13 solved');
    check('Room 13: prime auto-registers + room solved (exit glow)', P.S.primeDex.has(13) && P.S.fDone.has(13));

    // ── Room 120 ──
    await P.go('factor', 120);
    await until(() => P.ctx && P.ctx.n === 120 && P.ctx.ob && !P.ctx.busy, 'room 120', 120000);
    const f120 = framing('Room 120', 120); anchored('Room 120', P.ctx.ob, 120, f120.u, false);
    check('Room 120: 16 altar slots', P.ctx.altarCount === 16, P.ctx.altarCount);
    check('Room 120: altar row fits screen width', P.hudInfo.tp * 16 <= W * 0.94 + 1e-6, `tp=${P.hudInfo.tp}`);
    await foldAndLift('Room 120', 60);

    // ── grid progression: Factor opens 12 rooms at a time; Build opens a room once its primes are discovered ──
    await P.go('grid');
    await sleep(100);
    const locked = (el) => el.classList.contains('locked');
    let cells = document.querySelectorAll('#num-grid .nc');
    check('Grid (Factor): 144 cells; only rooms 1-12 open at the start (12-column CSS is asserted in syntax-check)',
      cells.length === 144 && cells.every((c, i) => locked(c) === (i + 1 > 12)), `locked=${cells.filter(locked).length}`);
    cells[19].click();
    await sleep(500);
    check('Grid (Factor): clicking a locked room does nothing', !P.ctx);
    const added = [];
    for (let i = 1; i <= 12; i++) if (!P.S.fDone.has(i)) { P.S.fDone.add(i); added.push(i); }
    P.renderGrid(); cells = document.querySelectorAll('#num-grid .nc');
    check('Grid (Factor): finishing all of 1-12 opens 13-24 (25+ stay locked)', cells.every((c, i) => locked(c) === (i + 1 > 24)), `locked=${cells.filter(locked).length}`);
    added.forEach((i) => P.S.fDone.delete(i)); P.renderGrid();
    document.getElementById('gmt-build').click();
    cells = document.querySelectorAll('#num-grid .nc');
    check('Grid (Build): room n open iff n = 1 or all prime factors are in the PrimeDex',
      cells.length === 144 && cells.every((c, i) => locked(c) === !L.isBuildUnlocked(i + 1, P.S.primeDex)), `dex=${[...P.S.primeDex]}`);
    check('Grid (Build): 16 (2⁴) open, 17 (undiscovered prime) locked', !locked(cells[15]) && locked(cells[16]) && !locked(cells[0]));

    // ── Build 16 ──
    const shatterCalls = { ceiling: 0, prime: 0 };
    await P.go('build', 16);
    await until(() => P.ctx && P.ctx.mode === 'build' && P.ctx.n === 16 && !P.ctx.busy, 'build 16');
    const sh = P.shatter, c0 = sh.triggerCeilingShatter, p0 = sh.triggerPrimeShatter;
    sh.triggerCeilingShatter = (...a) => { shatterCalls.ceiling++; return c0(...a); };
    sh.triggerPrimeShatter = (...a) => { shatterCalls.prime++; return p0(...a); };
    const b16 = framing('Build 16', 16);
    const laser = px(0, L.ANCHOR.y + 16 * b16.u, L.ANCHOR.z + b16.u * 0.9);
    check('Build 16: red target line on screen above the base', laser.y > 0 && laser.y < b16.base.y, `y=${laser.y.toFixed(0)}`);
    check('Build 16: PrimeDex holds only discovered primes (2, 3, 13 yes; 5, 139 no) plus the 1',
      !!P.shelf.dispensePrime(2) && !!P.shelf.dispensePrime(3) && !!P.shelf.dispensePrime(13) && !!P.shelf.dispensePrime(1) && !P.shelf.dispensePrime(5) && !P.shelf.dispensePrime(139));
    for (let i = 0; i < 3; i++) { await P.placeBuildPrime(2); await idle('build step'); }
    check('Build 16: 2×2×2 = 8 stacked via whole-copy hinge-ups', P.ctx.product === 8 && P.ctx.stack.length === 3);
    anchored('Build 16 @8', P.ctx.block, 8, P.ctx.u, true);
    const blk8 = P.ctx.block;
    const before = P.ctx.block.group.parent.children.length;
    await P.placeBuildPrime(3); await idle('overshoot');
    check('Build 16: ×3 overshoot hits the laser → ceiling shatter fired', shatterCalls.ceiling >= 1, JSON.stringify(shatterCalls));
    check('Build 16: overshoot restores the prior valid obelisk (same block, visible, no ghosts, stack reverted)',
      P.ctx.block === blk8 && blk8.group.visible && P.ctx.product === 8 && P.ctx.stack.length === 3 && P.ctx.ghosts.length === 0 && blk8.group.parent.children.length === before,
      `product=${P.ctx.product} stack=${P.ctx.stack.length} children ${blk8.group.parent.children.length} vs ${before}`);
    await P.undoBuild(); await idle('undo');
    check('Build 16: undo hinges the last copy back down', P.ctx.product === 4 && P.ctx.stack.length === 2, P.ctx.product);
    await P.placeBuildPrime(2); await idle('re-place'); await P.placeBuildPrime(2); await idle('finish');
    check('Build 16: solved at exactly 16', P.S.bDone.has(16) && P.ctx.solved && P.ctx.product === 16);
    anchored('Build 16 @16', P.ctx.block, 16, P.ctx.u, true);
    await P.undoBuild(); await idle('undo to empty path');
    const pc = shatterCalls.prime;
    await P.undoBuild(); await P.undoBuild(); await idle('undo'); await P.undoBuild(); await idle('undo');
    await P.placeBuildPrime(17); await idle('first-prime overshoot');
    check('Build 16: first prime 17 > 16 stacks to the laser and shatters (glass + ceiling bursts)', shatterCalls.prime > pc && P.ctx.product === 0 && !P.ctx.block, JSON.stringify(shatterCalls));

    // ── Build 32 ──
    await P.go('build', 32);
    await until(() => P.ctx && P.ctx.mode === 'build' && P.ctx.n === 32 && !P.ctx.busy, 'build 32');
    const b32 = framing('Build 32', 32);
    const laser32 = px(0, L.ANCHOR.y + 32 * b32.u, L.ANCHOR.z + b32.u * 0.9);
    check('Build 32: red target line on screen', laser32.y > 0 && laser32.y < b32.base.y, `y=${laser32.y.toFixed(0)}`);
    for (let i = 0; i < 5; i++) { await P.placeBuildPrime(2); await idle('b32 step'); }
    check('Build 32: 2⁵ solved', P.S.bDone.has(32) && P.ctx.product === 32);
    anchored('Build 32 @32', P.ctx.block, 32, P.ctx.u, true);
    check('Build 32: 5 slots on the altar', P.ctx.altarCount === 5, P.ctx.altarCount);

    // ── persistence ──
    const saved = JSON.parse(localStorage.getItem('math-things-prime-altar-v2'));
    check('Progress saved (primeDex, fDone, bDone)', saved.primeDex.includes(13) && saved.fDone.includes(12) && saved.bDone.includes(16) && saved.bDone.includes(32));

    // ── room-to-room cleanup: no leaked ghosts/cubes on stage after leaving ──
    await P.go('grid'); await sleep(50);
    check('Leaving a room clears the stage', !P.ctx);

    // ── reset: PrimeDex back to just the 1, everything re-locks ──
    document.getElementById('reset-btn').click();
    await sleep(50);
    cells = document.querySelectorAll('#num-grid .nc');
    check('Reset: Build grid opens only room 1', cells.every((c, i) => locked(c) === (i + 1 !== 1)), `open=${cells.filter((c) => !locked(c)).length}`);
    document.getElementById('gmt-factor').click();
    cells = document.querySelectorAll('#num-grid .nc');
    check('Reset: Factor grid back to rooms 1-12', cells.every((c, i) => locked(c) === (i + 1 > 12)));
    await P.go('factor', 12);
    await until(() => P.ctx && P.ctx.n === 12, 'room 12 after reset');
    check('Reset: PrimeDex is empty except 1 again', P.S.primeDex.size === 0 && !P.shelf.dispensePrime(2) && !P.shelf.dispensePrime(3) && !!P.shelf.dispensePrime(1));
    await P.go('grid'); await sleep(50);
    out();
  } catch (e) {
    out({ fatal: String((e && e.stack) || e) });
  }
})();
