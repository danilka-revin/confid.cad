import { describe, expect, it } from 'vitest';
import type { Sketch2DDocument } from '../types/cad';
import { snapSketchPoint } from './sketchSnapping';

const sketch: Pick<Sketch2DDocument, 'shapes'> = {
  shapes: [
    { id: 'line', kind: 'line', start: [10, 10], end: [30, 10], operation: 'add' },
    { id: 'arc', kind: 'arc', start: [110, 0], mid: [100, 10], end: [90, 0], operation: 'add' },
    { id: 'circle', kind: 'circle', cx: 50, cy: 20, diameterExpr: '12', operation: 'cut' },
    { id: 'rect', kind: 'rect', cx: 80, cy: 20, widthExpr: '10*2', heightExpr: '5+5', cornerRadiusExpr: '0', operation: 'add' },
    { id: 'ellipse', kind: 'ellipse', cx: 150, cy: 150, majorDiameterExpr: '20', minorDiameterExpr: '10', angleDeg: 0, operation: 'add' },
  ],
};

describe('snapSketchPoint', () => {
  it('snaps to the nearest sketch vertex and centre within tolerance', () => {
    expect(snapSketchPoint(sketch, [10.2, 10.1], 1, 0.5)).toEqual([10, 10]);
    expect(snapSketchPoint(sketch, [50.2, 20.1], 1, 0.5)).toEqual([50, 20]);
    expect(snapSketchPoint(sketch, [100.2, 10.1], 1, 0.5)).toEqual([100, 10]);
    expect(snapSketchPoint(sketch, [100.2, 0.1], 1, 0.5)).toEqual([100, 0]);
    expect(snapSketchPoint(sketch, [160.2, 150.1], 1, 0.5)).toEqual([160, 150]);
  });

  it('evaluates dimension expressions and document variables when locating corners', () => {
    expect(snapSketchPoint(sketch, [90.1, 25], 1, 0.5)).toEqual([90, 25]);
    const variableSketch = {
      shapes: [{ id: 'param-rect', kind: 'rect' as const, cx: 0, cy: 0, widthExpr: 'w', heightExpr: 'h', cornerRadiusExpr: '0', operation: 'add' as const }],
    };
    expect(snapSketchPoint(variableSketch, [10.4, 5.4], 2, 0.7, null, { w: 20, h: 10 })).toEqual([10, 5]);
  });

  it('snaps to the origin and grid when no geometry point is closer', () => {
    expect(snapSketchPoint(sketch, [0.2, -0.1], 1, 0.4)).toEqual([0, 0]);
    expect(snapSketchPoint(sketch, [13.2, 17.8], 2, 0.2)).toEqual([14, 18]);
  });

  it('infers horizontal and vertical alignment from the current anchor', () => {
    expect(snapSketchPoint(sketch, [20, 10.2], 1, 0.5, [5, 10])).toEqual([20, 10]);
    expect(snapSketchPoint(sketch, [5.2, 25], 1, 0.5, [5, 10])).toEqual([5, 25]);
  });

  it('uses hundredth-millimetre precision when grid snapping is disabled', () => {
    expect(snapSketchPoint(sketch, [1.236, 2.344], 0, 0)).toEqual([1.24, 2.34]);
  });
});
