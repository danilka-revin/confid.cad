import { evaluateExpression } from './expressions';
import type { Sketch2DDocument, SketchConstraint, SketchShape2D } from '../types/cad';
import { ellipsePoints, getThreePointArc, sketchArcDistance } from './sketchGeometry';

export interface SketchDiagnostics {
  degreesOfFreedom: number;
  constraintCount: number;
  conflicts: number;
  invalidDimensions: number;
}

function numeric(expr: string, vars: Record<string, number> = {}): number {
  try {
    const value = evaluateExpression(expr, vars);
    return Number.isFinite(value) ? value : 0;
  } catch {
    return 0;
  }
}

export function fixedConstraintForShape(shape: SketchShape2D, vars: Record<string, number> = {}): SketchConstraint | null {
  let fixedValues: number[];
  if (shape.kind === 'line') {
    fixedValues = [...shape.start, ...shape.end];
  } else if (shape.kind === 'arc') {
    fixedValues = [...shape.start, ...shape.mid, ...shape.end];
  } else if (shape.kind === 'ellipse') {
    fixedValues = [shape.cx, shape.cy, numeric(shape.majorDiameterExpr, vars), numeric(shape.minorDiameterExpr, vars), shape.angleDeg];
  } else if (shape.kind === 'rect') {
    fixedValues = [shape.cx, shape.cy, numeric(shape.widthExpr, vars), numeric(shape.heightExpr, vars), numeric(shape.cornerRadiusExpr, vars)];
  } else if (shape.kind === 'circle') {
    fixedValues = [shape.cx, shape.cy, numeric(shape.diameterExpr, vars)];
  } else {
    return null;
  }
  return { id: `constraint-${Date.now().toString(36)}`, shapeId: shape.id, kind: 'fixed', fixedValues };
}

type EndpointShape = Extract<SketchShape2D, { kind: 'line' | 'arc' }>;

function endpointPoint(shape: SketchShape2D, key: 'start' | 'end'): [number, number] | null {
  return shape.kind === 'line' || shape.kind === 'arc' ? shape[key] : null;
}

function translateEndpointShape(shape: EndpointShape, dx: number, dy: number): EndpointShape {
  if (shape.kind === 'line') {
    return { ...shape, start: [shape.start[0] + dx, shape.start[1] + dy], end: [shape.end[0] + dx, shape.end[1] + dy] };
  }
  return {
    ...shape,
    start: [shape.start[0] + dx, shape.start[1] + dy],
    mid: [shape.mid[0] + dx, shape.mid[1] + dy],
    end: [shape.end[0] + dx, shape.end[1] + dy],
  };
}

function tangentLineAtArcEndpoint(
  line: Extract<SketchShape2D, { kind: 'line' }>,
  arcShape: Extract<SketchShape2D, { kind: 'arc' }>,
  lineEnd: 'start' | 'end',
  arcEnd: 'start' | 'end'
): Extract<SketchShape2D, { kind: 'line' }> | null {
  const arc = getThreePointArc(arcShape.start, arcShape.mid, arcShape.end);
  if (!arc) return null;
  const contact = arcShape[arcEnd];
  const radialX = contact[0] - arc.center[0];
  const radialY = contact[1] - arc.center[1];
  const radialLength = Math.hypot(radialX, radialY);
  const lineLength = Math.hypot(line.end[0] - line.start[0], line.end[1] - line.start[1]);
  if (radialLength < 1e-9 || lineLength < 1e-9) return null;

  let tangentX = -radialY / radialLength;
  let tangentY = radialX / radialLength;
  const currentX = line.end[0] - line.start[0];
  const currentY = line.end[1] - line.start[1];
  const directionSign = currentX * tangentX + currentY * tangentY < 0 ? -1 : 1;
  tangentX *= directionSign;
  tangentY *= directionSign;
  if (lineEnd === 'start') {
    return { ...line, start: contact, end: [contact[0] + tangentX * lineLength, contact[1] + tangentY * lineLength] };
  }
  return { ...line, end: contact, start: [contact[0] - tangentX * lineLength, contact[1] - tangentY * lineLength] };
}

function tangentArcToFixedLineEndpoint(
  line: Extract<SketchShape2D, { kind: 'line' }>,
  arcShape: Extract<SketchShape2D, { kind: 'arc' }>,
  lineEnd: 'start' | 'end',
  arcEnd: 'start' | 'end'
): Extract<SketchShape2D, { kind: 'arc' }> | null {
  const circle = getThreePointArc(arcShape.start, arcShape.mid, arcShape.end);
  const lineLength = Math.hypot(line.end[0] - line.start[0], line.end[1] - line.start[1]);
  if (!circle || lineLength < 1e-9) return null;
  const contact = line[lineEnd];
  const ux = (line.end[0] - line.start[0]) / lineLength;
  const uy = (line.end[1] - line.start[1]) / lineLength;
  const nx = -uy;
  const ny = ux;
  const positiveCenter: [number, number] = [contact[0] + nx * circle.radius, contact[1] + ny * circle.radius];
  const negativeCenter: [number, number] = [contact[0] - nx * circle.radius, contact[1] - ny * circle.radius];
  const positiveDistance = Math.hypot(positiveCenter[0] - circle.center[0], positiveCenter[1] - circle.center[1]);
  const negativeDistance = Math.hypot(negativeCenter[0] - circle.center[0], negativeCenter[1] - circle.center[1]);
  const center = positiveDistance <= negativeDistance ? positiveCenter : negativeCenter;
  const oldPoint = arcShape[arcEnd];
  const oldX = oldPoint[0] - circle.center[0];
  const oldY = oldPoint[1] - circle.center[1];
  const newX = contact[0] - center[0];
  const newY = contact[1] - center[1];
  const angle = Math.atan2(oldX * newY - oldY * newX, oldX * newX + oldY * newY);
  const transform = (point: [number, number]): [number, number] => {
    const px = point[0] - circle.center[0];
    const py = point[1] - circle.center[1];
    return [center[0] + px * Math.cos(angle) - py * Math.sin(angle), center[1] + px * Math.sin(angle) + py * Math.cos(angle)];
  };
  return { ...arcShape, start: transform(arcShape.start), mid: transform(arcShape.mid), end: transform(arcShape.end) };
}

export function solveSketchConstraints(
  sketch: Pick<Sketch2DDocument, 'shapes' | 'constraints'>,
  vars: Record<string, number> = {}
): SketchShape2D[] {
  const constraints = sketch.constraints ?? [];
  const solved = sketch.shapes.map((original) => {
    const local = constraints.filter((constraint) => constraint.shapeId === original.id);
    if (!local.length) return original;
    let shape: SketchShape2D = { ...original } as SketchShape2D;

    if (shape.kind === 'line') {
      const hasHorizontal = local.some((c) => c.kind === 'horizontal');
      const hasVertical = local.some((c) => c.kind === 'vertical');
      if (hasHorizontal && !hasVertical) shape = { ...shape, end: [shape.end[0], shape.start[1]] };
      if (hasVertical && !hasHorizontal) shape = { ...shape, end: [shape.start[0], shape.end[1]] };
      const lengthConstraint = local.find((c) => c.kind === 'length' && c.valueExpr !== undefined);
      if (lengthConstraint?.valueExpr !== undefined) {
        const targetLength = evaluateExpression(lengthConstraint.valueExpr, vars);
        if (Number.isFinite(targetLength) && targetLength > 0) {
          const dx = shape.end[0] - shape.start[0];
          const dy = shape.end[1] - shape.start[1];
          const currentLength = Math.hypot(dx, dy);
          const ux = currentLength > 1e-9 ? dx / currentLength : hasVertical ? 0 : 1;
          const uy = currentLength > 1e-9 ? dy / currentLength : hasVertical ? 1 : 0;
          shape = { ...shape, end: [shape.start[0] + ux * targetLength, shape.start[1] + uy * targetLength] };
        }
      }
    } else if (shape.kind === 'ellipse') {
      const major = local.find((c) => c.kind === 'major_diameter' && c.valueExpr !== undefined);
      const minor = local.find((c) => c.kind === 'minor_diameter' && c.valueExpr !== undefined);
      if (major?.valueExpr !== undefined) shape = { ...shape, majorDiameterExpr: major.valueExpr };
      if (minor?.valueExpr !== undefined) shape = { ...shape, minorDiameterExpr: minor.valueExpr };
    } else if (shape.kind === 'rect') {
      const width = local.find((c) => c.kind === 'width' && c.valueExpr !== undefined);
      const height = local.find((c) => c.kind === 'height' && c.valueExpr !== undefined);
      const cornerRadius = local.find((c) => c.kind === 'corner_radius' && c.valueExpr !== undefined);
      if (width?.valueExpr !== undefined) shape = { ...shape, widthExpr: width.valueExpr };
      if (height?.valueExpr !== undefined) shape = { ...shape, heightExpr: height.valueExpr };
      if (cornerRadius?.valueExpr !== undefined) shape = { ...shape, cornerRadiusExpr: cornerRadius.valueExpr };
    } else if (shape.kind === 'circle') {
      const diameter = local.find((c) => c.kind === 'diameter' && c.valueExpr !== undefined);
      if (diameter?.valueExpr !== undefined) shape = { ...shape, diameterExpr: diameter.valueExpr };
    } else if (shape.kind === 'arc') {
      const radiusConstraint = local.find((c) => c.kind === 'radius' && c.valueExpr !== undefined);
      const arc = getThreePointArc(shape.start, shape.mid, shape.end);
      if (radiusConstraint?.valueExpr !== undefined && arc) {
        const targetRadius = numeric(radiusConstraint.valueExpr, vars);
        if (targetRadius > 0) {
          const scale = targetRadius / arc.radius;
          const scalePoint = (point: [number, number]): [number, number] => [
            arc.center[0] + (point[0] - arc.center[0]) * scale,
            arc.center[1] + (point[1] - arc.center[1]) * scale,
          ];
          shape = { ...shape, start: scalePoint(shape.start), mid: scalePoint(shape.mid), end: scalePoint(shape.end) };
        }
      }
    }

    const fixed = local.find((constraint) => constraint.kind === 'fixed');
    const values = fixed?.fixedValues;
    if (values && shape.kind === 'line' && values.length >= 4) {
      shape = { ...shape, start: [values[0], values[1]], end: [values[2], values[3]] };
    } else if (values && shape.kind === 'arc' && values.length >= 6) {
      shape = { ...shape, start: [values[0], values[1]], mid: [values[2], values[3]], end: [values[4], values[5]] };
    } else if (values && shape.kind === 'ellipse' && values.length >= 5) {
      shape = { ...shape, cx: values[0], cy: values[1], majorDiameterExpr: String(values[2]), minorDiameterExpr: String(values[3]), angleDeg: values[4] };
    } else if (values && shape.kind === 'rect' && values.length >= 4) {
      shape = { ...shape, cx: values[0], cy: values[1], widthExpr: String(values[2]), heightExpr: String(values[3]), cornerRadiusExpr: values.length >= 5 ? String(values[4]) : shape.cornerRadiusExpr };
    } else if (values && shape.kind === 'circle' && values.length >= 3) {
      shape = { ...shape, cx: values[0], cy: values[1], diameterExpr: String(values[2]) };
    }
    return shape;
  });

  const pairConstraints = constraints
    .filter((constraint) => constraint.otherShapeId && ['parallel', 'perpendicular', 'equal', 'coincident', 'tangent'].includes(constraint.kind))
    .sort((a, b) => Number(b.kind === 'coincident') - Number(a.kind === 'coincident'));
  for (const constraint of pairConstraints) {
    if (!constraint.otherShapeId) continue;
    const firstIndex = solved.findIndex((shape) => shape.id === constraint.shapeId);
    const secondIndex = solved.findIndex((shape) => shape.id === constraint.otherShapeId);
    const first = solved[firstIndex];
    const second = solved[secondIndex];
    if (!first || !second) continue;
    if (constraint.kind === 'tangent') {
      const lineIndex = first.kind === 'line' ? firstIndex : second.kind === 'line' ? secondIndex : -1;
      const arcIndex = first.kind === 'arc' ? firstIndex : second.kind === 'arc' ? secondIndex : -1;
      if (lineIndex < 0 || arcIndex < 0) continue;
      const line = solved[lineIndex];
      const arc = solved[arcIndex];
      if (!line || line.kind !== 'line' || !arc || arc.kind !== 'arc') continue;
      const lineFixed = constraints.some((item) => item.shapeId === line.id && item.kind === 'fixed');
      const arcFixed = constraints.some((item) => item.shapeId === arc.id && item.kind === 'fixed');
      if (lineFixed && arcFixed) continue;
      const lineEnd = line.id === first.id ? constraint.pointA ?? 'end' : constraint.pointB ?? 'end';
      const arcEnd = arc.id === first.id ? constraint.pointA ?? 'start' : constraint.pointB ?? 'start';
      if (lineFixed) {
        const tangentArc = tangentArcToFixedLineEndpoint(line, arc, lineEnd, arcEnd);
        if (tangentArc) solved[arcIndex] = tangentArc;
      } else {
        const tangentLine = tangentLineAtArcEndpoint(line, arc, lineEnd, arcEnd);
        if (tangentLine) solved[lineIndex] = tangentLine;
      }
      continue;
    }
    const firstFixed = constraints.some((item) => item.shapeId === first.id && item.kind === 'fixed');
    const secondFixed = constraints.some((item) => item.shapeId === second.id && item.kind === 'fixed');
    if (firstFixed && secondFixed) continue;

    const referenceIndex = secondFixed ? secondIndex : firstIndex;
    const movingIndex = secondFixed ? firstIndex : secondIndex;
    const reference = solved[referenceIndex];
    const moving = solved[movingIndex];
    if (!reference || !moving) continue;
    if (constraint.kind === 'coincident') {
      if ((reference.kind !== 'line' && reference.kind !== 'arc') || (moving.kind !== 'line' && moving.kind !== 'arc')) continue;
      const referencePointKey = secondFixed ? constraint.pointB ?? 'end' : constraint.pointA ?? 'end';
      const movingPointKey = secondFixed ? constraint.pointA ?? 'start' : constraint.pointB ?? 'start';
      const referencePoint = endpointPoint(reference, referencePointKey);
      const movingPoint = endpointPoint(moving, movingPointKey);
      if (!referencePoint || !movingPoint) continue;
      const dx = referencePoint[0] - movingPoint[0];
      const dy = referencePoint[1] - movingPoint[1];
      solved[movingIndex] = translateEndpointShape(moving, dx, dy);
      continue;
    }
    if (reference.kind !== 'line' || moving.kind !== 'line') continue;

    const rx = reference.end[0] - reference.start[0];
    const ry = reference.end[1] - reference.start[1];
    const mx = moving.end[0] - moving.start[0];
    const my = moving.end[1] - moving.start[1];
    const referenceLength = Math.hypot(rx, ry);
    const movingLength = Math.hypot(mx, my);
    if (referenceLength < 1e-9) continue;

    let dx = mx;
    let dy = my;
    if (constraint.kind === 'parallel') {
      const sign = rx * mx + ry * my < 0 ? -1 : 1;
      dx = (rx / referenceLength) * Math.max(movingLength, 1e-6) * sign;
      dy = (ry / referenceLength) * Math.max(movingLength, 1e-6) * sign;
    } else if (constraint.kind === 'perpendicular') {
      const sign = -ry * mx + rx * my < 0 ? -1 : 1;
      dx = (-ry / referenceLength) * Math.max(movingLength, 1e-6) * sign;
      dy = (rx / referenceLength) * Math.max(movingLength, 1e-6) * sign;
    } else {
      const movingDirectionLength = Math.hypot(mx, my);
      const ux = movingDirectionLength > 1e-9 ? mx / movingDirectionLength : 1;
      const uy = movingDirectionLength > 1e-9 ? my / movingDirectionLength : 0;
      dx = ux * referenceLength;
      dy = uy * referenceLength;
    }
    solved[movingIndex] = { ...moving, end: [moving.start[0] + dx, moving.start[1] + dy] };
  }
  return solved;
}

export function analyzeSketch(sketch: Pick<Sketch2DDocument, 'shapes' | 'constraints'>, vars: Record<string, number> = {}): SketchDiagnostics {
  const constraints = sketch.constraints ?? [];
  let degreesOfFreedom = 0;
  let conflicts = 0;
  let invalidDimensions = 0;

  for (const shape of sketch.shapes) {
    const local = constraints.filter((constraint) => constraint.shapeId === shape.id);
    const fixed = local.some((constraint) => constraint.kind === 'fixed');
    if (fixed) {
      if (shape.kind === 'arc') {
        const radius = local.find((constraint) => constraint.kind === 'radius' && constraint.valueExpr !== undefined);
        const arc = getThreePointArc(shape.start, shape.mid, shape.end);
        if (radius?.valueExpr && arc && Math.abs(arc.radius - numeric(radius.valueExpr, vars)) > 0.01) conflicts++;
      }
      continue;
    }

    if (shape.kind === 'line') {
      if (Math.hypot(shape.end[0] - shape.start[0], shape.end[1] - shape.start[1]) < 1e-6) invalidDimensions++;
      const horizontal = local.some((constraint) => constraint.kind === 'horizontal');
      const vertical = local.some((constraint) => constraint.kind === 'vertical');
      const length = local.find((constraint) => constraint.kind === 'length');
      if (horizontal && vertical) conflicts++;
      let remaining = 4 - Number(horizontal) - Number(vertical) - Number(Boolean(length));
      if (length?.valueExpr) {
        try {
          if (!(evaluateExpression(length.valueExpr, vars) > 0)) invalidDimensions++;
        } catch {
          invalidDimensions++;
        }
      } else if (length) invalidDimensions++;
      degreesOfFreedom += Math.max(0, remaining);
    } else if (shape.kind === 'ellipse') {
      degreesOfFreedom += 5;
      const major = numeric(shape.majorDiameterExpr, vars);
      const minor = numeric(shape.minorDiameterExpr, vars);
      if (!(major > 0) || !(minor > 0) || minor > major) invalidDimensions++;
      for (const kind of ['major_diameter', 'minor_diameter'] as const) {
        const dimension = local.find((constraint) => constraint.kind === kind);
        if (!dimension?.valueExpr) continue;
        try {
          const value = evaluateExpression(dimension.valueExpr, vars);
          if (!(value > 0)) invalidDimensions++;
          else degreesOfFreedom--;
        } catch {
          invalidDimensions++;
        }
      }
    } else if (shape.kind === 'rect') {
      const width = numeric(shape.widthExpr, vars);
      const height = numeric(shape.heightExpr, vars);
      const radius = numeric(shape.cornerRadiusExpr, vars);
      degreesOfFreedom += 5;
      if (!(width > 0) || !(height > 0) || radius < 0 || radius > Math.min(width, height) / 2) invalidDimensions++;
      for (const kind of ['width', 'height', 'corner_radius'] as const) {
        if (!local.some((constraint) => constraint.kind === kind)) continue;
        degreesOfFreedom--;
      }
    } else if (shape.kind === 'circle') {
      degreesOfFreedom += 3;
      if (!(numeric(shape.diameterExpr, vars) > 0)) invalidDimensions++;
      if (local.some((constraint) => constraint.kind === 'diameter')) degreesOfFreedom--;
    } else if (shape.kind === 'polyline') {
      degreesOfFreedom += shape.points.length * 2;
    } else if (shape.kind === 'arc') {
      degreesOfFreedom += 6;
      const arc = getThreePointArc(shape.start, shape.mid, shape.end);
      if (!arc) invalidDimensions++;
      const radius = local.find((constraint) => constraint.kind === 'radius');
      if (radius?.valueExpr) {
        try {
          const targetRadius = evaluateExpression(radius.valueExpr, vars);
          if (!(targetRadius > 0)) invalidDimensions++;
          else degreesOfFreedom--;
        } catch {
          invalidDimensions++;
        }
      }
    } else if (shape.kind === 'slot') {
      degreesOfFreedom += 3;
    } else {
      degreesOfFreedom += 2;
    }
  }

  const relationGroups = new Map<string, Set<string>>();
  let relationDofReduction = 0;
  for (const constraint of constraints) {
    if (!constraint.otherShapeId || !['parallel', 'perpendicular', 'equal', 'coincident', 'tangent'].includes(constraint.kind)) continue;
    const pairKey = [constraint.shapeId, constraint.otherShapeId].sort().join('|');
    const kinds = relationGroups.get(pairKey) ?? new Set<string>();
    if (kinds.has(constraint.kind)) conflicts++;
    kinds.add(constraint.kind);
    relationGroups.set(pairKey, kinds);
    relationDofReduction += constraint.kind === 'coincident' ? 2 : constraint.kind === 'tangent' ? 3 : 1;
  }
  for (const [pairKey, kinds] of relationGroups) {
    if (kinds.has('parallel') && kinds.has('perpendicular')) conflicts++;
    const [firstId, secondId] = pairKey.split('|');
    const first = sketch.shapes.find((shape) => shape.id === firstId);
    const second = sketch.shapes.find((shape) => shape.id === secondId);
    const bothFixed = constraints.some((constraint) => constraint.shapeId === firstId && constraint.kind === 'fixed')
      && constraints.some((constraint) => constraint.shapeId === secondId && constraint.kind === 'fixed');
    if (bothFixed && first && second) {
      if (first.kind === 'line' && second.kind === 'line') {
        const ax = first.end[0] - first.start[0];
        const ay = first.end[1] - first.start[1];
        const bx = second.end[0] - second.start[0];
        const by = second.end[1] - second.start[1];
        const denominator = Math.max(1e-9, Math.hypot(ax, ay) * Math.hypot(bx, by));
        if (kinds.has('parallel') && Math.abs(ax * by - ay * bx) / denominator > 1e-4) conflicts++;
        if (kinds.has('perpendicular') && Math.abs(ax * bx + ay * by) / denominator > 1e-4) conflicts++;
        if (kinds.has('equal') && Math.abs(Math.hypot(ax, ay) - Math.hypot(bx, by)) > 0.01) conflicts++;
      }
      if (kinds.has('coincident')) {
        const coincidence = constraints.find((constraint) => constraint.kind === 'coincident' && constraint.otherShapeId
          && [constraint.shapeId, constraint.otherShapeId].sort().join('|') === pairKey);
        if (coincidence) {
          const pointA = sketch.shapes.find((shape) => shape.id === coincidence.shapeId);
          const pointB = sketch.shapes.find((shape) => shape.id === coincidence.otherShapeId);
          if (pointA && pointB) {
            const a = endpointPoint(pointA, coincidence.pointA ?? 'end');
            const b = endpointPoint(pointB, coincidence.pointB ?? 'start');
            if (a && b && Math.hypot(a[0] - b[0], a[1] - b[1]) > 0.01) conflicts++;
          }
        }
      }
      if (kinds.has('tangent')) {
        const tangent = constraints.find((constraint) => constraint.kind === 'tangent' && constraint.otherShapeId
          && [constraint.shapeId, constraint.otherShapeId].sort().join('|') === pairKey);
        if (tangent?.otherShapeId) {
          const pointA = sketch.shapes.find((shape) => shape.id === tangent.shapeId);
          const pointB = sketch.shapes.find((shape) => shape.id === tangent.otherShapeId);
          const line = pointA?.kind === 'line' ? pointA : pointB?.kind === 'line' ? pointB : null;
          const arcShape = pointA?.kind === 'arc' ? pointA : pointB?.kind === 'arc' ? pointB : null;
          if (line && arcShape) {
            const lineKey = line.id === tangent.shapeId ? tangent.pointA ?? 'end' : tangent.pointB ?? 'end';
            const arcKey = arcShape.id === tangent.shapeId ? tangent.pointA ?? 'start' : tangent.pointB ?? 'start';
            const linePoint = line[lineKey];
            const arcPoint = arcShape[arcKey];
            const arc = getThreePointArc(arcShape.start, arcShape.mid, arcShape.end);
            if (!arc) conflicts++;
            else {
              const lineX = line.end[0] - line.start[0];
              const lineY = line.end[1] - line.start[1];
              const radialX = arcPoint[0] - arc.center[0];
              const radialY = arcPoint[1] - arc.center[1];
              const denominator = Math.max(1e-9, Math.hypot(lineX, lineY) * Math.hypot(radialX, radialY));
              if (Math.hypot(linePoint[0] - arcPoint[0], linePoint[1] - arcPoint[1]) > 0.01
                || Math.abs(lineX * radialX + lineY * radialY) / denominator > 1e-4) conflicts++;
            }
          }
        }
      }
    }
  }

  degreesOfFreedom = Math.max(0, degreesOfFreedom - relationDofReduction);
  return { degreesOfFreedom, constraintCount: constraints.length, conflicts, invalidDimensions };
}

function pointSegmentDistance(p: [number, number], a: [number, number], b: [number, number]): number {
  const dx = b[0] - a[0];
  const dy = b[1] - a[1];
  const lengthSq = dx * dx + dy * dy;
  if (lengthSq < 1e-12) return Math.hypot(p[0] - a[0], p[1] - a[1]);
  const t = Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / lengthSq));
  return Math.hypot(p[0] - (a[0] + t * dx), p[1] - (a[1] + t * dy));
}

export function sketchShapeDistance(shape: SketchShape2D, point: [number, number], vars: Record<string, number> = {}): number {
  if (shape.kind === 'line') return pointSegmentDistance(point, shape.start, shape.end);
  if (shape.kind === 'arc') return sketchArcDistance(shape, point);
  if (shape.kind === 'circle') {
    const radius = numeric(shape.diameterExpr, vars) / 2;
    return Math.abs(Math.hypot(point[0] - shape.cx, point[1] - shape.cy) - radius);
  }
  if (shape.kind === 'ellipse') {
    const points = ellipsePoints(shape.cx, shape.cy, numeric(shape.majorDiameterExpr, vars) / 2, numeric(shape.minorDiameterExpr, vars) / 2, shape.angleDeg);
    return Math.min(...points.map((start, index) => pointSegmentDistance(point, start, points[(index + 1) % points.length])));
  }
  if (shape.kind === 'rect') {
    const w = numeric(shape.widthExpr, vars) / 2;
    const h = numeric(shape.heightExpr, vars) / 2;
    const corners: [number, number][] = [
      [shape.cx - w, shape.cy - h], [shape.cx + w, shape.cy - h],
      [shape.cx + w, shape.cy + h], [shape.cx - w, shape.cy + h],
    ];
    return Math.min(...corners.map((corner, index) => pointSegmentDistance(point, corner, corners[(index + 1) % corners.length])));
  }
  if (shape.kind === 'polyline') {
    if (shape.points.length < 2) return Infinity;
    return Math.min(...shape.points.map((p, index) => pointSegmentDistance(point, p, shape.points[(index + 1) % shape.points.length])));
  }
  if (shape.kind === 'polygon') {
    const radius = numeric(shape.diameterExpr, vars) / 2;
    const vertices: [number, number][] = Array.from({ length: shape.sides }, (_, index) => {
      const angle = (index / shape.sides) * Math.PI * 2;
      return [shape.cx + Math.cos(angle) * radius, shape.cy + Math.sin(angle) * radius];
    });
    return Math.min(...vertices.map((p, index) => pointSegmentDistance(point, p, vertices[(index + 1) % vertices.length])));
  }
  const length = numeric(shape.lengthExpr, vars);
  const dx = Math.cos(shape.angleDeg * Math.PI / 180) * length / 2;
  const dy = Math.sin(shape.angleDeg * Math.PI / 180) * length / 2;
  const radius = numeric(shape.widthExpr, vars) / 2;
  return Math.max(0, pointSegmentDistance(point, [shape.cx - dx, shape.cy - dy], [shape.cx + dx, shape.cy + dy]) - radius);
}

export function closestSketchShape(
  sketch: Pick<Sketch2DDocument, 'shapes'>,
  point: [number, number],
  tolerance: number,
  vars: Record<string, number> = {}
): string | null {
  let bestId: string | null = null;
  let bestDistance = tolerance;
  for (const shape of sketch.shapes) {
    const distance = sketchShapeDistance(shape, point, vars);
    if (distance <= bestDistance) {
      bestId = shape.id;
      bestDistance = distance;
    }
  }
  return bestId;
}

