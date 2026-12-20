/**
 * Math Things. — canonical denominator palette, revision 3 (candy pastels).
 *
 * The denominator (size of ONE part) determines color, not the numerator
 * (number of parts present). Shared by fraction number lines, bars and circles.
 * All pieces use fully opaque, Volume Space-style physical enamel.
 *
 * Invariants:
 *   1 whole = canonical red ones (#DC143C).
 *   1/10 = canonical tenths cyan (#64D2FF).
 *   1/100 = canonical hundredths orange (#FF9F0A).
 * Those three are the ONLY place-value colors a fraction may wear, because
 * those three really are place values: 1/10 = 0.1 and 1/100 = 0.01.
 *
 * Every other part size has its own candy pastel, so halves, fourths and
 * eighths side by side in a fraction wall or circle set are told apart at a
 * glance. Place-value enamel is fully saturated; fraction enamel is light and
 * sweet, so a fraction piece never reads as a place value. Revision 2's dusty
 * colors read as dingy and are retired (Will, Dec 20).
 *
 * Checked with CIEDE2000: every pastel is at least 12.9 from every other
 * pastel and at least 15.8 from every base ten color (revision 2: 10.9 and
 * 14.3). Yellow and orange stay rare because hundreds, ten thousands and
 * hundredths already live there; sixteenths are vanilla, far paler than gold.
 *
 * This is the single source of truth. Future fraction tools should import
 * these mappings instead of inventing per-tool palettes.
 */
export const FRACTION_DENOMINATORS = Object.freeze([
  2, 3, 4, 5, 6, 8, 9, 10, 12, 16, 100
]);

export const FRACTION_COLORS = Object.freeze({
  1: "#DC143C",    // canonical whole (one cube) — place-value ones
  2: "#FF94C6",    // bubblegum
  3: "#6EDDA0",    // mint
  4: "#94A8FF",    // periwinkle
  5: "#FFC8A8",    // peach
  6: "#D7B4FF",    // lilac
  8: "#8EE8E2",    // seafoam
  9: "#FF7C86",    // watermelon
  10: "#64D2FF",   // canonical tenths — place value
  12: "#CDEE8A",   // pistachio
  16: "#FFF0B0",   // vanilla
  100: "#FF9F0A"   // canonical hundredths — place value
});

export function fractionColor(denominator) {
  const color = FRACTION_COLORS[Number(denominator)];
  if (!color) throw new RangeError("Unsupported fraction denominator: " + denominator);
  return color;
}

/**
 * Any whole-number denominator: the canonical color where there is one, and
 * otherwise a candy pastel of its own (for tools that take custom
 * denominators, such as Fraction Bars). Hues near tenths cyan and the
 * gold/orange place values are skipped, so these stay clear of base ten too.
 */
export function fractionColorAny(denominator) {
  const d = Number(denominator);
  if (Object.hasOwn(FRACTION_COLORS, d)) return FRACTION_COLORS[d];
  let hue = (d * 137.508) % 360;
  if (hue >= 28 && hue < 64) hue += 40;    // gold and the oranges
  if (hue >= 186 && hue < 212) hue += 30;  // tenths cyan
  return hslHex(hue % 360, 0.9, 0.8);
}

function hslHex(h, s, l) {
  const k = (n) => (n + h / 30) % 12;
  const a = s * Math.min(l, 1 - l);
  const f = (n) => l - a * Math.max(-1, Math.min(k(n) - 3, Math.min(9 - k(n), 1)));
  return "#" + [f(0), f(8), f(4)].map((v) => Math.round(v * 255).toString(16).padStart(2, "0")).join("").toUpperCase();
}
