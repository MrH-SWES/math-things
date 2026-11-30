import {
  AdditiveBlending, BackSide, BoxGeometry, BufferGeometry, Data3DTexture,
  Float32BufferAttribute, GLSL3, Group, LinearFilter, Matrix4, Mesh, Points,
  RedFormat, RepeatWrapping, ShaderMaterial, UnsignedByteType,
} from 'three';
import type { TierName } from '../performance/tier';

/** Small object-space volume, never a screen-sized volumetric/bloom pass. */
export function createPrimeEnergy(tier: TierName) {
  const samples = tier === 'high' ? 32 : tier === 'medium' ? 24 : 16;
  const particleCount = tier === 'high' ? 48 : tier === 'medium' ? 32 : 20;
  let seed = 0x3a17;
  const random = () => { seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0; return seed / 4294967296; };
  const data = new Uint8Array(32 ** 3);
  for (let i = 0; i < data.length; i++) data[i] = Math.floor(random() * 256);
  const noise = new Data3DTexture(data, 32, 32, 32);
  noise.format = RedFormat; noise.type = UnsignedByteType;
  noise.minFilter = noise.magFilter = LinearFilter;
  noise.wrapS = noise.wrapT = noise.wrapR = RepeatWrapping;
  noise.unpackAlignment = 1; noise.needsUpdate = true;
  const time = { value: 18 }, strength = { value: 1 };
  const worldToLocal = new Matrix4();
  const group = new Group();
  group.name = 'prime / contained energy, independent of rigid skin';
  const material = new ShaderMaterial({
    name: 'prime / refracted remnant volume', glslVersion: GLSL3,
    uniforms: { uNoise: { value: noise }, uTime: time, uStrength: strength, uWorldToLocal: { value: worldToLocal } },
    side: BackSide, transparent: true, depthWrite: false,
    vertexShader: `
      out vec3 vLocal;
      void main() {
        vLocal = position;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }`,
    fragmentShader: `
      precision highp sampler3D;
      uniform sampler3D uNoise;
      uniform float uTime, uStrength;
      uniform mat4 uWorldToLocal;
      in vec3 vLocal;
      out vec4 outColor;
      #define gl_FragColor outColor
      const vec3 HALF = vec3(.34, 1.20, .24);
      mat2 rotate(float a) { float c=cos(a),s=sin(a); return mat2(c,-s,s,c); }
      float field(vec3 p) {
        return texture(uNoise,p*.113).r*.57
          + texture(uNoise,p*.237+vec3(.31,.07,.53)).r*.29
          + texture(uNoise,p*.491+vec3(.61,.43,.19)).r*.14;
      }
      vec4 energy(vec3 position) {
        vec3 q = position / HALF;
        // Slow differential swirl + incommensurate drift: no scrolling galaxy decal.
        q.xy = rotate(uTime*.071+q.z*.55+q.y*.23)*q.xy;
        q.xz = rotate(uTime*.039-q.y*.37)*q.xz;
        vec3 drift = vec3(uTime*.083,-uTime*.051,uTime*.037);
        float broad = field(q*3.8+drift);
        float fine = field(q*12.7-drift*.61);
        vec3 warp = vec3(sin(q.y*5.1+uTime*.13), sin(q.z*5.7-uTime*.11), sin(q.x*6.3+uTime*.097));
        vec3 w = q + warp*(broad-.5)*.47;
        float r = length(w);
        float boundary = 1.0-smoothstep(.79,1.04,length(position/HALF));
        float remnant = exp(-abs(r-(.64+(broad-.5)*.47))*34.0);
        // Ridged density gives broken, branching filaments, not smooth colored rings.
        float ridge = pow(max(0.0,1.0-abs(fine-.52)*10.0),5.0);
        float arcs = remnant*(.16+ridge*3.9)*smoothstep(.30,.68,broad);
        float streams = pow(max(0.0,1.0-abs(sin(w.y*8.0+w.x*5.0+broad*11.0+uTime*.12))),11.0);
        streams *= exp(-r*r*3.0)*(.2+fine)*.62;
        vec3 displaced = w-vec3(.06*sin(uTime*.17),.065*cos(uTime*.113),.03);
        float core = exp(-dot(displaced,displaced)*92.0);
        float inner = exp(-r*r*7.0)*(.13+pow(broad,3.0));
        float flare = 1.0+.36*pow(max(0.0,sin(uTime*.73+sin(uTime*.191)*2.0)),14.0);
        float density = boundary*(inner*.55+arcs*1.1+streams+core*4.0);
        vec3 violet = vec3(.16,.018,.72);
        vec3 magenta = vec3(2.6,.018,.68);
        vec3 cyan = vec3(.025,1.5,2.5);
        float cold = smoothstep(.56,.80,r+(broad-.5)*.29);
        vec3 plasma = mix(magenta,cyan,cold);
        vec3 emission = violet*.32 + plasma*(.34+arcs*1.35+streams*.65)
          + vec3(8.0,6.6,8.2)*core*flare;
        return vec4(emission,density);
      }
      void main() {
        if(uStrength<=0.0) discard;
        vec3 origin = (uWorldToLocal*vec4(cameraPosition,1.0)).xyz;
        vec3 ray = normalize(vLocal-origin);
        vec3 invRay = 1.0/(sign(ray)*max(abs(ray),vec3(.00001))+vec3(.00000001));
        vec3 a=(-HALF-origin)*invRay, b=(HALF-origin)*invRay;
        vec3 nearAxis=min(a,b), farAxis=max(a,b);
        float nearT=max(max(nearAxis.x,nearAxis.y),nearAxis.z);
        float farT=min(min(farAxis.x,farAxis.y),farAxis.z);
        nearT=max(nearT,0.0);
        if(farT<=nearT) discard;
        vec3 normal=-sign(ray)*step(nearAxis.yzx,nearAxis.xyz)*step(nearAxis.zxy,nearAxis.xyz);
        // Finite glass-slab offset: refraction of the internal field only. No scene copy.
        vec3 entry=origin+ray*nearT;
        if(length(normal)>.5) entry+=(refract(ray,normalize(normal),1.0/1.46)-ray)*.045;
        float stride=(farT-nearT)/float(${samples});
        float jitter=fract(dot(gl_FragCoord.xy,vec2(.754877666,.569840296)));
        vec3 light=vec3(0.0);
        float transmittance=1.0;
        for(int i=0;i<${samples};i++) {
          vec4 e=energy(entry+ray*(float(i)+jitter)*stride);
          float absorption=1.0-exp(-e.a*stride*10.0*uStrength);
          light+=transmittance*absorption*e.rgb;
          transmittance*=1.0-absorption;
          if(transmittance<.025) break;
        }
        float alpha=1.0-transmittance;
        if(alpha<.001) discard;
        gl_FragColor=vec4(light/max(alpha,.001),alpha);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
  const volume = new Mesh(new BoxGeometry(.68, 2.40, .48), material);
  volume.position.y = 1.43;
  volume.renderOrder = 3;
  volume.onBeforeRender = () => { worldToLocal.copy(volume.matrixWorld).invert(); };
  group.add(volume);

  const positions: number[] = [], seeds: number[] = [];
  for (let i = 0; i < particleCount; i++) {
    const angle = random()*Math.PI*2, radius = .25+random()*.62, y = (random()-.5)*1.7;
    positions.push(Math.cos(angle)*radius*.30, 1.43+y, Math.sin(angle)*radius*.21);
    seeds.push(random());
  }
  const geometry = new BufferGeometry();
  geometry.setAttribute('position',new Float32BufferAttribute(positions,3));
  geometry.setAttribute('aSeed',new Float32BufferAttribute(seeds,1));
  const sparksMaterial = new ShaderMaterial({
    name: 'prime / restrained internal sparks',
    uniforms: { uTime: time, uStrength: strength },
    transparent: true, depthWrite: false, blending: AdditiveBlending,
    vertexShader: `
      uniform float uTime,uStrength;
      attribute float aSeed;
      varying float vAlpha,vSeed;
      void main(){
        vec3 p=position;
        p.x+=sin(uTime*(.14+aSeed*.05)+aSeed*37.0)*.025;
        p.y+=sin(uTime*.117+aSeed*21.0)*.055;
        p.z+=sin(uTime*.093+aSeed*19.0)*.021;
        vec4 mv=modelViewMatrix*vec4(p,1.0);
        gl_Position=projectionMatrix*mv;
        gl_PointSize=clamp((17.0+aSeed*13.0)/(-mv.z),1.0,2.6);
        vAlpha=uStrength*(.12+.55*pow(max(0.0,sin(uTime*(.57+aSeed*.27)+aSeed*41.0)),8.0));
        vSeed=aSeed;
      }`,
    fragmentShader: `
      varying float vAlpha,vSeed;
      void main(){
        float r=length(gl_PointCoord-.5)*2.0;
        gl_FragColor=vec4(mix(vec3(.3,.8,1.0),vec3(1.0,.23,.68),vSeed),vAlpha*(1.0-smoothstep(.05,1.0,r)));
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
  const particles = new Points(geometry,sparksMaterial);
  particles.renderOrder = 4;
  group.add(particles);
  return {
    group, time, strength,
    budget: { volumeSamples: samples, noiseFetchesPerSample: 6, particles: particleCount, noiseBytes: data.byteLength, renderTargets: 0 },
    dispose() { volume.geometry.dispose(); material.dispose(); geometry.dispose(); sparksMaterial.dispose(); noise.dispose(); },
  };
}
