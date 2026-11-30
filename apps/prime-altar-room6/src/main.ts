import './style.css';
import { WebGLRenderer, ACESFilmicToneMapping, PCFShadowMap, SRGBColorSpace } from 'three';
import { CameraDirector } from './camera/director';
import { AltarRoom, type RenderState } from './render/room';
import { RoomMachine, type RoomCommand, type StoragePort } from './game-state/machine';
import { RoomSound } from './audio/sound';
import { ObjectInput } from './input/pointer';
import { deviceTier } from './performance/tier';
import { PerformanceMeter } from './performance/metrics';

async function start() {
  const started=performance.now();
  const params=new URLSearchParams(location.search);
  const testing=params.has('test');
  const debug=params.has('debug');
  const canvas=document.querySelector<HTMLCanvasElement>('#world')!;
  const reducedMotion=matchMedia('(prefers-reduced-motion: reduce)').matches;
  const tier=deviceTier();
  const renderer=new WebGLRenderer({canvas,antialias:true,powerPreference:'high-performance'});
  renderer.setPixelRatio(Math.min(devicePixelRatio,tier.dpr));
  renderer.outputColorSpace=SRGBColorSpace;
  renderer.toneMapping=ACESFilmicToneMapping;renderer.toneMappingExposure=1.05;
  renderer.shadowMap.enabled=true;renderer.shadowMap.type=PCFShadowMap;
  renderer.info.autoReset=false;
  const director=new CameraDirector(reducedMotion);
  const room=new AltarRoom(renderer,tier);
  const buildProof=params.get('prototype')==='build-3x2'
    ? (await import('./prototypes/build-3x2')).mountBuildThreeByTwo(room,canvas) : null;
  const primeSpecimen=params.get('prototype')==='prime-material'
    ? (await import('./prototypes/prime-material')).mountPrimeMaterialSpecimen(room,canvas) : null;
  let specimenTime=18;
  const meter=new PerformanceMeter(renderer,tier);
  let storage:StoragePort|undefined;try{storage=localStorage;}catch{/* Session remains usable with storage disabled. */}
  let machine=new RoomMachine({storage,reducedMotion});
  const sound=new RoomSound();
  let audible=false;
  const soundButton=document.querySelector<HTMLButtonElement>('#sound')!;
  const activate=()=>{if(audible)void sound.unlock();};
  sound.setMuted(true);
  soundButton.addEventListener('click',()=>{audible=!audible;sound.setMuted(!audible);if(audible)void sound.unlock();soundButton.setAttribute('aria-pressed',String(audible));soundButton.setAttribute('aria-label',audible?'Mute sound':'Enable sound');});
  let width=innerWidth,height=innerHeight;
  let frozen=false;
  let environmentTime=18;
  let override:RenderState|null=null;
  const state=():RenderState=>buildProof||primeSpecimen?{factor:null,progress:0,phase:'standing',captureProgress:0,discovered:[]}:override??machine.snapshot;
  const targets=()=>({two:room.project(room.hinge(2),director.camera,width,height),three:room.project(room.hinge(3),director.camera,width,height),handle:room.project(room.handle(state()),director.camera,width,height)});
  const two=document.querySelector<HTMLButtonElement>('#factor-two')!;
  const three=document.querySelector<HTMLButtonElement>('#factor-three')!;
  const unspool=document.querySelector<HTMLButtonElement>('#unspool')!;
  const focus=document.querySelector<HTMLElement>('#focus-ring')!;
  for(const [button,factor] of [[two,2],[three,3],[unspool,null]] as const) {
    button.addEventListener('click',()=>{activate();if(factor)machine.dispatch({type:'arm',factor});else machine.dispatch({type:'unspool'});machine.dispatch({type:'commit'});});
    button.addEventListener('focus',()=>{focus.style.display='block';});
    button.addEventListener('blur',()=>{focus.style.display='none';});
  }
  const resize=()=>{width=canvas.clientWidth;height=canvas.clientHeight;renderer.setSize(width,height,false);director.resize(width,height);director.update(state(),0,true);};
  window.addEventListener('resize',resize);
  resize();room.update(state());
  await renderer.compileAsync(room.scene,director.camera);
  // Compile and render the reflection/shadow variants before accepting interaction.
  renderer.render(room.scene,director.camera);
  const input=buildProof||primeSpecimen?null:new ObjectInput(canvas,machine,targets,activate);
  meter.readyMs=performance.now()-started;
  const metrics=document.querySelector<HTMLPreElement>('#metrics')!;
  metrics.hidden=!debug;
  const description=document.querySelector<HTMLOutputElement>('#description')!;
  let lastDescription='';let lastMetrics=0;let last=performance.now();let frame=0;
  function render(now:number,instant=false) {
    const dt=Math.min(.05,Math.max(0,(now-last)/1000));last=now;
    if(!frozen&&!document.hidden){if(buildProof)buildProof.advance(dt);else if(!primeSpecimen)machine.tick(dt);}
    const s=state();if(!buildProof&&!primeSpecimen)room.update(s);director.update(s,dt,instant);
    primeSpecimen?.update(testing||reducedMotion?specimenTime:now/1000);
    room.updateEnvironment(testing||reducedMotion?environmentTime:now/1000);
    two.disabled=three.disabled=s.phase!=='standing';unspool.disabled=s.phase!=='folded';
    const announcement=primeSpecimen?'Prime three, contained energy.':buildProof?buildProof.describe():s.progress===0?'6 standing as one column.':s.phase==='folded'?`6 folded into ${6/(s.factor??2)} groups of ${s.factor}. Factor ${s.factor} discovered.`:'';
    if(announcement&&announcement!==lastDescription){description.value=announcement;lastDescription=announcement;}
    if(document.activeElement===two||document.activeElement===three||document.activeElement===unspool){const t=targets();const p=document.activeElement===two?t.two:document.activeElement===three?t.three:t.handle;focus.style.left=`${p.x}px`;focus.style.top=`${p.y}px`;}
    for(const event of machine.drainEvents()){if(audible)sound.play(event);if(!reducedMotion&&!testing&&navigator.vibrate&&(event.name==='hinge.engage'||event.name==='fold.settle'))navigator.vibrate(event.name==='hinge.engage'?8:18);}
    renderer.info.reset();const t=performance.now();renderer.render(room.scene,director.camera);meter.frame(now,performance.now()-t,room.reflectionMs);
    if(debug&&now-lastMetrics>500){metrics.textContent=JSON.stringify({...meter.report(),phase:s.phase,factor:s.factor,progress:+s.progress.toFixed(3)},null,2);lastMetrics=now;}
  }
  function loop(now:number){if(!document.hidden)render(now);else last=now;frame=requestAnimationFrame(loop);}
  frame=requestAnimationFrame(loop);
  if(testing||debug) {
    const api={
      ready:true,
      state:()=>machine.snapshot,
      targets,
      metrics:()=>meter.report(),
      resetMetrics:()=>meter.reset(),
      command:(type:RoomCommand['type'],factor?:number)=>{override=null;return machine.dispatch(type==='arm'?{type,factor:factor??2}:type==='preview'?{type,amount:factor??0}:{type});},
      step:(seconds:number)=>{override=null;if(buildProof)buildProof.advance(seconds);else machine.tick(seconds);render(performance.now(),true);},
      freeze:(value=true)=>{frozen=value;},
      seek:(factor:2|3,progress:number,phase='folding',captureProgress=0)=>{frozen=true;override={factor,progress,phase,captureProgress,discovered:phase==='folded'?[1,factor,6]:[1,6]};render(performance.now(),true);},
      reset:()=>{override=null;machine.dispatch({type:'cancel'});},
      unitIds:()=>room.units.map(unit=>unit.uuid),
      environmentOnly:(value:boolean)=>{room.object.visible=!value;room.tray.visible=!value;render(performance.now(),true);},
      atmosphereTime:(seconds:number)=>{environmentTime=seconds;render(performance.now(),true);},
      buildProof:buildProof?{
        placeTwo:buildProof.placeTwo,removeTwo:buildProof.removeTwo,snapshot:buildProof.snapshot,
        seek:(progress:number)=>{frozen=true;buildProof.seek(progress);render(performance.now(),true);},
      }:undefined,
      primeSpecimen:primeSpecimen?{
        snapshot:primeSpecimen.snapshot,
        time:(seconds:number)=>{specimenTime=seconds;render(performance.now(),true);},
        energyStrength:(value:number)=>{primeSpecimen.setEnergyStrength(value);render(performance.now(),true);},
      }:undefined,
    };
    (window as unknown as {__ROOM6__:typeof api}).__ROOM6__=api;
  }
  canvas.addEventListener('webglcontextlost',e=>{e.preventDefault();cancelAnimationFrame(frame);document.querySelector<HTMLElement>('#unavailable')!.textContent='The graphics context was interrupted. Reload to return to the altar.';document.querySelector<HTMLElement>('#unavailable')!.hidden=false;});
  window.addEventListener('pagehide',()=>{cancelAnimationFrame(frame);input?.dispose();sound.dispose();room.dispose();buildProof?.dispose();primeSpecimen?.dispose();renderer.dispose();},{once:true});
}
start().catch(error=>{
  console.error(error);
  const unavailable=document.querySelector<HTMLElement>('#unavailable')!;
  unavailable.textContent='The altar needs a browser with WebGL 2 graphics enabled.';unavailable.hidden=false;
});
