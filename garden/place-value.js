/**
 * Math Things. — place-value scaffold (shared), revision 2.
 *
 * Two independent supports:
 *
 *   1. Expanded form, always available. A student taps a numeral the app has
 *      marked with explodeAttrs() and it breaks apart where it stands:
 *      457 → 400 + 50 + 7. The placeholder zeros and the plus signs grow out
 *      of the digits, so whatever holds the numeral (a division bracket, a
 *      cell, a label) widens to fit. Tap again to close it up. An expanded
 *      numeral stays expanded when the app redraws, as long as its value and
 *      group are unchanged.
 *
 *   2. Place-value colours, a teacher toggle (off by default). Every digit the
 *      app marks with data-pv-place is inked in its place's canonical colour.
 *      Expanded form works the same with colours on or off.
 *
 * Nothing is saved. Wordless.
 *
 * Scope rule: whole numbers and decimals only. Fractions keep the canonical
 * denominator palette (math-things-fractions.js), and any app that already
 * uses colour to carry a different meaning leaves those numerals unmarked.
 * Numerals printed ON coloured enamel stay as they are.
 *
 * Expanded form skips zero digits (407 → 400 + 7); a zero digit's spot is left
 * blank so columns stay put. Decimals: 3.25 → 3 + 0.2 + 0.05.
 *
 * While a numeral is expanded, its container (the parent of its first digit)
 * carries data-pv-open, so an app can re-align a column layout if it needs to.
 *
 * Garden adapter for math-things-place-value.js. Each instrument owns
 * its place colours and expanded numerals in its shadow root.
 * Usage in a Garden tool module
 *   import { installPlaceValue, pvAttrs, explodeAttrs, digitsHTML }
 *     from '../place-value.js';
 *   const { bindColorToggle } = installPlaceValue(ui);
 *   bindColorToggle(button);                                // empty <button>: icon filled in
 *   `<span ${explodeAttrs(457)}>${digitsHTML(457)}</span>`   // a tappable numeral
 *   `<span ${pvAttrs(2)}>4</span>`                           // one digit in its own cell
 *   a numeral spread across cells: put explodeAttrs(457, 'dividend') AND pvAttrs(place)
 *   on every cell (one digit per cell)
 */

export const PLACE_COLORS = Object.freeze({
  6: '#FF00FF',
  5: '#6B3FA0',
  4: '#FF7F00',
  3: '#4CBB17',
  2: '#FFD700',
  1: '#4169E1',
  0: '#DC143C',
  '-1': '#64D2FF',
  '-2': '#FF9F0A',
  '-3': '#7B00FF',
});

export const PLACE_INK = Object.freeze({
  6: '#B000B0',
  5: '#6B3FA0',
  4: '#C25E00',
  3: '#2F8A0E',
  2: '#9E7C00',
  1: '#3557C9',
  0: '#C8102E',
  '-1': '#0A86B8',
  '-2': '#B86A00',
  '-3': '#7B00FF',
});

const clampPlace = (p) => Math.max(-3, Math.min(6, p));
export const placeColor = (p) => PLACE_COLORS[clampPlace(p)];
export const placeInk = (p) => PLACE_INK[clampPlace(p)];

/** "457" → [{ch:'4',place:2},{ch:'5',place:1},{ch:'7',place:0}]; '.' gets place null. */
export function places(value) {
  const s = String(value).trim();
  const dot = s.indexOf('.');
  const whole = dot < 0 ? s.length : dot;
  return s.split('').map((ch, i) => ({ ch, place: ch === '.' ? null : i < whole ? whole - 1 - i : whole - i }));
}

/** Attributes for one digit that lives in its own cell. */
export const pvAttrs = (p) => `data-pv-place="${p}" style="--pv-ink:${placeInk(p)}"`;

/** A numeral as one span per digit, each marked with its place. */
export function digitsHTML(value) {
  return places(value)
    .map((d) =>
      d.place === null
        ? '<span class="mt-pv-dot">.</span>'
        : `<span class="mt-pv-d" ${pvAttrs(d.place)}>${d.ch}</span>`,
    )
    .join('');
}

/** Make a numeral (or every cell of a numeral, via a shared group id) tappable to expand. */
export const explodeAttrs = (value, group = '') =>
  `data-pv-explode="${value}"${group ? ` data-pv-group="${group}"` : ''} tabindex="0" role="button" aria-label="${value}"`;

/** Expanded-form terms: 457 → [{before:'',lead:'4',after:'00',place:2},…]; zero digits are skipped. */
export function expandedTerms(value) {
  return places(value)
    .filter((d) => d.place !== null && d.ch !== '0')
    .map((d) =>
      d.place >= 0
        ? { place: d.place, before: '', lead: d.ch, after: '0'.repeat(d.place) }
        : { place: d.place, before: '0.' + '0'.repeat(-d.place - 1), lead: d.ch, after: '' },
    );
}

export const SCAFFOLD_ICON = `<svg viewBox="0 0 24 24" aria-hidden="true" style="fill:none"><rect x="1.5" y="7" width="6" height="10" rx="1.8" style="fill:var(--mt-pv-i2,#C9CCD2);stroke:none"/><rect x="9" y="7" width="6" height="10" rx="1.8" style="fill:var(--mt-pv-i1,#B9BDC4);stroke:none"/><rect x="16.5" y="7" width="6" height="10" rx="1.8" style="fill:var(--mt-pv-i0,#A9AEB6);stroke:none"/></svg>`;

const CSS = `
:host(.mt-pv-on) [data-pv-place]{color:var(--pv-ink)!important}
:host(.mt-pv-on) [aria-pressed="true"]{--mt-pv-i2:#FFD700;--mt-pv-i1:#4169E1;--mt-pv-i0:#DC143C}
[data-pv-explode]{cursor:pointer}
[data-pv-explode]:focus{outline:none}
[data-pv-explode]:focus-visible{outline:2.5px solid #4169E1;outline-offset:2px}
mt-z,mt-plus{display:inline-block;overflow:hidden;vertical-align:bottom;white-space:nowrap;font:inherit;color:#AEAEB2!important;margin:0;padding:0;border:0;background:none;width:auto;height:auto}
mt-plus{color:#86868B!important;font-weight:400;padding:0 .18em}
.mt-pv-blank{color:transparent!important}
.mt-pv-gone{display:none!important}
`;

const reduce = () => typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;

export function installPlaceValue(ui) {
  function ensureCSS() {
    if (typeof document === 'undefined' || ui.getElementById('mt-pv-css')) return;
    const st = document.createElement('style');
    st.id = 'mt-pv-css';
    st.textContent = CSS;
    ui.appendChild(st);
  }

  /* ── Colours (teacher toggle) ── */
  const colorsOn = () => ui.host.classList.contains('mt-pv-on');

  function setColors(on) {
    ensureCSS();
    ui.host.classList.toggle('mt-pv-on', !!on);
    ui.dispatchEvent(new CustomEvent('mt-pv-change', { detail: { on: !!on } }));
  }

  function bindColorToggle(button) {
    ensureCSS();
    if (!button.innerHTML.trim()) button.innerHTML = SCAFFOLD_ICON;
    button.setAttribute('aria-pressed', String(colorsOn()));
    if (!button.getAttribute('aria-label')) button.setAttribute('aria-label', 'Place value colours');
    button.addEventListener('click', () => {
      setColors(!colorsOn());
      button.setAttribute('aria-pressed', String(colorsOn()));
    });
  }

  /* ── Expanded form, in place ── */
  const openKeys = new Set();
  const keyOf = (el) =>
    (el.dataset.pvGroup ? 'g:' + el.dataset.pvGroup : 'e:' + (el.id || '')) + '|' + el.dataset.pvExplode;

  function membersOf(el) {
    const g = el.dataset.pvGroup;
    if (!g) return [el];
    return [...ui.querySelectorAll('[data-pv-explode]')].filter(
      (x) => x.dataset.pvGroup === g && x.dataset.pvExplode === el.dataset.pvExplode,
    );
  }
  const digitEls = (members) =>
    members.flatMap((m) => (m.matches('[data-pv-place]') ? [m] : [...m.querySelectorAll('[data-pv-place]')]));
  const dotEls = (members) =>
    members.flatMap((m) => [...m.querySelectorAll('.mt-pv-dot')].concat(m.matches('.mt-pv-dot') ? [m] : []));

  function grow(nodes, open) {
    if (reduce()) return Promise.resolve();
    return Promise.all(
      nodes.map((n, i) => {
        const w = n.scrollWidth;
        const frames = open
          ? [
              { maxWidth: '0px', opacity: 0 },
              { maxWidth: w + 'px', opacity: 1 },
            ]
          : [
              { maxWidth: w + 'px', opacity: 1 },
              { maxWidth: '0px', opacity: 0 },
            ];
        return n
          .animate(frames, {
            duration: open ? 380 : 240,
            delay: open ? i * 30 : 0,
            easing: 'cubic-bezier(.22,1,.36,1)',
            fill: open ? 'backwards' : 'forwards',
          })
          .finished.catch(() => {});
      }),
    );
  }

  function expand(el, animate) {
    const members = membersOf(el),
      digits = digitEls(members);
    if (!digits.length || digits[0].dataset.pvX) return;
    const nonzero = digits.filter((d) => (d.dataset.pvCh ?? d.textContent.trim()) !== '0');
    if (!nonzero.length) return;
    const last = nonzero[nonzero.length - 1],
      added = [];
    digits.forEach((d) => {
      const ch = d.dataset.pvCh ?? d.textContent.trim();
      d.dataset.pvCh = ch;
      d.dataset.pvX = '1';
      const place = +d.dataset.pvPlace;
      if (ch === '0' && digits.length > 1) {
        d.classList.add('mt-pv-blank');
        return;
      }
      if (place > 0) {
        const z = document.createElement('mt-z');
        z.textContent = '0'.repeat(place);
        d.appendChild(z);
        added.push(z);
      }
      if (place < 0) {
        const z = document.createElement('mt-z');
        z.textContent = '0.' + '0'.repeat(-place - 1);
        d.insertBefore(z, d.firstChild);
        added.push(z);
      }
      if (d !== last) {
        const p = document.createElement('mt-plus');
        p.textContent = '+';
        d.appendChild(p);
        added.push(p);
      }
    });
    dotEls(members).forEach((x) => x.classList.add('mt-pv-gone'));
    if (digits[0].parentElement) digits[0].parentElement.dataset.pvOpen = '1';
    members.forEach((m) =>
      m.setAttribute(
        'aria-label',
        expandedTerms(el.dataset.pvExplode)
          .map((t) => t.before + t.lead + t.after)
          .join(' plus '),
      ),
    );
    openKeys.add(keyOf(el));
    if (animate) grow(added, true);
  }

  function contract(el, animate) {
    const members = membersOf(el),
      digits = digitEls(members);
    openKeys.delete(keyOf(el));
    const added = digits.flatMap((d) => [...d.querySelectorAll('mt-z,mt-plus')]);
    const finish = () => {
      added.forEach((n) => n.remove());
      digits.forEach((d) => {
        delete d.dataset.pvX;
        d.classList.remove('mt-pv-blank');
      });
      dotEls(members).forEach((x) => x.classList.remove('mt-pv-gone'));
      if (digits[0] && digits[0].parentElement) delete digits[0].parentElement.dataset.pvOpen;
      members.forEach((m) => m.setAttribute('aria-label', el.dataset.pvExplode));
    };
    if (animate) grow(added, false).then(finish);
    else finish();
  }

  const isExpanded = (el) => openKeys.has(keyOf(el));
  function toggleExpanded(el) {
    isExpanded(el) ? contract(el, true) : expand(el, true);
  }

  /* Re-apply open expansions after the app redraws; forget ones whose numeral is gone. */
  function reapply() {
    if (!openKeys.size) return;
    const all = [...ui.querySelectorAll('[data-pv-explode]')];
    for (const k of [...openKeys]) {
      const hit = all.find((el) => keyOf(el) === k);
      if (!hit) {
        openKeys.delete(k);
        continue;
      }
      expand(hit, false);
    }
  }

  if (typeof document !== 'undefined') {
    ensureCSS();
    ui.addEventListener('click', (e) => {
      const el = e.target.closest && e.target.closest('[data-pv-explode]');
      if (el) toggleExpanded(el);
    });
    ui.addEventListener('keydown', (e) => {
      const el = (e.key === 'Enter' || e.key === ' ') && e.target.closest && e.target.closest('[data-pv-explode]');
      if (el) {
        e.preventDefault();
        toggleExpanded(el);
      }
    });
    const start = () => new MutationObserver(reapply).observe(ui, { childList: true, subtree: true });
    if (ui) start();
    else ui.addEventListener('DOMContentLoaded', start);
  }

  return { bindColorToggle, colorsOn };
}
