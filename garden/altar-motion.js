// The original Prime Altar count-in, accordion and mirror arms run on the
// Garden's tick. An interrupted gesture never commits a half-folded number.
import { UNIT } from './units.js';
import { isPrime } from './altar-model.js';

const clip = (t) => Math.max(0, Math.min(1, t));
const ease = (t) => (t < 0.5 ? 2 * t * t : 1 - 2 * (1 - t) ** 2);
const haptic = (p) => {
  try {
    if (navigator.userActivation?.hasBeenActive) navigator.vibrate?.(p);
  } catch {}
};
function bounce(t) {
  const n = 7.5625,
    d = 2.75;
  if (t < 1 / d) return n * t * t;
  if (t < 2 / d) return n * (t - 1.5 / d) ** 2 + 0.75;
  if (t < 2.5 / d) return n * (t - 2.25 / d) ** 2 + 0.9375;
  return n * (t - 2.625 / d) ** 2 + 0.984375;
}

export function motions(ctx, S, P, refresh, contact) {
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  let motion = null;
  let last = 0;
  let feedback = '';
  let lastSweep = false;
  let markedUntil = 0;
  function strike() {
    contact(true);
    markedUntil = performance.now() + 550;
    haptic([60, 30, 60, 20, 80]);
  }
  function settle() {
    motion = null;
    P.rest();
    refresh();
    ctx.requestRender();
  }
  function run(phase, ms, draw) {
    feedback = phase;
    if (reduced.matches) {
      if (phase === 'shatter') strike();
      settle();
      return;
    }
    motion = { phase, ms, start: performance.now(), draw };
    draw(0);
    refresh();
    ctx.requestRender();
  }

  function tick(now) {
    if (markedUntil && now > markedUntil) {
      markedUntil = 0;
      contact(false);
    }
    if (motion) {
      const t = clip((now - motion.start) / motion.ms);
      motion.draw(t);
      if (t === 1) settle();
      return true;
    }
    // Keep the room idle between mirror sweeps when no ember is glowing.
    const sweep = now % 5200 >= 3016 && now % 5200 <= 4264;
    const heat = isPrime(S.mode === 'build' ? S.bProduct : S.folded || S.n);
    if (!reduced.matches && (heat || sweep || lastSweep) && now - last >= 1000 / 24) {
      last = now;
      lastSweep = sweep;
      P.animate(now);
      return true;
    }
    return false;
  }
  function fusion(n) {
    const light = P.box(P.effects, 1.08, 1.08, n * UNIT + 0.03, P.flashMat, 0, 0, (n * UNIT) / 2);
    light.renderOrder = 4;
    let flashed = false;
    return (t) => {
      light.visible = t >= 0;
      if (t < 0) return;
      if (!flashed) {
        flashed = true;
        haptic([40, 60]);
      }
      P.flashMat.opacity = Math.sin(clip(t) * Math.PI);
    };
  }
  function shatter(x) {
    const shards = Array.from({ length: 48 }, (_, i) => {
      const r = 0.06 + (i % 5) * 0.03;
      const p = P.box(P.effects, r, r, 0.11 + (i % 6) * 0.1, ['#ffac50', '#e9eef5', '#ff4034', 'steel'][i % 4]);
      const a = i * 2.4,
        s = 1.35 + (i % 11) * 0.35;
      return { p, dx: Math.cos(a) * s, dy: Math.sin(a) * s, up: (i % 9) * 0.72 };
    });
    let struck = false;
    return (t) => {
      if (t >= 0 && !struck) {
        struck = true;
        strike();
      }
      for (const { p, dx, dy, up } of shards) {
        p.visible = t >= 0;
        if (!p.visible) continue;
        p.position.set(x + dx * t, dy * t, S.n * UNIT + t * (up - 8 * t));
        p.rotation.set(dx * t * 2, dy * t * 3, up * t);
        p.scale.setScalar(1 - t * t);
      }
    };
  }
  function count(n, overshoot = false) {
    P.clearStage();
    P.renderTray();
    const units = P.countUnits(n);
    const flash = overshoot ? shatter(0) : fusion(n);
    let prior = 0;
    run(overshoot ? 'shatter' : 'count', Math.min(2400, 560 + 94 * n), (t) => {
      const progress = clip(t / 0.74) * n;
      if (prior < Math.floor(progress)) {
        prior = Math.floor(progress);
        haptic(8);
      }
      for (const [i, g] of units.entries()) {
        g.visible = progress >= i && (!overshoot || t <= 0.74);
        g.position.z = (i + (1 - clip((progress - i) * 1.6)) ** 2 * 0.85) * UNIT;
      }
      flash((t - 0.74) / 0.26);
    });
  }

  // The pivot at the top of each completed copy shares its exact world
  // height. Stop the first reflection that cannot clear the target at acos(h/H).
  function multiply({ prevProduct: h, p, newProduct, overshoot }, reverse = false) {
    P.clearStage();
    P.renderTray();
    P.pillar(P.stage, h);
    const copies = Math.min(p - 1, Math.floor(S.n / h));
    const arms = [];
    let collisionX = 0;
    for (let i = 1; i <= copies; i++) {
      const pivot = P.group(P.stage, 0, 0, i * h * UNIT);
      const headroom = S.n - i * h;
      const stop = headroom < h ? Math.acos(headroom / h) : 0;
      if (stop) collisionX = h * UNIT * Math.sin(stop);
      const ghost = P.box(pivot, UNIT, h * UNIT, UNIT, 'reflection', 0, 0, (h * UNIT) / 2, 0.042);
      ghost.rotation.x = Math.PI / 2;
      const landed = overshoot ? null : P.pillar(pivot, h);
      arms.push({ pivot, stop, ghost, landed });
    }
    const flash = overshoot ? shatter(collisionX) : fusion(newProduct);
    let prior = -1;
    run(
      overshoot ? 'shatter' : reverse ? 'undo' : 'multiply',
      Math.min(3900, (reverse ? 300 : 570) + copies * (reverse ? 240 : 640)),
      (t) => {
        const f = reverse ? 1 - t : t;
        const progress = clip((f - 0.05) / 0.78) * copies;
        if (prior !== Math.floor(progress)) {
          prior = Math.floor(progress);
          haptic(14);
        }
        arms.forEach(({ pivot, stop, ghost, landed }, i) => {
          const a = ease(clip((progress - i) * 1.13));
          pivot.visible = a > 0 && (!overshoot || f < 0.83);
          pivot.rotation.y = Math.PI + (stop - Math.PI) * a;
          ghost.visible = overshoot || a < 1;
          if (landed) landed.g.visible = !ghost.visible;
        });
        flash((f - 0.83) / 0.17);
      },
    );
  }

  function place(p, reuse) {
    const attempt = S.place(p, reuse);
    if (!attempt) return;
    if (attempt.prevProduct) multiply(attempt);
    else if (!reuse || attempt.overshoot) count(Math.min(p, S.n), attempt.overshoot);
    else {
      P.clearStage();
      P.renderTray();
      P.pillar(P.stage, p);
      const flash = fusion(p);
      run('reuse', 340, flash);
    }
  }
  function undo() {
    const newProduct = S.bProduct;
    const entry = S.undoBuild();
    if (!entry) return;
    if (entry.prevProduct) multiply({ ...entry, newProduct }, true);
    else {
      P.clearStage();
      P.renderTray();
      const units = P.countUnits(newProduct);
      run('undo', 440, (t) =>
        units.forEach((g, i) => {
          g.visible = i < newProduct * (1 - t);
        }),
      );
    }
  }

  // This is buildNestTree from apps/prime-altar in Z-up coordinates. Child
  // pivots alternate between left and right edges. The top hinge goes first.
  function nest(f) {
    P.clearStage();
    const count = S.n / f,
      hinges = [];
    let root = P.group(P.stage),
      parent = root;
    for (let i = 0; i < count; i++) {
      P.pillar(parent, f);
      if (i === count - 1) break;
      const depth = count - 1 - i;
      const dir = depth % 2 === 0 ? 1 : -1;
      const pivot = P.group(parent, (dir * UNIT) / 2, 0, f * UNIT);
      parent = P.group(pivot, (-dir * UNIT) / 2);
      hinges.unshift({ pivot, angle: dir * Math.PI });
    }
    const offset = (((count - 1) * UNIT) / 2) * (count % 2 === 0 ? 1 : -1);
    return (t, pulling) => {
      const duration = pulling ? 2 / count : 1150 / (1150 + 150 * (count - 2));
      root.position.x = offset * (pulling ? 1 - ease(t) : ease(clip((t - 0.78) / 0.22)));
      for (const [i, { pivot, angle }] of hinges.entries()) {
        const a = clip(((pulling ? t : t / 0.82) - (i * (1 - duration)) / Math.max(1, count - 2)) / duration);
        pivot.rotation.y = angle * (pulling ? 1 - a : bounce(a));
      }
    };
  }
  function fold(f) {
    if (!S.doFold(f)) return;
    haptic(50);
    const draw = nest(f);
    run('fold', Math.min(3400, 1350 + 150 * (S.n / f - 2)), (t) => draw(t, false));
  }
  function beginUnspool() {
    haptic(12);
    const draw = nest(S.folded);
    draw(0, true);
    let pos = 0;
    return {
      drag(t) {
        pos = clip(t);
        draw(pos, true);
        ctx.requestRender();
      },
      end(cancel = false) {
        const complete = !cancel && pos >= 0.85;
        if (complete) S.folded = 0;
        if (cancel) settle();
        else
          run(complete ? 'unspool' : 'refold', complete ? 290 : 400, (t) =>
            draw(pos + ((complete ? 1 : 0) - pos) * ease(t), true),
          );
      },
    };
  }
  return {
    tick,
    place,
    undo,
    count,
    fold,
    settle,
    beginUnspool,
    phase: () => motion?.phase ?? 'idle',
    feedback: () => feedback,
  };
}
