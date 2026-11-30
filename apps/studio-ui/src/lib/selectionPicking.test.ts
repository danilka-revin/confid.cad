import { describe, expect, it } from 'vitest';
import { closestPointOnProjectedPolyline, edgeLineFloatRange, findFaceGroupForTriangle, isPointVisibleAtHit, triangleBoundaryEdges } from './selectionPicking';

describe('topology selection helpers', () => {
  it('finds the closest screen-space point along a sampled 3D edge', () => {
    const hit = closestPointOnProjectedPolyline([
      { screen: [0, 0], world: [0, 0, 0] },
      { screen: [10, 0], world: [10, 0, 0] },
    ], [5, 3]);
    expect(hit?.distancePx).toBeCloseTo(3);
    expect(hit?.worldPoint).toEqual([5, 0, 0]);
  });

  it('rejects topology points hidden behind the surface at the pointer', () => {
    const camera: [number, number, number] = [0, 0, 10];
    const direction: [number, number, number] = [0, 0, -1];
    const front: [number, number, number] = [0, 0, 0];
    expect(isPointVisibleAtHit([0, 0, 0], front, camera, direction, 0.2)).toBe(true);
    expect(isPointVisibleAtHit([0, 0, -2], front, camera, direction, 0.2)).toBe(false);
  });

  it('maps a raycast triangle index to face groups stored in index-buffer offsets', () => {
    const groups = [{ faceId: 11, start: 0, count: 6 }, { faceId: 22, start: 6, count: 12 }];
    expect(findFaceGroupForTriangle(groups, 0)?.faceId).toBe(11);
    expect(findFaceGroupForTriangle(groups, 2)?.faceId).toBe(22);
    expect(findFaceGroupForTriangle(groups, 6)).toBeUndefined();
  });

  it('converts edge point ranges to their corresponding xyz float ranges', () => {
    expect(edgeLineFloatRange(4, 2)).toEqual([12, 18]);
  });

  it('returns face perimeter edges without internal triangle diagonals', () => {
    const boundary = triangleBoundaryEdges([0, 1, 2, 0, 2, 3]);
    expect(boundary).toHaveLength(4);
    expect(boundary).not.toContainEqual([0, 2]);
  });
});
