# Math Things. Tool Garden

Open **[Tool-Garden.html](Tool-Garden.html)** in a current browser with WebGL 2. The file contains the room, instruments, previews, font and Three.js. It works offline. No install, account or server is needed.

For the editable version, run this from the repository root and visit [the local Garden](http://127.0.0.1:4173/).

```sh
python3 -m http.server 4173 --bind 127.0.0.1 --directory garden
```

## In the room

- **Summon** a tool by tapping or clicking the empty floor and choosing a thumbnail. **G** opens the same picker from the keyboard.
- **Hide the controls** with one tap on empty floor. The math stays in place. Tap a tool to show its controls without making an edit. Tap empty floor again while the controls are hidden to open the picker. **Esc** closes the picker or hides controls.
- **Move a whole tool** by dragging its four-arrow grip beside the controls. The grip darkens under your finger. Drag a bead, rail or piece directly to change the math.
- **Put a tool away** with its **×** or choose its thumbnail marked **−**. Choose the thumbnail again to bring the same work back.
- **Move the view** by dragging empty floor to orbit, shift-dragging or right-dragging to pan, and using the wheel to zoom. On touch, start with two fingers together to pan or pinch. You can start a pinch over a board that fills the view. Zooming Number Line uses wheel and pinch gestures on its own surface to change its mathematical scale.

Every fresh load begins empty. Tools keep their state for the life of this tab. Reloading starts a new room. Nothing is saved remotely or written to browser storage.

![A 7 by 4 by 3 prism beside an 8 by 6 array during the acceptance test](preview.png)

[See six tools with controls hidden in an emulated 844 × 390 touch viewport.](six-tools.png)

## Roster and provenance

This isolated prototype is based on [MrH-SWES/math-things main at d93c4eb](https://github.com/MrH-SWES/math-things/commit/d93c4eb1234f1041ffba7c920329efa934e5151c). All prototype files live under `garden/`. The original apps, catalog and deployment setup are unchanged.

| Tool | Original source | Representative browser check |
| --- | --- | --- |
| Volume Space | [apps/volume-space/index.html](../apps/volume-space/index.html) | Pull three beads to 7 × 4 × 3, recall the same 84 cubes, type dimensions, group by place, separate layers, change modes |
| Array Architect 3D | [apps/array-architect-3d/index.html](../apps/array-architect-3d/index.html) | Build 8 × 6, enter 24, turn 4 × 6 into 6 × 4, use locks and a rail |
| Division Architect 3D | [apps/division-architect-3d/index.html](../apps/division-architect-3d/index.html) | Slide 16 into 4 rows, quotient 4 and remainder 0 |
| Bar Model 3D | [apps/bar-model-3d/index.html](../apps/bar-model-3d/index.html) | Cut at 8, undo, cover a part as unknown |
| Multiple Stacks | [apps/multiple-stacks/index.html](../apps/multiple-stacks/index.html) | Stack factors 2 and 3 on 6, reject 3 on 7 |
| Exponent Understander | [apps/exponent-understander/index.html](../apps/exponent-understander/index.html) | Compare 3⁴ = 81 with 3 × 4 = 12, expand both |
| Fraction & Decimal Space | [apps/fraction-number-line/index.html](../apps/fraction-number-line/index.html) | Drag to ¾, switch to 0.75 |
| Fraction Pieces | [apps/fraction-pieces/index.html](../apps/fraction-pieces/index.html) | Snap a half into a circle and add a whole |
| Partial Quotients | [apps/partial-quotients/index.html](../apps/partial-quotients/index.html) | For 156 ÷ 6, take 20, 5 and 1 groups, undo and type the last chunk |
| Fair Share | [apps/fair-share/index.html](../apps/fair-share/index.html) | Deal and regroup 457 ÷ 3 to 152 remainder 1 |
| Fair Share Estimate | [apps/fair-share-estimate/index.html](../apps/fair-share-estimate/index.html) | Regroup and deal 832 ÷ 26 as 3 tens and 2 ones per plate |
| Zooming Number Line | [apps/zooming-number-line/index.html](../apps/zooming-number-line/index.html) | Slide from 1,844 to 1,847 and zoom by powers of ten and by wheel or pinch |

### How the set was chosen

The audit covered 83 app index files across 82 top-level app directories, the legacy number line and the app scripts, including bundled code. Sixteen app pages contain their own Three.js setup. The Prime Altar preview also bundles Three.js. Twelve share the Volume Space studio.

For this snapshot the evidence is the Volume Space lineage in source, warm three-stop backdrop, Neutral tone mapping, soft shadows, RoomEnvironment PMREM at 0.04 with environment intensity 0.36, the same hemisphere ground tint and sun color. Some tools originally looked straight at a work surface or used a different camera. The shared studio is the qualifying feature. Fair Share Estimate is included even though it is a prototype.

- [Puzzle Cube](../apps/puzzle-cube/index.html) uses RoomEnvironment with a different background, light rig, contact shadow and held-cube camera.
- [Nets](../apps/nets/index.html), [Solids](../apps/solids/index.html) and [Slicing Solids](../apps/slicing-solids/index.html) have their own stages and lighting.
- [Prime Altar Preview](../apps/prime-altar-preview/index.html) uses its own Room 6 environment.
- The flat apps and those that reuse only the header, palette or other styling are outside this set.

Run `python3 garden/tests/audit.py` to repeat the source checks against this checkout. New renderers or a change in lighting conventions merit a fresh review.

## Structure and scope

[room.js](room.js) owns the scene, 35° perspective camera, OrbitControls, lighting, floor and renderer. The Z-up orientation, home direction, neutral backdrop, shadow-only floor at −0.14, materials and gestures come from Volume Space. The starting distance leaves space for the full-size prism and array. Summoning, moving and parking tools leave the camera alone.

[units.js](units.js) defines the shared cube. One grid interval measures one world unit. Each enamel face sits 0.05 units inside its cell, giving the prism and array identical 0.90-unit edges and 1-unit center spacing. The same spacing applies to the cube grids in Division Architect and the sharing tools. Viewing angle and distance affect apparent size. Number-line zoom, part-whole diagrams and proportional bar scales retain their own mathematical meaning.

[placement.js](placement.js) checks floor footprints, including offscreen pieces, and searches for open space near the current view. It places tools by translation and rotation only. It keeps a returning tool’s position when clear and visible, and leaves other tools where they were. [garden.js](garden.js) owns selection, input routing and the animation loop. A floor clipping plane reveals or parks each root independently. Reduced motion skips that transition. Drag ownership lasts until release or cancellation, even across another tool.

Each [tool module](tools/) adapts its original math, meshes and interactions to a local Three.js group. The shared fraction palette and place-value helpers come from the repository root. Controls use scoped DOM and stay near the selected object. The three-dimensional pieces, trays and working surfaces are scene objects. The Garden keeps each parked instance, including its controls and any undo stack. It also takes a model snapshot on dismissal.

To add another native tool, add a [catalog](catalog.js) entry and thumbnail, and export `mount(ctx)` from `tools/<id>.js`. Add geometry to `ctx.group`, register input through `ctx.on`, and return `bounds()` and `save()`. Use `ctx.requestRender()` after changes. Optional `tick`, `prepare`, `project` and `includes` hooks handle motion, uniforms, projected controls and precise picking. A tool with separate parts can provide a `surfaces` array of local bounding boxes so the Garden can use the floor between them. The shared camera and renderer stay in the room.

### Adaptations and limits

- The prism starts at 4 × 3 × 2 when first summoned so there is a solid to grab. It retains the original range and can be cleared.
- Formerly wall-mounted tools sit on inclined surfaces. The continuous Zooming Number Line runs across a finite panel. Fraction & Decimal Space keeps its working 0–1 interval and a shorter decorative continuation.
- Large boards, especially Fair Share Estimate, can extend beyond the view. Zoom out for the whole board or to see more tools together. The available zoom range extends for very large powers. Zoom in to see the divisions of a single cube in Fraction & Decimal Space.
- Crowded views and very small screens can make printed marks or targets small. A manually moved tool can overlap another. Use the grip to move it, or the picker to put it away. State persists through dismissal within the session only.

## Verification and packaging

Run the suite from the repository root with Node, Playwright and Chromium available. The prototype itself has no test dependency.

```sh
python3 garden/tests/audit.py
node garden/tests/acceptance.mjs
ONLY=touch WIDTH=390 HEIGHT=844 node garden/tests/acceptance.mjs
ONLY=touch WIDTH=844 HEIGHT=390 node garden/tests/acceptance.mjs
python3 garden/pack.py
GARDEN_URL="file://$PWD/garden/Tool-Garden.html" node garden/tests/acceptance.mjs shared-scale
GARDEN_URL="file://$PWD/garden/Tool-Garden.html" MOTION=1 node garden/tests/acceptance.mjs
```

The default suite serves source files through local Playwright responses and disables motion. Set `PLAYWRIGHT` to the absolute path of a Playwright entry module or `CHROME` to a Chromium executable if needed. Set `OUTPUT` to a screenshot directory. Test names include `core`, `shared-scale`, `2` through `11` in roster order after the first two tools, `details`, `together` and `navigation`.

`shared-scale` measures rendered cube edges and center spacing through the actual instance and world matrices. It resizes the prism, moves the array, hides and restores controls, parks and recalls the prism, then clears the room at the original viewpoint. `together` checks that six tools can coexist without moving or resizing earlier arrivals. The touch run uses the floor picker throughout that sequence.

The tests use browser input, including Chromium touch emulation and Playwright field entry. The `?test` hook projects object coordinates and reports state. The tests compare camera position, quaternion and target, tool states, placements and the original canvas. Each additional tool is operated, parked, recalled and parked again. These are representative checks. Physical touchscreens, Safari, Firefox and every possible combination of inputs have not been tested.

The portable file is generated from these sources by [pack.py](pack.py). It includes Three.js r169 ([MIT](vendor/LICENSE)) and Lexend ([OFL](vendor/OFL.txt)).
