// The room is for standing, Focus is for leaning in (Will, Dec 22).
//
// From the standing view you see the dock in front of you and its two neighbours, and the
// place where the floor meets the wall. A tool that lands on a dock lands there without
// moving you. You only step back when the ring of docks widens, just far enough to keep
// those docks in view. On a narrow screen one dock fills the view and the arrows do the rest.
//
// The view stays the room's until the viewer pans, zooms or turns it. After that it is
// theirs, and only the arrows or the step-back button take it again.
import { fit } from './focus.js';
import { STANDING } from './room.js';

const MARGIN = 14; // pixels of clear floor at the sides of the outer docks

export function createStanding({ camera, controls, docks, reduced, face, clear }) {
  let at = null; // the dock faced, while the view is the room's
  const wide = () => innerWidth / innerHeight >= 1.2;
  const slots = docks.slots.length;
  const front = (k) => (wide() ? [k, (k + 1) % slots, (k + slots - 1) % slots] : [k]);

  // The part of the screen the docks may fill. They rest low, with the room above them.
  function area() {
    const { top, bottom } = clear();
    const side = Math.max(MARGIN, innerWidth * 0.012);
    return { left: side, right: innerWidth - side, top, bottom };
  }
  function look(k, a = area()) {
    const points = front(k).flatMap((j) => docks.points(j));
    return fit(camera, points, docks.heading(k), STANDING, a, { rest: wide() ? 1 : 0.62 });
  }
  function view(k) {
    const a = area(),
      own = look(k, a);
    if (!wide()) return own;
    // One distance for the whole ring, so turning to the next dock never zooms.
    const distance = Math.max(...docks.slots.map((j) => look(j, a).distance));
    return { distance, target: own.at(distance) };
  }
  function stand(k, immediate = false) {
    const v = view(k);
    at = k;
    controls.frame(v.target, docks.heading(k), STANDING, v.distance, immediate || reduced.matches);
    face(docks.heading(k), immediate || reduced.matches);
    return v;
  }
  // Where a viewer standing at dock k has their eye, and what they look at.
  function sight(k) {
    const v = view(k),
      heading = docks.heading(k),
      flat = Math.cos(STANDING) * v.distance;
    const eye = v.target.clone();
    eye.x += Math.sin(heading) * flat;
    eye.y -= Math.cos(heading) * flat;
    eye.z += Math.sin(STANDING) * v.distance;
    return { eye, target: v.target };
  }
  return {
    stand,
    front,
    sight,
    get at() {
      return at;
    },
    // The viewer, or a tool they asked to frame, has taken the view.
    leave() {
      at = null;
    },
    // The ring has changed under a standing viewer. Step only if it matters.
    settle(immediate = false) {
      if (at === null) return false;
      const v = view(at);
      const now = camera.position.distanceTo(controls.target);
      if (!immediate && Math.abs(v.distance / now - 1) < 0.01 && v.target.distanceTo(controls.target) < now * 0.01) return false;
      stand(at, immediate);
      return true;
    },
  };
}
