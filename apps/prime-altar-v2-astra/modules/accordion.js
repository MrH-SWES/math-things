import { clamp, foldPitch } from '../logic.js';

// Both moves run the same alternating hinge chain. At 0 it is a single
// upright tower. At 1 the original is on the right, with its peers to the left.
export function createAccordion(THREE, count, width, height) {
  const group = new THREE.Group();
  const pitch = foldPitch(width);
  const steps = [], segments = [];
  let parent = group;
  for (let i = 0; i < count; i++) {
    const frame = new THREE.Group();
    if (i === 0) group.add(frame);
    else {
      const dir = i % 2 ? 1 : -1;
      const pivot = new THREE.Group();
      pivot.position.set(-dir * pitch / 2, height, 0);
      parent.add(pivot);
      frame.position.x = dir * pitch / 2;
      pivot.add(frame);
      steps.push({ pivot, targetAngle: dir * Math.PI });
    }
    const center = new THREE.Group();
    center.position.y = height / 2;
    frame.add(center);
    segments.push(center);
    parent = frame;
  }

  // Highest joint closes first. Scrubbing the identical path backwards
  // lifts the lowest joint first, including on a partially cancelled lift.
  function pose(amount, upright = true) {
    let angle = 0;
    for (let i = 0; i < steps.length; i++) {
      const step = steps[i];
      const t = clamp(amount * steps.length - (steps.length - 1 - i), 0, 1);
      step.pivot.rotation.z = step.targetAngle * t * t * (3 - 2 * t);
      angle += step.pivot.rotation.z;
      segments[i + 1].rotation.z = upright && Math.cos(angle) < 0 ? Math.PI : 0;
    }
  }
  return { group, segments, steps, pose };
}
