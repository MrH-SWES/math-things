# Whole-three multiplication proof

Open `/?prototype=build-3x2&tier=high`. Tap the canvas (or focus it and press
Space/Enter) to issue **place 2**; repeat to issue **remove last 2**. This is an
isolated intent harness, not a proposed worktable gesture or interface. There is
no PrimeDex, worktable, symbolic ledger, progression, or first-prime sequence.
The existing Factor room remains the default URL.

One rigid three-unit body, including its numeral and unit witness marks, is
cloned once. A Z-axis pin at the original's top/right edge connects its reflected
copy. The copy reveals beside the original, swings outward and upward through
180°, then solidifies at rest. The two intact threes remain visibly distinct.
Undo traverses exactly the same timeline backward: lose solidity, hinge away,
lose visibility. No reset, mesh replacement, unit-by-unit duplication, or physics.

The reflection begins inverted beside the original, with mechanical clearance,
instead of overlapping solid matter as the old 2D center-pivot overlay did.
The pin/leaves span that clearance. This is the mechanical reinterpretation of
the old reflection, not a new multiplication rule.

## Old-code evidence retained (not all implemented here)

1. `buildDex` preserves every integer position and only exposes discovered artifacts.
2. `setupBuildDexDrag`, `startBuildDrag`, `placeBuildPrime`, `launchTrinketDrop`
   connect archive, chosen artifact, and mathematical action through physical transfer.
3. `animateBuildFirstPrime` establishes a prime from counted units, then fuses it.
4. `animateBuildHinge` copies the entire current product, sequentially, with ghost
   reflections becoming solid only after landing.
5. `undoBuild` physically reverses copies; `animateBuildOvershoot` begins the
   operation before the ceiling makes its impossibility physically apparent.

Rejected: global `S`/timer state, DOM/CSS overlays, scene replacement during
animations, legacy rendering/environment, `renderBuildTray`'s factorization-sized
empty slots, `renderBuildLedger`'s redundant notation/control panel, and different
forward/undo trajectories. `renderBuildStage` rebuilding the pillar would erase
the persistent whole-copy history this proof retains.

## Focused validation / operator handoff

Run only the new tests: `npm test -- tests/build-3x2.test.ts`.
Optional single phone-high smoke/capture: `node scripts/build-3x2-capture.mjs`
(requires the existing dev server). No capture matrix or visual tuning loop.

With `?test&prototype=build-3x2&tier=high`, `window.__ROOM6__.buildProof` exposes
`placeTwo()`, `removeTwo()`, `snapshot()`, `seek(progress)`; the existing `freeze()`
and `step(seconds)` operate the proof. `seek` is diagnostic, not an undo path.

The proof reuses the chamber, camera, materials, geometry cache, renderer, and
frame loop. One shared ghost material; no refraction pass, new textures, scene
readback, physics, or per-frame geometry allocation. Whole-copy geometry is
shared. Actual device performance is not established by a software-rendered
capture. Full suite, production build, and broader device verification are left
to the operator for this bounded pass.
