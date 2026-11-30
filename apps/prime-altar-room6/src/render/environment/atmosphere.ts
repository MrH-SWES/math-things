import {
  AdditiveBlending, BackSide, BufferGeometry, Float32BufferAttribute, CylinderGeometry,
  Group, Matrix4, Mesh, Points, ShaderMaterial, Vector3,
} from 'three';
import type { RenderTier } from '../../performance/tier';
import { APERTURE, LIGHT_LANDING, SHAFT_HEIGHT, SHAFT_RADIUS, APERTURE_RADIUS, densityTexture } from './light-field';

/** A bounded, depth-tested light volume; no scene-sized buffers or postprocess. */
export function createAtmosphere(tier: RenderTier) {
  const group = new Group();
  group.name = 'distant light / suspended mineral atmosphere';
  const time = { value: 18 };
  const density=densityTexture();
  const worldToBeam=new Matrix4();
  const shaftMaterial = new ShaderMaterial({
    uniforms: { uTime: time, uDensity:{value:density}, uWorldToBeam:{value:worldToBeam} },
    transparent: true, depthWrite: false, side: BackSide, blending: AdditiveBlending,
    vertexShader: `
      varying vec3 vWorld;
      void main() {
        vWorld = (modelMatrix * vec4(position, 1.0)).xyz;
        gl_Position = projectionMatrix * viewMatrix * vec4(vWorld, 1.0);
      }`,
    fragmentShader: `
      uniform float uTime;
      uniform sampler2D uDensity;
      uniform mat4 uWorldToBeam;
      varying vec3 vWorld;
      void main() {
        const float HEIGHT = ${SHAFT_HEIGHT.toFixed(6)};
        const float RADIUS = ${SHAFT_RADIUS.toFixed(6)};
        vec3 origin = (uWorldToBeam*vec4(cameraPosition,1.0)).xyz+vec3(0.0,HEIGHT*0.5,0.0);
        vec3 ray = normalize(mat3(uWorldToBeam)*(vWorld-cameraPosition));
        float slope = (RADIUS-${APERTURE_RADIUS.toFixed(6)})/HEIGHT;
        float r = RADIUS - slope * origin.y;
        float a = dot(ray.xz, ray.xz) - slope*slope*ray.y*ray.y;
        float b = 2.0 * (dot(origin.xz,ray.xz) + r*slope*ray.y);
        float c = dot(origin.xz,origin.xz) - r*r;
        float discriminant = b*b-4.0*a*c;
        if(discriminant <= 0.0) discard;
        float root = sqrt(discriminant);
        float nearT = (-b-root)/(2.0*a);
        float farT = (-b+root)/(2.0*a);
        if(nearT > farT) {float temp=nearT;nearT=farT;farT=temp;}
        float lower = (0.12-origin.y)/ray.y;
        float upper = (HEIGHT-origin.y)/ray.y;
        nearT = max(max(nearT,min(lower,upper)),0.0);
        farT = min(farT,max(lower,upper));
        if(farT <= nearT) discard;
        float integral = 0.0;
        const int SAMPLES = ${tier.name === 'high' ? 6 : tier.name === 'medium' ? 4 : 3};
        for(int i=0; i<SAMPLES; i++) {
          float t = mix(nearT,farT,(float(i)+0.5)/float(SAMPLES));
          vec3 p = origin + ray*t;
          float radius = RADIUS-slope*p.y;
          float core = max(0.0,1.0-dot(p.xz,p.xz)/(radius*radius));
          vec2 drift=vec2(uTime*0.00019,-uTime*0.00013);
          vec3 field=texture2D(uDensity,vec2(p.x*0.13+p.z*0.06,p.y*0.055)+drift).rgb;
          float crossLayer=texture2D(uDensity,p.xz*0.09+vec2(p.y*0.023)-drift*0.7).g;
          // Broad clear air, faint wisps, and fine density ride through one light field.
          float layered=0.08+1.45*smoothstep(0.25,0.78,field.r)+0.18*field.g+0.08*field.b+0.08*crossLayer;
          float apertureFalloff=0.62+0.65*p.y/HEIGHT;
          float directional=mix(0.72,1.12,smoothstep(-0.55,0.65,p.x/radius));
          integral += core*core*layered*apertureFalloff*directional*smoothstep(0.12,1.0,p.y);
        }
        float opacity = 1.0-exp(-integral*(farT-nearT)/float(SAMPLES)*0.057);
        gl_FragColor = vec4(0.56,0.59,0.63,opacity);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
  const volume = new Mesh(new CylinderGeometry(APERTURE_RADIUS,SHAFT_RADIUS,SHAFT_HEIGHT,32,1,true),shaftMaterial);
  volume.position.copy(APERTURE).add(LIGHT_LANDING).multiplyScalar(.5);
  volume.quaternion.setFromUnitVectors(new Vector3(0,1,0),APERTURE.clone().sub(LIGHT_LANDING).normalize());
  volume.updateMatrixWorld();worldToBeam.copy(volume.matrixWorld).invert();
  volume.renderOrder=2;
  group.add(volume);

  let seed=0x51a6;
  const random=()=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296;};
  const positions:number[]=[];
  const seeds:number[]=[];
  const count=tier.name==='high'?96:tier.name==='medium'?56:28;
  for(let i=0;i<count;i++) {
    const angle=random()*Math.PI*2,radius=Math.sqrt(random())*2.6;
    positions.push(Math.cos(angle)*radius,random()*18+.2,Math.sin(angle)*radius);
    seeds.push(random());
  }
  const particleGeometry=new BufferGeometry();
  particleGeometry.setAttribute('position',new Float32BufferAttribute(positions,3));
  particleGeometry.setAttribute('aSeed',new Float32BufferAttribute(seeds,1));
  const dustMaterial=new ShaderMaterial({
    uniforms:{uTime:time,uDensity:{value:density}},transparent:true,depthWrite:false,blending:AdditiveBlending,
    vertexShader:`
      uniform float uTime; uniform sampler2D uDensity; attribute float aSeed; varying float vAlpha;
      void main(){
        vec3 p=position;
        p.y=0.2+mod(p.y-0.2-uTime*(0.009+aSeed*0.011)+18.0,18.0);
        p.x+=sin(p.y*0.31+uTime*0.015+aSeed*6.28)*0.09;
        p.z+=sin(p.x*0.27-uTime*0.011+aSeed*9.17)*0.07;
        float radius=${SHAFT_RADIUS.toFixed(6)}-(${(SHAFT_RADIUS-APERTURE_RADIUS).toFixed(6)}/${SHAFT_HEIGHT.toFixed(6)})*p.y;
        float edge=max(0.0,1.0-length(p.xz)/radius);
        float light=texture2D(uDensity,p.xy*vec2(0.13,0.055)+vec2(uTime*0.00019,-uTime*0.00013)).g;
        vAlpha=edge*edge*(0.07+aSeed*0.23)*(0.5+light)*smoothstep(0.3,1.4,p.y)*(1.0-smoothstep(16.5,18.0,p.y));
        p.y-=${(SHAFT_HEIGHT*.5).toFixed(6)};
        vec4 viewPosition=modelViewMatrix*vec4(p,1.0);
        gl_Position=projectionMatrix*viewPosition;
        gl_PointSize=clamp((10.0+aSeed*9.0)/(-viewPosition.z),0.7,1.8);
      }`,
    fragmentShader:`
      varying float vAlpha;
      void main(){
        float r=length(gl_PointCoord-0.5)*2.0;
        gl_FragColor=vec4(0.73,0.79,0.86,vAlpha*(1.0-smoothstep(0.1,1.0,r)));
      }`,
  });
  const dust=new Points(particleGeometry,dustMaterial);
  // Vertex drift is in beam coordinates; the original CPU bounds do not describe it.
  dust.frustumCulled=false;
  dust.position.copy(volume.position);dust.quaternion.copy(volume.quaternion);group.add(dust);
  return {
    group,
    update(seconds:number){time.value=seconds;},
    budget:{drawCalls:2,shaftSamples:tier.name==='high'?6:tier.name==='medium'?4:3,particles:count,renderTargets:0},
    dispose(){volume.geometry.dispose();shaftMaterial.dispose();particleGeometry.dispose();dustMaterial.dispose();density.dispose();},
  };
}
