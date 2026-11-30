import { DataTexture, LinearFilter, RepeatWrapping, RGBAFormat, Vector3 } from 'three';

// One shared axis ties the atmospheric shaft to its actual pool on the stone.
export const APERTURE = new Vector3(-3.9, 23, -2.8);
export const LIGHT_LANDING = new Vector3(-.35, -.95, -.15);
export const SHAFT_HEIGHT = APERTURE.distanceTo(LIGHT_LANDING);
export const SHAFT_RADIUS = 4.2;
export const APERTURE_RADIUS = .75;

/** Three seamless density scales in one small texture; never regenerated in-frame. */
export function densityTexture() {
  const size=128,data=new Uint8Array(size*size*4);
  let seed=4196;
  const random=()=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296;};
  const fields=[4,11,29].map(cells=>({cells,values:Array.from({length:cells*cells},random)}));
  for(let y=0;y<size;y++)for(let x=0;x<size;x++) {
    fields.forEach(({cells,values},channel)=>{
      const px=x/size*cells,py=y/size*cells,ix=Math.floor(px),iy=Math.floor(py);
      const fx=px-ix,fy=py-iy,u=fx*fx*(3-2*fx),v=fy*fy*(3-2*fy);
      const at=(a:number,b:number)=>values[(b%cells)*cells+(a%cells)];
      const value=(at(ix,iy)*(1-u)+at(ix+1,iy)*u)*(1-v)+(at(ix,iy+1)*(1-u)+at(ix+1,iy+1)*u)*v;
      data[(y*size+x)*4+channel]=Math.round(value*255);
    });
    data[(y*size+x)*4+3]=255;
  }
  const texture=new DataTexture(data,size,size,RGBAFormat);
  texture.wrapS=texture.wrapT=RepeatWrapping;texture.minFilter=texture.magFilter=LinearFilter;
  texture.needsUpdate=true;return texture;
}
