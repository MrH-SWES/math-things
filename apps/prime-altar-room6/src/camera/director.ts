import { PerspectiveCamera, Vector3 } from 'three';
export interface CameraState { factor: 2|3|null; progress: number; phase: string; }
const smooth = (t: number) => { t = Math.max(0,Math.min(1,t)); return t*t*(3-2*t); };
export class CameraDirector {
  readonly camera = new PerspectiveCamera(34, 1, .1, 100);
  private target = new Vector3(-.9, 2.5, 0);
  private position = new Vector3();
  private aim = new Vector3();
  private initialized = false;
  constructor(readonly reducedMotion: boolean) {}
  resize(width: number, height: number) { this.camera.aspect = width/height; this.camera.updateProjectionMatrix(); }
  update(state: CameraState, dt: number, instant = false) {
    const portrait = this.camera.aspect < .8;
    const p = state.progress;
    const settled = smooth((p-.72)/.28);
    const factor = state.factor ?? 2;
    const x = -.9 + (factor === 2 ? .9 : .45) * settled;
    const y = 2.6 + ((factor === 2 ? 1.0 : 1.35) - 2.6) * settled;
    const sweep = Math.sin(Math.PI * p);
    // Chamber art-direction framing: preserve negative space above the subject
    // and the complete circular stone silhouette. All choreography is unchanged.
    let distance = portrait ? 28.5 + 2.5*sweep - 2.1*settled : 18.6 + .6*sweep - 1.8*settled;
    if (this.reducedMotion) distance = portrait ? 30 : 18.9;
    const compositionOffset=portrait?.25:.10;
    this.aim.set(x+compositionOffset, this.reducedMotion ? 2.15 : y, 0);
    this.position.set(x+compositionOffset + (portrait ? .55 : .9), (this.reducedMotion ? 2.15 : y) + (portrait ? 2.9 : 2.7), distance);
    const t = !this.initialized || instant ? 1 : 1-Math.exp(-dt*3.5);
    this.camera.position.lerp(this.position,t);
    this.target.lerp(this.aim,t);
    this.camera.lookAt(this.target);
    this.camera.updateMatrixWorld();
    this.initialized = true;
  }
}
