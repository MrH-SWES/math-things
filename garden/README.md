# Math Things. Tool Garden

Open **[Tool-Garden.html](Tool-Garden.html)** in a current browser with WebGL 2. The file contains the room, instruments, previews, font and Three.js. It works offline. No install, account or server is needed.

For the editable version, run this from the Altar proof worktree root and visit [the local Garden](http://127.0.0.1:4193/).

```sh
python3 -m http.server 4193 --bind 127.0.0.1 --directory garden
```

## In the room

- **Summon** a tool by tapping or clicking the empty floor and choosing a thumbnail. **G** opens the same picker from the keyboard.
- **Hide the controls** with one tap on empty floor. The math stays in place. Tap a tool to show its controls without making an edit. Tap empty floor again while the controls are hidden to open the picker. **Esc** closes the picker or hides controls.
- **Move a whole tool** by dragging its four-arrow grip. Drag the round arrow to turn it in place. On an upright board, swipe that arrow sideways.
- **Change the math** by dragging a bead, rail or piece. With controls visible, you can tap a printed Array Board cell directly, even when another tool is selected.
- **Put a tool away** with its **×** or choose its thumbnail marked **−**. Bring it back from the picker. It keeps its work and heading, and returns to its spot if clear.
- **Pan** by dragging empty floor with one finger or the left mouse button. **Orbit** by sliding two fingers together or dragging with the right button. **Zoom** with a pinch or the wheel. Lift your fingers to switch between orbit and zoom.
- **Zooming Number Line** starts at 1. The target button finds the bead. The three bars show the whole wall. Drag the bead to edit its value. Spread two fingers over 1 or use the wheel to reveal tenths. You can also enter a value and press Enter. If the bead is out of sight, use **Find bead** in the floor picker.
- **Prime Altar** opens in Build with a target of 10. Drag the silver 2 and then 5 up onto the plinth. Change the target to 50, drag the steel 10 from the right pocket and then the silver 5. Use the frame icon for the full pillar. Press it again to return to the tray.

Every fresh load begins empty. Tools keep their state for the life of this tab. Reloading starts a new room. Nothing is saved remotely or written to browser storage.

## Roster and provenance

The room-scale proof starts from the committed combined Garden `a7c25a450d27869d27b576a14d77d9a2d7b4a27e`, which includes the gesture and board work at `1577d42`. The [Number Line checkpoint](http://127.0.0.1:4192/Tool-Garden.html) at `fa1c29611cf29e078f5e28bc81211a91bbfb34ed` is the parent of this separate Altar proof. Uncommitted One Is One preview changes remain separate. The source apps come from [MrH-SWES/math-things main at d93c4eb](https://github.com/MrH-SWES/math-things/commit/d93c4eb1234f1041ffba7c920329efa934e5151c). All prototype files live under `garden/`. The original apps, homepage and deployment setup are unchanged.

| Tool | Original source | Representative browser check |
| --- | --- | --- |
| Volume Space | [apps/volume-space/index.html](../apps/volume-space/index.html) | Pull three beads to 7 × 4 × 3, recall the same 84 cubes, type dimensions, group by place, separate layers, change modes |
| Array Board | [apps/array-architect-3d/index.html](../apps/array-architect-3d/index.html) | Build 8 × 6, enter 24, turn 4 × 6 into 6 × 4, use locks and a rail |
| Division Board | [apps/division-architect-3d/index.html](../apps/division-architect-3d/index.html) | Slide 16 into 4 rows, quotient 4 and remainder 0 |
| Bar Model 3D | [apps/bar-model-3d/index.html](../apps/bar-model-3d/index.html) | Cut at 8, undo, cover a part as unknown |
| Multiple Stacks | [apps/multiple-stacks/index.html](../apps/multiple-stacks/index.html) | Stack factors 2 and 3 on 6, reject 3 on 7 |
| Exponent Understander | [apps/exponent-understander/index.html](../apps/exponent-understander/index.html) | Compare 3⁴ = 81 with 3 × 4 = 12, expand both |
| Fraction & Decimal Space | [apps/fraction-number-line/index.html](../apps/fraction-number-line/index.html) | Drag to ¾, switch to 0.75 |
| Fraction Pieces | [apps/fraction-pieces/index.html](../apps/fraction-pieces/index.html) | Snap a half into a circle and add a whole |
| Partial Quotients | [apps/partial-quotients/index.html](../apps/partial-quotients/index.html) | For 156 ÷ 6, take 20, 5 and 1 groups, undo and type the last chunk |
| Fair Share | [apps/fair-share/index.html](../apps/fair-share/index.html) | Deal and regroup 457 ÷ 3 to 152 remainder 1 |
| Fair Share Estimate | [apps/fair-share-estimate/index.html](../apps/fair-share-estimate/index.html) | Regroup and deal 832 ÷ 26 as 3 tens and 2 ones per plate |
| Zooming Number Line | [apps/zooming-number-line/index.html](../apps/zooming-number-line/index.html) | Match 1 and 10 to the floor references, use room zoom for tenths, drag and find the bead, enter 1,844 |
| Number Line | [apps/number-line/index.html](../apps/number-line/index.html) | Separate whole-number bead and ticks |
| Ten Frame | [apps/ten-frame/index.html](../apps/ten-frame/index.html) | Fill and clear the frame |
| Rekenrek | [apps/rekenrek/index.html](../apps/rekenrek/index.html) | Slide the beads |
| Prime Altar | [apps/prime-altar/index.html](../apps/prime-altar/index.html) | Fold 10 by 2 and 5, unspool, build 10, reuse it in 50, undo, reject an overshoot, recall the result |

### How the set was chosen

The audit covered 83 app index files across 82 top-level app directories, the legacy number line and the app scripts, including bundled code. Sixteen app pages contain their own Three.js setup. The Prime Altar preview also bundles Three.js. Twelve share the Volume Space studio.

For this snapshot the evidence is the Volume Space lineage in source, warm three-stop backdrop, Neutral tone mapping, soft shadows, RoomEnvironment PMREM at 0.04 with environment intensity 0.36, the same hemisphere ground tint and sun color. Some tools originally looked straight at a work surface or used a different camera. The shared studio is the qualifying feature. Fair Share Estimate is included even though it is a prototype.

- [Puzzle Cube](../apps/puzzle-cube/index.html) uses RoomEnvironment with a different background, light rig, contact shadow and held-cube camera.
- [Nets](../apps/nets/index.html), [Solids](../apps/solids/index.html) and [Slicing Solids](../apps/slicing-solids/index.html) have their own stages and lighting.
- [Prime Altar Preview](../apps/prime-altar-preview/index.html) uses its own Room 6 environment.
- Number Line, Ten Frame, Rekenrek and Prime Altar are native Garden adaptations added separately to those twelve. The other flat apps are outside this set.

Run `python3 garden/tests/audit.py` to repeat the source checks against this checkout. New renderers or a change in lighting conventions merit a fresh review.

## Room-scale Zooming Number Line

The ruler follows the local X axis. The height above the same floor is local Z. At 1, 10 and 100 the nearly clear wall carries red, blue and yellow boundaries. The reference cube and ten-stick have full measurement faces so their tops meet 1 and 10 exactly. The thin seam clearance on the counting cubes elsewhere in the room remains unchanged.

The camera controls the density of printed marks. The bead, the marks that remain visible, and the floor references keep their world positions. When a second finger joins an active drag the bead stops at its last value and the pair goes to the room. Use the target button or the 0 key to face the line at whole-unit spacing. The three-bar overview fits all heights. These explicit actions move the shared camera. Summoning and dismissal leave it alone.

This proof draws the working end first and grows the rail for larger entries. Placement and lighting use the first 20 units. An extended line may cross other tools. Input accepts 0 through 9,999,999 to three decimal places. Visible precision depends on viewport and room zoom.

## Prime Altar proof

**Build** accepts the 34 prime mirrors in the source Dex. The chevrons page through the rack. The first mirror counts in unity cubes. Each successive mirror hinges copies of the current pillar up into a new product. Crossing the red ceiling shatters that attempt and restores the previous product. A non-divisor below the ceiling is allowed. Tap the seam under the top copy or pull the last chip in the upper tray down to undo.

**Reuse** is an extension to the source workflow. Completing a composite adds a steel tile to the right pocket. Tap the pocket to cycle through completed composites. Drag one onto an empty plinth to start a new build. The ledger can show 10 × 5 = 50 while the stack retains 2, 5, 5 in order. Ten never enters the prime rack.

**Factor** accepts 1–144. Tap a hinge along the left edge of a composite to fold it into equal pillars. Pull the green-tipped end up to unspool. Release early to let it fold back. The tray remembers the factors found for each number. Build accepts 2–144. Choosing a different target clears the current stack and keeps the shelf and discoveries. Putting the instrument away preserves the working stack and undo history too.

The [model](altar-model.js) uses the original arithmetic and the [motion module](altar-motion.js) adapts the nested hinges, copy pivots and ceiling collision angle to Z-up geometry. The obelisk starts three world units above the room floor on its stone plinth. Each division adds one world unit. Room zoom is the only zoom. The frame button is optional. Growth never moves the camera.

The [material bake](tests/bake-altar.mjs) renders isolated samples of the original app's CSS with the local Lexend font. The [material maps](altar-materials.js) travel inside the file. The [mesh surfaces](altar-surfaces.js) use the resulting sRGB colors without Garden tone mapping. The stepped vault, plinth, tokens, pillar and effects are [world geometry](altar-pieces.js). The Room 6 preview supplies no code or assets.

This is a workflow proof. A numeric target and a paged rack replace the standalone 12 × 12 selection screen and scrolling Dex. The heat, sheen, hinge timing, haptics and shatter effects are adaptations to the room tick and perspective. The original full-screen transitions and idle tutorial sequence are outside this proof. Very tall or wide constructions can extend beyond the current view or over a nearby tool. Use room zoom or the frame button. Check fine picking, haptics, text entry and sustained rendering on a real touchscreen.

## Structure and scope

[room.js](room.js) owns the scene, 35° perspective camera, OrbitControls, lighting, floor and renderer. The Z-up orientation, home direction, neutral backdrop, shadow-only floor at −0.14 and materials come from Volume Space. The starting distance leaves space for the full-size prism and array. Summoning, moving and parking tools leave the camera alone.

[units.js](units.js) defines the shared cube. One grid interval measures one world unit. Each enamel face sits 0.05 units inside its cell, giving the prism and array identical 0.90-unit edges and 1-unit center spacing. The same spacing applies to the cube grids in Division Architect and the sharing tools. Viewing angle and distance affect apparent size. Part-whole diagrams and proportional bar scales retain their own mathematical meaning.

[placement.js](placement.js) checks floor footprints, including offscreen pieces, and searches for open space near the current view. It places tools by translation and rotation only. On recall it checks the saved position and yaw against the occupied heights and footprints of nearby tools. The tool returns to a clear spot even if the camera has panned away. If something occupies the spot, the returning tool keeps its yaw and finds other space. [garden.js](garden.js) owns selection, input routing and the animation loop. A floor clipping plane reveals or parks each root independently. Reduced motion skips that transition. Drag ownership lasts until release or cancellation, even across another tool.

Each [tool module](tools/) adapts its original math, meshes and interactions to a local Three.js group. The shared fraction palette and place-value helpers come from the repository root. Controls use scoped DOM and stay near the selected object. The three-dimensional pieces, trays and working surfaces are scene objects. The Garden keeps each parked instance, including its controls and any undo stack. It also takes a model snapshot on dismissal.

To add another native tool, add a [catalog](catalog.js) entry and thumbnail, and export `mount(ctx)` from `tools/<id>.js`. Add geometry to `ctx.group`, register input through `ctx.on`, and return `bounds()` and `save()`. Use `ctx.requestRender()` after changes. Optional `tick`, `prepare`, `project` and `includes` hooks handle motion, uniforms, projected controls and precise picking. A tool with separate parts can provide a `surfaces` array of local bounding boxes so the Garden can use the floor between them. The shared camera and renderer stay in the room.

### Adaptations and limits

- The prism starts at 4 × 3 × 2 when first summoned so there is a solid to grab. It retains the original range and can be cleared.
- Array Board and Division Board stand upright at eye level. Their frosted panels and opaque blocks stay anchored as you orbit. Fraction & Decimal Space keeps its working 0–1 interval and a shorter decorative continuation.
- Large boards, especially Fair Share Estimate, can extend beyond the view. Zoom out for the whole board or to see more tools together. The available zoom range extends for very large powers. Zoom in to see the divisions of a single cube in Fraction & Decimal Space.
- Crowded views and very small screens can make printed marks or targets small. A manually moved tool can overlap another. Use the grip to move it, or the picker to put it away. State persists through dismissal within the session only.

## Verification and packaging

Run the suite from the worktree root with Node 22+, Playwright and Chromium available. The prototype itself has no test dependency.

```sh
python3 garden/tests/audit.py
node garden/tests/gestures.mjs
node garden/tests/native.mjs
node garden/tests/altar.mjs
node garden/tests/proofs.mjs test=line,prime
node garden/tests/acceptance.mjs
ONLY=touch WIDTH=390 HEIGHT=844 node garden/tests/acceptance.mjs
ONLY=touch WIDTH=844 HEIGHT=390 node garden/tests/acceptance.mjs
python3 garden/pack.py
node garden/tests/gestures.mjs --offline
node garden/tests/proofs.mjs test=line,prime offline=1 motion=1
GARDEN_URL="file://$PWD/garden/Tool-Garden.html" node garden/tests/acceptance.mjs shared-scale
GARDEN_URL="file://$PWD/garden/Tool-Garden.html" MOTION=1 node garden/tests/acceptance.mjs
```

The gesture checks use Chromium directly at 1366 × 768 with a mouse and at 390 × 844 and 844 × 390 with emulated touch. They check separate pan, orbit and pinch gestures, board picking, moving and turning, pose and math recall, and the scale and opacity of the units. Use `--offline` to check the rebuilt file.

The two proof sequences add 1024 × 768 touch. The Altar model test checks all targets and the source CSS hash. To refresh the materials after an intentional style change, run `node garden/tests/bake-altar.mjs` before packing. With the same browser and platform, add `check=1` to compare the original CSS bake byte for byte without writing.

The acceptance suite serves source files through local Playwright responses and disables motion by default. Set `PLAYWRIGHT` to the absolute path of a Playwright entry module or `CHROME` to a Chromium executable if needed. Set `OUTPUT` to a screenshot directory. Test names include `core`, `shared-scale`, `2` through `11` in roster order after the first two tools, `details`, `together` and `navigation`.

`shared-scale` measures rendered cube edges and center spacing through the actual instance and world matrices. It resizes the prism, moves the array, hides and restores controls, parks and recalls the prism, then clears the room at the original viewpoint. `together` checks that six tools can coexist without moving or resizing earlier arrivals. The touch run uses the floor picker throughout that sequence.

The tests use browser input, including Chromium touch emulation and Playwright field entry. The `?test` hook projects object coordinates and reports state. The tests compare camera position, quaternion and target, tool states, placements and the original canvas. Each additional tool is operated, parked, recalled and parked again. These are representative checks. Physical touchscreens, Safari, Firefox and every possible combination of inputs have not been tested.

The portable file is generated from these sources by [pack.py](pack.py). It includes Three.js r169 ([MIT](vendor/LICENSE)) and Lexend ([OFL](vendor/OFL.txt)).
