// A thin standing pane for the Boards. The environment shows through a
// frosted centre; quiet blue-violet rims mark the edge. It is only a backdrop:
// math draws in front of it and nothing here tints a block.
import * as THREE from 'three';

const RIM = 0x6f63d6,
  RIM_SOFT = 0x5f8fe0;
let frost;
function frostTexture() {
  if (frost) return frost;
  const cv = document.createElement('canvas');
  cv.width = cv.height = 256;
  const g = cv.getContext('2d');
  const r = g.createRadialGradient(128, 118, 8, 128, 128, 182);
  // A pale, cool frost: light enough that dark numerals keep full contrast,
  // and clearer toward the rim so the room reads through the edge.
  r.addColorStop(0, 'rgba(246,247,255,0.5)');
  r.addColorStop(0.65, 'rgba(238,240,255,0.36)');
  r.addColorStop(1, 'rgba(226,230,252,0.16)');
  g.fillStyle = r;
  g.fillRect(0, 0, 256, 256);
  frost = new THREE.CanvasTexture(cv);
  frost.colorSpace = THREE.SRGBColorSpace;
  return frost;
}

const flat = (color, opacity) =>
  new THREE.MeshBasicMaterial({
    color,
    transparent: true,
    opacity,
    depthWrite: false,
    toneMapped: false,
    side: THREE.DoubleSide,
  });

export function makePane() {
  const group = new THREE.Group();
  const fill = new THREE.Mesh(
    new THREE.PlaneGeometry(1, 1),
    new THREE.MeshBasicMaterial({
      map: frostTexture(),
      transparent: true,
      depthWrite: false,
      toneMapped: false,
      side: THREE.DoubleSide,
    }),
  );
  fill.renderOrder = 1;
  // A whisper of sheen, so the pane catches the room's light.
  const sheen = new THREE.Mesh(
    new THREE.BoxGeometry(1, 1, 1),
    new THREE.MeshPhysicalMaterial({
      color: 0xffffff,
      roughness: 0.12,
      clearcoat: 1,
      clearcoatRoughness: 0.08,
      transparent: true,
      opacity: 0.07,
      depthWrite: false,
    }),
  );
  sheen.renderOrder = 1;
  group.add(sheen, fill);
  const soft = flat(RIM_SOFT, 0.34),
    strong = flat(RIM, 0.62);
  const bars = [0, 1, 2, 3].map((i) => {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), i < 2 ? strong : soft);
    m.renderOrder = 2;
    group.add(m);
    return m;
  });
  // Short corner brackets are the only brighter marks.
  const brackets = [0, 1, 2, 3, 4, 5, 6, 7].map(() => {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), strong);
    m.renderOrder = 3;
    group.add(m);
    return m;
  });
  function resize(w, h, thickness = 0.05) {
    fill.scale.set(w, h, 1);
    sheen.scale.set(w, h, thickness);
    const t = Math.min(0.09, Math.max(0.045, Math.min(w, h) / 220));
    const [top, bottom, left, right] = bars;
    top.scale.set(w, t, 1);
    top.position.set(0, h / 2 - t / 2, 0.003);
    bottom.scale.set(w, t, 1);
    bottom.position.set(0, -h / 2 + t / 2, 0.003);
    left.scale.set(t, h, 1);
    left.position.set(-w / 2 + t / 2, 0, 0.003);
    right.scale.set(t, h, 1);
    right.position.set(w / 2 - t / 2, 0, 0.003);
    const len = Math.min(1.6, w / 6, h / 6),
      b = t * 2.2;
    let k = 0;
    for (const sx of [-1, 1])
      for (const sy of [-1, 1]) {
        const a = brackets[k++],
          c = brackets[k++];
        a.scale.set(len, b, 1);
        a.position.set(sx * (w / 2 - len / 2), sy * (h / 2 - b / 2), 0.005);
        c.scale.set(b, len, 1);
        c.position.set(sx * (w / 2 - b / 2), sy * (h / 2 - len / 2), 0.005);
      }
  }
  resize(1, 1);
  return { group, resize };
}
