import { describe, expect, it } from 'vitest';
import { Box3, Mesh, MeshPhysicalMaterial, MeshStandardMaterial, Vector3 } from 'three';
import { BUILD_3X2, BuildThreeByTwoTimeline, sampleBuildThreeByTwo } from '../src/kinematics/build-3x2';
import { DEPTH, PIN_OFFSET, segmentCorners, transformPoint, WIDTH } from '../src/kinematics/fold';
import { createBuildThreeByTwoView } from '../src/render/build-3x2';

const corners = (p: number) => segmentCorners({ ...sampleBuildThreeByTwo(p).copy, index: 1, length: 3 });

describe('isolated 3 × 2 whole-object proof', () => {
  it('starts with three and lands exactly as two whole threes, height six', () => {
    const start = sampleBuildThreeByTwo(0), end = sampleBuildThreeByTwo(1);
    expect(start.visible).toBe(false);
    expect(start.copy).toEqual({ x: 2 * PIN_OFFSET, y: 3, angle: -Math.PI });
    expect(end.copy.x).toBe(0);
    expect(end.copy.y).toBe(3);
    expect(Math.abs(end.copy.angle)).toBe(0);
    expect(Math.min(...corners(1).map(p => p.y))).toBe(3);
    expect(Math.max(...corners(1).map(p => p.y))).toBe(6);
    expect(end.solidity).toBe(1);
  });

  it('preserves a fixed Z pin, the original, and all rigid-body distances throughout', () => {
    for (let i = 0; i <= 256; i++) {
      const sample = sampleBuildThreeByTwo(i / 256);
      const pin = transformPoint(sample.copy, { x: PIN_OFFSET, y: 0 });
      expect(pin.x).toBeCloseTo(PIN_OFFSET, 12);
      expect(pin.y).toBeCloseTo(3, 12);
      expect(sample.original).toEqual({ x: 0, y: 0, angle: 0 });
      const points = corners(i / 256);
      expect(Math.hypot(points[1].x - points[0].x, points[1].y - points[0].y)).toBeCloseTo(WIDTH, 12);
      expect(Math.hypot(points[2].x - points[0].x, points[2].y - points[0].y)).toBeCloseTo(Math.hypot(WIDTH, 3), 12);
      expect(Math.hypot(points[3].x - points[0].x, points[3].y - points[0].y)).toBeCloseTo(3, 12);
    }
  });

  it('sweeps outside the original, never through its interior or below the altar', () => {
    for (let i = 0; i <= 256; i++) {
      const sample = sampleBuildThreeByTwo(i / 256), points = corners(i / 256);
      if (sample.copy.angle <= -Math.PI / 2) {
        expect(Math.min(...points.map(p => p.x))).toBeGreaterThan(WIDTH / 2);
      } else {
        expect(Math.min(...points.map(p => p.y))).toBeGreaterThanOrEqual(3 - 1e-12);
      }
      expect(Math.min(...points.map(p => p.y))).toBeGreaterThanOrEqual(-1e-12);
    }
  });

  it('reveals before turning and solidifies only after landing; boundaries are continuous', () => {
    expect(sampleBuildThreeByTwo(.06).copy).toEqual(sampleBuildThreeByTwo(0).copy);
    for (const p of [.12, .4, .7, BUILD_3X2.hingeEnd]) expect(sampleBuildThreeByTwo(p).solidity).toBe(0);
    expect(sampleBuildThreeByTwo(.92).copy).toEqual(sampleBuildThreeByTwo(1).copy);
    expect(sampleBuildThreeByTwo(.92).solidity).toBeGreaterThan(0);
    for (const p of [BUILD_3X2.revealEnd, BUILD_3X2.hingeEnd]) {
      const before = sampleBuildThreeByTwo(p - 1e-7), after = sampleBuildThreeByTwo(p + 1e-7);
      expect(before.copy.angle).toBeCloseTo(after.copy.angle, 10);
      expect(before.opacity).toBeCloseTo(after.opacity, 10);
    }
  });

  it('undo retraces the same pose and opacity across every stage, without a reset', () => {
    const timeline = new BuildThreeByTwoTimeline();
    for (const p of [.06, .12, .5, .84, .92]) {
      timeline.seek(0); timeline.placeTwo(); timeline.advance(p * BUILD_3X2.duration);
      const forward = timeline.sample;
      timeline.advance(BUILD_3X2.duration); timeline.removeTwo();
      timeline.advance((1 - p) * BUILD_3X2.duration);
      expect(timeline.sample.copy.x).toBeCloseTo(forward.copy.x, 12);
      expect(timeline.sample.copy.y).toBeCloseTo(forward.copy.y, 12);
      expect(timeline.sample.copy.angle).toBeCloseTo(forward.copy.angle, 12);
      expect(timeline.sample.opacity).toBeCloseTo(forward.opacity, 12);
      timeline.advance(BUILD_3X2.duration);
      expect(timeline.sample).toEqual(sampleBuildThreeByTwo(0));
    }
  });

  it('supports immediate mid-motion reversal without a jump or independent trajectory', () => {
    const timeline = new BuildThreeByTwoTimeline();
    timeline.placeTwo(); timeline.advance(.9);
    const before = timeline.sample;
    timeline.removeTwo(); expect(timeline.sample).toEqual(before);
    timeline.advance(.1); timeline.placeTwo(); timeline.advance(.1);
    expect(timeline.sample.copy.angle).toBeCloseTo(before.copy.angle, 12);
    timeline.advance(100); expect(timeline.sample.phase).toBe('six');
    timeline.removeTwo(); timeline.advance(100); expect(timeline.sample.phase).toBe('three');
  });

  it('clamps endpoints and rejects non-finite progress or invalid elapsed time', () => {
    expect(sampleBuildThreeByTwo(-1)).toEqual(sampleBuildThreeByTwo(0));
    expect(sampleBuildThreeByTwo(2)).toEqual(sampleBuildThreeByTwo(1));
    for (const p of [NaN, Infinity]) expect(() => sampleBuildThreeByTwo(p)).toThrow(RangeError);
    for (const dt of [-1, NaN, Infinity]) expect(() => new BuildThreeByTwoTimeline().advance(dt)).toThrow(RangeError);
  });

  it('renders one cloned hierarchy about the real pin, without moving or scaling its children', () => {
    const steel = new MeshPhysicalMaterial();
    const engraving = new MeshStandardMaterial();
    const view = createBuildThreeByTwoView({ steel, engraving, darkMetal: steel, polished: steel });
    const meshes: Mesh[] = [];
    view.copy.traverse(object => { if (object instanceof Mesh) meshes.push(object); });
    const localMatrices = meshes.map(mesh => { mesh.updateMatrix(); return mesh.matrix.clone(); });
    const ids = meshes.map(mesh => mesh.uuid);
    // The complete body is cloned, with the same geometry—not regenerated as added cubes.
    const sourceBody = view.original.children[0].children[0] as Mesh;
    const copyBody = view.copy.children[0].children[0] as Mesh;
    expect(copyBody.geometry).toBe(sourceBody.geometry);
    for (const p of [0, .12, .4, .7, 1, .7, .4, .12, 0]) {
      view.update(sampleBuildThreeByTwo(p)); view.root.updateMatrixWorld(true);
      const expected = sampleBuildThreeByTwo(p);
      const origin = view.copy.localToWorld(new Vector3());
      expect(origin.x).toBeCloseTo(expected.copy.x, 12);
      expect(origin.y).toBeCloseTo(expected.copy.y, 12);
      expect(origin.z).toBe(0);
      const joint = view.copy.localToWorld(new Vector3(PIN_OFFSET, 0, 0));
      expect(joint.distanceTo(new Vector3(PIN_OFFSET, 3, 0))).toBeLessThan(1e-12);
      expect(view.copy.scale.toArray()).toEqual([1, 1, 1]);
      expect(view.original.position.toArray()).toEqual([0, 0, 0]);
      meshes.forEach((mesh, i) => expect(mesh.matrix.equals(localMatrices[i])).toBe(true));
      expect(meshes.map(mesh => mesh.uuid)).toEqual(ids);
      expect(copyBody.material === steel).toBe(p === 1);
      expect(copyBody.castShadow).toBe(p === 1);
      const bodyBounds = new Box3().setFromObject(view.copy.children[0]);
      expect(bodyBounds.max.z - bodyBounds.min.z).toBeCloseTo(DEPTH, 6);
    }
    view.dispose(); steel.dispose(); engraving.dispose();
  });
});
