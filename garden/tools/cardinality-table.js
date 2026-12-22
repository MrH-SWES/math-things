// Native Garden rebuild of apps/cardinality-table/index.html. A floor tool: catalog row ['cardinality-table', 'Cardinality Table', 0].
// Coordinates are local to ctx.group: x across, y away from the viewer, z up.
//
// The teaching move (K.CC.4): the last number said names how many. A round table has places set around
// it, 1 to 20. Each press seats one honey bead in the next place, starting at the top and going round
// clockwise: the bead rolls in from the side, and its count number lifts from the place and flies to the
// middle of the table, where it becomes the total. Take a bead off and the total steps back. Add or take
// away places to change how many the table holds.
import * as THREE from 'three';
import { V3, buzz, lid, refuse, phys, mesh, decal, relabel, pointer, gestures, reduced, RECORD_CSS, CLEAR, button, glyph, FONT, readout, PIC } from '../kit.js';

export const MIN_SEATS = 1,
  MAX_SEATS = 20;
const TABLE_R = 2.25,
  SEAT_R = 3.1,
  BEAD_R = 0.3;
const H = 0.32; // the tabletop's height: low, so the far places stay in view
export const seatAt = (i, n) => {
  const a = Math.PI / 2 - (2 * Math.PI * i) / n; // the first place at the far side, then clockwise seen from above
  return { x: Math.cos(a) * SEAT_R, y: Math.sin(a) * SEAT_R, a };
};

export function mount(ctx) {
  const { group, on, requestRender } = ctx;
  const ui = ctx.controls(
    `<div class="strip">
<div class="tools" role="group" aria-label="Beads">
${button('removeGuest', 'Take a bead away', glyph('−'))}
<span class="ct-l read" role="img" aria-label="Beads">${PIC.bead}</span>
${button('addGuest', 'Add a bead', glyph('+'))}
</div>
<div class="tools" role="group" aria-label="Places">
${button('removeSeat', 'Take a place away', glyph('−'))}
<span class="ct-l" id="seatRead"></span>
${button('addSeat', 'Add a place', glyph('+'))}
</div>
<div class="tools" role="group" aria-label="Table">${button('resetGuests', 'Clear the table', CLEAR)}</div>
</div>
<div class="sr-only" id="live" aria-live="polite"></div>`,
    RECORD_CSS + `.ct-l { align-self: center; font: 700 13px ${FONT}; color: #3a3d42; min-width: 3.2em; text-align: center; }`,
  );
  const $ = (id) => ui.getElementById(id);
  const live = $('live');
  let seats = 10,
    guests = 0,
    anim = null; // the one move in progress: { kind, index, t0, node }

  // ── THE TABLE ──
  const wood = phys(0xb98552, { roughness: 0.42, clearcoat: 0.55, clearcoatRoughness: 0.25 });
  const top = mesh(new THREE.CylinderGeometry(TABLE_R, TABLE_R * 0.96, H, 96).rotateX(Math.PI / 2), wood);
  top.position.z = H / 2;
  const rim = mesh(new THREE.TorusGeometry(TABLE_R, 0.06, 12, 96), phys(0x9a6a3c, { roughness: 0.4, clearcoat: 0.6 }), false);
  rim.position.z = H - 0.01;
  // the places: a low ring of floor around the table holding the sockets
  const ring = mesh(new THREE.RingGeometry(SEAT_R - 0.6, SEAT_R + 0.6, 128), new THREE.MeshStandardMaterial({ color: 0xe2dbd0, roughness: 0.7 }), false);
  ring.position.z = 0.004;
  ring.receiveShadow = true;
  group.add(top, rim, ring);
  const total = decal('0', '#AEAEB2', 1.6, 1.3, { weight: 800 });
  total.position.z = H + 0.005;
  group.add(total);
  total.userData.pick = { total: true };
  // The total waits under a lid until someone asks for it, so the counting is the child's to do.
  let covered = true;
  const cover = lid(0.82, { total: true });
  cover.position.z = H;
  group.add(cover);
  function setCover(on) {
    covered = on;
    drawTotal();
    say(on ? 'The total is covered.' : `${guests}.`);
    buzz(5);
    requestRender();
  }
  const socketsG = new THREE.Group(),
    beadsG = new THREE.Group();
  group.add(socketsG, beadsG);
  const honey = phys(0xe8a317, { roughness: 0.18, clearcoat: 1, clearcoatRoughness: 0.08, transmission: 0, sheen: 0 });
  const beadGeo = new THREE.SphereGeometry(BEAD_R, 28, 18);
  const socketGeo = new THREE.CylinderGeometry(0.42, 0.42, 0.05, 40).rotateX(Math.PI / 2).scale(1, 0.72, 1);
  const socketEmpty = phys(0xc4b6a2, { roughness: 0.6, clearcoat: 0.3 }),
    socketFull = phys(0xb8935a, { roughness: 0.5, clearcoat: 0.4 });
  const pad = new THREE.MeshBasicMaterial({ visible: false });
  const label = decal(' ', '#7A5A1E', 0.7, 0.6, { weight: 800 });
  label.visible = false;
  group.add(label);

  function drawSockets() {
    socketsG.clear();
    for (let i = 0; i < seats; i++) {
      const p = seatAt(i, seats);
      const s = mesh(socketGeo, i < guests ? socketFull : socketEmpty, false);
      s.receiveShadow = true;
      s.position.set(p.x, p.y, 0.025);
      s.rotation.z = p.a + Math.PI / 2;
      const hit = new THREE.Mesh(new THREE.CylinderGeometry(0.55, 0.55, 0.8, 12).rotateX(Math.PI / 2), pad);
      hit.position.z = 0.4;
      hit.userData.pick = { seat: i };
      s.add(hit);
      socketsG.add(s);
    }
  }
  function beadAt(i) {
    const b = mesh(beadGeo, honey);
    const p = seatAt(i, seats);
    b.position.set(p.x, p.y, BEAD_R + 0.04);
    b.userData.pick = { bead: i };
    return b;
  }
  function drawBeads() {
    beadsG.clear();
    for (let i = 0; i < guests; i++) if (!(anim && anim.kind === 'in' && anim.index === i && anim.phase === 'roll')) beadsG.add(beadAt(i));
  }
  function drawTotal(pulse = 0) {
    const n = anim && anim.kind === 'in' ? anim.index : guests; // the total waits until the count number lands
    relabel(total, String(n), n ? '#1D1D1F' : '#AEAEB2', { weight: 800 });
    const k = n < 10 ? 1 : 0.82;
    total.scale.setScalar(k * (1 + pulse * 0.08));
    total.visible = !covered;
    cover.visible = covered;
  }
  function render() {
    drawSockets();
    drawBeads();
    drawTotal();
    $('addGuest').disabled = guests >= seats;
    $('removeGuest').disabled = guests <= 0;
    $('addSeat').disabled = seats >= MAX_SEATS;
    $('removeSeat').disabled = seats <= Math.max(MIN_SEATS, guests);
    readout($('seatRead'), PIC.seat, seats, `${seats} place${seats === 1 ? '' : 's'}`);
    requestRender();
  }
  const say = (t) => (live.textContent = t);

  // ── MOVES ── a bead rolls in from the near side of the table, hopping, then its number flies to the middle
  const entrance = (i) => {
    const p = seatAt(i, seats);
    return { x: p.x >= 0 ? SEAT_R + 2 : -SEAT_R - 2, y: p.y };
  };
  const cubic = (p0, p1, p2, p3, t) => {
    const u = 1 - t;
    return { x: u ** 3 * p0.x + 3 * u * u * t * p1.x + 3 * u * t * t * p2.x + t ** 3 * p3.x, y: u ** 3 * p0.y + 3 * u * u * t * p1.y + 3 * u * t * t * p2.y + t ** 3 * p3.y };
  };
  const easeInOut = (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
  function addGuest() {
    if (guests >= seats || anim) return anim || refuse(ctx, beadsG);
    const index = guests++;
    buzz(6);
    if (reduced()) {
      render();
      return say(covered ? 'One more bead.' : `${guests}. ${guests} bead${guests === 1 ? '' : 's'} at the table.`);
    }
    const node = beadAt(index);
    group.add(node);
    anim = { kind: 'in', index, phase: 'roll', t0: performance.now(), node };
    render();
  }
  function removeGuest() {
    if (guests <= 0 || anim) return anim || refuse(ctx, socketsG);
    const index = --guests;
    buzz(4);
    say(covered ? 'One bead fewer.' : `${guests} bead${guests === 1 ? '' : 's'} at the table.`);
    if (reduced()) return render();
    const node = beadAt(index);
    group.add(node);
    anim = { kind: 'out', index, t0: performance.now(), node };
    render();
  }
  function resetGuests() {
    if (guests <= 0 || anim) return;
    covered = true;
    if (reduced()) {
      guests = 0;
      render();
      return say('The table is clear. 0.');
    }
    anim = { kind: 'reset', t0: performance.now(), nodes: beadsG.children.slice() };
    anim.nodes.forEach((n) => (beadsG.remove(n), group.add(n)));
    buzz(8);
  }
  function changeSeats(d) {
    const n = seats + d;
    if (anim) return;
    if (n < Math.max(MIN_SEATS, guests) || n > MAX_SEATS) return refuse(ctx, n < guests ? beadsG : socketsG);
    seats = n;
    buzz(4);
    render();
    say(`${seats} place${seats === 1 ? '' : 's'} at the table.`);
  }
  $('addGuest').onclick = addGuest;
  $('removeGuest').onclick = removeGuest;
  $('addSeat').onclick = () => changeSeats(1);
  $('removeSeat').onclick = () => changeSeats(-1);
  $('resetGuests').onclick = resetGuests;

  // ── POINTER ── tap an empty place to seat the next bead; tap a bead to take the last one away
  const ptr = pointer(ctx);
  const grabAt = (x, y) => {
    const o = ptr.pick(x, y, [...beadsG.children, ...socketsG.children, covered ? cover : total]);
    return o ? { ...o.userData.pick } : null;
  };
  gestures(ctx, {
    grab: (e) => grabAt(e.clientX, e.clientY),
    hover: (e) => !!grabAt(e.clientX, e.clientY),
    start: () => false,
    tap: (g) => (g.total ? setCover(!covered) : g.bead != null || g.seat < guests ? removeGuest() : addGuest()),
  });
  // + and − (or ↑ ↓) seat and take away beads; [ and ] change the places; Delete clears the table
  on('keydown', (e) => {
    if (e.key === '+' || e.key === '=' || e.key === 'ArrowUp' || e.key === ' ' || e.key === 'Enter') return e.preventDefault?.(), addGuest();
    if (e.key === '-' || e.key === 'ArrowDown') return e.preventDefault?.(), removeGuest();
    if (e.key === ']') return changeSeats(1);
    if (e.key === '[') return changeSeats(-1);
    if (e.key === 'Delete' || e.key === 'Backspace') return resetGuests();
  });

  render();

  return {
    bounds: () => new THREE.Box3(new V3(-SEAT_R - 0.7, -SEAT_R - 0.7, 0), new V3(SEAT_R + 0.7, SEAT_R + 0.7, H + 0.4)),
    focusElevation: 1.25,
    // the middle of the table, where the total rests
    pivot: () => new V3(0, 0, 0),
    directTap: (x, y) => !!grabAt(x, y),
    tick(now) {
      if (!anim) return false;
      const a = anim,
        t = now - a.t0;
      if (a.kind === 'in' && a.phase === 'roll') {
        const raw = Math.min(1, t / 600),
          e = easeInOut(raw);
        const dest = seatAt(a.index, seats),
          p0 = entrance(a.index);
        const guide = dest.x >= 0 ? Math.max(dest.x + 0.6, SEAT_R + 0.9) : Math.min(dest.x - 0.6, -SEAT_R - 0.9);
        const p = cubic(p0, { x: guide, y: p0.y }, { x: guide, y: dest.y }, dest, e);
        const hop = Math.abs(Math.sin(raw * Math.PI * 4.5)) * (1 - raw * 0.35) * 0.35;
        a.node.position.set(p.x, p.y, BEAD_R + 0.04 + hop);
        if (raw >= 1) {
          group.remove(a.node);
          a.phase = 'count';
          a.t0 = now;
          drawBeads();
          drawSockets();
          if (covered) {
            // counting is still the child's: no number comes up from the place
            anim = null;
            say('One more bead.');
            render();
            return true;
          }
          relabel(label, String(a.index + 1), '#7A5A1E', { weight: 800 });
          label.visible = true;
        }
      } else if (a.kind === 'in') {
        // the count number lifts from the place, then flies to the middle and becomes the total
        const raw = Math.min(1, t / 780);
        const s = seatAt(a.index, seats),
          from = { x: s.x * 0.86, y: s.y * 0.86 };
        let x, y, z, k;
        if (raw < 0.35) {
          const u = 1 - (1 - raw / 0.35) ** 3;
          (x = from.x), (y = from.y), (z = H + 0.4 + u * 0.4), (k = 0.72 + u * 0.42);
        } else {
          const u = easeInOut((raw - 0.35) / 0.65);
          (x = from.x * (1 - u)), (y = from.y * (1 - u)), (z = H + 0.8 - u * 0.75), (k = 1.14 - u * 0.15);
        }
        label.position.set(x, y, z);
        label.scale.setScalar(k);
        if (raw >= 1) {
          label.visible = false;
          anim = null;
          say(`${a.index + 1}. ${guests} bead${guests === 1 ? '' : 's'} at the table.`);
          drawTotal(1);
          a.pulse = now;
          anim = { kind: 'pulse', t0: now };
        }
      } else if (a.kind === 'pulse') {
        const raw = Math.min(1, t / 260);
        drawTotal(Math.sin(raw * Math.PI));
        if (raw >= 1) (anim = null), render();
      } else if (a.kind === 'out') {
        const raw = Math.min(1, t / 430),
          e = easeInOut(raw);
        const s = seatAt(a.index, seats),
          p3 = entrance(a.index);
        const guide = s.x >= 0 ? Math.max(s.x + 0.6, SEAT_R + 0.9) : Math.min(s.x - 0.6, -SEAT_R - 0.9);
        const p = cubic(s, { x: guide, y: s.y }, { x: guide, y: p3.y }, p3, e);
        a.node.position.set(p.x, p.y, BEAD_R + 0.04);
        a.node.scale.setScalar(1 - raw * 0.16);
        if (raw >= 1) group.remove(a.node), (anim = null), render();
      } else if (a.kind === 'reset') {
        const raw = Math.min(1, t / 360),
          e = 1 - (1 - raw) ** 3;
        a.nodes.forEach((n, i) => {
          n.position.z = BEAD_R + 0.04 + e * (1.2 + i * 0.03);
          n.scale.setScalar(Math.max(0.01, 1 - e));
        });
        if (raw >= 1) {
          a.nodes.forEach((n) => group.remove(n));
          guests = 0;
          anim = null;
          render();
          say('The table is clear. 0.');
        }
      }
      return true;
    },
    save: () => ({ seats, guests, total: anim && anim.kind === 'in' ? anim.index : guests, covered, moving: !!anim }),
    targets: () => {
      const t = { middle: new V3(0, 0, H) };
      for (let i = 0; i < seats; i++) {
        const p = seatAt(i, seats);
        t['seat' + i] = new V3(p.x, p.y, 0.1);
      }
      return t;
    },
    leave() {
      if (ctx.canvas) ctx.canvas.style.cursor = '';
    },
  };
}
