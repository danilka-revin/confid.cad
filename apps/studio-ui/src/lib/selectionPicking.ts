export interface ProjectedWorldPoint {
  screen: [number, number];
  world: [number, number, number];
}

export interface PolylineScreenHit {
  distancePx: number;
  worldPoint: [number, number, number];
}

export function closestPointOnProjectedPolyline(
  points: ProjectedWorldPoint[],
  cursor: [number, number]
): PolylineScreenHit | null {
  if (points.length < 2) return null;
  let closest: PolylineScreenHit | null = null;
  for (let index = 1; index < points.length; index++) {
    const a = points[index - 1];
    const b = points[index];
    const dx = b.screen[0] - a.screen[0];
    const dy = b.screen[1] - a.screen[1];
    const lengthSq = dx * dx + dy * dy;
    const t = lengthSq < 1e-12
      ? 0
      : Math.max(0, Math.min(1, ((cursor[0] - a.screen[0]) * dx + (cursor[1] - a.screen[1]) * dy) / lengthSq));
    const screenPoint: [number, number] = [a.screen[0] + dx * t, a.screen[1] + dy * t];
    const distancePx = Math.hypot(cursor[0] - screenPoint[0], cursor[1] - screenPoint[1]);
    if (!closest || distancePx < closest.distancePx) {
      closest = {
        distancePx,
        worldPoint: [
          a.world[0] + (b.world[0] - a.world[0]) * t,
          a.world[1] + (b.world[1] - a.world[1]) * t,
          a.world[2] + (b.world[2] - a.world[2]) * t,
        ],
      };
    }
  }
  return closest;
}

/** True when the picked topological point is not meaningfully behind the visible surface hit. */
export function isPointVisibleAtHit(
  candidate: [number, number, number],
  surfaceHit: [number, number, number],
  cameraPosition: [number, number, number],
  viewDirection: [number, number, number],
  depthTolerance: number
): boolean {
  const depth = (point: [number, number, number]) =>
    (point[0] - cameraPosition[0]) * viewDirection[0]
      + (point[1] - cameraPosition[1]) * viewDirection[1]
      + (point[2] - cameraPosition[2]) * viewDirection[2];
  return depth(candidate) - depth(surfaceHit) <= depthTolerance;
}

/** Returns undirected triangle edges used once, i.e. the perimeter rather than triangulation diagonals. */
export function findFaceGroupForTriangle<T extends { start: number; count: number }>(
  groups: T[],
  triangleIndex: number
): T | undefined {
  const indexOffset = triangleIndex * 3;
  return groups.find((group) => indexOffset >= group.start && indexOffset < group.start + group.count);
}

export function edgeLineFloatRange(startVertex: number, vertexCount: number): [number, number] {
  return [startVertex * 3, (startVertex + vertexCount) * 3];
}

export function triangleBoundaryEdges(indices: ArrayLike<number>): [number, number][] {
  const counts = new Map<string, { a: number; b: number; count: number }>();
  const add = (first: number, second: number) => {
    const a = Math.min(first, second);
    const b = Math.max(first, second);
    const key = `${a}:${b}`;
    const item = counts.get(key);
    if (item) item.count++;
    else counts.set(key, { a, b, count: 1 });
  };
  for (let index = 0; index + 2 < indices.length; index += 3) {
    const a = Number(indices[index]);
    const b = Number(indices[index + 1]);
    const c = Number(indices[index + 2]);
    add(a, b);
    add(b, c);
    add(c, a);
  }
  return [...counts.values()].filter((edge) => edge.count === 1).map(({ a, b }) => [a, b]);
}
