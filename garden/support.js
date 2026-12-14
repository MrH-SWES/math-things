// The Architect and sharing tools originally hang at z=0 on a vertical
// shadow catcher. A shallow, inclined porcelain bed keeps them together
// when the viewer walks around the back or sights along the floor.
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';

const V3 = THREE.Vector3;
const porcelain = new THREE.MeshStandardMaterial({ color: 0xf6f6f5, roughness: 0.53 });
const trim = new THREE.MeshPhysicalMaterial({ color: 0xc7c9ce, metalness: 0.72, roughness: 0.36 });
function plate(w, h, d, mat) {
  const part = new THREE.Mesh(new RoundedBoxGeometry(w, h, d, 4, Math.min(d * 0.48, w * 0.2, h * 0.2)), mat);
  part.castShadow = part.receiveShadow = true;
  return part;
}

export function support(t, box) {
  // A Board brings its own glass and floats; it has no bed.
  if (!t.tilt || t.board || t.id === 'zooming-number-line') return;
  // Cap the rim thickness on the wide sharing boards. Its size
  // is independent of the unit grid on the working surface.
  const { x: w, y: h } = box.getSize(new V3());
  const u = Math.min(1.5, w / 20, h / 10);
  const centre = box.getCenter(new V3());
  const z = Math.min(-0.58, box.min.z) - 0.04 * u;
  const thickness = 0.33 * u;
  const base = plate(w + 0.42 * u, h + 0.48 * u, thickness, porcelain);
  base.position.set(centre.x, centre.y, z - thickness / 2);
  const back = plate(w + 0.32 * u, h + 0.38 * u, thickness * 0.49, trim);
  back.position.set(centre.x, centre.y, z - thickness * 1.13);
  t.group.add(base, back);
  t.bed = [base, back];
  t.lift = (box.min.z - z + thickness * 1.33) * Math.cos(t.tilt) + 0.16 * u * Math.sin(t.tilt);
}
