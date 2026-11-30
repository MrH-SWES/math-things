import type { WebGLRenderer } from 'three';
import type { RenderTier } from './tier';
export class PerformanceMeter {
  private frames: number[] = [];
  private renderTimes: number[] = [];
  private reflections: number[] = [];
  private last = 0;
  readyMs = 0;
  constructor(private renderer: WebGLRenderer, readonly tier: RenderTier) {}
  frame(now: number, renderMs: number, reflectionMs: number) {
    if (this.last && now - this.last < 250) this.frames.push(now - this.last);
    this.last = now;
    this.renderTimes.push(renderMs);
    this.reflections.push(reflectionMs);
    if (this.frames.length > 600) this.frames.shift();
    if (this.renderTimes.length > 600) this.renderTimes.shift();
    if (this.reflections.length > 600) this.reflections.shift();
  }
  reset() { this.frames = []; this.renderTimes = []; this.reflections = []; this.last = 0; }
  report() {
    const sorted = [...this.frames].sort((a,b) => a-b);
    const average = (v: number[]) => v.reduce((a,b)=>a+b,0) / Math.max(1,v.length);
    const memory = (performance as Performance & { memory?: {usedJSHeapSize: number} }).memory;
    return {
      tier: this.tier.name, samples: this.frames.length, readyMs: Math.round(this.readyMs),
      averageFps: +(1000 / (average(this.frames) || 1)).toFixed(1),
      p99FrameMs: +(sorted[Math.floor(sorted.length * .99)] ?? 0).toFixed(2),
      renderCpuMs: +average(this.renderTimes).toFixed(2), reflectionCpuMs: +average(this.reflections).toFixed(2),
      drawCalls: this.renderer.info.render.calls, triangles: this.renderer.info.render.triangles,
      geometries: this.renderer.info.memory.geometries, textures: this.renderer.info.memory.textures,
      textureBudgetMiB: 20, heapMiB: memory ? +(memory.usedJSHeapSize / 1048576).toFixed(1) : null,
      renderer: this.renderer.getContext().getParameter(this.renderer.getContext().RENDERER),
    };
  }
}
