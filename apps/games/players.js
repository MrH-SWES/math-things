// Who is playing. Red and blue, and when there are more, yellow, green, orange and purple: Will's colors, in the
// order the Garden's place value runs. A small white shape rides on each one, so nobody has to tell two colors
// apart to know whose turn it is.
const P = (n) => Math.round(n * 100) / 100;
const disc = (x, y, r) => `M${P(x - r)} ${y}a${r} ${r} 0 1 0 ${2 * r} 0a${r} ${r} 0 1 0 ${-2 * r} 0Z`;
// a shape with rounded corners is the same shape drawn with a fat round pen
const corners = (n, r, turn = 0, y = 50) =>
  'M' + [...Array(n).keys()].map((i) => { const a = -Math.PI / 2 + turn + (i * 2 * Math.PI) / n; return P(50 + Math.cos(a) * r) + ' ' + P(y + Math.sin(a) * r); }).join('L') + 'Z';

// color, a deeper one for words on white, and the ink that shows on the color itself
export const PLAYERS = [
  { id: 'red', name: 'Red', color: '#DC143C', deep: '#a80d2c', ink: '#ffffff', shape: disc(50, 50, 17) },
  { id: 'blue', name: 'Blue', color: '#4169E1', deep: '#2a49ab', ink: '#ffffff', shape: corners(4, 19, Math.PI / 4) },
  { id: 'yellow', name: 'Yellow', color: '#FFD700', deep: '#8a6b00', ink: '#4b3a00', shape: corners(3, 20, 0, 54) },
  { id: 'green', name: 'Green', color: '#4CBB17', deep: '#2c7409', ink: '#ffffff', shape: corners(4, 20) },
  { id: 'orange', name: 'Orange', color: '#FF7F00', deep: '#a34f00', ink: '#ffffff', shape: corners(5, 20) },
  { id: 'purple', name: 'Purple', color: '#6B3FA0', deep: '#4c2a76', ink: '#ffffff', shape: corners(6, 20) },
];
const CROWN = [['M22 34L16 8l18 12L50 2l16 18L84 8l-6 26z', '#ffcc33', '#9a6b00', 3]];

// The ways to sit down, first to play first.
export const SEATS = { alone: 1, two: 2, three: 3, four: 4, five: 5, six: 6 };
export const party = (key) => PLAYERS.slice(0, SEATS[key]);
export const partyName = (key) => party(key).map((p) => p.name).join(' and ') + (SEATS[key] === 1 ? ', alone' : '');

const layers = (p, crown) => [
  [disc(50, 50, 47), p.color, p.deep, 4],
  [p.shape, p.ink, p.ink, 9],
  ...(crown ? CROWN : []),
];
export function badgeSVG(p) {
  return `<svg class="badge" viewBox="0 0 100 100" aria-hidden="true">${layers(p)
    .map(([d, fill, line, w]) => `<path d="${d}" fill="${fill ?? 'none'}"${line ? ` stroke="${line}" stroke-width="${w}" stroke-linejoin="round" stroke-linecap="round"` : ''}/>`)
    .join('')}</svg>`;
}
// Draw a token on a canvas: middle x, y and how wide.
export function drawBadge(g, p, x, y, w, { crown = false, plain = false } = {}) {
  if (typeof Path2D === 'undefined') return;
  g.save();
  g.translate(x - w / 2, y - w / 2);
  g.scale(w / 100, w / 100);
  g.lineJoin = g.lineCap = 'round';
  for (const [d, fill, line, width] of (plain ? layers(p).slice(1) : layers(p))) paint(g, d, fill, line, width);
  if (crown) {
    g.translate(18, -23);
    g.scale(0.64, 0.64);
    for (const [d, fill, line, width] of CROWN) paint(g, d, fill, line, width);
  }
  g.restore();
}
function paint(g, d, fill, line, width) {
  const path = new Path2D(d);
  if (fill) (g.fillStyle = fill), g.fill(path);
  if (line) (g.strokeStyle = line), (g.lineWidth = width), g.stroke(path);
}
