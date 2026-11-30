import { describe, expect, it } from 'vitest';
import type { Sketch2DDocument } from '../types/cad';
import { analyzeSketch, closestSketchShape, solveSketchConstraints } from './sketchConstraints';

const baseSketch: Sketch2DDocument = {
  id: 'sk-1',
  name: 'Sketch 1',
  plane: 'XY',
  offsetExpr: '0',
  origin: [0, 0, 0],
  normal: [0, 0, 1],
  shapes: [{ id: 'line-1', kind: 'line', start: [2, 3], end: [8, 8], operation: 'add' }],
};

describe('sketch constraints and diagnostics', () => {
  it('solves horizontal and length constraints while preserving the start point', () => {
    const constraints = [
      { id: 'h', shapeId: 'line-1', kind: 'horizontal' as const },
      { id: 'l', shapeId: 'line-1', kind: 'length' as const, valueExpr: '12' },
    ];
    const [line] = solveSketchConstraints({ shapes: baseSketch.shapes, constraints });
    expect(line).toMatchObject({ kind: 'line', start: [2, 3], end: [14, 3] });
    expect(analyzeSketch({ shapes: baseSketch.shapes, constraints }).degreesOfFreedom).toBe(2);
  });

  it('reports a fixed line as fully constrained and contradictory axis locks as a conflict', () => {
    const fixed = [{ id: 'f', shapeId: 'line-1', kind: 'fixed' as const, fixedValues: [2, 3, 8, 8] }];
    expect(analyzeSketch({ shapes: baseSketch.shapes, constraints: fixed }).degreesOfFreedom).toBe(0);

    const conflicting = [
      { id: 'h', shapeId: 'line-1', kind: 'horizontal' as const },
      { id: 'v', shapeId: 'line-1', kind: 'vertical' as const },
    ];
    expect(analyzeSketch({ shapes: baseSketch.shapes, constraints: conflicting }).conflicts).toBe(1);

    const twoFixed = [
      { id: 'a', kind: 'line' as const, start: [0, 0] as [number, number], end: [10, 0] as [number, number], operation: 'add' as const },
      { id: 'b', kind: 'line' as const, start: [0, 5] as [number, number], end: [0, 15] as [number, number], operation: 'add' as const },
    ];
    const fixedConflict = [
      { id: 'fa', shapeId: 'a', kind: 'fixed' as const, fixedValues: [0, 0, 10, 0] },
      { id: 'fb', shapeId: 'b', kind: 'fixed' as const, fixedValues: [0, 5, 0, 15] },
      { id: 'parallel', shapeId: 'a', otherShapeId: 'b', kind: 'parallel' as const },
    ];
    expect(analyzeSketch({ shapes: twoFixed, constraints: fixedConflict }).conflicts).toBeGreaterThan(0);
  });

  it('makes line relationships persistent and updates the target line direction or length', () => {
    const shapes = [
      { id: 'ref', kind: 'line' as const, start: [0, 0] as [number, number], end: [10, 0] as [number, number], operation: 'add' as const },
      { id: 'target', kind: 'line' as const, start: [2, 5] as [number, number], end: [2, 12] as [number, number], operation: 'add' as const },
    ];
    const parallel = solveSketchConstraints({
      shapes,
      constraints: [{ id: 'parallel', shapeId: 'ref', otherShapeId: 'target', kind: 'parallel' }],
    });
    expect(parallel[1]).toMatchObject({ kind: 'line', end: [9, 5] });

    const perpendicular = solveSketchConstraints({
      shapes: [shapes[0], { ...shapes[1], end: [9, 5] }],
      constraints: [{ id: 'perp', shapeId: 'ref', otherShapeId: 'target', kind: 'perpendicular' }],
    });
    expect(perpendicular[1]).toMatchObject({ kind: 'line', end: [2, 12] });

    const equal = solveSketchConstraints({
      shapes,
      constraints: [{ id: 'equal', shapeId: 'ref', otherShapeId: 'target', kind: 'equal' }],
    });
    expect(equal[1]).toMatchObject({ kind: 'line', end: [2, 15] });
    expect(analyzeSketch({ shapes, constraints: [{ id: 'p', shapeId: 'ref', otherShapeId: 'target', kind: 'parallel' }] }).degreesOfFreedom).toBe(7);
  });

  it('makes selected line endpoints coincident and keeps fixed references unchanged', () => {
    const shapes = [
      { id: 'a', kind: 'line' as const, start: [0, 0] as [number, number], end: [10, 0] as [number, number], operation: 'add' as const },
      { id: 'b', kind: 'line' as const, start: [20, 5] as [number, number], end: [20, 15] as [number, number], operation: 'add' as const },
    ];
    const constraints = [
      { id: 'fixed-b', shapeId: 'b', kind: 'fixed' as const, fixedValues: [20, 5, 20, 15] },
      { id: 'coin', shapeId: 'a', otherShapeId: 'b', kind: 'coincident' as const, pointA: 'end' as const, pointB: 'start' as const },
    ];
    const solved = solveSketchConstraints({ shapes, constraints });
    expect(solved[0]).toMatchObject({ kind: 'line', start: [10, 5], end: [20, 5] });
    expect(solved[1]).toMatchObject({ kind: 'line', start: [20, 5], end: [20, 15] });
    expect(analyzeSketch({ shapes, constraints }).degreesOfFreedom).toBe(2);
  });

  it('makes a line tangent at an arc endpoint and moves the arc instead when the line is fixed', () => {
    const arc = { id: 'arc-1', kind: 'arc' as const, start: [10, 0] as [number, number], mid: [0, 10] as [number, number], end: [-10, 0] as [number, number], operation: 'add' as const };
    const line = { id: 'line-1', kind: 'line' as const, start: [12, 2] as [number, number], end: [12, 8] as [number, number], operation: 'add' as const };
    const tangent = { id: 'tangent', shapeId: 'arc-1', otherShapeId: 'line-1', kind: 'tangent' as const, pointA: 'start' as const, pointB: 'start' as const };
    const [, tangentLine] = solveSketchConstraints({ shapes: [arc, line], constraints: [tangent] });
    expect(tangentLine).toMatchObject({ start: [10, 0], end: [10, 6] });

    const fixedLine = { ...line, start: [10, 0] as [number, number], end: [16, 0] as [number, number] };
    const fixedConstraints = [
      { id: 'fixed-line', shapeId: 'line-1', kind: 'fixed' as const, fixedValues: [10, 0, 16, 0] },
      { ...tangent, pointA: 'start' as const, pointB: 'start' as const },
    ];
    const [movedArc] = solveSketchConstraints({ shapes: [arc, fixedLine], constraints: fixedConstraints });
    expect(movedArc).toMatchObject({ kind: 'arc', start: [10, 0] });
    const movedArcData = movedArc as typeof arc;
    expect(movedArcData.mid).toMatchObject([20, 10]);
    expect(movedArcData.end).toMatchObject([10, 20]);
    const bothFixed = [
      ...fixedConstraints,
      { id: 'fixed-arc', shapeId: 'arc-1', kind: 'fixed' as const, fixedValues: [10, 0, 0, 10, -10, 0] },
    ];
    expect(analyzeSketch({ shapes: [arc, fixedLine], constraints: bothFixed }).conflicts).toBe(1);
  });

  it('joins an arc endpoint to a fixed line endpoint without distorting the arc', () => {
    const shapes = [
      { id: 'base-line', kind: 'line' as const, start: [0, 0] as [number, number], end: [10, 0] as [number, number], operation: 'add' as const },
      { id: 'joining-arc', kind: 'arc' as const, start: [12, 3] as [number, number], mid: [15, 8] as [number, number], end: [18, 3] as [number, number], operation: 'add' as const },
    ];
    const constraints = [
      { id: 'fixed-line', shapeId: 'base-line', kind: 'fixed' as const, fixedValues: [0, 0, 10, 0] },
      { id: 'join', shapeId: 'base-line', otherShapeId: 'joining-arc', kind: 'coincident' as const, pointA: 'end' as const, pointB: 'start' as const },
    ];
    const [, arc] = solveSketchConstraints({ shapes, constraints });
    expect(arc).toMatchObject({ kind: 'arc', start: [10, 0], mid: [13, 5], end: [16, 0] });
  });

  it('solves an arc radius dimension while preserving its center and sweep', () => {
    const arc = { id: 'arc-1', kind: 'arc' as const, start: [10, 0] as [number, number], mid: [0, 10] as [number, number], end: [-10, 0] as [number, number], operation: 'add' as const };
    const constraints = [{ id: 'radius', shapeId: 'arc-1', kind: 'radius' as const, valueExpr: '5' }];
    const [solved] = solveSketchConstraints({ shapes: [arc], constraints });
    expect(solved).toMatchObject({ kind: 'arc', start: [5, 0], mid: [0, 5], end: [-5, 0] });
    expect(analyzeSketch({ shapes: [arc], constraints }).degreesOfFreedom).toBe(5);
    expect(analyzeSketch({ shapes: [arc], constraints: [
      ...constraints,
      { id: 'fixed', shapeId: 'arc-1', kind: 'fixed' as const, fixedValues: [10, 0, 0, 10, -10, 0] },
    ] }).conflicts).toBe(1);
  });

  it('supports a parametric rectangle corner radius and detects invalid rounding', () => {
    const rect = { id: 'rect-1', kind: 'rect' as const, cx: 3, cy: 4, widthExpr: '20', heightExpr: '10', cornerRadiusExpr: '0', operation: 'add' as const };
    const constraints = [
      { id: 'width', shapeId: 'rect-1', kind: 'width' as const, valueExpr: '24' },
      { id: 'height', shapeId: 'rect-1', kind: 'height' as const, valueExpr: '12' },
      { id: 'radius', shapeId: 'rect-1', kind: 'corner_radius' as const, valueExpr: '3' },
    ];
    const [solved] = solveSketchConstraints({ shapes: [rect], constraints });
    expect(solved).toMatchObject({ widthExpr: '24', heightExpr: '12', cornerRadiusExpr: '3' });
    expect(analyzeSketch({ shapes: [rect], constraints }).degreesOfFreedom).toBe(2);
    expect(analyzeSketch({ shapes: [{ ...rect, cornerRadiusExpr: '6' }], constraints: [] }).invalidDimensions).toBe(1);
  });

  it('solves major and minor ellipse diameters while preserving its center and rotation', () => {
    const ellipse = { id: 'ellipse-1', kind: 'ellipse' as const, cx: 1, cy: 2, majorDiameterExpr: '20', minorDiameterExpr: '10', angleDeg: 30, operation: 'add' as const };
    const constraints = [
      { id: 'major', shapeId: 'ellipse-1', kind: 'major_diameter' as const, valueExpr: '30' },
      { id: 'minor', shapeId: 'ellipse-1', kind: 'minor_diameter' as const, valueExpr: '15' },
    ];
    const [solved] = solveSketchConstraints({ shapes: [ellipse], constraints });
    expect(solved).toMatchObject({ cx: 1, cy: 2, majorDiameterExpr: '30', minorDiameterExpr: '15', angleDeg: 30 });
    expect(analyzeSketch({ shapes: [ellipse], constraints }).degreesOfFreedom).toBe(3);
    expect(analyzeSketch({ shapes: [{ ...ellipse, minorDiameterExpr: '25' }], constraints: [] }).invalidDimensions).toBe(1);
  });

  it('picks the nearest sketch entity within the pixel-scaled tolerance', () => {
    expect(closestSketchShape(baseSketch, [5, 5.7], 0.5)).toBe('line-1');
    expect(closestSketchShape(baseSketch, [5, 8], 0.5)).toBeNull();
  });
});
