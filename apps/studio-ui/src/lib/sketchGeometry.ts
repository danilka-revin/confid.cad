import type { SketchShape2D } from '../types/cad';

export interface ThreePointArc {
  center: [number, number];
  radius: number;
  startAngle: number;
  sweep: number;
}

/** Returns the unique circular arc through start, mid, and end, or null when collinear. */
export function getThreePointArc(
  start: [number, number],
  mid: [number, number],
  end: [number, number]
): ThreePointArc | null {
  const [ax, ay] = start;
  const [bx, by] = mid;
  const [cx, cy] = end;
  const determinant = 2 * (ax * (by - cy) + bx * (cy - ay) + cx * (ay - by));
  if (Math.abs(determinant) < 1e-9) return null;

  const a2 = ax * ax + ay * ay;
  const b2 = bx * bx + by * by;
  const c2 = cx * cx + cy * cy;
  const center: [number, number] = [
    (a2 * (by - cy) + b2 * (cy - ay) + c2 * (ay - by)) / determinant,
    (a2 * (cx - bx) + b2 * (ax - cx) + c2 * (bx - ax)) / determinant,
  ];
  const radius = Math.hypot(ax - center[0], ay - center[1]);
  if (!Number.isFinite(radius) || radius < 1e-9) return null;

  const startAngle = Math.atan2(ay - center[1], ax - center[0]);
  const midAngle = Math.atan2(by - center[1], bx - center[0]);
  const endAngle = Math.atan2(cy - center[1], cx - center[0]);
  const ccw = (angle: number) => (angle + Math.PI * 2) % (Math.PI * 2);
  const midSweep = ccw(midAngle - startAngle);
  const endSweep = ccw(endAngle - startAngle);
  const sweep = midSweep <= endSweep + 1e-9 ? endSweep : endSweep - Math.PI * 2;
  return { center, radius, startAngle, sweep };
}

/** Tessellates the selected (mid-point-containing) circular arc for viewport display and hit testing. */
export function threePointArcPoints(
  start: [number, number],
  mid: [number, number],
  end: [number, number],
  segments = 48
): [number, number][] {
  const arc = getThreePointArc(start, mid, end);
  if (!arc) return [start, mid, end];
  const count = Math.max(2, Math.ceil(segments * Math.abs(arc.sweep) / (Math.PI * 2)));
  return Array.from({ length: count + 1 }, (_, index) => {
    const angle = arc.startAngle + arc.sweep * index / count;
    return [arc.center[0] + Math.cos(angle) * arc.radius, arc.center[1] + Math.sin(angle) * arc.radius];
  });
}

export function ellipsePoints(
  cx: number,
  cy: number,
  majorRadius: number,
  minorRadius: number,
  angleDeg = 0,
  segments = 64
): [number, number][] {
  const angle = angleDeg * Math.PI / 180;
  const cos = Math.cos(angle);
  const sin = Math.sin(angle);
  return Array.from({ length: Math.max(12, segments) }, (_, index) => {
    const t = (index / Math.max(12, segments)) * Math.PI * 2;
    const x = Math.cos(t) * majorRadius;
    const y = Math.sin(t) * minorRadius;
    return [cx + x * cos - y * sin, cy + x * sin + y * cos];
  });
}

export function sketchArcDistance(shape: Extract<SketchShape2D, { kind: 'arc' }>, point: [number, number]): number {
  const points = threePointArcPoints(shape.start, shape.mid, shape.end);
  let best = Infinity;
  for (let index = 1; index < points.length; index++) {
    best = Math.min(best, pointSegmentDistance(point, points[index - 1], points[index]));
  }
  return best;
}

function pointSegmentDistance(point: [number, number], start: [number, number], end: [number, number]): number {
  const dx = end[0] - start[0];
  const dy = end[1] - start[1];
  const lengthSq = dx * dx + dy * dy;
  if (lengthSq < 1e-12) return Math.hypot(point[0] - start[0], point[1] - start[1]);
  const t = Math.max(0, Math.min(1, ((point[0] - start[0]) * dx + (point[1] - start[1]) * dy) / lengthSq));
  return Math.hypot(point[0] - start[0] - t * dx, point[1] - start[1] - t * dy);
}
