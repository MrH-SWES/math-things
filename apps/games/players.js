// Who is playing. Four children's tokens and the owl, who plays when a child has nobody to play with.
// The star, the heart and the owl come from Market Day. Every token has its own shape as well as its own
// color, so nobody has to tell two colors apart to know whose turn it is.
import * as THREE from 'three';

const P = (n) => Math.round(n * 100) / 100;
const disc = (x, y, r, ry = r) => `M${x - r} ${y}a${r} ${ry} 0 1 0 ${2 * r} 0a${r} ${ry} 0 1 0 ${-2 * r} 0Z`;
function starPath(cx, cy, r) {
  let d = '';
  for (let i = 0; i < 10; i++) {
    const a = -Math.PI / 2 + (i * Math.PI) / 5,
      rr = i % 2 ? r * 0.47 : r;
    d += (i ? 'L' : 'M') + P(cx + Math.cos(a) * rr) + ' ' + P(cy + Math.sin(a) * rr);
  }
  return d + 'Z';
}
function bloomPath(cx, cy, r) {
  let d = '';
  for (let i = 0; i < 5; i++) {
    const a = -Math.PI / 2 + (i * 2 * Math.PI) / 5;
    d += disc(P(cx + Math.cos(a) * r * 0.56), P(cy + Math.sin(a) * r * 0.56), P(r * 0.46));
  }
  return d;
}

// A picture is a list of layers on a 100 by 100 square: [path, fill, outline, outline width].
export const KIDS = [
  { id: 'star', name: 'Star', color: '#16877d', deep: '#0b5a53', ink: '#fff7d1', shape: [[starPath(50, 53, 34), '#fff7d1']] },
  { id: 'heart', name: 'Heart', color: '#e2553c', deep: '#a93824', ink: '#fff4ef', shape: [['M50 80C23 61 18 45 23 35c6-12 21-13 27-2 6-11 21-10 27 2 5 10 0 26-27 45z', '#fff4ef']] },
  { id: 'moon', name: 'Moon', color: '#5b57c8', deep: '#3b388f', ink: '#efeeff', shape: [['M60 18a33 33 0 1 0 22 46 27 27 0 0 1-22-46z', '#efeeff']] },
  { id: 'bloom', name: 'Flower', color: '#c98500', deep: '#8a5a00', ink: '#fff6dc', shape: [[bloomPath(50, 51, 33), '#fff6dc'], [disc(50, 51, 9), '#c98500']] },
];
const OWL = [
  ['M24 26l13 14M76 26L63 40', null, '#5d4026', 8],
  [disc(50, 55, 29, 31), '#8d6a49', '#5d4026', 3],
  [disc(50, 67, 17, 16), '#d9bd94'],
  [disc(38, 46, 11.5), '#fff', '#5d4026', 2.5],
  [disc(62, 46, 11.5), '#fff', '#5d4026', 2.5],
  [disc(39.5, 47, 5), '#2b2420'],
  [disc(60.5, 47, 5), '#2b2420'],
  ['M44 55h12l-6 10z', '#f5a623', '#9a5d0c', 1.5],
];
const CROWN = [['M22 34L16 8l18 12L50 2l16 18L84 8l-6 26z', '#ffcc33', '#9a6b00', 3]];

// The ways to sit down: a list of 'kid' and 'owl', first to play first.
export const SEATS = {
  alone: ['kid'],
  owl: ['kid', 'owl'],
  two: ['kid', 'kid'],
  three: ['kid', 'kid', 'kid'],
  four: ['kid', 'kid', 'kid', 'kid'],
};
export const party = (key) => SEATS[key].map((kind, i) => ({ ...KIDS[i], owl: kind === 'owl', name: kind === 'owl' ? 'The owl' : KIDS[i].name }));
export const partyName = (key) => party(key).map((p) => p.name).join(' and ') + (SEATS[key].length === 1 ? ', alone' : '');

const layers = (p, crown) => [
  [disc(50, 50, 47), p.color, p.deep, 4],
  ...(p.owl ? OWL : p.shape),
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
export function badgeTexture(p, size = 256, plain = false) {
  const c = document.createElement('canvas');
  c.width = c.height = size;
  drawBadge(c.getContext('2d'), p, size / 2, size / 2, size * (plain ? 1 : 0.98), { plain });
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}
