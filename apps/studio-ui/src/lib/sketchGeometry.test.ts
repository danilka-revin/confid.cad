import { describe, expect, it } from 'vitest';
import { ellipsePoints, getThreePointArc, sketchArcDistance, threePointArcPoints } from './sketchGeometry';

describe('sketch ellipses', () => {
  it('tessellates a rotated ellipse with the correct center and principal radii', () => {
    const points = ellipsePoints(1, 2, 10, 5, 30, 12);
    expect(points).toHaveLength(12);
    expect(points[0][0]).toBeCloseTo(1 + 10 * Math.cos(Math.PI / 6));
    expect(points[0][1]).toBeCloseTo(2 + 10 * Math.sin(Math.PI / 6));
    expect(points[3][0]).toBeCloseTo(1 - 5 * Math.sin(Math.PI / 6));
    expect(points[3][1]).toBeCloseTo(2 + 5 * Math.cos(Math.PI / 6));
  });
});

describe('three-point sketch arcs', () => {
  it('builds the circular sweep that passes through the defining midpoint', () => {
    const arc = getThreePointArc([1, 0], [0, 1], [-1, 0]);
    expect(arc?.center[0]).toBeCloseTo(0);
    expect(arc?.center[1]).toBeCloseTo(0);
    expect(arc?.radius).toBeCloseTo(1);
    expect(arc?.sweep).toBeCloseTo(Math.PI);
    const points = threePointArcPoints([1, 0], [0, 1], [-1, 0]);
    expect(points[0][0]).toBeCloseTo(1);
    expect(points.at(-1)?.[0]).toBeCloseTo(-1);
    expect(points.some(([x, y]) => x > -0.1 && x < 0.1 && y > 0.95)).toBe(true);
  });

  it('supports clockwise and major arcs and falls back cleanly for collinear points', () => {
    const clockwise = getThreePointArc([1, 0], [0, -1], [-1, 0]);
    expect(clockwise?.sweep).toBeCloseTo(-Math.PI);
    const major = getThreePointArc([1, 0], [-0.5, -0.5], [0, 1]);
    expect(Math.abs(major?.sweep ?? 0)).toBeGreaterThan(Math.PI);
    expect(getThreePointArc([0, 0], [1, 0], [2, 0])).toBeNull();
    expect(threePointArcPoints([0, 0], [1, 0], [2, 0])).toEqual([[0, 0], [1, 0], [2, 0]]);
  });

  it('measures distance to the arc curve, not its chord', () => {
    const shape = { id: 'a', kind: 'arc' as const, start: [1, 0] as [number, number], mid: [0, 1] as [number, number], end: [-1, 0] as [number, number], operation: 'add' as const };
    expect(sketchArcDistance(shape, [0, 1])).toBeLessThan(0.01);
    expect(sketchArcDistance(shape, [0, -1])).toBeGreaterThan(1.3);
  });
});
