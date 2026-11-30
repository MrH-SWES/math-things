import { BuildThreeByTwoTimeline } from '../kinematics/build-3x2';
import { createBuildThreeByTwoView } from '../render/build-3x2';
import type { AltarRoom } from '../render/room';

/** Intent harness only. No PrimeDex, worktable, ledger, progression, or new game state. */
export function mountBuildThreeByTwo(room: AltarRoom, canvas: HTMLCanvasElement) {
  const timeline = new BuildThreeByTwoTimeline();
  const view = createBuildThreeByTwoView(room.materials);
  view.root.position.copy(room.object.position);
  room.scene.add(view.root);
  room.object.visible = room.tray.visible = false;
  document.querySelector<HTMLElement>('#semantics')!.hidden = true;
  const abort = new AbortController();
  canvas.tabIndex = 0;
  canvas.setAttribute('role', 'button');
  const update = () => {
    view.update(timeline.sample);
    canvas.setAttribute('aria-label', timeline.placed
      ? 'Remove the last prime two; reverse the whole-three multiplication'
      : 'Place prime two; make a second copy of the whole three');
    canvas.setAttribute('aria-pressed', String(timeline.placed));
  };
  const placeTwo = () => { timeline.placeTwo(); update(); };
  const removeTwo = () => { timeline.removeTwo(); update(); };
  const toggle = () => { if (timeline.placed) removeTwo(); else placeTwo(); };
  let down: { id: number; x: number; y: number } | null = null;
  canvas.addEventListener('pointerdown', event => {
    if (event.isPrimary && event.button === 0) down = { id: event.pointerId, x: event.clientX, y: event.clientY };
    else down = null;
  }, { signal: abort.signal });
  canvas.addEventListener('pointerup', event => {
    if (down?.id === event.pointerId && Math.hypot(event.clientX - down.x, event.clientY - down.y) <= 12) toggle();
    down = null;
  }, { signal: abort.signal });
  for (const type of ['pointercancel', 'pointerleave']) {
    canvas.addEventListener(type, () => { down = null; }, { signal: abort.signal });
  }
  canvas.addEventListener('keydown', event => {
    if (!event.repeat && (event.key === ' ' || event.key === 'Enter')) { event.preventDefault(); toggle(); }
  }, { signal: abort.signal });
  update();
  return {
    placeTwo, removeTwo,
    advance(seconds: number) { timeline.advance(seconds); update(); },
    seek(progress: number) { timeline.seek(progress); update(); },
    snapshot: () => ({ ...timeline.sample, placed: timeline.placed, originalId: view.original.uuid, copyId: view.copy.uuid }),
    describe: () => timeline.sample.phase === 'three' ? 'Three, one whole object.'
      : timeline.sample.phase === 'six' ? 'Six: two whole threes.' : '',
    dispose() { abort.abort(); view.dispose(); },
  };
}
