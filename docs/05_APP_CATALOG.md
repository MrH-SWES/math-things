# Math Things App Catalog

All apps live in `apps/*/index.html`. Each app needs an individual audit before improvement work begins.

Use `harness/APP_AUDIT_TEMPLATE.md` to conduct each audit.

---

## Core Manipulatives

| App Name | Path | Status | Mathematical Object | Core Action | Notes |
|---|---|---|---|---|---|
| Ten Frame | `apps/ten-frame/` | Needs audit | TBD | TBD | TBD |
| Rekenrek | `apps/rekenrek/` | Needs audit | TBD | TBD | TBD |
| Number Bond | `apps/number-bond/` | Needs audit | TBD | TBD | TBD |
| Place Value Blocks | `apps/place-value-blocks/` | Needs audit | TBD | TBD | TBD |
| Place Value Cards | `apps/place-value-cards/` | Needs audit | TBD | TBD | TBD |
| Line Up the Ones | `apps/line-up-the-ones/` | New build | Rigid multi-digit numeral strips sharing a ones anchor | Slide each numeral horizontally until the ones align | Teacher-toggleable rail, place colors, column guides, ones markers, and magnet |
| Number Line | `apps/number-line/` | Needs audit | TBD | TBD | TBD |
| Zooming Number Line | `apps/zooming-number-line/` | Rebuilt in Volume Space (place-value wall) | One continuous number line with a stratified wall behind it: each band is one place, as tall as its values (1–10 red, 10–100 blue, ...) | Zoom ×10 / ÷10 (glide), pinch or scroll; drag the bead | Wall shows the zoom level: at the ones view it is mostly red with a thin tenths band at the bottom; eye shows the boundary heights. 3D: the camera never moves; the world is rebuilt around the screen centre each frame in double precision, so it stays steady from millions to thousandths |
| Frog Number Line | `apps/frog-number-line/` | New build | Zoomable number line with a moving point | Set a start and directed distance, then watch the frog traverse the line in scale-sized hops | Teacher demonstration variant; answer is delayed until landing |
| Fraction & Decimal Number Line | `apps/fraction-number-line/` | 3D Volume Space companion (live visual/touch QA pending) | Exact Volume Space unit cube, bead and continuous 0–1 ruler; view magnified at origin | Drag/step physical slices or type into the record (stacked numerator/denominator, or decimal); canonical denominator colors from `math-things-fractions.js` (revision 3: place-value colors only for wholes, tenths, hundredths; a distinct candy pastel for every other part size); whole stays red | Fractions: 2,3,4,5,6,8,9,10,12,16,100; decimals: 10/100; record shows the decimal/fraction equivalence for tenths and hundredths; toggles never move the working number: changing partition snaps to the nearest piece, decimals → fractions snaps to the simplest close fraction (0.28 → 1/4, exact matches win), fractions → decimals rounds to hundredths, and round trips return to the original amount; both modes bundle 10 orange hundredths into one cyan tenth; ruler printed at true proportions with stacked fraction labels and landmark labels for fine partitions |
| Fraction Pieces | `apps/fraction-pieces/` | Circles only since Dec 20 (live visual/touch QA pending) | One to three whole circles recessed into the table; fraction circle wedges (bars live in Fraction Bars) | Pull wedges from infinite dispensers and drop them into a whole: they snap and pack against each other, mixed sizes allowed; a piece that does not fit rests on top; turn a loose wedge with the bead on its edge; drop on the shelf to put it away | Denominators 2,3,4,5,6,8,9,10,12,16 (no hundredths); shared `math-things-fractions.js` candy pastel colours and number-line enamel; labels toggle; wholes stepper (1–3, removing a whole puts its pieces away); clear; screen-reader total as a mixed number; no keyboard dragging yet |
| Fraction Lab | `apps/fraction-lab/` | Needs audit | TBD | TBD | TBD |
| Measure Bench | `apps/measure-bench/` | Needs audit | TBD | TBD | TBD |
| Volume Space | `apps/volume-space/` | Recovered Claude build (live QA pending) | Three-dimensional unit-cube prism with X/Y/Z dimensions | Pull the neutral metal X, Y, and Z beads to grow lines into grids and grids into solids; enter dimension factors when needed | Line/Grid/Solid permissions, editable equation, place-value grouping, and optional unstacking into discrete unit-cube layers; Three.js renderer, touch QA outstanding |
| Exponent Understander | `apps/exponent-understander/` | Prototype; visual QA pending | Two 3D lanes comparing base raised to a power against base multiplied by a factor | Type base 1–10 and exponent/factor 0–12; use reveal, expanded equations, orbit and frame | Exponent growth cycles Z, X, Y; multiplication extends X only; huge powers use procedural unit-cube seams rather than massive cube geometry |

## Concept Machines

| App Name | Path | Status | Mathematical Object | Core Action | Notes |
|---|---|---|---|---|---|
| Rounding Waves | `apps/rounding-waves/` | Needs audit | TBD | TBD | TBD |
| Multiple Stacks | [App](../apps/multiple-stacks/index.html) | New build; needs audit | 1–50 number mat with stackable factor cubes | Build and compare stacks on multiples | Explore shared multiples and factor patterns using colored cubes labeled 2–10 |
| Prime Altar | `apps/prime-altar/` | Needs audit | TBD | TBD | TBD |
| The Dial | `apps/the-dial/` | Needs audit | TBD | TBD | TBD |
| Decimal Order | `apps/decimal-order/` | Needs audit | TBD | TBD | TBD |
| Cardinality Table | `apps/cardinality-table/` | Needs audit | TBD | TBD | TBD |
| Color Sorter | `apps/color-sorter/` | Needs audit | TBD | TBD | TBD |
| Pair Sorter | `apps/pair-sorter/` | Needs audit | TBD | TBD | TBD |
| Walker Ellie | `apps/walker-ellie/` | Needs audit | TBD | TBD | TBD |
| Plates & Bags | `apps/plates-and-bags/` | New build (live touch QA pending) | Red enamel counters, glazed plates, and fixed-size bags with one well per counter | Tap a plate or bag (or drag a counter) to share counters equally onto plates, or to fill bags one at a time; a full bag resists | Two meanings of division (3.OA.A.2): plates fix the number of groups, bags fix how many in each. Record colors the divisor and quotient by meaning (teal = groups, orange = in each) and swaps them between modes; compare view unlocks once a problem is solved both ways; remainders stay in the tray; act-it-out, undo, record toggle, 10 presets, steppers 2–40 ÷ 2–9. Teacher lesson lives outside the app |

## Bridges

| App Name | Path | Status | Mathematical Object | Core Action | Notes |
|---|---|---|---|---|---|
| Array Builder | `apps/array-builder/` | Needs audit | TBD | TBD | TBD |
| Array Architect | `apps/array-architect/` | Needs audit | TBD | TBD | TBD |
| Area Excavator | `apps/area-excavator/` | Needs audit | TBD | TBD | TBD |
| Lego Fractions | `apps/lego-fractions/` | Needs audit | TBD | TBD | TBD |
| Balance Scale | `apps/balance-scale/` | Needs audit | TBD | TBD | TBD |
| Missing Side Rectangle | `apps/missing-side-rectangle/` | Needs audit | TBD | TBD | TBD |

## Algorithm Machines

| App Name | Path | Status | Mathematical Object | Core Action | Notes |
|---|---|---|---|---|---|
| Division Machine | `apps/division-machine/` | Needs audit | TBD | TBD | TBD |
| Long Division Buddy | `apps/long-division-buddy/` | Needs audit | TBD | TBD | TBD |
| Multiplication Machine | `apps/multiplication-machine/` | Needs audit | TBD | TBD | TBD |
| Fair Share | `apps/fair-share/` | 3D Volume Space build (live touch QA pending) | Volume Space enamel base-ten pieces (gold hundred flats, blue ten rods, red unit cubes) in three glass bins, and 2–9 glazed ceramic plates, each with a metal bead | Tap a bin to deal one piece to every plate (it shakes if there aren't enough to go around); tap the metal puck under a bin to break one piece into ten of the next place: the ten new pieces start exactly where the old one was | Long division as fair sharing (4.NBT.B.6). Fixed view, zoom only, as in Division Architect 3D. Place lock on by default (the open bin's edge takes its place colour, closed bins frost over). The standard written record is a large glass slate beside the pieces, sized for the whole problem from the start: the place being worked is striped in its colour and each new digit pops in as it is earned. With the lock on the record is a scribe: the student only ever handles the pieces, and each action is written as it happens, the numbers flying to the slate from the pieces they count. Every digit wears the colour of the blocks it counts (the yellow is exactly the flats' yellow); there is no column stripe. Dealing a round (divide and multiply) puts one plate's count on top and what went out under the dividend; tapping the bin when what is left can't go around only wiggles ("uh uh"), and the regroup puck then pulses "pick me"; tapping it breaks the leftovers into the next place and writes the line and what is left in the next place's colour (the leftover hundred is a blue 1), then the next digit floats down slowly beside it (a blue 15), and a copy of the divisor slides down from the house's door to stand at the new tier, beating with every round dealt. In the ones there is nothing to regroup, so there the "uh uh" writes the line and the remainder. No algorithm buttons. Tapping the dividend expands it in place. Dividends 10–999, 2–9 plates; undo; record toggle; place value colours. Keys: H/T/O deal, Shift+H/T trade. Partner to Partial Quotients |
| Fair Share Estimate | `apps/fair-share-estimate/` | Prototype (not for students yet) | Fair Share with a green thousands bin, flats in fanned piles of ten, and plates in aluminum racks of ten for two-digit divisors | Type how many rounds you think will go around and the open bin deals them, or shakes if there are not enough; tap a bin for one round | Two-digit divisors and dividends to 9,999 (4.NBT.B.6, 5.NBT.B.6). Estimating the quotient digit becomes 'can I deal another round?'. With the lock on, the record is a scribe of the student's physical actions, as in Fair Share: deal (estimate) to divide and multiply, the "uh uh" wiggle, then the regroup puck to subtract and bring down, digits in block colours |
| Partial Quotients | `apps/partial-quotients/` | 3D Volume Space build (live touch QA pending) | Dividend as a porcelain bar in an aluminum track; enamel chunks of the divisor on glass trays, one tray per place | Tap a tile (or type a chunk) to send that chunk into the track, grooved at every group, until less than one group is left; the porcelain shrinks to what is left; a chunk that's too big hangs red past the track's end and shakes | Division as grouping (4.NBT.B.6, 5.NBT.B.6). Chunks coloured by the place value of their group count; teacher toggles for 1-/2-digit divisor, choose/type, number-line marks, tens-first place lock (quotient forms above the bracket), written record, place value scaffold. Fixed view, zoom only. With the lock on, closed trays frost over and the open tray's edge takes its place colour. Para-ready Lesson 1 lives outside the app |

## Exploration

| App Name | Path | Status | Mathematical Object | Core Action | Notes |
|---|---|---|---|---|---|
| Geo Lab | `apps/geo-lab/` | Needs audit | TBD | TBD | TBD |
| Quadrilateral Jig | `apps/quadrilateral-jig/` | Needs audit | Four hinged sides with stackable constraints | Lock parallel sides, equal side lengths, and right angles, then drag the corners | Grade 5 geometry: show the shape names to see which categories still apply |
| Euclid's Playground | `apps/euclids-playground/` | Needs audit | TBD | TBD | TBD |
| Sentences | `apps/sentences/` | Needs audit | TBD | TBD | TBD |
| Sentence Builder | `apps/sentence-builder/` | New | Decodable word tiles on three sentence rails | Drag lesson words onto a rail and rearrange them | Word packs follow the Reading & Spelling lesson sequence; see `apps/sentence-builder/README.md` |

## Reference / Legacy

| App Name | Path | Status | Notes |
|---|---|---|---|
| Curriculum Hub | `apps/curriculum-hub/` | Needs audit | Original constellation-style app launcher; preserved for reference |
| Math Things Design Doctrine | `math-things-design-doctrine.html` | Not an app | Doctrine reference HTML; content now lives in `docs/` |

---

## Notes

- Audit apps one at a time using `harness/APP_AUDIT_TEMPLATE.md`.
- Update this catalog as audits are completed.
- App URLs are now `apps/<slug>/` (e.g., `https://mrh-swes.github.io/math-things/apps/ten-frame/`).
