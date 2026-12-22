# Math Things. Tool Garden

The Garden has 56 Math Things. Fifty-four can sit in the eight floor docks. Zooming Number Line and the loose Place Value Blocks use the whole room. Docked and undocked instruments share one camera and the same world units.

Open **[Tool-Garden.html](Tool-Garden.html)** in a current browser with WebGL 2. The file contains the room, instruments, previews, font and Three.js. It works offline. No install, account or server is needed.

The Garden is also the site's front door. `python3 pack.py` writes two pages. `Tool-Garden.html` here holds everything in one file, for opening from a desktop or a USB stick. `../index.html` at the site root is a 2 KB page that loads the source files in this folder: the room first, then each tool when it is chosen. Its footer links to the app list at `apps/`. It needs a web server, so double-click the packed file instead. Repack after every Garden change so the packed file stays in step.

For the editable version, run this from the worktree root and visit [the local Garden](http://127.0.0.1:4193/).

```sh
python3 -m http.server 4193 --bind 127.0.0.1 --directory garden
```

## In the room

The room is for standing, Focus is for leaning in. The Garden opens with the docks out and the camera low enough to see where the floor meets the wall. A tool from the menu rises on the free dock nearest to facing you, and you stay where you are; you turn only if that dock is out of view. Tap the tool to lean in, and **Done** to stand back up in the same spot. [standing.js](standing.js) holds that view: on a wide screen the dock in front and its two neighbours, on a narrow one the dock in front. The light turns with you, so every dock looks the same. Panning, zooming or turning by hand makes the view yours until you press an arrow or the step-back button.

- **Summon** a tool with the four-tile button beside **Docks**, or by tapping or clicking the empty floor, and choosing a thumbnail. Choosing one that is already out turns you to it. The picker groups thumbnails by kind of object: Machines, Measuring, Number lines, Base ten, Fractions and Geometry. The grouping lives in [catalog.js](catalog.js). **G** opens the same picker from the keyboard.
- **Hide the controls** with one tap on empty floor. The math stays in place. Tap a loose tool to show its controls. On an occupied stackable dock, the exposed edge opens the add-tool picker; choose **Show dock controls** for the base tool’s controls. Tap empty floor again while the controls are hidden to open the picker. **Esc** closes the picker or hides controls.
- **Focus** by tapping a docked tool. The tool fills the available view in its own orientation. The other tools and docks fade out and stop receiving input. Dragging a piece directly in the room still edits it. Press **Done** at the top left or **Esc** to return to the exact previous view and selection. Your edits stay with the tool.
- **Move a whole tool** by dragging its four-arrow grip. Drag the round arrow to turn it in place. On an upright board, swipe that arrow sideways.
- **Lay a ruler against a line.** Let go of the Measure Bench near the Number Line, turned the same way, and it slides the last few centimetres so its 0 sits under the line's 0 and its edge rests against the tray, in front or behind. Either tool can be the one you move. Nothing is scaled, so the 10 cm mark meets the end of the first cube and 100 cm meets the end of the tenth: one cube is a decimetre.
- **Stack tools, anchor to anchor.** Let go of a tool near another, turned the same way, and it slides the last 20 cm so their anchors line up and the two rest edge to edge, one in front of the other. Lines, rulers, bars and grids are held at their zero, front-left ("zero is zero": Number Line, Measure Bench, Fraction & Decimal Space, Fraction & Decimal Tabletop, Fraction Bars, Volume Space, Exponent Understander, Multiple Stacks, Array Board, Division Board, Bar Model, Ten Frame, Rekenrek, Hundred Chart). The Dial, the Protractor, the Pan Balance's fulcrum, the Polygon Jig's middle, the middle of Fraction Pieces' row of circles and the Number Bond's whole (the bond's line of symmetry), the middle of the Liquid Volume counter and the middle of the Money drawer are held at their centre. Zero meets zero, pivot meets pivot, and a pivot meets a zero: a number line on the floor in front of the standing Array Board, the Protractor standing in front of The Dial at the same height, the Protractor's centre over the line's 0. Machines never stack (put a reference tool on the next dock), and the Zooming Number Line and Place Value Blocks stay loose. The table is `anchors.js`.
- **Several tools on one dock.** Tap the exposed edge of a stackable tool’s dock and choose **Add a tool to this dock**. The picker offers only compatible tools that aren’t already out, and puts the new tool in front of the group at its shared zero or pivot. **Show dock controls** still opens the base tool’s controls. You can also lay a loose tool against a docked one to join it: the pad grows to hold both, and when the dock turns or re-centres, the stack moves as one. Move a tool off the stack and the others stay put; if the first tool leaves, the next one keeps the dock.
- **Change the math** by dragging a bead, rail or piece. With controls visible, you can tap a printed Array Board cell directly, even when another tool is selected.
- **Step back** with the corners button beside **Docks**: first to where you were standing, then to a view of the whole ring.
- **Put a tool away** with its **×** or the **−** on its thumbnail. Bring it back from the picker. It keeps its work and heading, and returns to its spot if clear.
- **Move around like a map.** Drag empty floor with one finger or the left mouse button: the spot under your finger stays under it, and a quick flick glides. **Zoom** with a pinch or the wheel; the floor between your fingers stays put. **Turn** the room by twisting two fingers. **Tilt** by sliding two fingers up or down together. With a mouse, right-drag (or hold Shift or Ctrl while left-dragging) to orbit. Two fingers always move the room, even if the first one landed on a tool.
- **Zooming Number Line** starts at 1. Drag the metal bead or its flag. Spread two fingers over 1 or use the wheel to reveal tenths. The three colored bars open **Wall heights** at 100. Choose a height along the bottom, then use the curved arrow to return to the view you left. The target button and **Find bead** in the floor picker bring the current bead into close view.

Every fresh load begins empty. Tools keep their state for the life of this tab. Reloading starts a new room. Nothing is saved remotely or written to browser storage.

## Roster and provenance

The [reconciliation notes](RECONCILIATION.md) describe an earlier checkpoint. The current build starts with the 19-tool Garden at `a29316e` and the flagship finishes at `12db2b5`. The standalone apps, homepage and deployment setup are unchanged.

| Tool | Original source | Representative browser check |
| --- | --- | --- |
| Volume Space | [apps/volume-space/index.html](../apps/volume-space/index.html) | Pull three beads to 7 × 4 × 3, recall the same 84 cubes, type dimensions, group by place, separate layers, change modes |
| Array Board | [apps/array-architect-3d/index.html](../apps/array-architect-3d/index.html) | Build 8 × 6, enter 24, turn 4 × 6 into 6 × 4, use locks and a rail |
| Division Board | [apps/division-architect-3d/index.html](../apps/division-architect-3d/index.html) | Slide 16 into 4 rows, quotient 4 and remainder 0 |
| Bar Model 3D | [apps/bar-model-3d/index.html](../apps/bar-model-3d/index.html) | Cut at 8, undo, cover a part as unknown |
| Multiple Stacks | [apps/multiple-stacks/index.html](../apps/multiple-stacks/index.html) | Stack factors 2 and 3 on 6, reject 3 on 7 |
| Exponent Understander | [apps/exponent-understander/index.html](../apps/exponent-understander/index.html) | Compare 3⁴ = 81 with 3 × 4 = 12, expand both |
| Fraction & Decimal Space | [apps/fraction-number-line/index.html](../apps/fraction-number-line/index.html) | Drag to ¾, switch to 0.75 |
| Fraction & Decimal Tabletop | [apps/fraction-tabletop/index.html](../apps/fraction-tabletop/index.html) (built from this module by its build.py) | Drag two beads to 0.6 and 0.7 for 0.6 + 0.7 = 1.3; type 0.347 to see slabs, rods and thousandth cubes |
| Fraction Bars | [apps/fraction-lab/index.html](../apps/fraction-lab/index.html) | Tap 2/5 and compare exact and rounded matches |
| Fraction Pieces (circles only) | [apps/fraction-pieces/index.html](../apps/fraction-pieces/index.html) | Snap a half into a circle and add a whole |
| Partial Quotients | [apps/partial-quotients/index.html](../apps/partial-quotients/index.html) | For 156 ÷ 6, take 20, 5 and 1 groups, undo and type the last chunk |
| Fair Share | [apps/fair-share/index.html](../apps/fair-share/index.html) | Deal and regroup 457 ÷ 3 to 152 remainder 1 |
| Fair Share Estimate | [apps/fair-share-estimate/index.html](../apps/fair-share-estimate/index.html) | Regroup and deal 832 ÷ 26 as 3 tens and 2 ones per plate |
| Zooming Number Line | [apps/zooming-number-line/index.html](../apps/zooming-number-line/index.html) | Visit 1 through 1,000,000, return to both tools, find the bead, drag by tenths near the end of the rail |
| Number Line | [apps/number-line/index.html](../apps/number-line/index.html) | Separate whole-number bead and ticks |
| Ten Frame | [apps/ten-frame/index.html](../apps/ten-frame/index.html) | Fill and clear the frame |
| Rekenrek | [apps/rekenrek/index.html](../apps/rekenrek/index.html) | Slide the beads |
| Number Bond (Make 10) | [apps/number-bond/index.html](../apps/number-bond/index.html) | Put 3 in one part and 7 in the other, see the whole fill two rows of five and 3 + 7 = 10 turn green; take one back; hit the 15 cap |
| Hundred Chart | [apps/hundred-chart/index.html](../apps/hundred-chart/index.html) | Stroke teal chips down the 7s column (7, 17 … 97), plum across the forties, see 47 share both; cover 34; turn to 901–1,000 and back |
| Place Value Blocks | [apps/place-value-blocks-original/index.html](../apps/place-value-blocks-original/index.html) | Place, remove or tip blocks without leaving the shared room |
| Polygon Jig | [apps/quadrilateral-jig/index.html](../apps/quadrilateral-jig/index.html), grown to 3–8 sides | Build an equilateral triangle, lock a kite, make a regular hexagon and drag it bigger, use the labels-off quiz |
| Plates & Bags | [apps/plates-and-bags/index.html](../apps/plates-and-bags/index.html) | Deal counters onto plates, place sealed bags in whole groups and refuse an overflowing bag |
| The Dial | [apps/the-dial/index.html](../apps/the-dial/index.html) | Drag the minute hand through a full turn, measure elapsed time and compare parts of an hour |
| Addition Machine | [Shared machine](algorithm-machine.js) | Combine each column, fuse ten and carry into the next place, including 999 + 999 |
| Subtraction Machine | [Shared machine](algorithm-machine.js) | Break a hundred and a ten to subtract through the zero in 402 − 157 |
| Multiplication Machine | [apps/multiplication-machine/index.html](../apps/multiplication-machine/index.html) (2 × 2, flat), grown to 3 digits × 2 on an open area model: [multiplication-machine.js](multiplication-machine.js) | Work 134 × 26 cell by cell to 804 + 2680 = 3484, and 234 × 56 through ten thousand cubes to 13,104 |
| Protractor | [apps/protractor/index.html](../apps/protractor/index.html), redesigned | Turn the white arm to 40, add the brass arm at 70, read 40° + 30° = 70°, switch arms to rays |
| Pan Balance | [apps/pan-balance/index.html](../apps/pan-balance/index.html) | Balance the apple with 100 + 50 + 20 + 10 g of brass, and the liter bottle with 1 kg; move pieces between pans and back to the tray |
| Measure Bench | [apps/measure-bench/index.html](../apps/measure-bench/index.html), with real instruments | Stretch bar A to 6 in on the ruler, turn the ruler to read it in centimetres, put the meter stick behind a yardstick, pull the tape out past a metre, measure bar A in paper clips |
| Liquid Volume | [apps/liquid-volume/index.html](../apps/liquid-volume/index.html), with real-size glass for i-Ready grade 3 | Fill the liter measure at the faucet and pour it into the fish tank eight times (8 × 1 L = 8 L); fill the vase, jar and bowl and empty them into the 6-liter jug (2 L + 2 L + 2 L = 6 L) |
| Money | [apps/money/index.html](../apps/money/index.html), at real size for i-Ready grade 2 | Count 3 dimes, 3 nickels and 2 pennies to 47¢ and read 30¢ + 15¢ + 2¢ = 47¢; lay 20 nickels in one tray and a one-dollar bill in the other: $1 = $1; trade four quarters for a one; the shop button opens [Market Day](../apps/market-day/README.md), a two-player game with the same pieces |
| Balance Scale | [apps/balance-scale/index.html](../apps/balance-scale/index.html), as an equal-arm balance that weighs values | Put 5 + 2 on the left and 7 on the right and see the beam level and the pivot light turn green; ½ + ¼ + ¼ balances 1; set x = 3 so 2x + 1 balances 7; solve a Mystery x by building a guess |
| Place Value Cards | [apps/place-value-cards/index.html](../apps/place-value-cards/index.html) | Lay the 300, 40 and 2 cards and read 342 as the small cards cover the zeros; expand to 300 + 40 + 2; type 507.03 |
| Rounding Blocks | [apps/rounding-blocks/index.html](../apps/rounding-blocks/index.html), with true-size Place Value Blocks | Round 245 to the nearest hundred: the 2 flats stay, move 4 rods and 5 ones into the empty glass hundred and see 45 stop short of the dashed halfway line |
| Rounding Waves | [apps/rounding-waves/index.html](../apps/rounding-waves/index.html) | Type 245, round to tens and drop the ball: it lands balanced on the peak and the breeze pushes it into 250; 3.27 to tenths rolls into 3.3 |
| Line Up the Ones | [apps/line-up-the-ones/index.html](../apps/line-up-the-ones/index.html) | Slide 6, 193, 82 and 5 under 47 until every ones tile (with its stud) rests against the brass rail; load 23.4, 6.08, 105 and line up the decimal points |
| Decimal Order | [apps/decimal-order/index.html](../apps/decimal-order/index.html) | Deal five decimals, drag each into a row with its point in the same column, and order them; turn on ghost zeros to read 0.4 as 0.400 |
| Facts Table | [apps/facts-table/index.html](../apps/facts-table/index.html), on the Hundred Chart's tray | Lay teal chips on the doubles (0, 2, 4 … 20); tap the 5 on the edge to chip the whole 5s column; switch to × and see where the same facts land; cover 7 × 8 |
| Division Machine | [apps/division-machine/index.html](../apps/division-machine/index.html) | Pull the lever for 5 ÷ 2: five slabs go through the cutter and each tray gets 5/2; tap a tray and two halves fuse into each whole, 2 1/2; pour 3 litres among 5 tanks |
| Area Model | [apps/area-model/index.html](../apps/area-model/index.html) | Drag the top bead to 2/3 and the side bead to 3/4: the thirds tint the columns, the fourths tint the rows, and the outlined overlap is 6 of the 12 small pieces in a whole, 2/3 × 3/4 = 6/12 |
| Geoboard | [apps/geoboard/index.html](../apps/geoboard/index.html) | Tap the bin and a band hooks two pegs; pull a corner to another peg, pull the side to hook a new peg, slide the shape by its inside; the eye shows P = 10, A = 6 and the right angles |
| Pattern Blocks | [apps/pattern-blocks/index.html](../apps/pattern-blocks/index.html) | Tap the square's well twice and drag one square beside the other: it settles edge to edge; fill the hexagon outline with two trapezoids; tap a block and drag its bead to turn it 30° at a time; the eye shows its angles |
| Geo Lab | [apps/geo-lab/index.html](../apps/geo-lab/index.html) | Lines: tap two spots and join them, then tap the arrow beyond an end for a ray. Angles: tap the vertex, then 30° and 120° on the arc: 90°. Triangles: 60° at A and 60° at B close an equilateral triangle. Quadrilaterals: four corners on the alternating grid make a rhombus |
| Symmetry Fold | [apps/symmetry-fold/index.html](../apps/symmetry-fold/index.html) | Take the kite from its well: it is drawn across the crease; tap a metal tab and that half really folds over, so the kite's halves land on each other; turn the crease to 45° by its bead and fold again |
| Coordinate Grid | [apps/coordinate-grid/index.html](../apps/coordinate-grid/index.html) | Tap the crossing at (3, 4): a crimson bead drops dashed lines to 3 and to 4; drag it to (6, 2); the eye labels every bead with its pair; the join threads them left to right; four quadrants open −10 to 10 |
| Solids | [apps/solids/index.html](../apps/solids/index.html) | Tap the cube's well and drag the new cube onto the first: it stacks; drag it onto the cone and it slides off beside it; tap the cylinder to lay it on its side, and now it rolls |
| Cardinality Table | [apps/cardinality-table/index.html](../apps/cardinality-table/index.html) | Press + three times: three honey beads roll in to the first three places, and each one's count number flies to the middle of the table; the last one, 3, stays there as the total |
| Spinner & Dice | [apps/spinner-dice/index.html](../apps/spinner-dice/index.html) | Two dot cubes on a felt tray: tap one and it tumbles to a number; add a 4-part spinner and a 0–10 deck; Roll all uses every maker and the eye writes 1 + 3 + 4 + 8 = 16 |
| Color Sorter | [apps/color-sorter/index.html](../apps/color-sorter/index.html) | Drag each bead from the well into the tube of its colour (a wrong tube sends it back); once all are sorted, stand the tubes in the rack from fewest to most: green feet for right places, and the rack lights up when all are right |
| Pair Sorter | [apps/pair-sorter/index.html](../apps/pair-sorter/index.html) | Drag eleven beads into the pills two at a time: five gold pairs and one bead waiting alone; choose "one left over" and the pairs lay out in two rows with 2, 4, 6, 8, 10, +1 over them and 11 = 5 + 5 + 1 |
| Graph Builder | [apps/graph-builder/index.html](../apps/graph-builder/index.html) | Drag the red bar's white cap from 6 up to 14: it snaps to steps of 2; switch to the picture graph and the same counts stand as stamped pictures, a half picture for half of one |
| Line Plot | [apps/line-plot/index.html](../apps/line-plot/index.html) | Tap above 3/4 three times: three ✕ tiles stack there; turn on the box plot and the balance point and the record reads the median, IQR, mean and MAD |
| Algebra Tiles (Upper Garden) | [apps/algebra-tiles/index.html](../apps/algebra-tiles/index.html) | Tap the x well, then tap the green tile: it turns over to a red −x; lay a red unit on a yellow one and the zero pair leaves the mat |
| Inequalities (Upper Garden) | [apps/inequalities/index.html](../apps/inequalities/index.html) | Tap the open bead at 3 to fill it (x ≥ 3), tap the blue ray to turn it (x ≤ 3), drag the bead to −6 |
| Double Number Line (Upper Garden) | [apps/double-number-line/index.html](../apps/double-number-line/index.html) | Add two cuts in each space, then drag the glass reader to the first cut: the record reads 1 and 1 2/3, the unit rate for 3 to 5 |
| Nets (Upper Garden) | [apps/nets/index.html](../apps/nets/index.html) | Tap the 4 by 2 by 3 box and it opens flat into its net; the record adds the six faces: 8 + 8 + 12 + 12 + 6 + 6 = 52 |

### Measuring angles and mass

The **Protractor** is bead metal: a scale band one sixth of its radius wide, a baseline bar and a hub. Arms of black enamel, white enamel and brass turn about the hub. Each arm is exactly one degree wide; the body is five degree-widths deep. An arm at mark *d* fills the degree from *d* to *d* + 1, so the black arm starts flush on the baseline and the angle between two arms is the number of one-degree slices from one to the next. The angle between neighbouring arms is shaded. The ray switch carries every arm on past the arc; the angle does not change. Up to three arms show two angles and their sum. The radius (4) and centre match The Dial's face, so the two can later stand one in front of the other.

The **Pan Balance** keeps the standalone app's brass set (1 g to 1 kg, sheet weights below 10 g, knobbed cylinders above) and its five things to weigh, whose masses are never shown. Every piece is real size at one unit = 10 cm: the brass is solid brass, and the water bottle holds exactly one liter (one unit cube) of water, so it weighs exactly 1 kg. Each piece has an invisible pad a fingertip wide, so the smallest sheets are still easy to pick up. Drag a piece from the tray onto a pan, between pans, or back to the tray. A tap puts a thing to weigh on the left and brass on the right. The record reads only the brass on each pan. Pieces fill a pan's floor in rows, then a layer on top; a pan is full at 14 pieces or when a pile would reach its hangers.

`node garden/tests/protractor-balance.mjs` checks both models and their direct manipulation without a browser.

### Weighing equality

The **Balance Scale** is an equal-arm balance that weighs values, not grams: the beam leans toward the side worth more, 12° at most, and levels only when both pans hold the same amount, when the light at the pivot turns green. It teaches the equal sign as "the same amount as". Six sets of pieces, as in the original app:

- **Numbers**: tiles of 1, 2, 5 and 10.
- **Money**: pennies to quarters and $1 to $20 bills, at their real size.
- **x**: the same tiles and x tiles. The teacher sets x with − and +; the tiles never show it.
- **Fractions**: circle pieces from a whole down to twelfths, in the Garden's fraction colours. Sums are exact, so ½ + ⅓ + ⅙ balances 1.
- **Decimals**: a whole cube, tenth flats and hundredth rods in place-value colours.
- **Mystery x**: a balanced equation is set on locked pans (x + 3 = 7, 2x = 12, 2x + 1 = 9 at level 3). Build a guess for x on the guess plate from 1, 2, 5 and 10. x is worth the guess, so the beam levels only at the answer, and the record writes the check (4 + 3 = 7). The level button cycles 1 to 3.

Tap a pan to choose where pieces go (it glows blue), then tap pieces in the tray, or drag a piece onto either pan. Tap a piece on a pan to take it off; drag it to move it to the other pan. The eye writes each side's total and the comparison (7 < 10, 3/4 = 3/4). **←** and **→** choose the pan; **1**, **2**, **5**, **0** (for 10) and **X** add a piece; **Backspace** takes the last one off; **Enter** deals a new mystery. It stacks at its knife edge, like the Pan Balance. `node garden/tests/balance-scale.mjs` checks the exact sums, every mystery puzzle and the direct manipulation without a browser. The original app stays at `apps/balance-scale/`.

### Measuring liquid volume

**Liquid Volume** is a counter with a steel sink, a faucet and eight glass containers, every one its real size at one unit = 10 cm, so a unit cube holds one liter. The **liter measure** is that cube in glass: 10 cm inside every way, full at its brim, with a line every 100 mL and 1 L printed at the top. The **water bottle** is the Pan Balance's bottle, a liter that weighs a kilogram. The rest hold what their shapes say and are not marked: a 300 mL mug, a tall vase, a square jar and a wide bowl that each hold 2 liters, and a fish tank 40 cm long that holds 8. The **6-liter jug** widens toward the top, so its liter lines, numbered 1 to 6, crowd together as they rise, as on a real jug.

The set follows i-Ready's grade 3 Lesson 28, Liquid Volume (3.MD.A.2), which works in whole liters with a 1-liter measuring container: see one liter in containers of different shapes, estimate the tank from how much of it one liter fills (an eighth), then check liter by liter, and fill three unmarked 2-liter containers before emptying them into a marked 6-liter one. The original app's spoons and 250 mL cup are grade 4 milliliters and stay in the original.

- **Fill**: tap a container to set it in the sink (tap again to put it back). Tap the faucet's lever to fill it to the brim, or hold the lever to run water. The fish tank is too big for the sink.
- **Pour**: drag a container and hold it still over another's mouth. It leans and pours from its lip until it is empty or the other is full; carried past on the way, it spills nothing. Over the empty sink it pours down the drain. Let go on bare counter to leave it there; let go on another container and it goes back.
- **Record**: the eye floats each container's amount over it and writes what went into the container last poured into, since it was last empty: 1 L + 1 L + 1 L = 3 L, 8 × 1 L = 8 L once there are many equal pours, 6 L − 2 L = 4 L. Refilling at the faucet doesn't take the record away from a container that still holds water.

Arrow keys choose a container and **Shift** with them chooses where it pours; **P** pours, **D** pours it down the drain, **Enter** puts it in the sink or back, **F** runs the faucet. The set stacks at the middle of its counter, like the Pan Balance. `node garden/tests/liquid-volume.mjs` checks every capacity, the liter-by-liter tank, the 6-liter jug and the direct manipulation without a browser. The original app stays at `apps/liquid-volume/`.

### Counting money

**Money** is a cash drawer that never runs out and two felt counting trays in front of it, one for each person in a word problem. Every piece is its real US size at one unit = 10 cm: a penny is 19.05 mm across, a nickel 21.21, a dime 17.91 and a quarter 24.26; every bill is 156 by 66.3 mm. The coins carry their real wording (ONE CENT, FIVE CENTS, ONE DIME, QUARTER DOLLAR) and simple emblems, with no portraits; the bills carry their amount in the corners and the middle, tinted as real notes are. Small things stay small: zoom or Focus to read a coin.

The set follows i-Ready's grade 2 Lesson 10, Solve Word Problems Involving Money (2.MD.C.8): name and value pennies, nickels, dimes, quarters and $1, $5, $10, $20, $50 and $100 bills; count like coins by fives and tens (20 nickels, 10 dimes and 4 quarters are each $1); sort mixed coins greatest first and count on; and solve two-step problems with bills ("Rolando has two $20 bills and a $5 bill; now he has as much as Tyler's $100").

- **Lay money**: tap a compartment to lay one piece in the tray you last touched, or drag a piece out to where you want it. Pieces of a kind make a row, each new row under the last: ten coins (four quarters, so a full row of quarters or of dimes is a dollar) or ten bills fanned so each corner number shows. Drag a row by any piece; the last piece of a row comes off by itself. Let a piece go at the end of a row of its kind and it joins it.
- **Trade at the drawer**: drop a piece or a row on another compartment and the drawer makes change, as a cashier would: five pennies on the nickels come back a nickel, four quarters on the ones a one-dollar bill, a one on the dimes ten dimes, a one on the pennies a hundred pennies in ten rows. If they can't make exactly that amount (a quarter on the dimes) the drawer won't take it and the piece goes back. Dropped on its own compartment, it goes back in the drawer.
- **Sort** lays each tray out greatest first, row under row, the way the lesson counts.
- **Record**: the eye floats the count-on over every piece, greatest first (25¢, 50¢, 60¢, 70¢, 75¢, 76¢), and writes the groups (30¢ + 15¢ + 2¢ = 47¢), or, with money in both trays, compares them (47¢ < $1, $1 = $1).

**←** and **→** choose a compartment, **Shift** with them chooses a tray, **Enter** or **Space** lays one piece, **Backspace** takes one back, **S** sorts. The drawer and its two mirrored trays stack at the drawer's middle, like the Pan Balance. `node garden/tests/money.mjs` checks the sizes, the arithmetic, the trades and the direct manipulation without a browser. The original app stays at `apps/money/`.

### Measuring length

The Garden's scale is one unit to the decimetre, 10 cm, so a unit cube holds one litre (Will, Dec 19). The **Measure Bench** is true to that scale: a 12-inch steel ruler is 3.048 units long, a birch yardstick 9.144, a maple meter stick with brass end caps 10, a yellow steel tape pulls out of its case from 30 cm to 3 m, and a row of thirty standard paper clips (3.2 cm each) lies end to end, with no gaps or overlaps, for measuring in a non-standard unit. Every instrument's zero sits at the tool's front-left corner. The ruler and the tape carry inches on one edge and centimetres on the other; the turn button puts the other edge against the bars. The yardstick prints eighths, the ruler and tape sixteenths, and the metric scales millimetres; bars against the paper clips stop on whole clips; feet and tens of centimetres are numbered in red.

Up to three enamel bars lie behind the instrument, starting at zero. Drag a bar's end to stretch it, or its middle to slide it off zero; ends stop on the front instrument's finest mark. A second instrument lies behind the bars and reads them in the other system, so a yard and a metre can be compared directly. The record reads each bar to the nearest mark on each instrument, with ≈ when it falls between marks and > when it runs past an instrument's end. Pull the tape by its case. It will not retract past a bar that only the tape reaches.

`node garden/tests/measure-bench.mjs` checks the scale, the readings and the direct manipulation without a browser.

### Building polygons

The **Polygon Jig** (once the Quadrilateral Jig) is an enamel frame on an upright frosted board, 18 units by 10.4 at one unit = 10 cm. The grid is one unit and its lines cross at the middle of the board, which is the tool's origin and its anchor in the room. Six outlines choose the number of sides, a triangle to an octagon; **−** and **+** do the same from the keyboard. Each side count keeps its own frame and locks while you visit the others.

- **Triangles** lock two or three equal sides or angles, one right angle or one obtuse angle.
- **Quadrilaterals** lock one or two pairs of parallel sides, a kite's two pairs of equal neighbouring sides, all sides equal, or all right angles.
- **Pentagons to octagons** lock all sides equal (equilateral), all angles equal (equiangular), or both, which makes the regular polygon. A regular frame turns and grows about its own middle as you drag a corner. An equiangular frame keeps every side's direction and stretches the sides. An equilateral frame keeps its sides equal and lets the angles go.

The newest lock wins, the marks on the frame match the icons on the buttons, and a locked frame stops at the edge of the board. Random Shape deals a side count evenly, then a kind of that polygon, with the name hidden until the teacher shows it.

`node garden/tests/polygon-jig.mjs` checks the solver and the tool without a browser; `node garden/tests/quadrilateral-jig-model.mjs` checks the triangle and quadrilateral locks.

### Making 10

The **Number Bond** is part, part, whole on a porcelain desk: a glazed whole dish with a dark rim, two part dishes joined to it by enamel bond bars. Tap a part to put a counter in it, red on the left, silver on the right, the same enamel counter as Plates & Bags. Its twin drops into the whole at the same moment, so the whole always holds both parts together, reds first. Every dish fills in rows of five, like a five-frame, so 10 in the whole is two full rows over a faint 10 printed on its floor. At 10 the record (a + b = 10) turns green; screen readers hear "3 and 7 make 10". Tap a counter, or drag it out of its dish, to take it back; its twin leaves the whole. Fifteen in all is the most, as in the original; one more and the part shakes. **←** and **→** add to a part and **Backspace** takes back the last one. The bond is symmetric, so it stacks at its middle, like The Dial.

`node garden/tests/number-bond.mjs` checks the tool without a browser; `number-bond.test.mjs` works it with real mouse and touch. The original app stays at `apps/number-bond/`.

### Counting to a hundred

The **Hundred Chart** is 1 to 100 on a metre-square aluminium tray: a hundred porcelain tiles, one Garden unit apart, so column *c* spans *c* − 1 to *c* exactly like cube *c* of the Number Line. Lay the Number Line in front, zero to zero, and its seventh cube sits under 7, 17, 27 … 97. Ten more is one row nearer, one more is one step right. A dark groove runs between the fifth and sixth rows and columns, and the tens column is printed bold, so fives and tens show without breaking the pitch.

- **Chips**: choose teal, plum or gold and tap a number, or drag across numbers. A stroke that starts on a number without that chip lays it on every number it crosses; one that starts on it lifts. Chips are translucent enamel, so the number shows through. Two or three colours on one number share the chip as wedges.
- **Covers**: brushed-metal lids hide a number to predict ("what is under 34? what is just below it?"). A covered number takes no chips until its cover comes off.
- **Hundreds**: **‹ ›** turn to 101–200 and on to 901–1,000. Each hundred keeps its own chips and covers.
- **Counts**: the eye shows how many numbers carry each colour, and how many share. Clear takes everything off every page.

Arrow keys move a blue ring, **Space** lays or lifts there, **1**–**4** choose a chip or the cover, **Page Up** and **Page Down** turn the hundred. It stacks at its zero, the left edge of the first column. `node garden/tests/hundred-chart.mjs` checks the tool without a browser. The original app stays at `apps/hundred-chart/`.

### Place value cards

**Place Value Cards** are Montessori cards on a desk with a rail and a brass decimal point. Each card is one digit and its zeros in its place's colour, millions to thousandths (300 is a gold card reading 3 0 0). On the rail every whole card's right end meets the decimal point, so a smaller card lies on a bigger one and covers its zeros: 300, 40 and 2 read 342. Tenths to thousandths start at the point (a hundredths card reads 02 there). **Expand** pulls the cards apart into rows that keep their places, the way the expanded form is written, with + beside each row: 300 + 40 + 2, and 0.3 and 0.02 show their leading 0 and point.

The place buttons choose which nine cards wait in the drawer in front of the desk, as the original's tabs did. Tap a card to lay it on the rail, or drag it there; a card already in that place goes back. Drag a card off the rail to leave it loose on the desk; drag it back, or tap it, to snap it into its place. Tap a laid card to put it away. Type a number (up to 9,999,999.999) and press Enter to lay its cards. **Aa** names each place on the desk, and the eye writes 300 + 40 + 2 = 342. Digits **1**–**9** lay that card, **←** and **→** choose the place, **E** expands and **Backspace** takes the smallest card off. It stacks at its decimal point. `node garden/tests/place-value-cards.mjs` checks the cards and the overlay without a browser. The original app stays at `apps/place-value-cards/`.

### Rounding

**Rounding Blocks** asks whether a number is more than half of the next place up. The number waits on a mat as the Garden's own Place Value Blocks at their true size, highest place on the left; each smaller place's column sits a step nearer the viewer, so a standing flat never hides the rods and ones. Choose the place to round to (10 to 100,000; places above the number are off) and the frame at the end of the mat is that place, empty: a glass rod, flat, cube, big rod or big flat, scored into its ten sections, with a dashed halfway line all the way round. Tap or drag the smaller blocks into it. Larger blocks pack first and each fills exactly its own share, so nothing straddles a section. Blocks at or above the rounding place stay on the mat and shake. The halfway line never says which way the number goes; the student decides. The eye writes how much is in the frame (45 of 100, half is 50). Type a number up to 999,999. **Enter** moves the next block in, **Backspace** takes the last one out, and the reset button puts every block back on the mat. It stacks at its zero, the mat's front-left. `node garden/tests/rounding-blocks.mjs` checks the packing for every frame and the direct manipulation without a browser. The original app stays at `apps/rounding-blocks/`.

### Rounding as rolling downhill

**Rounding Waves** is a brushed-metal track shaped like a wave. Its valleys sit on the multiples of the place you round to (thousands down to hundredths) and its peaks halfway between, and it always shows one whole interval, from the valley below the number to the one above, with half a wave on each side; a stripe down the track takes the place's colour. Type a number and a bead carrying it hovers over its spot. Drop it (the button, **Enter**, or a tap on the bead) and it lands on the slope and rolls into the nearest valley, which is the rounded number: 245 → 240 or 250. A number exactly halfway lands balanced on the peak, and a breeze pushes it forward, as in the original: halfway rounds up. A multiple is already resting in its valley. The record writes 245 → 250 and why. **←** and **→** change the place. The track is symmetric, so it stacks at its middle peak. `node garden/tests/rounding-waves.mjs` checks the track and the rounding without a browser. The original app stays at `apps/rounding-waves/`.

### Lining up the ones

**Line Up the Ones** is a tray of lanes, nine digit cells across (one Garden unit each, so column *c* spans *c* to *c* + 1 like the Number Line's cubes). Each number is a strip of enamel digit tiles in its places' colours; the ones tile carries a small stud and a brass point sits before any tenths. The back lane holds the reference number, fixed with its ones in the sixth column, and a brass rail runs down the tray just right of that column, where the decimal point goes. Every other strip starts out of line. Drag a strip along its lane (it lands on a whole column and never slides off the tray), or tap it to nudge it a column toward the rail, until its ones sit against the rail; the record counts how many are lined up. The supports from the original's teacher panel are buttons: the rail, place colours, column guides, marked ones and a magnet that pulls a strip home when it is within half a column. New set deals one of the original's twelve sets; type your own (23.4, 6.08; 41, 7.5, with a set per line or semicolons) and New set steps through them. **↑** **↓** choose a strip, **←** **→** slide it, **N** deals a new set. It stacks at its zero, the front-left of the tray. `node garden/tests/line-up-the-ones.mjs` checks every starting set and the direct manipulation without a browser. The original app stays at `apps/line-up-the-ones/`.

### Ordering decimals

**Decimal Order** is a board of five rows, fifteen one-unit columns, with a table in front where five decimal cards are dealt (hundreds down to thousandths, all different). Each card is white enamel with one digit a column and the decimal point in a column of its own. Drag a card into a row at any column: the student lines the points up and puts the rows in order. A row that is taken slides the cards below it (or above, when there is no room below) along to make room, as in the original; drag a card off the board to put it back on the table. A tap on a waiting card lays it in the first empty row with its point in the middle column; a tap on a laid card sends it back. **Ghost zeros** print faint zeros out to hundreds and thousandths beyond each card, and **place colours** tint each digit. Type a decimal (up to three digits each side, eight cards at most) and press Enter to add a card. **D** deals, **0** shows ghost zeros. It stacks at its zero, the front-left of the board. `node garden/tests/decimal-order.mjs` checks the cards, the dealer and the row shuffling without a browser. The original app stays at `apps/decimal-order/`.

### Facts to 10 + 10 and 10 × 10

The **Facts Table** is the Hundred Chart's sibling: 0 to 10 each way on an aluminium tray, one porcelain tile a Garden unit, so column *c* spans *c* to *c* + 1. Each tile holds *r* + *c*, or *r* × *c* when the sign button switches to ×; the chips stay put, so a pattern can be seen in both tables. The numbers being added or multiplied sit on a brushed-metal edge a step out, 0–10 along the back and down the left, with the sign in the corner, and a dark groove runs after the 5s. Choose teal, plum or gold and tap or drag across facts (a stroke that starts on a fact without that chip lays it, one that starts on it lifts), or lay brushed-metal covers to hide a fact and recall it; a covered fact takes no chips. Tap an edge number to lay the chip along its whole row or column, and again to lift it. The eye counts each colour. Arrow keys move a blue ring, **Space** lays or lifts, **1**–**4** choose, **X** switches the table. It stacks at its zero, the left edge of the 0 column. `node garden/tests/facts-table.mjs` checks the tool without a browser. The original app stays at `apps/facts-table/`.

### A fraction is a division

The **Division Machine** shares *a* wholes among *b* people (*a* from 1 to 12, *b* from 1 to 9). The wholes wait on a shelf behind an enamel housing; pull the lever (or the play button, or **Enter**) and they go through one at a time: each slides to the hopper and drops in, the cutter flashes across the window, and *b* equal pieces ride the glass chutes, one to each person's tray. The big ledger on the front counts the wholes as they go (1/2, 2/2 … 5/2), and each tray is labelled with what it holds. After all *a* wholes every tray holds *a* pieces of 1/*b*: *a*/*b* each, and the record writes 5 ÷ 2 = 5/2. When a tray holds *b* pieces or more, tap it (or press **R**) and every tray fuses *b* pieces back into a whole: 5/2 = 2 1/2. Four kinds of whole, as in the original: slabs, pucks (whose pieces are wedges), rods and water, a litre poured out evenly into glass tanks with litre lines (3 ÷ 9 = 3/9 = 1/3; the original's cup-by-cup simplifying animation is left to the app). It is a machine, so it never stacks. `node garden/tests/division-machine.mjs` checks the sharing and the regrouping without a browser. The original app stays at `apps/division-machine/`.

The **Area Model** multiplies two fractions as an area. A porcelain mat holds a unit square in a metal frame with three more wholes beside it, so each factor can run from 0 to 2. A whole is as long as the Fraction Bars' whole bar (a one-litre bar, about 41 cm), so the two tools share one whole. The first factor rides a steel bead along the back track and tints whole columns; the second rides the left track and tints whole rows, each in its fraction colour. Every cut of each factor runs across the mat, the wholes are marked heavier, and where the two tints cross a dark band outlines the product. Drag a bead from cut to cut, or tap a point on the mat to send both beads there; ‹ and › cut each whole into fewer or more parts (halves to twelfths, as in the original), and the bead keeps as close as it can to where it was. The arrow keys move a bead one cut, and **Shift** with an arrow changes the cuts. The eye shows the factors by their beads and the product under the mat (2/3 × 3/4 = 6/12; tenths read as decimals, 0.3 × 0.7 = 0.21). Its zero is the unit square's back-left corner, where both factors start. `node garden/tests/area-model.mjs` checks the factors, the cuts and the product without a browser. The original app stays at `apps/area-model/`.

The **Geoboard** is a brushed metal plate with an 11-by-11 grid of aluminium pegs one Garden unit (10 cm) apart, so it is a ten-by-ten board of unit squares, a metre across. Up to six rubber bands wait in the bin at the front, in the original's colours. Tap the bin (or **+**, or **N**) and a band hooks two neighbouring pegs near the middle; or pull a band out of the bin straight to a peg. Pull a band's corner to another peg; pull the band itself and it hooks a new peg between two corners; hold the inside and slide the whole shape. Off the plate a corner stretches toward your finger and lands on the nearest peg. Double-tap a corner to unhook it, and pull a band back over the bin to put it away. The eye floats each band's measures just above the peg heads: its perimeter when every side runs along the grid, its area in halves (A = 4½), the length of a straight two-peg band, and a square mark in each right angle. Keys work on the band you touched last: the arrows move it a peg, **Enter** picks a corner (the arrows then move that corner), **Escape** lets go, **+** hooks a new corner, **Delete** unhooks a corner or takes the band off, and **Tab** moves to the next band. Its zero is the front-left peg. `node garden/tests/geoboard.mjs` checks the bands, the bin and the measures without a browser. The original app stays at `apps/geoboard/`.

**Pattern Blocks** are the six classic blocks, cut with one shared edge of one Garden unit (10 cm), so the orange square is the Geoboard's unit square and the blocks are thick enough to pick up. A porcelain mat has six wells along its front holding a little stack of each: the yellow hexagon, red trapezoid, blue rhombus, green triangle, orange square and tan rhombus, in the original's colours. Tap a well (or press **1** to **6**) and a block comes out in a free spot on the mat, picked; or pull one straight out of its well. Let go of a block near another, or near an outline, and it settles corner to corner, the move that lines up the most corners winning; a block never rests on top of another or across an outline's rim, and one let go there slides back. Tap a block for its turning bead and drag the bead to turn the block in 30° steps; press and hold a block, then drag, to lift its whole design. Pull a block back over the wells to put it away. ‹ and › change the outline engraved in the middle of the mat: hexagon, large triangle, large rhombus, large square, large hexagon, star, six designs of hexagon cells (flower, butterfly, comet, crown, lightning, branching crystal), staircase and bridge, each built from whole blocks as in the original. The eye marks the picked block's angles at its corners (120°, 60°, 90°, 30°, 150°). Keys work on the picked block: the arrows slide it a quarter edge (**Shift** a whole edge, **Alt** its whole design), **R** turns it (**Shift+R** the other way), **Delete** puts it away, **Escape** lets go, and **Tab** picks the next block. It is symmetric, so it is held at the middle of the mat, where every outline is centred. `node garden/tests/pattern-blocks.mjs` checks the blocks, the outlines, snapping and turning without a browser. The original app stays at `apps/pattern-blocks/`.

**Geo Lab** keeps the original's four free workbenches on one porcelain drafting card, chosen by name (or **1** to **4**), each keeping its work while you visit the others; grid points are one Garden unit (10 cm) apart. **Lines**: an 11-by-7 dot grid. Tap a spot for a point; tap a point, then another, and a rod joins them, a segment. With an end picked, a blue arrow waits beyond it: tap it and that end runs on to the card's edge, a ray, and with both ends, a line. Where two segments cross, a green point glows. **Angles**: a protractor engraved on the card, 0° on the left. Tap the vertex, then the arc, for a ray to the nearest 5°; do it again for a second ray. The wedge between them is tinted blue (acute), purple with a square corner (right) or green (obtuse) and the degrees always read along the card's back edge. Drag a ray's bead along the arc to move it, or tap the bead, then the arc. **Triangles**: a fixed base AB, five and a half units long. Tap A and a protractor appears there; tap or drag on its arc for the angle at A, and the same at B. Where the rays meet is C, with each corner's angle marked inside it. **Quadrilaterals**: a grid whose rows alternate by half a unit, √3/2 apart, so rectangles and 60° rhombuses both fit. Place up to four corners, A to D, join them, and the closed shape is tinted, with matching ticks on equal sides. The eye adds the names and marks: segment, ray or line on each figure; acute, right angle or obtuse; the triangle's names by sides and by angles with its sum (Scalene Acute: 60° + 45° + 75° = 180°, or 100° + 90° = 190° when the rays never meet); the quadrilateral's most specific name (square, rectangle, rhombus, parallelogram, trapezoid, kite) with its right angles and parallel sides marked. Its zero is the front-left grid point. `node garden/tests/geo-lab.mjs` checks all four benches without a browser. The original app stays at `apps/geo-lab/`.

**Symmetry Fold** is a square sheet of paper, 60 cm across, on a drafting board, with a crease through its middle. Draw on it in pencil, or tap one of the six wells in front (square, rectangle, equilateral triangle, right triangle, parallelogram, kite; or **1** to **6**) and that shape is drawn across the middle of the crease. Tap a metal tab on a half's outer edge (or the fold button, or **F**) and that half really turns over the crease, through upright, until it lies on the other half; drag the tab to fold it part way. The paper is thin, so a folded half's marks show faintly through its back. While the sheet is flat, the beads at the crease's ends turn it in 15° steps (or **[** and **]**). Pencil on a folded-over half goes on its back, so unfolding shows the mirror image, as in the original. The hand slides shapes, and one let go near the middle settles there. The dot grid button adds a 20-by-20 grid, **Ctrl+Z** takes back the last pencil stroke, and the reset button starts a new sheet. It is symmetric, so it is held at the middle of the sheet, where the crease turns. `node garden/tests/symmetry-fold.mjs` checks the crease, the fold, the pencil and the shapes without a browser. The original app stays at `apps/symmetry-fold/`.

The **Coordinate Grid** is a ceramic tile on the floor, ruled one Garden unit (10 cm) to a square with every fifth line heavier, and two dark axes, the number lines that meet at 0. Tap a crossing to set a crimson bead there (up to thirty); tap a bead to take it off; drag a bead to another crossing to move it. The bead in hand drops dashed lines to each axis, so its pair can be read off them. The eye labels every bead with its pair, (3, 4), and the join threads the beads with a blue rod from left to right, so a pattern reads as a path. The grid grows to 0–20, or opens to four quadrants, −10 to 10 on both axes, with the numbers riding inside the grid beside the axes; as in the original, it won't change size out from under a bead. The arrows move a blue ring from crossing to crossing, and **Space** or **Enter** sets or takes off a bead there. Its zero is the origin, where the axes meet. `node garden/tests/coordinate-grid.mjs` checks points, pairs, the join and the sizes without a browser. The original app stays at `apps/coordinate-grid/`.

**Solids** puts the original's six enamel solids in wells along the front of a ceramic mat: cube, box, sphere, cylinder, cone and square pyramid. The cube is a Garden unit cube, a litre, and the others keep their sizes beside it. A cube, a cylinder and a cone start on the mat. Tap a well (or **1** to **6**) and that shape comes out in the first open spot along the front; up to ten shapes. Drag a shape to move it; round shapes turn as they go, the sphere any way and a cylinder on its side only across its length. Tap a shape to tip it onto its side or stand it back up, with a little hop (the sphere just turns). A shape let go on a flat top stacks there (a cube, a box, an upright cylinder); over a round or pointed top it slides off beside it. Pull a shape back over the wells to put it away. The arrows slide the shape touched last, **Space** tips it and **Delete** puts it away. It is held at the middle of the mat. `node garden/tests/solids.mjs` checks stacking, rolling, tipping and the wells without a browser. The original app stays at `apps/solids/`.

The **Cardinality Table** is a low round wooden table with places set around it, 1 to 20 (ten to start). Each press of + (or a tap on an empty place, or **+**, **↑**, **Space**) seats one honey bead in the next place, starting at the far side and going round clockwise: the bead rolls in from the side of the room with little hops, then its count number lifts from its place and flies to the middle of the table, where it becomes the total. The last number counted is how many. Press − (or tap a bead) and the last bead rolls away and the total steps back; the reset button lifts every bead off at once and the total reads 0. The place buttons (or **[** and **]**) add or take away places, never fewer than the beads already seated. As in the original, a press while a bead is still on its way is ignored. It is held at the middle of the table, where the total rests. `node garden/tests/cardinality-table.mjs` checks the beads, places and total without a browser. The original app stays at `apps/cardinality-table/`.

**Spinner & Dice** is a felt tray with a wooden rim holding up to four number makers, two dot cubes to start; the tray grows and shrinks with the makers on it. A **number cube** (a 12 cm foam die) tumbles and lands showing its number on top: dots 1–6, or numerals 1–6, 4–9 or 0–9. A **spinner** of 2 to 10 coloured sections (four to start) spins its arrow a few whole turns and stops inside a section, never on a line. A **deck of cards** (0–10, 0–20, 1–100 or 1–120) deals its top card face up beside it, the stack thinning as it goes, and an empty deck is shuffled again. Tap a maker to use it (or **1** to **4**); the ‹ and › knobs on its plate step through its settings and × puts it away; the buttons above add a spinner, a cube or a deck. Roll all (or **Space**) uses every maker at once, and the eye writes the numbers and their sum on the felt, 1 + 3 + 4 + 8 = 16. The reset button starts over with two cubes. It is held at the middle of the tray. `node garden/tests/spinner-dice.mjs` checks the makers, their settings and the sum without a browser. The original app stays at `apps/spinner-dice/`.

The **Color Sorter** is a ceramic dish with a well of mixed glass beads in the middle and a ring of clear tubes around it, one for each colour, each standing on a coloured foot. Drag a bead into the tube of its own colour and it drops in and stacks; a bead let go anywhere else rolls back into the well. When every bead is sorted, the tubes come free: stand them in the wooden rack beside the dish, from fewest to most. A tube in its right place glows green at the foot and a wrong one red (tubes with equal counts can swap); a tube dropped between two others makes room, and the rest close up. When all are right the feet light gold one after another, and the tubes in the rack make a bar graph of the sort. The buttons above set 3 to 5 colours and 6 up to seven beads a colour (16 to start), each change mixing a new round; the reset button (or **R**) mixes a new round as it is. It is held at the middle of the dish. `node garden/tests/color-sorter.mjs` checks the sorting, the rack and the settings without a browser. The original app stays at `apps/color-sorter/`.

The **Pair Sorter** is a porcelain mat with a dish of crimson beads in the middle (1 to 20, eleven to start) and a ring of ten pair pills, each with two dimples. Drag the beads into the pills, two to a pill; a full pill glows gold and holds its pair, and a bead let go away from the pills goes back to the dish. When every bead is sorted (with an odd count, the last one has to wait alone in a pill), two plaques rise in front of the mat, drawn as in the original: two even rows of dots (all paired), or rows with one dot left over. Choose the right one (or **E** or **O**; a wrong choice just buzzes) and the pairs lay out in two rows on a wooden board, one bead of each pair above the other, with the leftover on a yellow dock beside them, the skip count over the columns (2, 4, 6 … and +1 over the leftover), and the sentence 11 = 5 + 5 + 1 below. Once everything is sorted the rows button (or **Space**) lays the pairs out directly. The bead buttons change the count, and the reset button (or **R**) starts over. It is held at the middle of the dish. `node garden/tests/pair-sorter.mjs` checks the pairing, the choice and the rows without a browser. The original app stays at `apps/pair-sorter/`.

**Graph Builder** stands enamel bars on a base in front of an upright board ruled in ten steps, with the scale printed up its axis (6, 9, 3 and 5 to start, as in the original). Each column is a category, told apart by colour and by the stamp on the metal plate at its foot: circle, square, triangle, star, diamond, heart. Drag a bar's white cap up or down (or tap a height in its column); it snaps to whole steps, or half steps when half of the scale is a whole number. The buttons above change what a step is worth (1, 2, 5 or 10; a scale that can't hold what is graphed is refused) and how many columns there are (2 to 6), and a key on the base reads "one step = 2". The picture view stands one stamped picture per step up each column, and a half picture for half of one. The eye writes each column's count above it. **←** and **→** move the blue ring from column to column, and **↑** and **↓** raise and lower that column. Its zero is the axes' corner. `node garden/tests/graph-builder.mjs` checks the bars, pictures, scales and columns without a browser. The original app stays at `apps/graph-builder/`.

**Line Plot** lays a steel number line on a ceramic strip, 0 to 2 in fourths to start, for data in fractions of a unit. Tap above a tick and a stamped ✕ tile stacks there (twelve at most); tap the top tile of a stack to take it off. The buttons above cut the line into wholes, halves, fourths or eighths and stretch it from 0 to 1 up to 0 to 20; the line stays the same length, so ticks and tiles get closer as it grows, and a change that would leave a mark off a tick is refused. The box-plot button lays a box plot flat in front of the numbers (whiskers to the ends, a box from quartile to quartile, a bar at the median), and the fulcrum button sets a red wedge pointing up at the mean, the balance point. The record button writes how many marks, their total and the range, then the median and IQR or the mean and MAD when those are on. **←** and **→** move the blue ring along the ticks; **Space** or **↑** adds a mark there and **↓** or **Delete** takes one off. Its zero is 0 on the line. `node garden/tests/line-plot.mjs` checks the marks, cuts, lengths and statistics without a browser. The original app stays at `apps/line-plot/`.

**The Upper Garden.** The grade 6 and 7 tools, Euclid's Playground and the Puzzle Cube run on the same engine but stay off the main menu (Will, Dec 22). Add `?upper` to the Garden's address (app.maththingsedtech.com/?upper, or Tool-Garden.html?upper) and their sections come first in the picker, ahead of everything in the main Garden, and the wordmark reads "Math Things. Upper Garden". Without it they don't show. They're listed in `upperSections` in catalog.js.

**Algebra Tiles** (Upper Garden) lays a porcelain mat with three wells in front of it. The yellow unit tile is 1 by 1 (5 cm, half a Garden unit); the green x tile is 1 by x, with x = 3.4 units so it can't be counted out in ones; the blue x² tile is x by x. Every tile is red underneath. Tap a well and its tile comes out onto the mat in rows (x² on the left, x in the middle, units on the right), or pull one out to where you want it; pull a tile back to the wells to put it away. Tap a tile and it turns over to its opposite. Lay a tile across its opposite (the same kind, the other colour) and the zero pair leaves the mat; laid on a twin, it just rests on top. The equation-mat button sets a steel equals bar down the middle and reads the two sides as an equation. The eye writes the record above the mat as the tiles lie, largest first, nothing combined (x² − 2x + 3 − 1). **←** **→** **↑** **↓** move the chosen tile (Shift for bigger steps), **Space** turns it over, **Delete** puts it away, **Tab** chooses the next one, and **1**, **X** and **S** set out a unit, an x and an x². Its zero is the mat's front-left corner. `node garden/tests/algebra-tiles.mjs` checks the tiles, zero pairs and the record without a browser. The original app stays at `apps/algebra-tiles/`.

**Inequalities** (Upper Garden) lays a steel number line on a ceramic strip from −10 to 10, one Garden unit (10 cm) to a whole number, with one crimson bead on it and a blue ray running from the bead to one end, its arrowhead past the end for "and on forever". A filled bead includes its number; an open ring leaves it out. Drag the bead along the line (it snaps to whole numbers), tap it to fill or empty it, and tap the ray to turn it around. The ruler button switches to a 0 to 20 line, moving the bead to the nearer end if it doesn't fit. The eye writes the inequality above the line (x > 3, x ≥ 3, x < 3, x ≤ 3). **←** and **→** move the bead, **Space** fills or empties it, and **D** turns the ray. Its zero is 0 on the line. `node garden/tests/inequalities.mjs` checks the bead, the ray, the ranges and the record without a browser. The original app stays at `apps/inequalities/`.

**Double Number Line** (Upper Garden) lays two steel number lines on a porcelain board, 1.2 m long, sharing their tick marks: the far blue line counts by 3 and the near red line by 5 to start, in six spaces, so every pair of ticks is the same ratio. The buttons above change what each line counts by (1 to 50), how many spaces there are (2 to 12), and how many equal parts each space is cut into (up to 10), which is how a unit rate is found. A glass reader stands across both lines; drag it and it snaps to the ticks and the cuts. Only 0 and the first pair of numbers are printed; the eye prints the rest, and the reader's two values at its ends (1 and 1 2/3). **←** and **→** move the reader a mark at a time. Its zero is 0 on the near line. `node garden/tests/double-number-line.mjs` checks the ticks, counts, cuts and reader without a browser. The original app stays at `apps/double-number-line/`.

**Nets** (Upper Garden) stands a rectangular prism, a triangular prism (a tent) or a square pyramid on a porcelain mat, its faces hinged at their edges like a card net. Rectangles are ruled into unit squares, and a unit here is 5 cm, so the 4 by 2 by 3 box is shoebox sized. Tap the solid and it opens out flat; tap it again and it folds back up. Drag it down to open it and up to close it, part of the way if you like, and left or right to turn it; the net settles square to you as it opens. The buttons above choose the solid, change its measurements (a slant always stays longer than half the base, so the faces can meet), and step the fold in sixths. The eye writes the faces' areas and their total, the surface area, with ≈ when an end triangle's area isn't whole. **←** and **→** turn it, **↑** and **↓** open and close it a step, and **Space** opens or folds it all the way. Its pivot is the middle of the solid's base. `node garden/tests/nets.mjs` checks the solids, measurements, folding and areas without a browser. The original app stays at `apps/nets/`.

### Working with groups

In **Plates & Bags**, 12 ÷ 3 can mean sharing 12 among three plates or finding how many bags of three fit on the tray. Each picture keeps its own work. Finish both to compare them. A whole bag that would overfill the tray shakes and stays on the shelf.

### Multiplying

The **Multiplication Machine** takes a number up to 999 times a number up to 99 and works it as it is written on paper, one row for each digit of the second number, then the sum. Beside the machine stands an **open area model**: a's pieces stand on the rail over their columns (two flats, three rods, four ones for 234) and b's lie beside their rows, with one glass cell for each nonzero digit of a beside each nonzero digit of b. The cells are not to scale, so 234 fits, but every piece is.

- **Tap the cell that glows** (ones row first, a's ones first). Its pieces fall into the bin of their place, raw: tens times ones make tens, tens times hundreds make thousands, so 6 × 3 tens is 18 rods and 5 tens × 2 hundreds is 10 thousand cubes. The cell writes its partial product (180, 10000).
- **Ten or more** will not settle; the puck under that place calls, and each tap fuses ten into one piece of the next place, which rides into its bin. Ten of a place line up as the next place's shape: ones in a column, rods side by side, standing flats into a cube, thousand cubes stacked into the ten-thousand, a tower ten metres tall.
- **By itself**, what is left settles onto the row's shelf and its digit is written; what was carried into the next bin is written small over that digit of a.
- **The second row** multiplies by tens, so its 0 comes first: tap the empty ones bin. The first row's carries are struck.
- **The sum**: tap each place, ones first. The carry and both rows' pieces slide under the line, as in the Addition Machine.

A b ending in 0 makes the first row just 0. **C** taps the cell that is due; **O**, **T**, **H**, **K** and **M** tap a place, with **Shift** for its puck. The arithmetic is [multiplication-model.js](multiplication-model.js); `node garden/tests/multiplication-model.mjs` works all 98,901 problems, and `multiplication-machine.test.mjs` works three of them by tapping in a browser. The flat 2 × 2 app stays at `apps/multiplication-machine/`.

The addition and subtraction **machines** accept positive numbers up to 999. For subtraction the second number must fit within the first. Start with the ones. Tap a column to combine or take away. When a group must be made or broken, use the metal puck. The written algorithm follows those moves, including carries and crossed-out counts. Undo steps back one physical move and its notation. **O**, **T**, **H** and **K** select a column. Hold **Shift** with the letter to use its puck.

### How the set was chosen

The audit covers 84 app index files across 83 top-level app directories, the legacy number line and the app scripts, including bundled code. Twelve share the Volume Space studio.

For this snapshot the evidence is the Volume Space lineage in source, warm three-stop backdrop, Neutral tone mapping, soft shadows, RoomEnvironment PMREM at 0.04 with environment intensity 0.36, the same hemisphere ground tint and sun color. Some tools originally looked straight at a work surface or used a different camera. The shared studio is the qualifying feature. Fair Share Estimate is included even though it is a prototype.

- [Puzzle Cube](../apps/puzzle-cube/index.html) uses RoomEnvironment with a different background, light rig, contact shadow and held-cube camera.
- [Nets](../apps/nets/index.html), [Solids](../apps/solids/index.html) and [Slicing Solids](../apps/slicing-solids/index.html) have their own stages and lighting.
- [Prime Altar Preview](../apps/prime-altar-preview/index.html) uses its own Room 6 environment.
- Number Line, Ten Frame, Rekenrek, Number Bond, Hundred Chart, Plates & Bags, Place Value Blocks, Polygon Jig, Fraction Bars, The Dial, Protractor, Pan Balance, Measure Bench and Liquid Volume are native Garden adaptations. The Addition and Subtraction Machines share a new Garden module; the Multiplication Machine has its own, with the same pieces, glass and pucks. Prime Altar remains parked outside the active catalog.

Run `python3 garden/tests/audit.py` to repeat the source checks against this checkout. New renderers or a change in lighting conventions merit a fresh review.

## Room-scale Zooming Number Line

The horizontal rail measures distance along local X. The wall measures height along local Z from the same floor. Both use the Garden unit. Each color starts at the number printed on its lower edge. Red runs from 1 to 10, blue from 10 to 100 and yellow from 100 to 1,000. The full set of bands starts at 0.001. The highest labeled boundary is 1,000,000, with magenta above it to 10,000,000.

The seven camera stops show heights of **1, 10, 100, 1,000, 10,000, 100,000 and 1,000,000**. The arrow returns to the camera view that preceded the first stop. **Find bead** centers the bead at whole-unit spacing. Both actions preserve any edits made on the rail. With the canvas focused, **Page Up** and **Page Down** choose heights, **0** finds the bead and the left and right arrows move it by one tick. Room gestures still work at every height. A second finger joining a bead drag hands the gesture to the room at the last edited value.

To enter a number, type **0 through 9,999,999** with up to three decimal places, then press Enter or the checkmark. Leaving the field cancels a draft. The camera determines which ticks and numerals fit. The first 20 units of the rail and the lower 10.55 units of the wall define the working area for placement and shadows. A longer section may cross other tools. The glass lets gestures through.

The length checks live in [the browser tests](tests/proofs.mjs). A full upright ten-stick ends at 10. Ten sticks end to end reach 100. A 10 × 10 × 1 flat has volume 100 and rests one unit high. These fixtures stay out of the room.

For phone review, put Volume Space beside the wall. Visit 1,000,000, rotate the phone, pinch, use the return arrow, then drag both tools' beads. Check the target button with a partially typed value, the checkmark below the number field and the floor picker's **Find bead** after a pan. Repeat in landscape.

## Parked Prime Altar proof

**Build** accepts the 34 prime mirrors in the source Dex. The chevrons page through the rack. The first mirror counts in unity cubes. Each successive mirror hinges copies of the current pillar up into a new product. Crossing the red ceiling shatters that attempt and restores the previous product. A non-divisor below the ceiling is allowed. Tap the seam under the top copy or pull the last chip in the upper tray down to undo.

**Reuse** is an extension to the source workflow. Completing a composite adds a steel tile to the right pocket. Tap the pocket to cycle through completed composites. Drag one onto an empty plinth to start a new build. The ledger can show 10 × 5 = 50 while the stack retains 2, 5, 5 in order. Ten never enters the prime rack.

**Factor** accepts 1–144. Tap a hinge along the left edge of a composite to fold it into equal pillars. Pull the green-tipped end up to unspool. Release early to let it fold back. The tray remembers the factors found for each number. Build accepts 2–144. Choosing a different target clears the current stack and keeps the shelf and discoveries. Putting the instrument away preserves the working stack and undo history too.

The [model](altar-model.js) uses the original arithmetic and the [motion module](altar-motion.js) adapts the nested hinges, copy pivots and ceiling collision angle to Z-up geometry. The obelisk starts three world units above the room floor on its stone plinth. Each division adds one world unit. Room zoom is the only zoom. The frame button is optional. Growth never moves the camera.

The [material bake](tests/bake-altar.mjs) renders isolated samples of the original app's CSS with the local Lexend font. The [material maps](altar-materials.js) travel inside the file. The [mesh surfaces](altar-surfaces.js) use the resulting sRGB colors without Garden tone mapping. The stepped vault, plinth, tokens, pillar and effects are [world geometry](altar-pieces.js). The Room 6 preview supplies no code or assets.

This is a workflow proof. A numeric target and a paged rack replace the standalone 12 × 12 selection screen and scrolling Dex. The heat, sheen, hinge timing, haptics and shatter effects are adaptations to the room tick and perspective. The original full-screen transitions and idle tutorial sequence are outside this proof. Very tall or wide constructions can extend beyond the current view or over a nearby tool. Use room zoom or the frame button. Check fine picking, haptics, text entry and sustained rendering on a real touchscreen.

## The control panel

The selected tool's buttons sit in one panel, pinned at the top left under the wordmark. The top row holds the room buttons: move, turn, dock and put away. The tool's own buttons fill the rows below, then any button tray such as The Dial's wedges or a number line's steppers. On a phone the panel takes the full width under the room finish and wraps into short rows. On a wider screen it sits beside the finish, usually in one row. Records and typed work stay beside the tool and are placed clear of the panel, Docks and the finish. A newly placed tool lands clear of the panel. Focus keeps its own layout, with the buttons beside Done.

- **Move**: drag the square grip. The tool follows your finger by the same distance, from wherever the grip sits.
- **Turn**: swipe the round grip left or right. A swipe across three quarters of a phone's width makes a half turn. Arrow keys still turn it in steps.

## Eight floor docks

Eight floor docks are out when the Garden opens. Press **Docks** at the bottom of the screen to hide or show them; `?docks=off` opens without them. The stations are 45° apart and face inward like a wraparound monitor setup. Each dock is a flush, machined brushed-aluminum plate set into the floor. It has a dark seam, a polished radiused edge and an engraved groove at the front. There are no plinths. You can still use other tools undocked.

- **Launch from a dock** by tapping an empty pad and choosing a tool. It rises already snapped to that pad, without moving you. While you stand, its panel holds only move, turn, dock and put away; the buttons for the math are in Focus. Tap the tool to enter Focus, or tap the bare edge of its pad to select the room controls. Hiding the pads leaves Focus available on seated tools.
- **Seat** a tool with the dock button in its control panel (beside put away on the top row, visible only while docks are on). It goes to the nearest free dock by translation and yaw. Press it again to leave. Dragging the move grip, turning, or putting a tool away also frees its seat. Hiding docks leaves seated and unseated tools where they are. Showing the docks again restores the same ring and seat assignments.
- **Width sets spacing.** The ring widens until neighbouring pads clear each other. One Garden unit is one. Spacing only grows while tools stay seated and resets once no tool is seated. A tool enlarged in Focus can extend past its old pad on return. The room keeps its layout until another size or seating change.
- **Turn the shared camera** with the **‹** and **›** buttons beside **Docks**. They go around the full circle in either direction, skipping empty docks. The camera keeps its elevation, and its distance unless the ring has changed size or a narrow screen needs another one for the next tool. No tool moves and no math changes. Pan, pinch, twist, tilt, orbit, wheel and tool motion work as before.
- The Zooming Number Line keeps its own wall and **Find bead** and is not offered a dock. **Place Value Blocks are free play**: they are never docked, and blocks drop wherever, whenever. They open with a one in hand. With a block size selected, tap the floor or any dock's plate to place one; drag bare floor to pan, or grab a placed block to move it. Placing one moves the camera only when the block is too small to see from there, or too big to fit.

[`docks.js`](docks.js) uses the room's `controls.frame` command to turn between stations. [`focus.js`](focus.js) frames each tool in the same camera, leaving room for Done, the controls and the written record. It accounts for the separate pieces of an open tray or ruler. Reduced motion skips the fade.

## Architecture and finishes

The switch at top right changes the room between **polished dark terrazzo** (the default) and **satin ivory stone**. `?finish=ivory` opens on the light floor. Switching changes only materials. The camera, every tool's position, yaw and dock seat, and all in-progress math stay as they were.

[architecture.js](architecture.js) builds the room around the shared camera.

- **Floor.** The floor is fixed to the world. Its slabs are 5 units, and joints at 50, 500 and on up to 5,000,000 units fade in as you pull back. Stone flecks fade to their average color once they are smaller than a pixel. Pattern origins are snapped in double precision, so the floor stays sharp at a trillion-cube distance.
- **Walls.** Nested luminous courts have half-widths from 60 to 18,000,000 units. Their walls are 1.5 times the half-width tall, with no ceiling. Each court faces the home heading and is set back so its walls flank the work. Only one court stands at a time: the smallest that holds every tool's footprint, the camera target and the camera itself. The others sink into their floor slots, instantly under reduced motion, so no court's walls ever stand inside another as partitions. Walls are one-sided. The trillion cube stands inside the 18,000-unit court. At 1,000,000 the Zooming Number Line stands in front of a court that is taller than the wall.
- **Light.** The sun and shadow map are unchanged. Contact shadows come from an orthographic height pass under the content, redrawn when the content changes. Its blur widens with each object's size, so a single one-cube and the trillion cube both sit down convincingly. The floor reflects only the court walls, scaled by Fresnel and the finish's polish. Aerial fog carries distant architecture into the sky color.
- **Color.** All saturated color stays in the mathematics. The room is neutral.

`node garden/tests/standing.mjs` walks the opening, docking, arrows, menu, Focus, free-play blocks and step-back on a Chromebook, a tablet and a phone both ways up.

`node garden/tests/finishes.mjs` renders both finishes from matching viewpoints at 1920 × 1080 and 390 × 844. The scenes are an empty Garden, a 4 × 6 array beside a Number Line at 24, both tools seated in docks, the trillion cube, a single one-cube and the Zooming Number Line at 1,000,000. For each scene it asserts that switching finishes leaves the camera, tools, docks and math unchanged. Set `OUTPUT` for the screenshots, `ONLY=desktop|phone`, `SCENES=` to select scenes, and `GARDEN_URL` to test the packed file.

## Keeping it quick

The floor fills the screen, so anything its shader works out is worked out for every pixel of every frame. Until Dec 21 that included scattering the stone chips, a full physical material, twelve courts and a nineteen-sample contact shadow. Three draw calls were enough to stall a laptop. The room, its zoom range and its look are the same now. The work moved.

- **Stone and light are baked** by [stone.js](stone.js) when the Garden opens and when the finish changes: two tiles of chips, and the room's light on flat stone for every viewing direction. The floor looks them up.
- **Shadows are redrawn when something changes**, not when the camera moves. That covers the sun's shadow map and the contact shadows. `invalidate()` in [garden.js](garden.js) means something in the room changed. A camera move only sets `dirty`.
- **Sharpness follows the machine.** [pace.js](pace.js) times real frames while the room moves and gives up pixels, down to half sharpness, until it keeps up. When motion stops, one sharp picture follows, never softer than the page around it unless that one picture would take most of a second. Nothing is removed and nothing changes size.
- **Pixels are capped** at 4.6 million, or 2.4 million on a machine with 4 GB of memory or less. Classroom 4K panels were asking for 8 million, each with four samples.
- **Shaders build in the background** before the room or a new tool appears, so the page doesn't freeze.
- **Losing the graphics is survivable.** A browser can take them away under memory pressure or when a laptop sleeps. The room relights and redraws when they return.

When adding to the floor, bake it or do it in one lookup. When adding a tool, call `ctx.requestRender()` for changes and let the camera look after itself.

On a slow or odd display, open the Garden with `?gpu` at the end of the address and move the room for a few seconds. The label shows the graphics chip, the current sharpness and the time per frame.

`node garden/tests/pace.mjs` checks the pacing without a browser. `node garden/tests/speed.mjs` checks that a still room draws nothing, that turning the camera redraws no shadows, that motion ends sharp, and that the room comes back after losing its graphics.

## Finding equivalent fractions

Summon **Fraction Bars**, then tap the second section of the fifths bar. With **Sync** on, a guide marks the same part of every whole. Exact matches include 4/10 and 6/15; an approximation such as ≈ 2/6 stops short of the guide and is marked separately. Enter a denominator and tap + to add a matching-size whole. Turn Sync off to move the bars independently. Fraction Pieces, circles only, stays available separately.

Summon **Array Board** beside the bars and open the grid-shaped filters control. Under **Rows**, tap **None**, then **2** and **5**. The common columns show 2/5, 4/10, 6/15, and the other multiples the board can fit. Leave all rows visible and isolate **Columns 2 and 5** to read down instead. Row and column filters are independent; hiding a row or column changes what is visible, not the board’s arithmetic or unit spacing. See `node garden/tests/equivalent-fractions.mjs` for the model and browser checks.

## Structure and scope

[room.js](room.js) owns the scene, 35° perspective camera, OrbitControls, lighting, floor and renderer. It hands the floor, walls and contact shadows to [architecture.js](architecture.js). The Z-up orientation, home direction, neutral backdrop, shadow-only floor at −0.14 and materials come from Volume Space. The starting distance leaves space for the full-size prism and array. Summoning frames the tool at its full physical scale, including the other tools on that dock, without entering Focus. The machines reserve space for a final carry and the Zooming Number Line opens near its bead. That framing is for loose tools and the wall; a tool on a dock leaves you standing. Changing problems, seating an already-open tool, moving it or putting it away does not auto-frame.

[units.js](units.js) defines the shared cube. One grid interval measures one world unit. Each enamel face sits 0.05 units inside its cell, giving the prism and array identical 0.90-unit edges and 1-unit center spacing. The same spacing applies to the cube grids in Division Architect and the sharing tools. Viewing angle and distance affect apparent size. Part-whole diagrams and proportional bar scales retain their own mathematical meaning.

[placement.js](placement.js) checks floor footprints, including offscreen pieces, and searches for open space near the current view. It places tools by translation and rotation only. On recall it checks the saved position and yaw against the occupied heights and footprints of nearby tools. The tool returns to a clear spot even if the camera has panned away. If something occupies the spot, the returning tool keeps its yaw and finds other space. [garden.js](garden.js) owns selection, input routing and the animation loop. A floor clipping plane reveals or parks each root independently. Reduced motion skips that transition. Drag ownership lasts until release or cancellation, even across another tool.

Each [tool module](tools/) adapts its original math, meshes and interactions to a local Three.js group. The shared fraction palette and place-value helpers come from the repository root. Controls use scoped DOM and stay near the selected object. The three-dimensional pieces, trays and working surfaces are scene objects. The Garden keeps each parked instance, including its controls and any undo stack. It also takes a model snapshot on dismissal.

To add another native tool, add a [catalog](catalog.js) entry and thumbnail, and export `mount(ctx)` from `tools/<id>.js`. Add geometry to `ctx.group`, register input through `ctx.on`, and return `bounds()` and `save()`. Use `ctx.requestRender()` after changes. Optional `tick`, `prepare`, `project` and `includes` hooks handle motion, uniforms, projected controls and precise picking. A tool with separate parts can provide a `surfaces` array of local bounding boxes so the Garden can use the floor between them. The shared camera and renderer stay in the room.

### Adaptations and limits

- The prism starts at 4 × 3 × 2 when first summoned so there is a solid to grab. It retains the original range and can be cleared.
- Array Board and Division Board stand upright at eye level. Their frosted panels and opaque blocks stay anchored as you orbit. Fraction & Decimal Space works from 0 to 1, or from 0 to 5 with its past-one button, one Garden unit per whole, with a short decorative continuation. Its regroup switch fuses parts into red unit cubes (and ten hundredths into a tenth), and the record and printed labels read as mixed numbers when regrouped and as improper fractions when not.
- Large boards, especially Fair Share Estimate, can extend beyond the view. Zoom out for the whole board or to see more tools together. The available zoom range extends for very large powers. Zoom in to see the divisions of a single cube in Fraction & Decimal Space.
- Crowded views and very small screens can make printed marks or targets small. A manually moved tool can overlap another. Use the grip to move it, or the picker to put it away. State persists through dismissal within the session only.

## Verification and packaging

Run the suite from the worktree root with Node 22+, Playwright and Chromium available. The prototype itself has no test dependency.

```sh
python3 garden/tests/audit.py
node garden/tests/gestures.mjs
node garden/tests/native.mjs
node garden/tests/plates-bags.mjs
node garden/tests/polygon-jig.mjs
node garden/tests/quadrilateral-jig-model.mjs
node garden/tests/altar.mjs
node garden/tests/proofs.mjs test=line,wall
node garden/tests/focus.mjs
node garden/tests/docks.mjs
node garden/tests/dock-picker-floor.mjs
node garden/tests/summon-view.mjs
MOTION=1 node garden/tests/summon-view.mjs
TOUCH=1 node garden/tests/dock-picker-floor.mjs
TOUCH=1 node garden/tests/docks.mjs
TOUCH=1 WIDTH=844 HEIGHT=390 node garden/tests/docks.mjs
node garden/tests/acceptance.mjs
node garden/tests/finishes.mjs
node garden/tests/pace.mjs
node garden/tests/speed.mjs
ONLY=touch WIDTH=390 HEIGHT=844 node garden/tests/acceptance.mjs
ONLY=touch WIDTH=844 HEIGHT=390 node garden/tests/acceptance.mjs
python3 garden/pack.py
node garden/tests/gestures.mjs --offline
node garden/tests/recovered-preview.mjs
node garden/tests/reconciled-preview.mjs
node garden/tests/decimal-geometry.mjs
node garden/tests/equivalent-fractions.mjs
TOUCH=1 WIDTH=390 HEIGHT=844 node garden/tests/number-line.mjs
node garden/tests/plates-and-bags.test.mjs
node garden/tests/polygon-jig.browser.mjs
node garden/tests/the-dial.test.mjs
node garden/tests/algorithm-machines.test.mjs
node garden/tests/multiplication-machine.test.mjs
node garden/tests/multiplication-model.mjs
node garden/tests/protractor-balance.mjs
node garden/tests/measure-bench.mjs
node garden/tests/proofs.mjs test=line,wall offline=1 motion=1
GARDEN_URL="file://$PWD/garden/Tool-Garden.html" node garden/tests/acceptance.mjs shared-scale
GARDEN_URL="file://$PWD/garden/Tool-Garden.html" MOTION=1 node garden/tests/acceptance.mjs
GARDEN_URL="file://$PWD/garden/Tool-Garden.html" node garden/tests/finishes.mjs
```

Run the full viewport and input matrix against the packed file with networking disabled.

```sh
(
  export GARDEN_URL="file://$PWD/garden/Tool-Garden.html"
  node garden/tests/focus.mjs
  node garden/tests/focus.mjs roster
  for size in 1920x1080 390x844 844x390
  do
    WIDTH=${size%x*} HEIGHT=${size#*x} node garden/tests/acceptance.mjs
  done
)
```

The Focus suite opens a docked tool while another tool is selected, checks bead drags, rotates the viewport, grows the ruler and returns with Done. It then enters the Array Board with the controls hidden and uses Escape. The roster pass opens all the dockable tools and exercises the three machines, Jig, Dial and both division pictures. Set `MOTION=1` to include transitions. A tool ID in place of `roster` restricts that pass to a single tool.

The earlier `plates-bags.mjs` checks the retained legacy model. The active whole-bag tool is covered by `plates-and-bags.test.mjs`, the packed preview and the Focus suite.

The gesture checks use Chromium directly at 1366 × 768 with a mouse and at 390 × 844 and 844 × 390 with emulated touch. They check floor-grab panning, orbiting, tilting, twisting and pinching, board picking, moving and turning, pose and math recall, and the scale and opacity of the units. Use `--offline` to check the rebuilt file.

The line and wall checks add 1024 × 768 touch. Use `test=wall layout=custom size=320x568` for a smaller touch viewport. The wall sequence samples rendered colors, checks full-size measuring fixtures against the world-space band edges, and verifies camera identity, floor scale, shadow bounds and the nearby prism through the return trip. The parked Altar model test checks all targets and the source CSS hash.

The acceptance suite serves source files through local Playwright responses and disables motion by default. Set `PLAYWRIGHT` to the absolute path of a Playwright entry module or `CHROME` to a Chromium executable if needed. Set `OUTPUT` to a screenshot directory. Test names include `core`, `shared-scale`, `2` through `11` in roster order after the first two tools, `details`, `together` and `navigation`.

`shared-scale` measures rendered cube edges and center spacing through the actual instance and world matrices. It resizes the prism, moves the array, hides and restores controls, parks and recalls the prism, then clears the room at the original viewpoint. `together` checks that six tools can coexist without moving or resizing earlier arrivals. The touch run uses the floor picker throughout that sequence.

The tests use browser input, including Chromium touch emulation and Playwright field entry. The `?test` hook projects object coordinates and reports state. The tests compare camera position, quaternion and target, tool states, placements and the original canvas. Each additional tool is operated, parked, recalled and parked again. These are representative checks. Physical touchscreens, Safari, Firefox and every possible combination of inputs have not been tested.

The portable file is generated from these sources by [pack.py](pack.py). It includes Three.js r169 ([MIT](vendor/LICENSE)) and Lexend ([OFL](vendor/OFL.txt)).
