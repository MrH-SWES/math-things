import { CylinderGeometry, Group, Material, Mesh, MeshPhysicalMaterial } from 'three';
import { bevelBox, engravedTile } from './geometry';
import { DEPTH, PIN_OFFSET, WIDTH } from '../kinematics/fold';
import { BUILD_3X2, sampleBuildThreeByTwo } from '../kinematics/build-3x2';

interface ProofMaterials {
  steel: MeshPhysicalMaterial;
  engraving: Material;
  darkMetal: Material;
  polished: Material;
}

/** Clone the entire existing mathematical object once; animate its parent only. */
export function createBuildThreeByTwoView(materials: ProofMaterials) {
  const root = new Group();
  root.name = 'build-3x2-proof';
  const original = new Group();
  original.name = 'whole-original-three';
  const body = engravedTile(3, WIDTH, BUILD_3X2.height, DEPTH, materials.steel, materials.engraving);
  body.position.y = BUILD_3X2.height / 2;
  original.add(body);
  // Unit cadence is part of the rigid object, never three separately moving cubes.
  for (const y of [1, 2]) {
    const witness = bevelBox(WIDTH - .06, .008, .004, materials.engraving, .001);
    witness.position.set(0, y, DEPTH / 2 + .001);
    original.add(witness);
  }
  const copy = original.clone(true);
  copy.name = 'whole-reflected-three';
  // These parent transforms are the actual scene-graph joint, not visual fakery.
  const pivot = new Group();
  pivot.name = 'fixed-top-z-hinge';
  pivot.position.set(PIN_OFFSET, BUILD_3X2.height, 0);
  copy.position.x = -PIN_OFFSET;
  pivot.add(copy);
  root.add(original, pivot);

  const ghost = materials.steel.clone();
  ghost.name = 'unrealized-whole-three';
  ghost.color.set('#b5cbd2');
  ghost.emissive.set('#a2c2cf');
  ghost.emissiveIntensity = .13;
  ghost.transparent = true;
  ghost.depthWrite = false;
  ghost.roughness = .2;
  // No transmission, scene capture, framebuffer readback, or new texture assets.
  const bindings: { mesh: Mesh; solid: Material | Material[] }[] = [];
  copy.traverse(object => {
    if (object instanceof Mesh) bindings.push({ mesh: object, solid: object.material });
  });

  // The pin bridges the .04-unit edge clearance, matching Room 6's Z-axis language.
  const lowerLeaf = bevelBox(.14, .32, .053, materials.steel, .012);
  lowerLeaf.position.set(PIN_OFFSET, BUILD_3X2.height - .135, DEPTH / 2 + .017);
  original.add(lowerLeaf);
  const upperLeaf = bevelBox(.14, .32, .053, materials.steel, .012);
  upperLeaf.position.set(PIN_OFFSET, .135, DEPTH / 2 + .017);
  copy.add(upperLeaf);
  bindings.push({ mesh: upperLeaf, solid: upperLeaf.material });
  const pinGeometry = new CylinderGeometry(.064, .064, .7, 16);
  const pin = new Mesh(pinGeometry, materials.darkMetal);
  pin.rotation.x = Math.PI / 2;
  pin.position.set(PIN_OFFSET, BUILD_3X2.height, .037);
  const cap = bevelBox(.13, .13, .035, materials.polished, .028);
  cap.position.set(PIN_OFFSET, BUILD_3X2.height, .405);
  root.add(pin, cap);

  function update(sample: ReturnType<typeof sampleBuildThreeByTwo>) {
    pivot.rotation.z = sample.copy.angle;
    pivot.visible = sample.visible;
    const solid = sample.solidity === 1;
    ghost.opacity = sample.opacity;
    ghost.color.set('#b5cbd2').lerp(materials.steel.color, sample.solidity);
    ghost.emissiveIntensity = .13 * (1 - sample.solidity);
    ghost.roughness = .2 + (materials.steel.roughness - .2) * sample.solidity;
    for (const { mesh, solid: material } of bindings) {
      mesh.material = solid ? material : ghost;
      mesh.castShadow = mesh.receiveShadow = solid;
    }
  }
  update(sampleBuildThreeByTwo(0));
  return {
    root, original, copy, pivot, update,
    dispose() {
      root.removeFromParent();
      ghost.dispose();
      pinGeometry.dispose();
      // Body/witness geometries and solid materials belong to the shared caches.
    },
  };
}
