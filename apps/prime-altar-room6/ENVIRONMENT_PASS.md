# Chamber environment pass

The chamber is presented through a single low circular black-stone altar, a cold
overhead shaft, a subdued floor pool, and an otherwise nearly black volume.
The old walls, columns, panel seams, mirror backdrop, and layered table geometry
are removed from the rendered scene. The ceiling and chamber boundaries are not
represented by visible geometry.

The supplied written environment directive governs this pass. The newly mentioned
chamber reference images were not available in the conversation or found in the
workspace; their location was requested. The original packet references and the
existing phone debug capture were available. Image-specific reference matching
remains to be checked when the new images are accessible.

## Scope

- Environment mesh, environment materials, illumination, atmosphere, and framing.
- The obelisk's material and hinge geometry are unchanged in this pass.
- Math, kinematics, fold timing, input, state, audio, evidence transport, persistence,
  and unspool calculations are unchanged.
- Camera distance constants were widened for the environmental composition so the
  circular plinth and darkness above are visible. Camera interpolation and fold
  progress logic are unchanged.
- The former platform witness rail is visually suppressed with the old platform.
  The evidence tray, specimens, and capture sequence remain present.

## Implementation

`src/render/environment/chamber.ts` owns the monolithic chamfered stone mesh,
unbounded floor, original small mineral texture, cold overhead source, hidden
bounce lights, and locally generated reflection lighting. It is separate from
the number mechanism in `src/render/room.ts`.

`src/render/environment/atmosphere.ts` integrates a short view ray through a
tapered volume proxy and adds sparse slowly drifting dust. It uses depth testing
and two draws, with no extra render target, full-screen postprocess, downloaded
texture, or physics. Reduced motion holds the atmosphere still. Test captures
use a fixed atmosphere time.

| Tier | Volume samples | Dust points | Added render targets |
| --- | ---: | ---: | ---: |
| High | 6 | 96 | 0 |
| Medium | 4 | 56 | 0 |
| Low | 3 | 28 | 0 |

## Review captures

The first iteration is retained for comparison. The revised composition is in
`artifacts/environment/iteration2/`:

- [Phone portrait, high](artifacts/environment/iteration2/phone-high.png)
- [Phone portrait, low](artifacts/environment/iteration2/phone-low.png)
- [Tablet landscape, high](artifacts/environment/iteration2/tablet-high.png)
- [Tablet landscape, low](artifacts/environment/iteration2/tablet-low.png)
- [Desktop landscape, high](artifacts/environment/iteration2/desktop-high.png)
- [Desktop landscape, low](artifacts/environment/iteration2/desktop-low.png)
- [Capture diagnostics](artifacts/environment/iteration2/metrics.json)

Phone: 390 × 844. Tablet: 1180 × 820. Desktop: 1440 × 900.

## Validation and limits

All six Playwright/Chromium captures reached the standing Room 6 state with no
runtime exceptions. The scene reports 79 draws, 25,538 high-tier / 24,002 low-tier
triangles, and no repeating mirror render pass. These counts include the existing
obelisk, evidence tray, and shadow rendering.

33 unit tests pass. The TypeScript/production build passes. The existing build
warning for the approximately 823 kB uncompressed bundle remains; the environment
does not introduce a new runtime dependency.

Captures use Chromium's SwiftShader software rasterizer. The small sample of
frame timings in the diagnostic JSON is not a hardware performance result.
Pixel 8 Pro, Chromebook integrated graphics, and physical tablet frame pacing
still require testing. Old full-interaction screenshot goldens describe the
previous art direction; this pass preserves them and supplies separate environment
review captures. Interaction/feel polishing remains paused.

## Run

From `apps/prime-altar-room6`:

```sh
npm run dev -- --host 127.0.0.1 --port 5173
npm run capture:environment -- review
npm test
npm run build
```

The capture script expects `/usr/bin/chromium` and the local server on port 5173.
`ROOM6_CAPTURE_URL` can point it at another local preview URL.
