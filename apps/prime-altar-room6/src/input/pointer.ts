import type { RoomMachine } from '../game-state/machine';
export interface ScreenPoint {x:number;y:number;}
export interface Targets {two:ScreenPoint;three:ScreenPoint;handle:ScreenPoint;}
export class ObjectInput {
  private pointer: {id:number;x:number;y:number;kind:'fold'|'unspool';committed:boolean} | null = null;
  private abort = new AbortController();
  constructor(private canvas:HTMLCanvasElement,private machine:RoomMachine,private targets:()=>Targets,private activate:()=>void) {
    const options={signal:this.abort.signal};
    canvas.addEventListener('pointerdown',this.down,options);
    canvas.addEventListener('pointermove',this.move,options);
    canvas.addEventListener('pointerup',this.up,options);
    canvas.addEventListener('pointercancel',this.cancel,options);
    canvas.addEventListener('lostpointercapture',this.cancel,options);
    window.addEventListener('blur',this.blur,options);
  }
  private nearest(x:number,y:number) {
    const targets=this.targets();
    if(this.machine.snapshot.phase==='standing') {
      const candidates=([{point:targets.two,factor:2},{point:targets.three,factor:3}] as const).map(t=>({...t,distance:Math.hypot(t.point.x-x,t.point.y-y)})).sort((a,b)=>a.distance-b.distance);
      return candidates[0].distance<=30?candidates[0].factor:null;
    }
    return null;
  }
  private down=(e:PointerEvent)=>{
    if(this.pointer || !e.isPrimary || (e.pointerType==='mouse' && e.button!==0))return;
    const state=this.machine.snapshot;
    const f=this.nearest(e.clientX,e.clientY);
    let kind:'fold'|'unspool';
    if(f){if(!this.machine.dispatch({type:'arm',factor:f}))return;kind='fold';}
    else if(state.phase==='folded' && Math.hypot(e.clientX-this.targets().handle.x,e.clientY-this.targets().handle.y)<44){if(!this.machine.dispatch({type:'unspool'}))return;kind='unspool';}
    else return;
    e.preventDefault();this.activate();
    this.pointer={id:e.pointerId,x:e.clientX,y:e.clientY,kind,committed:false};
    this.canvas.setPointerCapture(e.pointerId);this.canvas.style.cursor='grabbing';
  };
  private move=(e:PointerEvent)=>{
    if(!this.pointer){const p=this.targets().handle;this.canvas.style.cursor=this.nearest(e.clientX,e.clientY)||this.machine.snapshot.phase==='folded'&&Math.hypot(e.clientX-p.x,e.clientY-p.y)<44?'grab':'default';return;}
    if(e.pointerId!==this.pointer.id||this.pointer.committed)return;
    const dx=e.clientX-this.pointer.x,dy=e.clientY-this.pointer.y;
    const travel=this.pointer.kind==='fold'?Math.abs(dx):Math.max(0,-dy);
    const threshold=this.pointer.kind==='fold'?34:46;
    this.machine.dispatch({type:'preview',amount:travel/threshold});
    if(travel>=threshold && (this.pointer.kind==='unspool'||Math.abs(dx)>Math.abs(dy)*.8)){
      this.machine.dispatch({type:'commit'});this.pointer.committed=true;
    }
  };
  private up=(e:PointerEvent)=>{if(this.pointer?.id===e.pointerId)this.finish();};
  private cancel=(e:PointerEvent)=>{if(this.pointer?.id===e.pointerId)this.finish();};
  private blur=()=>this.finish();
  private finish(){if(!this.pointer)return;if(!this.pointer.committed)this.machine.dispatch({type:'cancel'});const id=this.pointer.id;this.pointer=null;if(this.canvas.hasPointerCapture(id))this.canvas.releasePointerCapture(id);this.canvas.style.cursor='default';}
  dispose(){this.finish();this.abort.abort();}
}
