// Cold Vault surfaces for the native Prime Altar. All base maps come from the
// actual app's CSS, including the Lexend mirror type and upside-down reflection.
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { skins } from './altar-materials.js';

export function surfaces(ctx) {
  const paints = new Map();
  const tex = new THREE.TextureLoader();
  const heat = { value: 0.7 };
  const sweep = { value: -1 };
  const loaded = new Set();

  function sample(id) {
    const map = tex.load(skins[id], () => {
      loaded.add(id);
      ctx.requestRender();
    });
    map.colorSpace = THREE.SRGBColorSpace;
    map.anisotropy = ctx.MAX_ANISO;
    return map;
  }

  function paint(id) {
    if (id.isMaterial) return id;
    if (paints.has(id)) return paints.get(id);
    if (!skins[id] && !id.startsWith('#')) throw new Error('Unknown altar surface ' + id);
    // These are the colors of the original surfaces, already lit. Do not run
    // them through the room's neutral tone mapping or its metal reflections.
    const mat = new THREE.MeshBasicMaterial({
      toneMapped: false,
      ...(skins[id] ? { map: sample(id) } : { color: id }),
    });
    mat.name = id;
    if (['beam', 'pool', 'reflection'].includes(id)) {
      mat.transparent = true;
      mat.depthWrite = false;
    }
    if (id.startsWith('ember')) {
      const hot = sample(id + 'Hot');
      mat.onBeforeCompile = (s) => {
        s.uniforms.heat = heat;
        s.uniforms.heated = { value: hot };
        s.fragmentShader =
          'uniform float heat; uniform sampler2D heated;\n' +
          s.fragmentShader.replace(
            '#include <map_fragment>',
            '#include <map_fragment>\n diffuseColor.rgb=mix(diffuseColor.rgb,texture2D(heated,vMapUv).rgb,heat);',
          );
      };
    } else if (id.startsWith('mirror')) {
      mat.onBeforeCompile = (s) => {
        s.uniforms.sweep = sweep;
        s.fragmentShader =
          'uniform float sweep;\n' +
          s.fragmentShader.replace(
            '#include <map_fragment>',
            `#include <map_fragment>
          float stripe=abs(vMapUv.x-.28*(vMapUv.y-.5)-sweep);
          diffuseColor.rgb=mix(diffuseColor.rgb,vec3(1.),.8*pow(1.-smoothstep(.0,.13,stripe),3.));`,
          );
      };
    }
    paints.set(id, mat);
    return mat;
  }

  function animate(ms) {
    heat.value = (1 - Math.cos((ms * Math.PI) / 1900)) / 2;
    const t = THREE.MathUtils.clamp(((ms % 5200) - 3016) / 1248, 0, 1);
    sweep.value = -0.8 + 2.6 * t * t * (3 - 2 * t);
  }
  function mesh(parent, geometry, material, x, y, z) {
    const m = new THREE.Mesh(geometry, Array.isArray(material) ? material.map(paint) : paint(material));
    parent.add(m);
    m.position.set(x, y, z);
    return m;
  }
  function group(parent, x = 0, y = 0, z = 0, angle = 0) {
    const g = new THREE.Group();
    parent.add(g);
    g.position.set(x, y, z);
    g.rotation.x = angle;
    return g;
  }
  function box(parent, w, h, d, material, x = 0, y = 0, z = 0, r = 0) {
    const geometry = r ? new RoundedBoxGeometry(w, h, d, 2, r) : new THREE.BoxGeometry(w, h, d);
    return mesh(parent, geometry, material, x, y, z);
  }
  function plane(parent, w, h, material, x = 0, y = 0, z = 0) {
    return mesh(parent, new THREE.PlaneGeometry(w, h), material, x, y, z);
  }
  function print(parent, str, x, y, z, size, width, color = '#e9eef5', glow = '') {
    const canvas = document.createElement('canvas');
    const font = '900 84px Lexend, sans-serif';
    const ink = canvas.getContext('2d');
    ink.font = font;
    const measured = ink.measureText(str);
    const max = measured.width;
    const unit = Math.min(size / 84, width / max);
    canvas.width = Math.ceil(max + 132);
    canvas.height = 196;
    ink.font = font;
    ink.fillStyle = color;
    ink.textAlign = 'center';
    ink.textBaseline = 'middle';
    ink.shadowColor = glow || 'rgba(255,255,255,.35)';
    ink.shadowOffsetY = glow ? 0 : 3;
    if (glow) {
      for (const radius of [56, 26, 8]) {
        ink.shadowBlur = radius;
        ink.fillText(str, canvas.width / 2, 101);
      }
    }
    ink.fillText(str, canvas.width / 2, 101);
    const map = new THREE.CanvasTexture(canvas);
    map.colorSpace = THREE.SRGBColorSpace;
    map.anisotropy = ctx.MAX_ANISO;
    const material = new THREE.MeshBasicMaterial({ map, transparent: true, depthWrite: false, toneMapped: false });
    material.userData.lettering = true;
    const face = plane(parent, canvas.width * unit, canvas.height * unit, material, x, y, z);
    face.renderOrder = 3;
    return face;
  }
  function clear(parent) {
    parent.traverse((o) => {
      if (o.isMesh) {
        if (o.isInstancedMesh) o.dispose();
        o.geometry.dispose();
        if (o.material.userData?.lettering) {
          o.material.map.dispose();
          o.material.dispose();
        }
      }
    });
    parent.clear();
  }
  return { paint, animate, mesh, box, plane, group, print, clear, loaded };
}
