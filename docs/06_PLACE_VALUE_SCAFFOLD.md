# Place Value Scaffold

A collection-wide, teacher-toggleable support layer. One shared module, one icon, one behavior in every app that opts in.

Source of truth: `math-things-place-value.js` at the repo root (same pattern as `math-things-fractions.js`).

---

## What it does

Two supports, independent of each other:

1. **Expanded form, always available.** A student taps a marked numeral and it breaks apart **where it stands**: `457 → 400 + 50 + 7`. The placeholder zeros and plus signs grow out of the digits, so whatever holds the numeral (a division bracket, a record cell, a label on a bar) widens to fit. Tap again to close it up. An expanded numeral stays expanded while the app redraws around it, as long as the number itself hasn't changed.
2. **Place-value colours, a teacher toggle.** Every whole-number or decimal digit the app marks is inked in the canonical colour of its place. Off by default.

Expanded form does not need colours, and colours do not need expanded form. Nothing is saved. Wordless: no labels, no instructions.

## The colour toggle

- One icon in every app: three small rounded bars, grey when off and hundreds/tens/ones colours when on.
- It lives with the app's other support toggles (record, lock).

## Expanded form

- Standard expanded form only: `400 + 50 + 7`. Zero digits are skipped (`407 → 400 + 7`); a zero digit's spot is left blank so columns stay put.
- Decimals follow the same rule: `3.25 → 3 + 0.2 + 0.05`.
- The leading digit keeps its place colour when colours are on; placeholder zeros (and `0.` for decimals) are grey.
- In place, never a pop-up. In a column layout (like a long-division record), the expanded number's container gets `data-pv-open`, so the app can left-align that column and keep later digits under their leading digit.
- The added zeros and plus signs are their own tags (`<mt-z>`, `<mt-plus>`), so no app's CSS can restyle them.
- Unit form (`4 hundreds 5 tens 7 ones`) and expanded notation (`4 × 100 + …`) are not part of revision 2.

## Scope rules

1. **Whole numbers and decimals only.** Fractions keep the canonical denominator palette from `math-things-fractions.js`. That palette exists precisely so fractions are never confused with place value.
2. **Color that already means something wins.** If an app uses color to carry a different meaning (for example, Plates & Bags coloring divisor and quotient by meaning), those numerals are left unmarked.
3. **Numerals printed on colored enamel stay as they are.** The scaffold only inks numerals on light surfaces.
4. **Not every numeral is a place-value numeral.** Counts within ten, local 1–10 counts on the Number Line, and labels on factor cubes stay unmarked.

## Colors

Fills come from the Place-Value Palette in `01_MATERIAL_SYSTEM.md`.

Numerals use darker **ink** versions so every place is readable as text on white (hundreds yellow is not). Tuned for large bold digits.

| Place | Fill | Ink |
|---|---|---|
| Millions | `#FF00FF` | `#B000B0` |
| Hundred Thousands | `#6B3FA0` | `#6B3FA0` |
| Ten Thousands | `#FF7F00` | `#C25E00` |
| Thousands | `#4CBB17` | `#2F8A0E` |
| Hundreds | `#FFD700` | `#9E7C00` |
| Tens | `#4169E1` | `#3557C9` |
| Ones | `#DC143C` | `#C8102E` |
| Tenths | `#64D2FF` | `#0A86B8` |
| Hundredths | `#FF9F0A` | `#B86A00` |
| Thousandths | `#7B00FF` | `#7B00FF` |

Known limitation, accepted for now: ones (red) and thousands (green) can look alike to color-blind students. Digit position, and the zeros in expanded form, still carry the place.

## Using it in an app

```js
import { bindColorToggle, pvAttrs, explodeAttrs, digitsHTML }
  from '../../math-things-place-value.js';

bindColorToggle(document.getElementById('pv'));      // empty <button>: the icon is filled in

`<span ${explodeAttrs(457)}>${digitsHTML(457)}</span>`  // a tappable numeral
`<span ${pvAttrs(2)}>4</span>`                          // one digit in its own cell
// a numeral spread across grid cells: give every cell explodeAttrs(457, 'dividend') and pvAttrs(its place)
```

---

## Rollout (first pass, by app purpose; confirm each during its audit)

**Yes: numerals are central and place value is the point**
Place Value Cards · Place Value Blocks · Line Up the Ones (migrate its own place colors to the shared module) · Decimal Order · Rounding Waves · Multiplication Machine · Long Division Buddy · Partial Quotients (piloted) · Fair Share (piloted)

**Partial: some numerals qualify**
Number Line, Zooming Number Line, Frog Number Line (whole-number labels yes, local 1–10 count no) · Fraction & Decimal Number Line (decimal record only) · Volume Space · Exponent Understander · Array Builder · Array Architect · Area Excavator · Missing Side Rectangle · Balance Scale · Measure Bench

**No: color carries another meaning, or no place-value numerals**
Ten Frame · Rekenrek · Number Bond · Fraction Pieces · Fraction Lab · Lego Fractions · Division Machine · Plates & Bags · Multiple Stacks · Cardinality Table · Color Sorter · Pair Sorter · Geo Lab · Quadrilateral Jig · Euclid's Playground · Sentences · Sentence Builder

**Check first**
Prime Altar · The Dial · Walker Ellie
