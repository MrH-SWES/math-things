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
      else cvs.dispatchEvent(new PointerEvent(type, { pointerId: 7, clientX: x, clientY: y, bubbles: true, isPrimary: true }));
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
      await gesture([[p.x - 22, p.y], [p.x, p.y], [p.x + 26, p.y]]);
      check(`${name}: chop swipe across hinge ${d} starts fold`, ob.getState() === 'folding' && P.ctx.foldD === d, ob.getState());
      const camAtStart = P.camTargetX;
      const layout = L.trialLayout(ob.getTrial(), P.ctx.u, P.camInfo.V * W / H, H / P.camInfo.V);
      check(`${name}: camera target decided at fold start`, Math.abs(camAtStart - layout.x) < 1e-9, camAtStart);
      await until(() => ob.getState() === 'folded', `fold ${d}`);
      check(`${name}: camera does not move after the slam`, P.camTargetX === camAtStart, `${camAtStart} → ${P.camTargetX}`);
      check(`${name}: scale preserves every group at the same size`, Math.abs(ob.group.scale.y - layout.scale) < 1e-9 && ob.group.scale.x === ob.group.scale.y);
      check(`${name}: fold ${d} → factor discovered`, P.ctx.disc.has(d));
      check(`${name}: folding surfaces ${d} on the bench`, P.ctx.slots.some((s) => s.v === d && s.kind !== 'empty'), JSON.stringify(P.ctx.slots.map((s) => s.kind)));
      if (nudge) await nudgeCheck(name, ob);
      anchored(`${name} folded by ${d}`, ob, P.ctx.n, P.ctx.u, false);
      const h = ob.getInteractiveObjects()[0];
      const hp = P.worldToPx(h.getWorldPosition(new V3()));
      check(`${name}: green handle offered after fold`, !!h);
      check(`${name}: tap handle → LIFO unspool`, P.factorTap(hp.x, hp.y) === true);
      await until(() => ob.getState() === 'intact' && !P.ctx.busy, `lift ${d}`);
      anchored(`${name} lifted`, ob, P.ctx.n, P.ctx.u, false);
    }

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
    check('Cold open: mirror and plain N are preseeded before growth', P.ctx.slots[0].kind === 'one' && P.ctx.slots.at(-1).kind === 'stone' && P.ctx.slots.slice(1,-1).every(s => s.kind === 'empty'));
    check('Cold open: layered mirror reflection cavern', P.scene.children.some(c => c.name === 'MirrorReflectionRig'));
    await idle('12 growth');
    framing('Room 12', 12); anchored('Room 12', P.ctx.ob, 12, P.ctx.u, false);
    check('Room 12: six slots and only 2,3 are eligible', P.ctx.altarCount === 6 && P.trialPins().map(p => p.divisor).join() === '2,3');
    {
      const p = hingePx(2);
      await gesture([[p.x, p.y]]);
      check('Hinge tap does not fold', P.ctx.ob.getState() === 'intact');
      await gesture([[p.x + 26, p.y], [p.x, p.y], [p.x - 22, p.y]]);
      check('Right to left does not fold', P.ctx.ob.getState() === 'intact');
      const unit = P.ctx.u * H / P.camInfo.V;
      for (const d of [1, 4]) {
        const y = p.y + unit * (d - 2);
        await gesture([[p.x - 28, y], [p.x + 28, y]]);
        check('Illegal seam ' + d + ' cannot snap to a neighbour', P.ctx.ob.getState() === 'intact' && !P.ctx.ob.foldBy(d));
      }
      await gesture([[p.x - 8, p.y], [p.x, p.y + 18], [p.x + 6, p.y + 36]]);
      check('Steep swipe does not fold', P.ctx.ob.getState() === 'intact');
    }
    await foldAndLift('Room 12', 2, { nudge: true });
    check('One chop yields 2 and 6 without solving', P.ctx.disc.has(2) && P.ctx.disc.has(6) && !P.ctx.solved);
    await foldAndLift('Room 12', 3);
    check('3 and 4 complete Room 12 and grant only primes', P.S.fDone.has(12) && P.ctx.solved && P.ctx.disc.has(4) && [...P.S.primeDex].sort().join() === '2,3');

    async function room(n) {
      await P.go('factor', n);
      if (n === 2 || n === 3) {
        check('Room ' + n + ': even a known prime starts in stone during growth',
          P.ctx.busy && !P.ctx.solved && !P.ctx.proved && P.ctx.slots.map(s => s.kind).join() === 'one,stone');
      }
      await idle('room ' + n);
      framing('Room ' + n, n);
    }
    for (const n of [1, 2, 3]) {
      await room(n);
      check('Room ' + n + ': immediate, no cuts', !P.ctx.ob && P.ctx.solved && P.ctx.block.group.userData.units === n);
      check('Room ' + n + ': mirror alone or proved prime', P.ctx.proved === (n > 1) && P.S.primeDex.has(n) === (n > 1) && P.ctx.slots.map(s => s.kind).join() === (n === 1 ? 'one' : 'one,prime'));
    }
    await room(16);
    const boundary = P.ctx.ob.getBoundary();
    check('Ring is exactly on the 4 seam', boundary.position.y === (16 - 4) * P.ctx.u && boundary.userData.size === 4);
    await foldAndLift('Room 16', 4);
    check('Root 4 recorded once, not prime or done', !P.ctx.solved && !P.S.primeDex.has(4) && P.ctx.slots.filter(s => s.v === 4 && s.kind === 'comp').length === 1);

    async function miss(n, d, r, useLabel = false) {
      const ob = P.ctx.ob;
      const pin = hingePx(d);
      if (useLabel) {
        const { labelX, labelY } = P.trialPins().find(p => p.divisor === d);
        await gesture([[labelX, labelY], [labelX + 45, labelY]]);
        check('Spaced trial label selects the intended seam', P.ctx.foldD === d);
      } else await gesture([[pin.x - 22, pin.y], [pin.x + 26, pin.y]]);
      await until(() => ob.getState() === 'folded', 'miss ' + d);
      const loose = ob.getRemainders();
      const count = Math.floor(n / d);
      check(n+' ÷ '+d+': full physical quotient', ob.getGroups().length === count && ob.getGroups().every(g => g.userData.units === d));
      check(n+' ÷ '+d+': all remaining ones on the floor', loose.length === r && loose.every(one => one.visible && one.position.y === P.ctx.u / 2));
      check(n+' ÷ '+d+': floor rows when needed', new Set(loose.map(one => one.position.z)).size === Math.ceil(r / 4));
      check(n+' ÷ '+d+': scratch with no false factors', P.ctx.tried.has(d) && !P.ctx.disc.has(d) && !P.ctx.disc.has(count));
      const handle = ob.getInteractiveObjects()[0];
      const h = P.worldToPx(handle.getWorldPosition(new V3()));
      const start = Math.min(H - P.hudInfo.hudTop - 1, h.y);
      if (h.y < H - P.hudInfo.hudTop && h.y > 0) {
        await gesture([[h.x, start], [h.x, start - 26], [h.x, start - 160]]);
      } else ob.liftBackUp(); // stub has no rotations, so the nested handle can be out of frame
      await until(() => ob.getState() === 'intact' && !P.ctx.busy, 'lift after miss');
      check('Lift restores exactly ' + n, !ob.getRemainders().length && !ob.getGroups().length);
    }

    await room(13);
    check('Room 13: no prime before proof', !P.ctx.solved && !P.ctx.block && !P.S.primeDex.has(13) && P.ctx.slots.at(-1).kind === 'stone');
    await miss(13, 2, 1);
    check('Room 13: incomplete proof', !P.S.primeDex.has(13) && !P.ctx.solved);
    await room(13);
    check('Scratch survives re-entry', P.ctx.tried.has(2) && P.ctx.ob.getInteractiveObjects()[0].userData.attempted);
    await miss(13, 3, 1);
    check('All eligible misses prove 13', P.ctx.solved && P.ctx.proved && !P.ctx.ob && P.ctx.block && P.S.primeDex.has(13) && P.S.fDone.has(13));
    await room(119);
    const first = P.trialPins()[0];
    const seamOne = first.y - P.ctx.u * H / P.camInfo.V;
    await gesture([[first.labelX, seamOne], [first.x + 25, seamOne]]);
    check('The 1 seam stays unchoppable even with close pins', P.ctx.ob.getState() === 'intact');
    await miss(119, 10, 9, true);
    check('119 remains unproved', !P.ctx.proved && !P.S.primeDex.has(119));
    await room(120);
    check('Room 120: all 16 slots fit', P.ctx.altarCount === 16 && P.hudInfo.tp * 16 <= W * 0.94 + 1e-6);
    await foldAndLift('Room 120', 10);
    // ── grid progression: Factor opens 12 rooms at a time; Build opens a room once its primes are discovered ──
    await P.go('grid');
    await sleep(100);
    const locked = (el) => el.classList.contains('locked');
    let cells = Array.from(document.querySelectorAll('#num-grid .nc'));
    check('Grid (Factor): 144 cells; only rooms 1-12 open at the start (12-column CSS is asserted in syntax-check)',
      cells.length === 144 && cells.every((c, i) => locked(c) === (i + 1 > 12)), `locked=${cells.filter(locked).length}`);
    cells[19].click();
    await sleep(500);
    check('Grid (Factor): clicking a locked room does nothing', !P.ctx);
    const added = [];
    for (let i = 1; i <= 12; i++) if (!P.S.fDone.has(i)) { P.S.fDone.add(i); added.push(i); }
    P.renderGrid(); cells = Array.from(document.querySelectorAll('#num-grid .nc'));
    check('Grid (Factor): finishing all of 1-12 opens 13-24 (25+ stay locked)', cells.every((c, i) => locked(c) === (i + 1 > 24)), `locked=${cells.filter(locked).length}`);
    added.forEach((i) => P.S.fDone.delete(i)); P.renderGrid();
    document.getElementById('gmt-build').click();
    cells = Array.from(document.querySelectorAll('#num-grid .nc'));
    check('Grid (Build): room n open iff n = 1 or all prime factors are in the PrimeDex',
      cells.length === 144 && cells.every((c, i) => locked(c) === !L.isBuildUnlocked(i + 1, P.S.primeDex)), `dex=${[...P.S.primeDex]}`);
    check('Grid (Build): 16 (2⁴) open, 17 (undiscovered prime) locked', !locked(cells[15]) && locked(cells[16]) && !locked(cells[0]));

    // ── Build: mirror, whole copies, retained overshoot and last-in-first-out drag ──
    async function build(n) {
      await P.go('build', n);
      await idle('Build ' + n);
      const b = framing('Build ' + n, n);
      const laser = px(0, L.ANCHOR.y + n * b.u, L.ANCHOR.z + b.u * 0.5);
      check('Build ' + n + ': target visible', laser.y > 0 && laser.y < b.base.y);
      check('Build ' + n + ': one mirror, no moves', P.ctx.product === 1 && !P.ctx.stack.length && P.ctx.solved === (n === 1));
    }
    async function dragLast() {
      const last = P.lastTrinket();
      await gesture([[last.x, last.y], [last.x + 3, last.y + 20], [W / 2, H - 28]]);
      await idle('drag last to Dex');
    }

    await build(1);
    await P.placeBuildPrime(1);
    check('Mirror x1 is not a move or a prime', P.ctx.solved && !P.ctx.stack.length && !P.S.primeDex.has(1));
    await build(16);
    check('Only discovered primes on shelf', !!P.shelf.dispensePrime(2) && !!P.shelf.dispensePrime(3) && !!P.shelf.dispensePrime(13) && !!P.shelf.dispensePrime(1) && !P.shelf.dispensePrime(5) && !P.shelf.dispensePrime(139));
    await P.placeBuildPrime(5);
    check('Unknown prime cannot be placed', !P.ctx.stack.length && P.ctx.product === 1);
    for (let i = 0; i < 3; i++) await P.placeBuildPrime(2);
    check('Build 16: 2×2×2 = 8', P.ctx.product === 8 && P.ctx.stack.length === 3);
    anchored('Build 16 @8', P.ctx.block, 8, P.ctx.u, true);
    const blk8 = P.ctx.block;
    await P.placeBuildPrime(1);
    check('Mirror preserves the same 8 without spending a slot', P.ctx.block === blk8 && P.ctx.product === 8 && P.ctx.stack.length === 3);
    await P.placeBuildPrime(3);
    await sleep(2200);
    check('8×3 stays at 24 above target 16', P.ctx.overshoot && !P.ctx.solved && P.ctx.product === 24 && P.ctx.stack.length === 4 && !P.S.bDone.has(16));
    const copies = P.ctx.assembly.segments;
    check('Three whole 8s with the same geometry and joints', copies.length === 3 && copies.every(g => g.visible && g.children[0].userData.units === 8 && g.children[0].children.length === blk8.group.children.length));
    check('Laser at 16 in the same scale', Math.abs(P.ctx.laser.position.y / P.ctx.assembly.group.scale.y - P.ctx.u * 16) < 1e-6);
    await P.placeBuildPrime(2);
    const { x, y } = P.lastTrinket();
    await gesture([[x, y]]);
    await gesture([[x - P.hudInfo.tp, y], [x, H-20]]);
    await gesture([[x, y], [x, y - 80]]);
    fire('pointerdown', x, y); fire('pointermove', x, H - 5); fire('pointercancel', x, H - 5);
    check('Tap, wrong trinket, short drop, cancel and further prime all preserve 24', P.ctx.product === 24 && P.ctx.stack.length === 4 && P.lastTrinket().item.visible);
    await dragLast();
    check('Undo returns the identical 8, without loose copies', P.ctx.product === 8 && P.ctx.stack.length === 3 && P.ctx.block === blk8 && !P.ctx.overshoot && !P.ctx.assembly);
    await P.placeBuildPrime(2);
    check('Exact 16 solves', P.S.bDone.has(16) && P.ctx.solved && P.ctx.product === 16);
    anchored('Build 16 @16', P.ctx.block, 16, P.ctx.u, true);
    await dragLast();
    check('Undo clears live success, keeps historical completion', !P.ctx.solved && P.S.bDone.has(16) && P.ctx.product === 8);
    await P.placeBuildPrime(2);
    await P.placeBuildPrime(13);
    check('Thin overshoot outlines all 13 copies at their real height', P.ctx.product === 208 && P.ctx.assembly.segments.length === 13 &&
      document.getElementById('guides').innerHTML.includes('<rect'));
    await dragLast();
    check('Returning the last trinket restores 16 and clears the outline', P.ctx.solved && P.ctx.product === 16 &&
      !document.getElementById('guides').innerHTML);
    await build(6);
    await P.placeBuildPrime(13);
    check('First prime overshoot stays visible', P.ctx.product === 13 && P.ctx.assembly.segments.length === 13);
    await dragLast();
    check('Return first trinket restores mirror', P.ctx.product === 1 && !P.ctx.stack.length && !P.ctx.assembly);
    await P.placeBuildPrime(3);
    await P.placeBuildPrime(2);
    check('3 then 2 stays in play order on bench', P.ctx.solved && P.room.trinketLayer.children.map(c => c.userData.value).join() === '3,2' && P.room.trinketLayer.children[1].position.x > 0);
    await dragLast();
    check('Returning 2 restores 3', P.ctx.product === 3 && !P.ctx.solved);
    await build(32);
    for (let i = 0; i < 5; i++) await P.placeBuildPrime(2);
    check('Build 32: 2⁵ solved', P.S.bDone.has(32) && P.ctx.product === 32 && P.ctx.altarCount === 5);
    anchored('Build 32 @32', P.ctx.block, 32, P.ctx.u, true);

    // ── persistence ──
    const saved = JSON.parse(localStorage.getItem('math-things-prime-altar-v2'));
    check('Progress saved (primeDex, fDone, bDone)', saved.primeDex.includes(13) && saved.fDone.includes(12) && saved.bDone.includes(16) && saved.bDone.includes(32));

    // ── room-to-room cleanup: no leaked ghosts/cubes on stage after leaving ──
    await P.go('grid'); await sleep(50);
    check('Leaving a room clears the stage', !P.ctx);

    // ── reset: PrimeDex back to just the 1, everything re-locks ──
    window.confirm = () => true;
    document.getElementById('reset-btn').click();
    await sleep(50);
    cells = Array.from(document.querySelectorAll('#num-grid .nc'));
    check('Reset: Build grid opens only room 1', cells.every((c, i) => locked(c) === (i + 1 !== 1)), `open=${cells.filter((c) => !locked(c)).length}`);
    document.getElementById('gmt-factor').click();
    cells = Array.from(document.querySelectorAll('#num-grid .nc'));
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
