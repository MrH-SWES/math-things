import { createPrimeThreeSpecimen } from '../render/prime-segment';
import type { AltarRoom } from '../render/room';

export function mountPrimeMaterialSpecimen(room: AltarRoom, canvas: HTMLCanvasElement) {
  const specimen=createPrimeThreeSpecimen(room.tier.name);
  specimen.root.position.copy(room.object.position);
  room.scene.add(specimen.root);
  room.object.visible=room.tray.visible=false;
  document.querySelector<HTMLElement>('#semantics')!.hidden=true;
  canvas.setAttribute('aria-label','Prime three: a rigid containment segment with moving supernova energy inside');
  return specimen;
}
