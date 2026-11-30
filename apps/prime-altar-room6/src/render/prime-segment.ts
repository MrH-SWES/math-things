import { Group, MeshPhysicalMaterial, MeshStandardMaterial, PointLight } from 'three';
import { bevelBox, engravedTile } from './geometry';
import { createPrimeEnergy } from './prime-energy';
import type { TierName } from '../performance/tier';

/** One rigid prime-three specimen. Material R&D only: no multiplication/fusion logic. */
export function createPrimeThreeSpecimen(tier: TierName) {
  const root = new Group();
  root.name = 'prime-three / contained irreducible matter';
  const frameMaterial = new MeshStandardMaterial({
    name: 'prime / dark containment structure', color: '#343c42', metalness: .86, roughness: .34,
  });
  const shellMaterial = new MeshPhysicalMaterial({
    name: 'prime / frosted containment skin', color: '#9bb5c2', metalness: 0,
    roughness: .28, ior: 1.46, clearcoat: .85, clearcoatRoughness: .19,
    transparent: true, opacity: .13, depthWrite: false,
    // Interior-only refracted rays provide depth without Three's screen transmission pass.
    transmission: 0,
  });
  const numeralMaterial = new MeshStandardMaterial({
    name: 'prime / frosted recessed numeral', color: '#b9c6cd', metalness: .12, roughness: .63,
    emissive: '#48717b', emissiveIntensity: .12,
  });
  const skin = bevelBox(.77,2.65,.565,shellMaterial,.025);
  skin.name = 'rigid frosted skin';
  skin.position.y = 1.43; skin.renderOrder = 5;
  skin.castShadow = false;
  root.add(skin);
  for (const x of [-.3825,.3825]) for (const z of [-.2775,.2775]) {
    const edge=bevelBox(.055,2.68,.065,frameMaterial,.012);
    edge.position.set(x,1.48,z);root.add(edge);
  }
  const foot=bevelBox(.82,.15,.62,frameMaterial,.018);
  foot.position.y=.075;root.add(foot);
  // Actual cut walls and recessed numeral in a structural crown, not printed text.
  const crown=engravedTile(3,.82,.38,.62,frameMaterial,numeralMaterial);
  crown.position.y=2.81;root.add(crown);
  const energy=createPrimeEnergy(tier);root.add(energy.group);
  const bounce=new PointLight('#bd489d',.62,1.9,2);
  bounce.name='prime / local material bounce';
  bounce.position.set(0,.38,.43);bounce.castShadow=false;root.add(bounce);
  let currentTime=18, energyStrength=1;
  function update(seconds: number) {
    if(!Number.isFinite(seconds)) throw new RangeError('Prime time must be finite.');
    currentTime=seconds;energy.time.value=seconds;
    const pulse=1+.08*Math.sin(seconds*.73+Math.sin(seconds*.191)*2);
    bounce.intensity=.62*pulse*energyStrength;
  }
  function setEnergyStrength(value: number) {
    if(!Number.isFinite(value)) throw new RangeError('Prime energy must be finite.');
    energyStrength=Math.max(0,Math.min(1,value));energy.strength.value=energyStrength;
    numeralMaterial.emissiveIntensity=.12*energyStrength;
    update(currentTime);
  }
  update(currentTime);
  return {
    root, update, setEnergyStrength,
    snapshot:()=>({ prime:3, time:currentTime, energyStrength, lightIntensity:bounce.intensity, budget:energy.budget }),
    dispose(){root.removeFromParent();energy.dispose();frameMaterial.dispose();shellMaterial.dispose();numeralMaterial.dispose();},
  };
}
