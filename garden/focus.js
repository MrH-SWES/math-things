// The shared camera's focus and clip rules, for any tool that wants the room to look
// at one thing at its own magnitude. Pure math plus two small camera writes.
import { Box3, MathUtils, Vector3 } from 'three';

// Distance from a perspective camera at which a sphere of this radius fills the narrower field.
export function frameDistance(radius, fovDeg, aspect, margin = 1.3) {
  const v = (fovDeg * Math.PI) / 360;
  const half = Math.min(v, Math.atan(Math.tan(v) * aspect));
  return (radius * margin) / Math.sin(half);
}

// Near and far planes for a camera this far from its target. Identical to the room's
// original rule through d = 6000; beyond that near grows so a trillion keeps its depth precision.
export function clipFor(d) {
  return { near: MathUtils.clamp(d / 300, 0.01, Math.max(2, d / 3000)), far: Math.max(300, d * 30) };
}

// Keep the heading and tilt. Move the target to `center` and back off until `radius` fits.
// `baseMin` is the room's own closest zoom, lowered only when the subject is smaller than it.
export function focusCamera(camera, controls, center, radius, baseMin = controls.minDistance) {
  const dir = camera.position.clone().sub(controls.target);
  if (!(dir.lengthSq() > 1e-18)) dir.set(-0.4045, -0.7006, 0.5878);
  dir.normalize();
  const d = frameDistance(radius, camera.fov, camera.aspect);
  if (![d, center.x, center.y, center.z].every(Number.isFinite)) return null;
  controls.minDistance = Math.min(baseMin, d / 2);
  controls.maxDistance = Math.max(controls.maxDistance, d * 2);
  controls.target.copy(center);
  camera.position.copy(center).addScaledVector(dir, d);
  controls.settle?.();
  controls.update();
  return { distance: d, target: center.clone(), position: camera.position.clone() };
}

export const takePose = (camera, controls) => ({
  position: camera.position.clone(),
  quaternion: camera.quaternion.clone(),
  target: controls.target.clone(),
  minDistance: controls.minDistance,
  maxDistance: controls.maxDistance,
});

export function restorePose(camera, controls, pose, baseMin = pose.minDistance) {
  controls.settle?.();
  controls.minDistance = baseMin;
  controls.maxDistance = pose.maxDistance;
  controls.target.copy(pose.target);
  camera.position.copy(pose.position);
  // OrbitControls.update() would convert the saved numbers to spherical
  // coordinates and back. Keep the original pose bit for bit.
  camera.quaternion.copy(pose.quaternion);
  camera.updateMatrixWorld();
}

// An open tray, its upright rail and a stack of cubes fill only part
// of their enclosing box. Use the actual parts for the projected outline.
// A machine is a low tray with its hundreds standing at the back left. Framing the empty air above
// the rest of the tray would only make everything smaller.
export function machineParts({ min, max }) {
  const low = new Box3(min.clone(), new Vector3(max.x, max.y, Math.min(max.z, 1.4)));
  const flats = new Box3(
    new Vector3(min.x + 0.06 * (max.x - min.x), (min.y + max.y) / 2, min.z),
    new Vector3(min.x + 0.66 * (max.x - min.x), max.y - 0.8, max.z),
  );
  return [low, flats];
}

export function focusBoxes(tool) {
  const own = tool.api.focusParts?.();
  if (own?.length) return own;
  const parts = tool.api.surfaces ?? tool.api.solids?.();
  return parts?.length > 1 ? parts : [tool.api.bounds()];
}

// From this heading and elevation, how far back the camera has to be for every world point to
// land inside `area`, and where it should look. `rest` slides the subject from the middle of
// the area (0) to its bottom edge (1).
export function fit(camera, points, az, el, area, { center = points[0], least = 0, rest = 0 } = {}) {
  const eye = new Vector3(Math.sin(az) * Math.cos(el), -Math.cos(az) * Math.cos(el), Math.sin(el));
  const right = new Vector3(Math.cos(az), Math.sin(az), 0);
  const up = new Vector3().crossVectors(eye, right);
  const corners = points.map((point) => {
    const p = point.clone().sub(center);
    return { x: p.dot(right), y: p.dot(up), z: p.dot(eye) };
  });
  // In camera space each corner at depth z must project between slopes
  // lo and hi. Intersect the possible offsets for every corner.
  // A bounding sphere would leave a long ruler tiny on a wide screen.
  const focal = innerHeight / (2 * Math.tan(MathUtils.degToRad(camera.fov / 2)));
  function axis(key, min, max, low = 0) {
    const lo = min / focal, hi = max / focal;
    const a = Math.max(...corners.map((p) => p[key] + hi * p.z));
    const b = Math.min(...corners.map((p) => p[key] + lo * p.z));
    function offset(d) {
      // Centre the silhouette in screen space, constrained by the
      // toolbar, slate and safe area. Perspective makes the two visible
      // extremes depend on depth as well as the offset.
      let from = a - hi * d, to = b - lo * d;
      const edge = to; // the subject's lowest point rests on the area's bottom edge
      for (let i = 0; i < 20 && to - from > 1e-6; i++) {
        const mid = (from + to) / 2;
        const slopes = corners.map((p) => (p[key] - mid) / (d - p.z));
        if (Math.min(...slopes) + Math.max(...slopes) > 0) from = mid;
        else to = mid;
      }
      const middle = (from + to) / 2;
      return middle + (edge - middle) * low;
    }
    return { distance: (a - b) / (hi - lo), offset };
  }
  const x = axis('x', area.left - innerWidth / 2, area.right - innerWidth / 2);
  const y = axis('y', innerHeight / 2 - area.bottom, innerHeight / 2 - area.top, rest);
  const distance = Math.max(x.distance, y.distance, least);
  const at = (d) => center.clone().addScaledVector(right, x.offset(d)).addScaledVector(up, y.offset(d));
  return { distance, at, target: at(distance), eye };
}

// Leave the tool in its seat. Look squarely at a board, down at a tray,
// or obliquely across a solid so its depth and handles remain visible.
export function frameTool(camera, controls, tool, area, launchBox, { companions = [], fly, docked = false } = {}) {
  const solid = ['volume-space', 'exponent-understander'].includes(tool.id);
  const az = tool.root.rotation.z + (tool.api.focusHeading ?? (solid ? -Math.PI / (docked ? 10 : 7) : 0));
  const el = tool.api.focusElevation ?? (tool.board ? 0.02 : solid ? 0.66 : Math.PI / 2 - tool.tilt - 0.19);
  const center = tool.group.localToWorld((launchBox ?? tool.api.bounds()).getCenter(new Vector3()));
  const points = [];
  for (const subject of [tool, ...companions]) {
    subject.group.updateWorldMatrix(true, false);
    const boxes = subject === tool && launchBox ? [launchBox] : focusBoxes(subject);
    for (const box of boxes) {
      for (let i = 0; i < 8; i++) {
        const p = new Vector3(i & 1 ? box.max.x : box.min.x, i & 2 ? box.max.y : box.min.y, i & 4 ? box.max.z : box.min.z);
        points.push(p.applyMatrix4(subject.group.matrixWorld));
      }
    }
  }

  const { distance: d, target, eye } = fit(camera, points, az, el, area, { center, least: controls.minDistance });
  if (fly !== undefined) {
    controls.frame(target, az, el, d, !fly);
    return;
  }
  controls.settle();
  controls.target.copy(target);
  camera.position.copy(controls.target).addScaledVector(eye, d);
  camera.lookAt(controls.target);
  camera.updateMatrixWorld();
}

// Reserve the actual CSS-sized controls before framing. A phone may need
// a second row below Done or the written record below the work surface.
export function focusLayout(tool, frame) {
  const { left, right, top, bottom, width, height } = frame.getBoundingClientRect();
  const done = frame.firstElementChild.getBoundingClientRect();
  const { accessory, under, record } = tool;
  const gap = 10;
  const pad = MathUtils.clamp(width * 0.015, 5, 18);
  function place(el, start, y, scale) {
    el.style.left = start + 'px';
    el.style.top = y + 'px';
    el.style.scale = scale;
  }
  const s = Math.min(1, width / (accessory.offsetWidth || 1));
  const w = accessory.offsetWidth * s;
  const row = done.right + gap + w <= right;
  const ax = Math.max(row ? done.right + gap : left, left + (width - w) / 2);
  const ay = row ? top : done.bottom + gap;
  place(accessory, ax, ay, s);
  const end = Math.max(done.bottom, ay + accessory.offsetHeight * s);

  const u = Math.min(1, width / (under.offsetWidth || 1));
  const base = bottom - under.offsetHeight * u;
  place(under, left + (width - under.offsetWidth * u) / 2, base, u);
  const area = { left: left + pad, right: right - pad, top: end + gap, bottom: base - gap };
  if (record) {
    const beside = width > height;
    record.style.maxHeight = Math.max(40, beside ? base - end - 2 * gap : height * 0.29) + 'px';
    const rw = record.offsetWidth, rh = record.offsetHeight;
    if (rw && rh) {
      if (beside) {
        place(record, right - rw, (end + base - rh) / 2, 1);
        area.right = right - rw - gap;
      } else {
        place(record, left + (width - rw) / 2, base - rh, 1);
        area.bottom -= rh + gap;
      }
    }
  }
  // A soft keyboard or an expanded control panel can consume most of a
  // short screen. Never invert the frustum or send the eye behind the tool.
  area.top = Math.min(area.top, area.bottom - Math.max(64, 0.28 * height));
  return area;
}
