# Prime-three material specimen — one R&D iteration

Open `/?prototype=prime-material&tier=high`. The isolated three replaces the
visible Factor object/tray only on this URL. The chamber and existing camera are
unchanged. No Build choreography, game-state, progression, or table/Dex work.

Reference extraction: the supplied Super Metroid top-row third pickup contributes
compact luminous containment and dark structural edges, not copied geometry.
The three supplied supernova sheets contribute irregular remnant shells,
filamentary corona, displaced white core, fuchsia plasma and blue/violet depth.
All imagery here is procedural, not a source screenshot/galaxy texture.

## Material architecture

- Rigid three-high rectangular envelope: blackened edge members, broad foot and
  structural crown. The crown contains an actual recessed 3 with cut sidewalls.
- Rough, clear-coated transparent containment skin. A finite .045-unit glass-ray
  offset (IOR 1.46) refracts the internal field; this is an approximation, not
  full scene refraction. No Three.js transmission framebuffer pass.
- One back-face proxy integrates a 3D turbulent field front-to-back through the
  artifact. Differential swirl, moving noise coordinates, ridged remnant shells,
  internal streams, displaced hot core and irregular flares form the energy.
- Sparse internal GPU-animated points. One short-range, unshadowed point light
  contributes restricted material bounce to the altar and containment.
- Independent time and energy-strength uniforms; strength also controls particles,
  numeral emission and bounce. It can withdraw to zero while the rigid shell
  persists. This is a future fusion hook, not a steel transition or fusion event.

## Cost and limitations

High / medium / low use 32 / 24 / 16 integration samples and 48 / 32 / 20 particles.
The two three-octave noise fields cost up to 192 / 144 / 96 trilinear R8 fetches per
covered fragment. One shared 32³ R8 texture is 32 KiB with no mip chain. Integration
is confined to the segment's screen footprint, uses early termination, and scales
density by ray step length. No full-screen bloom, new render targets, CPU particle
simulation, additional shadow maps, dynamic geometry, or framebuffer readbacks.

Provisional: artistic density/color balance, frosted/refraction approximation,
point-light bounce (no GI), transparency at grazing angles and mobile GPU cost.
Tier brightness follows the same integral but needs real-device visual validation.
No final composite transition; the Build prototype is deliberately untouched and
has not been retrofitted with this material or the later canonical fusion rule.

Focused checks: `npm test -- tests/prime-material.test.ts`.
One desktop-high capture: `node scripts/prime-material-capture.mjs` (dev server
required). Capture runs a shader/runtime smoke plus time/energy-control checks;
it is not proof of hardware frame rate or a review of the full animation.
