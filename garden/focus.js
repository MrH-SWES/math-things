// The shared camera's focus and clip rules, for any tool that wants the room to look
// at one thing at its own magnitude. Pure math plus two small camera writes.
import { MathUtils } from 'three';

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

export const takePose = (camera, controls) => ({ position: camera.position.clone(), target: controls.target.clone() });

export function restorePose(camera, controls, pose, baseMin) {
  controls.minDistance = baseMin;
  controls.target.copy(pose.target);
  camera.position.copy(pose.position);
  controls.settle?.();
  controls.update();
}