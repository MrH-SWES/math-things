/**
 * Math Things. — place-value scaffold (shared), revision 1.
 *
 * One teacher toggle per app turns the scaffold on. While it is on:
 *   1. Every numeral the app marks with data-pv-place is inked in the canonical
 *      place-value colour of its place.
 *   2. Any numeral the app marks with data-pv-explode can be tapped by a student
 *      to explode into expanded form (457 → 400 + 50 + 7). Each digit flies out
 *      of its own position; the placeholder zeros fade in grey. Tap again,
 *      tap anywhere, or press Escape to snap it back.
 *
 * Off by default. Nothing is saved. Wordless.
 *
 * Scope rule: whole numbers and decimals only. Fractions keep the canonical
 * denominator palette (math-things-fractions.js), and any app that already
 * uses colour to carry a different meaning leaves those numerals unmarked.
 * Numerals printed ON coloured enamel stay as they are.
 *
 * Palette fills come from docs/01_MATERIAL_SYSTEM.md. PLACE_INK holds darker
 * text-safe versions for numerals on light surfaces (hundreds yellow is
 * unreadable as text on white); they are tuned for large bold digits.
 *
 * Usage (from an app at apps/<name>/index.html):
 *   import { bindScaffoldToggle, SCAFFOLD_ICON, pvAttrs, explodeAttrs, digitsHTML }
 *     from '../../math-things-place-value.js';
 *   button.innerHTML = SCAFFOLD_ICON; bindScaffoldToggle(button);
 *   `<span ${pvAttrs(2)}>4</span>`                       // one digit in its own cell
 *   `<span ${explodeAttrs(457)}>${digitsHTML(457)}</span>` // a tappable numeral
 *   cells spread across a grid: give each cell explodeAttrs(457, 'dividend')
 */

export const PLACE_COLORS = Object.freeze({
  6: '#FF00FF', 5: '#6B3FA0', 4: '#FF7F00', 3: '#4CBB17', 2: '#FFD700', 1: '#4169E1', 0: '#DC143C',
  '-1': '#64D2FF', '-2': '#FF9F0A', '-3': '#7B00FF'
});

export const PLACE_INK = Object.freeze({
  6: '#B000B0', 5: '#6B3FA0', 4: '#C25E00', 3: '#2F8A0E', 2: '#9E7C00', 1: '#3557C9', 0: '#C8102E',
  '-1': '#0A86B8', '-2': '#B86A00', '-3': '#7B00FF'
});

const clampPlace = p => Math.max(-3, Math.min(6, p));
export const placeColor = p => PLACE_COLORS[clampPlace(p)];
export const placeInk = p => PLACE_INK[clampPlace(p)];

/** "457" → [{ch:'4',place:2},{ch:'5',place:1},{ch:'7',place:0}]; '.' gets place null. */
export function places(value) {
  const s = String(value).trim();
  const dot = s.indexOf('.');
  const whole = dot < 0 ? s.length : dot;
  return s.split('').map((ch, i) => ({ ch, place: ch === '.' ? null : (i < whole ? whole - 1 - i : whole - i) }));
}

/** Attributes for one digit that lives in its own cell. */
export const pvAttrs = p => `data-pv-place="${p}" style="--pv-ink:${placeInk(p)}"`;

/** A numeral as one span per digit, each marked with its place. */
export function digitsHTML(value) {
  return places(value).map(d => d.place === null
    ? '<span class="mt-pv-dot">.</span>'
    : `<span class="mt-pv-d" ${pvAttrs(d.place)}>${d.ch}</span>`).join('');
}

/** Make a numeral (or every cell of a numeral, via a shared group id) explodable. */
export const explodeAttrs = (value, group = '') =>
  `data-pv-explode="${value}"${group ? ` data-pv-group="${group}"` : ''} tabindex="0" role="button" aria-label="${value}"`;

/** Expanded-form terms: 457 → [{lead:'4',zeros:'00',place:2},…]; zero digits are skipped. */
export function expandedTerms(value) {
  return places(value).filter(d => d.place !== null && d.ch !== '0').map(d => d.place >= 0
    ? { place: d.place, before: '', lead: d.ch, after: '0'.repeat(d.place) }
    : { place: d.place, before: '0.' + '0'.repeat(-d.place - 1), lead: d.ch, after: '' });
}

export const SCAFFOLD_ICON = `<svg viewBox="0 0 24 24" aria-hidden="true" style="fill:none"><rect x="1.5" y="7" width="6" height="10" rx="1.8" style="fill:var(--mt-pv-i2,#C9CCD2);stroke:none"/><rect x="9" y="7" width="6" height="10" rx="1.8" style="fill:var(--mt-pv-i1,#B9BDC4);stroke:none"/><rect x="16.5" y="7" width="6" height="10" rx="1.8" style="fill:var(--mt-pv-i0,#A9AEB6);stroke:none"/></svg>`;

const CSS = `
.mt-pv-on [data-pv-place]{color:var(--pv-ink)!important}
.mt-pv-on [data-pv-explode]{cursor:pointer;transition:background .2s}
.mt-pv-on [data-pv-explode]:hover{background:rgba(0,0,0,.045)}
[data-pv-explode]:focus{outline:none}
.mt-pv-on [data-pv-explode]:focus-visible{outline:2.5px solid #4169E1;outline-offset:2px}
.mt-pv-on [aria-pressed="true"]{--mt-pv-i2:#FFD700;--mt-pv-i1:#4169E1;--mt-pv-i0:#DC143C}
.mt-pv-pop{position:fixed;z-index:1000;display:flex;align-items:baseline;gap:.32em;padding:.42em .7em;border-radius:20px;background:rgba(251,252,254,.97);border:1px solid rgba(0,0,0,.06);box-shadow:0 16px 38px rgba(0,0,0,.15),0 2px 6px rgba(0,0,0,.08);font:700 clamp(26px,3.2vw,38px)/1.1 Lexend,system-ui,sans-serif;font-variant-numeric:tabular-nums;white-space:nowrap;color:#1D1D1F;cursor:pointer;user-select:none}
.mt-pv-term{display:inline-flex;align-items:baseline}
.mt-pv-term b{display:inline-block;color:var(--pv-ink);font-weight:800}
.mt-pv-term i{font-style:normal;color:#AEAEB2}
.mt-pv-plus{color:#86868B;font-weight:400}
@media (prefers-reduced-motion:reduce){.mt-pv-pop *{animation:none!important;transition:none!important}}
`;

let open = null;
const reduce = () => matchMedia('(prefers-reduced-motion: reduce)').matches;

function ensureCSS() {
  if (document.getElementById('mt-pv-css')) return;
  const st = document.createElement('style');
  st.id = 'mt-pv-css';
  st.textContent = CSS;
  document.head.appendChild(st);
}

export const isScaffold = () => document.documentElement.classList.contains('mt-pv-on');

export function setScaffold(on) {
  ensureCSS();
  document.documentElement.classList.toggle('mt-pv-on', !!on);
  if (!on) collapse(true);
  document.dispatchEvent(new CustomEvent('mt-pv-change', { detail: { on: !!on } }));
}

export function bindScaffoldToggle(button) {
  ensureCSS();
  if (!button.innerHTML.trim()) button.innerHTML = SCAFFOLD_ICON;
  button.setAttribute('aria-pressed', String(isScaffold()));
  if (!button.getAttribute('aria-label')) button.setAttribute('aria-label', 'Place value colours and expanded form');
  button.addEventListener('click', () => {
    setScaffold(!isScaffold());
    button.setAttribute('aria-pressed', String(isScaffold()));
  });
}

function sourcesFor(el) {
  const g = el.dataset.pvGroup;
  const roots = g ? [...document.querySelectorAll(`[data-pv-group="${cssEscape(g)}"]`)] : [el];
  return roots.flatMap(r => r.matches('[data-pv-place]') ? [r] : [...r.querySelectorAll('[data-pv-place]')]);
}
function cssEscape(s) { return (window.CSS && window.CSS.escape) ? window.CSS.escape(s) : s; }

function unionRect(els) {
  const rs = els.map(e => e.getBoundingClientRect()).filter(r => r.width || r.height);
  if (!rs.length) return null;
  const l = Math.min(...rs.map(r => r.left)), t = Math.min(...rs.map(r => r.top));
  const r = Math.max(...rs.map(r => r.right)), b = Math.max(...rs.map(r => r.bottom));
  return { left: l, top: t, right: r, bottom: b, width: r - l, height: b - t };
}

function explode(el) {
  const value = el.dataset.pvExplode;
  const terms = expandedTerms(value);
  if (!terms.length) return;
  const srcs = sourcesFor(el);
  const anchor = unionRect(srcs.length ? srcs : [el]);
  if (!anchor) return;
  const pop = document.createElement('div');
  pop.className = 'mt-pv-pop';
  pop.setAttribute('role', 'status');
  pop.setAttribute('aria-label', terms.map(t => t.before + t.lead + t.after).join(' plus '));
  pop.innerHTML = terms.map((t, i) =>
    `${i ? '<span class="mt-pv-plus">+</span>' : ''}<span class="mt-pv-term" style="--pv-ink:${placeInk(t.place)}">${t.before ? `<i>${t.before}</i>` : ''}<b data-place="${t.place}">${t.lead}</b>${t.after ? `<i>${t.after}</i>` : ''}</span>`).join('');
  document.body.appendChild(pop);
  const pr = pop.getBoundingClientRect();
  const vw = innerWidth, vh = innerHeight, gap = 12;
  let left = anchor.left + anchor.width / 2 - pr.width / 2;
  left = Math.max(10, Math.min(vw - pr.width - 10, left));
  let top = anchor.bottom + gap;
  if (top + pr.height > vh - 10) top = Math.max(10, anchor.top - gap - pr.height);
  pop.style.left = left + 'px';
  pop.style.top = top + 'px';
  open = { el, pop, srcs };
  if (reduce()) return;
  pop.animate([{ opacity: 0, transform: 'scale(.92)' }, { opacity: 1, transform: 'none' }], { duration: 260, easing: 'cubic-bezier(.22,1,.36,1)' });
  pop.querySelectorAll('b[data-place]').forEach((b, i) => {
    const src = srcs.find(s => s.dataset.pvPlace === b.dataset.place);
    if (!src) return;
    const a = src.getBoundingClientRect(), z = b.getBoundingClientRect();
    b.animate([{ transform: `translate(${a.left - z.left}px,${a.top - z.top}px) scale(${a.height / z.height || 1})` }, { transform: 'none' }],
      { duration: 460, delay: i * 50, easing: 'cubic-bezier(.34,1.3,.64,1)', fill: 'backwards' });
  });
  pop.querySelectorAll('i,.mt-pv-plus').forEach(x =>
    x.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 260, delay: 260, fill: 'backwards' }));
}

function collapse(instant) {
  if (!open) return;
  const { pop, srcs } = open;
  open = null;
  if (instant || reduce() || !document.body.contains(pop)) { pop.remove(); return; }
  pop.querySelectorAll('i,.mt-pv-plus').forEach(x => x.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 140, fill: 'forwards' }));
  const anims = [...pop.querySelectorAll('b[data-place]')].map(b => {
    const src = srcs.find(s => s.dataset.pvPlace === b.dataset.place && document.body.contains(s));
    if (!src) return null;
    const a = src.getBoundingClientRect(), z = b.getBoundingClientRect();
    return b.animate([{ transform: 'none' }, { transform: `translate(${a.left - z.left}px,${a.top - z.top}px) scale(${a.height / z.height || 1})` }],
      { duration: 320, easing: 'cubic-bezier(.4,0,.2,1)', fill: 'forwards' });
  }).filter(Boolean);
  pop.animate([{ background: 'rgba(251,252,254,.97)' }, { background: 'rgba(251,252,254,0)', boxShadow: 'none', borderColor: 'transparent' }], { duration: 260, fill: 'forwards' });
  Promise.all(anims.map(a => a.finished)).then(() => pop.remove(), () => pop.remove());
}

function onActivate(e) {
  if (!isScaffold()) return;
  if (open && open.pop.contains(e.target)) { collapse(); return; }
  const el = e.target.closest && e.target.closest('[data-pv-explode]');
  if (!el) { collapse(); return; }
  const same = open && (open.el === el || (el.dataset.pvGroup && open.el.dataset.pvGroup === el.dataset.pvGroup));
  collapse(same ? false : true);
  if (!same) explode(el);
}

if (typeof document !== 'undefined') {
  ensureCSS();
  document.addEventListener('click', onActivate);
  document.addEventListener('keydown', e => {
    if (e.key === 'Escape') collapse();
    if ((e.key === 'Enter' || e.key === ' ') && e.target.closest && e.target.closest('[data-pv-explode]') && isScaffold()) { e.preventDefault(); onActivate(e); }
  });
  addEventListener('resize', () => collapse(true));
  addEventListener('scroll', () => collapse(true), true);
}
