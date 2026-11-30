import { describe, expect, it } from 'vitest';
import { Box3, Mesh, MeshPhysicalMaterial } from 'three';
import { createPrimeThreeSpecimen } from '../src/render/prime-segment';

describe('isolated prime-three material',()=>{
  it('keeps a rigid three-high envelope while only internal uniforms and light change',()=>{
    const specimen=createPrimeThreeSpecimen('high');
    const meshes:Mesh[]=[];
    specimen.root.traverse(o=>{if(o instanceof Mesh)meshes.push(o);});
    specimen.root.updateMatrixWorld(true);
    const poses=meshes.map(m=>m.matrixWorld.clone());
    const bounds=new Box3().setFromObject(specimen.root);
    expect(bounds.min.y).toBeCloseTo(0,6);
    expect(bounds.max.y).toBeCloseTo(3,6);
    for(const time of [0,18,73.17,104.61]){
      specimen.update(time);specimen.root.updateMatrixWorld(true);
      meshes.forEach((mesh,i)=>expect(mesh.matrixWorld.equals(poses[i])).toBe(true));
      expect(specimen.snapshot().time).toBe(time);
    }
    specimen.dispose();
  });
  it('provides energy withdrawal without implementing fusion or replacing the rigid artifact',()=>{
    const specimen=createPrimeThreeSpecimen('high'), id=specimen.root.uuid;
    specimen.setEnergyStrength(0);
    expect(specimen.snapshot().energyStrength).toBe(0);
    expect(specimen.snapshot().lightIntensity).toBe(0);
    expect(specimen.root.visible).toBe(true);
    specimen.setEnergyStrength(1);
    expect(specimen.root.uuid).toBe(id);
    expect(specimen.snapshot().lightIntensity).toBeGreaterThan(0);
    expect(()=>specimen.update(NaN)).toThrow(RangeError);
    expect(()=>specimen.setEnergyStrength(Infinity)).toThrow(RangeError);
    specimen.dispose();
  });
  it('bounds quality tiers and avoids framebuffer-based shell transmission',()=>{
    for(const [tier,samples,particles] of [['high',32,48],['medium',24,32],['low',16,20]] as const){
      const specimen=createPrimeThreeSpecimen(tier);
      expect(specimen.snapshot().budget).toMatchObject({volumeSamples:samples,particles,noiseBytes:32768,renderTargets:0});
      specimen.root.traverse(o=>{
        if(o instanceof Mesh && o.material instanceof MeshPhysicalMaterial){
          expect(o.material.transmission).toBe(0);
          expect(o.material.depthWrite).toBe(false);
        }
      });
      specimen.dispose();
    }
  });
});
