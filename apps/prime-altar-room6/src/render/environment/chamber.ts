import {
  AmbientLight, CanvasTexture, Color, FogExp2, LatheGeometry, Mesh, MeshBasicMaterial,
  MeshStandardMaterial, PlaneGeometry, PMREMGenerator, RectAreaLight, RepeatWrapping,
  Scene, SpotLight, Vector2, type WebGLRenderer,
} from 'three';
import { RectAreaLightUniformsLib } from 'three/addons/lights/RectAreaLightUniformsLib.js';
import type { RenderTier } from '../../performance/tier';
import { createAtmosphere } from './atmosphere';
import { APERTURE, LIGHT_LANDING } from './light-field';

function mineralTexture() {
  const canvas=document.createElement('canvas');canvas.width=canvas.height=256;
  const ctx=canvas.getContext('2d')!;const data=ctx.createImageData(256,256);
  let seed=6041;
  const random=()=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296;};
  const coarse=Array.from({length:64},()=>random());
  for(let y=0;y<256;y++)for(let x=0;x<256;x++){
    const sx=x/32,sy=y/32,ix=Math.floor(sx),iy=Math.floor(sy);
    const fx=sx-ix,fy=sy-iy,u=fx*fx*(3-2*fx),v=fy*fy*(3-2*fy);
    const at=(a:number,b:number)=>coarse[(b%8)*8+(a%8)];
    const broad=(at(ix,iy)*(1-u)+at(ix+1,iy)*u)*(1-v)+(at(ix,iy+1)*(1-u)+at(ix+1,iy+1)*u)*v;
    const grain=random()-.5,pore=random()>.996?24:0;
    const i=(y*256+x)*4;
    // Packed micro-height and roughness. Color stays nearly invariant; the mineral
    // structure appears through grazing light rather than painted-on veining.
    data.data[i]=128+(broad-.5)*31+grain*22-pore;
    data.data[i+1]=225+(broad-.5)*20+grain*8;
    data.data[i+2]=128;data.data[i+3]=255;
  }
  ctx.putImageData(data,0,0);const texture=new CanvasTexture(canvas);
  texture.wrapS=texture.wrapT=RepeatWrapping;return texture;
}

/** Environment only. The altar's top remains the existing mathematical Y=0 plane. */
export function createChamber(scene: Scene,renderer: WebGLRenderer,tier: RenderTier) {
  scene.background=new Color('#030405');
  scene.fog=new FogExp2('#030405',.024);
  RectAreaLightUniformsLib.init();
  const surface=mineralTexture();
  const stone=new MeshStandardMaterial({
    name:'chamber / quarried black stone',color:'#24272a',
    roughness:.89,roughnessMap:surface,bumpMap:surface,bumpScale:.028,
    metalness:0,envMapIntensity:.07,
  });
  const floorMaterial=new MeshStandardMaterial({
    name:'chamber / dark mineral floor',color:'#171b20',
    roughness:.97,roughnessMap:surface,bumpMap:surface,bumpScale:.008,metalness:0,envMapIntensity:.025,
  });
  floorMaterial.onBeforeCompile=shader=>{
    shader.vertexShader=shader.vertexShader.replace('#include <common>','#include <common>\nvarying vec3 vFloorWorld;')
      .replace('#include <project_vertex>','vFloorWorld=(modelMatrix*vec4(transformed,1.0)).xyz;\n#include <project_vertex>');
    shader.fragmentShader=shader.fragmentShader.replace('#include <common>','#include <common>\nvarying vec3 vFloorWorld;')
      .replace('#include <opaque_fragment>',`
        vec2 floorOffset=vFloorWorld.xz-vec2(-0.55,0.0);
        float floorRadius=length(floorOffset);
        float contact=smoothstep(3.50,3.95,floorRadius);
        float bounce=exp(-pow((floorRadius-3.8)/0.82,2.0));
        float side=0.58+0.42*dot(normalize(floorOffset+vec2(0.001)),normalize(vec2(-1.0,0.6)));
        outgoingLight*=mix(0.20,1.0,contact);
        outgoingLight+=vec3(0.0060,0.0063,0.0068)*bounce*side*contact;
        #include <opaque_fragment>
      `);
  };
  floorMaterial.customProgramCacheKey=()=> 'chamber-ground-contact-v3';
  // One continuous stone solid; profile provides minute chamfers, no stacked lips.
  const profile=[new Vector2(0,-.94),new Vector2(3.51,-.94),new Vector2(3.59,-.88),
    new Vector2(3.59,-.09),new Vector2(3.55,-.032),new Vector2(3.50,-.005),new Vector2(0,-.005)];
  const altarGeometry=new LatheGeometry(profile,tier.name==='low'?64:128);
  const position=altarGeometry.getAttribute('position'),uv=altarGeometry.getAttribute('uv');
  for(let i=0;i<position.count;i++){
    const x=position.getX(i),z=position.getZ(i),angle=Math.atan2(z,x);
    const imperfection=1+(Math.sin(angle*7+.8)+.55*Math.sin(angle*13+1.7))*.0012;
    position.setX(i,x*imperfection);position.setZ(i,z*imperfection);
    uv.setXY(i,x*.36,z*.36+position.getY(i)*.18);
  }
  altarGeometry.computeVertexNormals();
  const altar=new Mesh(altarGeometry,stone);altar.name='single monumental stone altar';
  altar.position.x=-.55;altar.receiveShadow=true;altar.castShadow=true;scene.add(altar);
  const floor=new Mesh(new PlaneGeometry(160,160),floorMaterial);
  floor.name='unbounded dark floor';floor.rotation.x=-Math.PI/2;floor.position.y=-.95;
  floor.geometry.getAttribute('uv').array.forEach((_n,i,array)=>{array[i]*=32;});
  floor.receiveShadow=true;scene.add(floor);

  const key=new SpotLight('#eef3fc',1580,58,.215,.85,2);
  key.position.copy(APERTURE);key.target.position.copy(LIGHT_LANDING);
  key.castShadow=true;key.shadow.mapSize.set(tier.shadow,tier.shadow);
  key.shadow.camera.near=10;key.shadow.camera.far=32;key.shadow.bias=-.00006;key.shadow.normalBias=.018;key.shadow.radius=3;
  scene.add(key,key.target);
  // Invisible bounce: enough for the obelisk's faces, too little to describe walls.
  const fill=new RectAreaLight('#dce5f4',1.05,3,6);
  fill.position.set(-3.8,1.8,4.2);fill.lookAt(-.5,1.4,0);scene.add(fill);
  const edge=new RectAreaLight('#e9efff',2.1,1.3,7);
  edge.position.set(3.4,5,1.2);edge.lookAt(-.5,2,0);scene.add(edge);
  scene.add(new AmbientLight('#d7e0ee',.018));

  // Controlled, broad reflection bands. This lighting asset is never visible geometry.
  const stage=new Scene();stage.background=new Color('#030405');
  const panel=(w:number,h:number,x:number,y:number,z:number,power:number)=>{
    const p=new Mesh(new PlaneGeometry(w,h),new MeshBasicMaterial({color:new Color(power,power*1.01,power*1.03)}));
    p.position.set(x,y,z);p.lookAt(-.5,3,0);stage.add(p);
  };
  panel(2.0,15,-3.4,6,5,3.2);panel(.85,12,1.8,5,4,2.1);panel(6,2,-1,10,0,4);
  panel(1.4,13,.1,4,7,1.25);
  const pmrem=new PMREMGenerator(renderer);const environment=pmrem.fromScene(stage,.02,.1,40);pmrem.dispose();
  stage.traverse(o=>{if(o instanceof Mesh){o.geometry.dispose();(o.material as MeshBasicMaterial).dispose();}});
  scene.environment=environment.texture;scene.environmentIntensity=.6;
  const atmosphere=createAtmosphere(tier);scene.add(atmosphere.group);
  return {
    atmosphere,
    update(seconds:number){atmosphere.update(seconds);},
    dispose(){atmosphere.dispose();environment.dispose();surface.dispose();stone.dispose();floorMaterial.dispose();altarGeometry.dispose();floor.geometry.dispose();},
  };
}
