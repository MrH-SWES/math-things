import {
  Scene, Group, Mesh, MeshStandardMaterial,
  SphereGeometry, CylinderGeometry, Vector3, CubeCamera, WebGLCubeRenderTarget,
  HalfFloatType, WebGLRenderer, PerspectiveCamera,
} from 'three';
import { createMaterials } from './materials';
import { bevelBox, engravedTile, engravedUnit } from './geometry';
import { getUnitPoses, sampleFold, WIDTH, DEPTH, PIN_OFFSET } from '../kinematics/fold';
import type { RenderTier } from '../performance/tier';
import { capturePose } from '../animation/director';
import { createChamber } from './environment/chamber';

export interface RenderState { factor: 2|3|null; progress: number; phase: string; discovered: readonly number[]; captureProgress: number; }
export class AltarRoom {
  readonly scene = new Scene();
  readonly object = new Group();
  readonly materials;
  readonly units: Group[] = [];
  readonly tray = new Group();
  private tokens = new Map<number, Group>();
  private lowerLeaves: Group[] = [];
  private upperLeaves: Group[] = [];
  private acknowledgement: MeshStandardMaterial;
  private frameCount = 0;
  reflectionMs = 0;
  private cubeTarget: WebGLCubeRenderTarget;
  private chamber;
  constructor(readonly renderer: WebGLRenderer, readonly tier: RenderTier) {
    const scene = this.scene;
    this.materials = createMaterials(renderer);
    const m = this.materials;
    this.chamber=createChamber(scene,renderer,tier);
    // Retain the ceremony's existing acknowledgement state; its old platform rail
    // is no longer part of the chamber's monolithic environmental geometry.
    this.acknowledgement=new MeshStandardMaterial({color:'#7b7b61',metalness:.6,roughness:.45,emissive:'#c9be92',emissiveIntensity:.05});
    this.object.position.x=-.9; scene.add(this.object);
    for(let i=0;i<6;i++) {
      const unit = i===5 ? engravedUnit(m.steel,m.engraving) : new Group();
      if(i!==5) unit.add(bevelBox(WIDTH,.994,DEPTH,m.steel,.008));
      unit.name=`matter-${i}`;
      unit.traverse(o=>{if(o instanceof Mesh){o.castShadow=true;o.receiveShadow=true;}});
      this.units.push(unit);this.object.add(unit);
      // Shallow grasp edge at every unit cap: remains a real upper edge after inversion.
      const rail=bevelBox(.4,.028,.035,m.polished,.006);rail.position.set(0,.482,.299);unit.add(rail);
      const bottom=rail.clone();bottom.position.y=-.482;unit.add(bottom);
    }
    for(const boundary of [2,3,4]) {
      const x=boundary===4 ? -PIN_OFFSET : PIN_OFFSET;
      const lower=new Group(); const upper=new Group();
      const leafA=bevelBox(.14,.32,.053,m.steel,.012); leafA.position.set(0,-.135,0);lower.add(leafA);
      const leafB=bevelBox(.14,.32,.053,m.steel,.012); leafB.position.set(0,.135,0);upper.add(leafB);
      const barrel=new Mesh(new CylinderGeometry(.064,.064,.7,16),m.darkMetal);barrel.rotation.x=Math.PI/2;barrel.position.z=-.29;lower.add(barrel);
      const bead=new Mesh(new SphereGeometry(.082,20,12),m.polished);bead.scale.z=.57;bead.position.z=.047;lower.add(bead);
      lower.userData={boundary,x};upper.userData={boundary,x};this.object.add(lower,upper);
      this.lowerLeaves.push(lower);this.upperLeaves.push(upper);
    }
    // The evidence drawer is architecture, with initially empty proper-factor beds.
    this.tray.position.set(0,.07,1.50);scene.add(this.tray);
    this.tray.add(bevelBox(3.18,.12,.69,m.darkMetal,.025));
    for(const [index,n] of [1,2,3,6].entries()) {
      const x=(index-1.5)*.73;
      const recess=bevelBox(.58,.027,.51,m.stone,.026);recess.position.set(x,.069,0);this.tray.add(recess);
      const token=engravedTile(n as 1|2|3|6,.41,.41,n===1?.41:.16,n===1?m.mirror:m.steel,m.engraving);
      token.rotation.x=-.38;token.position.set(x,n===1?.28:.21,0);token.visible=n===1||n===6;
      token.traverse(o=>{if(o instanceof Mesh){o.castShadow=true;o.receiveShadow=true;}});
      this.tokens.set(n,token);this.tray.add(token);
    }
    // Real local environmental capture gives the identity specimen recognizable reflection.
    this.cubeTarget=new WebGLCubeRenderTarget(128,{type:HalfFloatType});
    const cube=new CubeCamera(.1,40,this.cubeTarget);cube.position.set(-1.095,.1,1.5);
    const identity=this.tokens.get(1)!;identity.visible=false;
    this.update({factor:null,progress:0,phase:'standing',captureProgress:0,discovered:[1,6]});
    identity.visible=false;cube.update(renderer,scene);identity.visible=true;
    m.mirror.envMap=this.cubeTarget.texture;
  }
  updateEnvironment(seconds:number){this.chamber.update(seconds);}
  update(state: RenderState) {
    this.frameCount++;
    const factor=state.factor??2;
    const poses=getUnitPoses(factor,state.progress);
    for(const pose of poses){const unit=this.units[pose.index];unit.position.set(pose.x,pose.y,0);unit.rotation.z=pose.angle;}
    const putLeaf=(leaf:Group,unitIndex:number,localY:number)=>{
      const p=poses[unitIndex],x=leaf.userData.x as number;
      leaf.position.set(p.x+Math.cos(p.angle)*x-Math.sin(p.angle)*localY,p.y+Math.sin(p.angle)*x+Math.cos(p.angle)*localY,DEPTH/2+.017);leaf.rotation.z=p.angle;
    };
    for(let i=0;i<3;i++){const b=this.lowerLeaves[i].userData.boundary;putLeaf(this.lowerLeaves[i],b-1,.5);putLeaf(this.upperLeaves[i],b,-.5);}
    for(const [n,token] of this.tokens) token.visible=state.discovered.includes(n);
    const capturing=state.phase==='capturing';
    if(capturing){
      // Reuse the actual tray specimen for the transport; no duplicate at destination.
      const token=this.tokens.get(factor)!;token.visible=true;
      const pose=capturePose(state.captureProgress),s=pose.flight;
      const destinationX=((factor===2?1:2)-1.5)*.73;
      const startX=factor===2?.7:.0;
      token.position.set(startX+(destinationX-startX)*s, factor*.35*(1-s)+.21 + Math.sin(Math.PI*s)*.36,-1.25*(1-s));
      token.scale.setScalar(Math.max(.0001,pose.reveal));
      token.rotation.set(-.38*s,0,0);
    } else for(const [n,token] of this.tokens){if(n===2||n===3){token.scale.setScalar(1);token.position.set(((n===2?1:2)-1.5)*.73,.21,0);token.rotation.set(-.38,0,0);}}
    this.acknowledgement.emissiveIntensity=state.phase==='settling'?.7:capturing?.3:.05;
    this.scene.updateMatrixWorld(true);
  }
  handle(state: RenderState) {
    if(state.progress===0) return new Vector3(-.9,6,.34);
    const last=sampleFold(state.factor??2,state.progress).segments.at(-1)!;
    const y=Math.cos(last.angle)>0?last.length:0;
    return new Vector3(-.9+last.x-Math.sin(last.angle)*y,last.y+Math.cos(last.angle)*y,.34);
  }
  hinge(factor:2|3) {return new Vector3(-.9+PIN_OFFSET,factor,DEPTH/2+.1);}
  project(point:Vector3,camera:PerspectiveCamera,width:number,height:number){const p=point.clone().project(camera);return {x:(p.x*.5+.5)*width,y:(-.5*p.y+.5)*height};}
  dispose(){this.chamber.dispose();this.cubeTarget.dispose();this.acknowledgement.dispose();this.materials.dispose();this.scene.traverse(o=>{if(o instanceof Mesh)o.geometry.dispose();});}
}
