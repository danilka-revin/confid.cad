import { evaluateExpression } from './expressions';
import type { Sketch2DDocument, SketchShape2D } from '../types/cad';
import { getThreePointArc } from './sketchGeometry';

function resolveLength(expression: string, vars: Record<string, number>): number | null {
  try {
    const value = evaluateExpression(expression, vars);
    return Number.isFinite(value) ? value : null;
  } catch {
    return null;
  }
}

function getReferencePoints(shapes: SketchShape2D[], vars: Record<string, number>): [number, number][] {
  const points: [number, number][] = [[0, 0]];
  for (const shape of shapes) {
    if (shape.kind === 'line') {
      points.push(shape.start, shape.end, [(shape.start[0] + shape.end[0]) / 2, (shape.start[1] + shape.end[1]) / 2]);
    } else if (shape.kind === 'arc') {
      points.push(shape.start, shape.mid, shape.end);
      const arc = getThreePointArc(shape.start, shape.mid, shape.end);
      if (arc) points.push(arc.center);
    } else if (shape.kind === 'ellipse') {
      const major = resolveLength(shape.majorDiameterExpr, vars);
      const minor = resolveLength(shape.minorDiameterExpr, vars);
      const angle = shape.angleDeg * Math.PI / 180;
      const majorX = Math.cos(angle) * (major ?? 0) / 2;
      const majorY = Math.sin(angle) * (major ?? 0) / 2;
      const minorX = -Math.sin(angle) * (minor ?? 0) / 2;
      const minorY = Math.cos(angle) * (minor ?? 0) / 2;
      points.push([shape.cx, shape.cy]);
      if (major !== null && minor !== null) {
        points.push(
          [shape.cx - majorX, shape.cy - majorY], [shape.cx + majorX, shape.cy + majorY],
          [shape.cx - minorX, shape.cy - minorY], [shape.cx + minorX, shape.cy + minorY]
        );
      }
    } else if (shape.kind === 'rect') {
      const width = resolveLength(shape.widthExpr, vars);
      const height = resolveLength(shape.heightExpr, vars);
      if (width !== null && height !== null) {
        const halfW = width / 2;
        const halfH = height / 2;
        points.push(
          [shape.cx - halfW, shape.cy - halfH],
          [shape.cx + halfW, shape.cy - halfH],
          [shape.cx + halfW, shape.cy + halfH],
          [shape.cx - halfW, shape.cy + halfH]
        );
      }
      points.push([shape.cx, shape.cy]);
    } else if (shape.kind === 'circle') {
      points.push([shape.cx, shape.cy]);
      const diameter = resolveLength(shape.diameterExpr, vars);
      if (diameter !== null) {
        const radius = diameter / 2;
        points.push([shape.cx - radius, shape.cy], [shape.cx + radius, shape.cy], [shape.cx, shape.cy - radius], [shape.cx, shape.cy + radius]);
      }
    } else if (shape.kind === 'slot') {
      const length = resolveLength(shape.lengthExpr, vars);
      if (length !== null) {
        const halfLength = length / 2;
        const dx = Math.cos(shape.angleDeg * Math.PI / 180) * halfLength;
        const dy = Math.sin(shape.angleDeg * Math.PI / 180) * halfLength;
        points.push([shape.cx - dx, shape.cy - dy], [shape.cx + dx, shape.cy + dy]);
      }
      points.push([shape.cx, shape.cy]);
    } else if (shape.kind === 'polygon') {
      const diameter = resolveLength(shape.diameterExpr, vars);
      points.push([shape.cx, shape.cy]);
      if (diameter !== null) {
        const radius = diameter / 2;
        for (let i = 0; i < shape.sides; i++) {
          const angle = (i / shape.sides) * Math.PI * 2;
          points.push([shape.cx + Math.cos(angle) * radius, shape.cy + Math.sin(angle) * radius]);
        }
      }
    } else {
      points.push(...shape.points);
    }
  }
  return points;
}

/** CAD-style cursor snapping: grid, H/V inference, then exact existing sketch points. */
export function snapSketchPoint(
  sketch: Pick<Sketch2DDocument, 'shapes'>,
  raw: [number, number],
  gridStep: number,
  tolerance: number,
  anchor?: [number, number] | null,
  vars: Record<string, number> = {}
): [number, number] {
  let [x, y] = gridStep <= 0
    ? [Math.round(raw[0] * 100) / 100, Math.round(raw[1] * 100) / 100]
    : [Math.round(raw[0] / gridStep) * gridStep, Math.round(raw[1] / gridStep) * gridStep];

  if (anchor) {
    if (Math.abs(raw[0] - anchor[0]) <= tolerance) x = anchor[0];
    if (Math.abs(raw[1] - anchor[1]) <= tolerance) y = anchor[1];
  }

  let closest: [number, number] | null = null;
  let closestDistance = Math.max(0, tolerance);
  for (const candidate of getReferencePoints(sketch.shapes, vars)) {
    const distance = Math.hypot(raw[0] - candidate[0], raw[1] - candidate[1]);
    if (distance < closestDistance) {
      closestDistance = distance;
      closest = candidate;
    }
  }
  if (closest) [x, y] = closest;
  return [Math.round(x * 1000) / 1000, Math.round(y * 1000) / 1000];
}
