import { describe, expect, it } from 'vitest';
import type { SketchShape2D } from '../types/cad';
import { assembleSketchProfileLoops } from './sketchProfileLoops';

const arc: SketchShape2D = {
  id: 'arc', kind: 'arc', start: [10, 0], mid: [0, 10], end: [-10, 0], operation: 'add',
};
const leftSide: SketchShape2D = {
  id: 'left', kind: 'line', start: [0, 0], end: [-10, 0], operation: 'add',
};
const base: SketchShape2D = {
  id: 'base', kind: 'line', start: [10, 0], end: [0, 0], operation: 'add',
};

describe('sketch profile loop assembly', () => {
  it('joins a three-point arc and reversed line segments into a closed profile', () => {
    const [loop] = assembleSketchProfileLoops([arc, leftSide, base]);
    expect(loop.operation).toBe('add');
    expect(loop.segments).toHaveLength(3);
    expect(loop.segments.map((item) => item.shape.id)).toEqual(['arc', 'left', 'base']);
    expect(loop.segments[1].reversed).toBe(true);
    expect(loop.segments[2].reversed).toBe(true);
  });

  it('does not turn open, construction, or mixed add/cut geometry into profiles', () => {
    expect(assembleSketchProfileLoops([arc, leftSide])).toHaveLength(0);
    expect(assembleSketchProfileLoops([
      arc,
      { ...leftSide, construction: true },
      base,
    ])).toHaveLength(0);
    expect(assembleSketchProfileLoops([
      arc,
      { ...leftSide, operation: 'cut' },
      base,
    ])).toHaveLength(0);
  });

  it('keeps disjoint closed profiles separated by their add/cut operation', () => {
    const cutArc = { ...arc, id: 'cut-arc', operation: 'cut' as const };
    const cutLeft = { ...leftSide, id: 'cut-left', operation: 'cut' as const };
    const cutBase = { ...base, id: 'cut-base', operation: 'cut' as const };
    const loops = assembleSketchProfileLoops([arc, leftSide, base, cutArc, cutLeft, cutBase]);
    expect(loops).toHaveLength(2);
    expect(loops.map((loop) => loop.operation)).toEqual(['add', 'cut']);
  });
});
