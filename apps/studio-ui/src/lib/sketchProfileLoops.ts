import type { SketchShape2D } from '../types/cad';
import { threePointArcPoints } from './sketchGeometry';

export type OpenProfileSegment = Extract<SketchShape2D, { kind: 'line' | 'arc' }>;

export interface SketchProfileLoopSegment {
  shape: OpenProfileSegment;
  reversed: boolean;
}

export interface SketchProfileLoop {
  segments: SketchProfileLoopSegment[];
  operation: 'add' | 'cut';
  sourceIndex: number;
}

interface IndexedSegment {
  shape: OpenProfileSegment;
  sourceIndex: number;
}

function orientedStart(segment: OpenProfileSegment, reversed: boolean): [number, number] {
  return reversed ? segment.end : segment.start;
}

function orientedEnd(segment: OpenProfileSegment, reversed: boolean): [number, number] {
  return reversed ? segment.start : segment.end;
}

function approximateSegmentPoints(segment: OpenProfileSegment, reversed: boolean): [number, number][] {
  const points = segment.kind === 'arc'
    ? threePointArcPoints(segment.start, segment.mid, segment.end)
    : [segment.start, segment.end];
  return reversed ? [...points].reverse() : points;
}

/** Connects endpoint-matched line/arc geometry into closed profile loops. */
export function assembleSketchProfileLoops(shapes: SketchShape2D[], tolerance = 0.002): SketchProfileLoop[] {
  const segments: IndexedSegment[] = shapes.flatMap((shape, sourceIndex) =>
    !shape.construction && (shape.kind === 'line' || shape.kind === 'arc') ? [{ shape, sourceIndex }] : []
  );
  const used = new Set<number>();
  const loops: SketchProfileLoop[] = [];
  const closeEnough = (a: [number, number], b: [number, number]) => Math.hypot(a[0] - b[0], a[1] - b[1]) <= tolerance;

  for (let seedIndex = 0; seedIndex < segments.length; seedIndex++) {
    if (used.has(seedIndex)) continue;
    let result: { segments: SketchProfileLoopSegment[]; indices: number[] } | null = null;

    for (const seedReversed of [false, true]) {
      const chain: SketchProfileLoopSegment[] = [{ shape: segments[seedIndex].shape, reversed: seedReversed }];
      const chainIndices = new Set([seedIndex]);
      const start = orientedStart(segments[seedIndex].shape, seedReversed);
      let current = orientedEnd(segments[seedIndex].shape, seedReversed);

      for (let attempt = 0; attempt < segments.length; attempt++) {
        if (chain.length >= 2 && closeEnough(current, start)) {
          result = { segments: chain, indices: [...chainIndices] };
          break;
        }
        const candidates = segments.flatMap((candidate, index) => {
          if (used.has(index) || chainIndices.has(index) || candidate.shape.operation !== segments[seedIndex].shape.operation) return [];
          const startDistance = Math.hypot(current[0] - candidate.shape.start[0], current[1] - candidate.shape.start[1]);
          const endDistance = Math.hypot(current[0] - candidate.shape.end[0], current[1] - candidate.shape.end[1]);
          const reversed = endDistance < startDistance;
          const distance = Math.min(startDistance, endDistance);
          return distance <= tolerance ? [{ index, reversed, distance }] : [];
        }).sort((a, b) => a.distance - b.distance || segments[a.index].sourceIndex - segments[b.index].sourceIndex);
        const next = candidates[0];
        if (!next) break;
        chain.push({ shape: segments[next.index].shape, reversed: next.reversed });
        chainIndices.add(next.index);
        current = orientedEnd(segments[next.index].shape, next.reversed);
      }
      if (result) break;
    }

    if (!result) {
      used.add(seedIndex);
      continue;
    }

    const first = result.segments[0];
    const sampled: [number, number][] = [orientedStart(first.shape, first.reversed)];
    for (const item of result.segments) sampled.push(...approximateSegmentPoints(item.shape, item.reversed).slice(1));
    let twiceArea = 0;
    for (let index = 0; index < sampled.length; index++) {
      const a = sampled[index];
      const b = sampled[(index + 1) % sampled.length];
      twiceArea += a[0] * b[1] - b[0] * a[1];
    }

    if (Math.abs(twiceArea) < 1e-6) {
      result.indices.forEach((index) => used.add(index));
      continue;
    }

    result.indices.forEach((index) => used.add(index));
    loops.push({
      segments: result.segments,
      operation: first.shape.operation,
      sourceIndex: Math.min(...result.indices.map((index) => segments[index].sourceIndex)),
    });
  }
  return loops;
}
