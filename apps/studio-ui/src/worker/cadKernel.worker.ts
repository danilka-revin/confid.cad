/// <reference lib="webworker" />
import initOpenCascade from 'replicad-opencascadejs';
import wasmUrl from 'replicad-opencascadejs/wasm?url';
import * as replicad from 'replicad';
import { evaluateExpression, resolveParameters } from '../lib/expressions';
import { getThreePointArc } from '../lib/sketchGeometry';
import { assembleSketchProfileLoops, type OpenProfileSegment, type SketchProfileLoop } from '../lib/sketchProfileLoops';
import type {
  CadDocumentTab,
  CadFeature,
  EvaluatedBodyMesh,
  Sketch2DDocument,
} from '../types/cad';

let ocInitialized = false;
let initPromise: Promise<void> | null = null;

async function ensureKernel(): Promise<void> {
  if (ocInitialized) return;
  if (!initPromise) {
    initPromise = (async () => {
      const oc = await initOpenCascade({
        locateFile: () => wasmUrl,
      });
      replicad.setOC(oc);
      ocInitialized = true;
    })();
  }
  await initPromise;
}

interface BodyRecord {
  id: string;
  name: string;
  color: string;
  shape: replicad.Shape3D;
}

interface ClosedSketchLoop {
  drawing: replicad.Drawing;
  operation: 'add' | 'cut';
  sourceIndex: number;
}

function appendSketchSegment(
  pen: replicad.DrawingPen,
  segment: OpenProfileSegment,
  reversed: boolean
): void {
  const end = reversed ? segment.start : segment.end;
  if (segment.kind === 'line') {
    pen.lineTo(end);
  } else if (getThreePointArc(segment.start, segment.mid, segment.end)) {
    pen.threePointsArcTo(end, segment.mid);
  } else {
    pen.lineTo(end);
  }
}

function drawingFromProfileLoop(loop: SketchProfileLoop): ClosedSketchLoop {
  const first = loop.segments[0];
  const start = first.reversed ? first.shape.end : first.shape.start;
  const pen = replicad.draw(start);
  for (const item of loop.segments) appendSketchSegment(pen, item.shape, item.reversed);
  return { drawing: pen.close(), operation: loop.operation, sourceIndex: loop.sourceIndex };
}

function buildSketchDrawing(
  sk: Sketch2DDocument,
  vars: Record<string, number>
): replicad.Drawing | null {
  const profileItems: ClosedSketchLoop[] = [];

  sk.shapes.forEach((s, sourceIndex) => {
    let d: replicad.Drawing | null = null;
    if (s.kind === 'ellipse') {
      const majorRadius = Math.max(0.25, evaluateExpression(s.majorDiameterExpr, vars) * 0.5);
      const minorRadius = Math.max(0.25, Math.min(majorRadius, evaluateExpression(s.minorDiameterExpr, vars) * 0.5));
      d = replicad.drawEllipse(majorRadius, minorRadius).rotate(s.angleDeg, [0, 0]).translate(s.cx, s.cy);
    } else if (s.kind === 'rect') {
      const w = Math.max(0.5, evaluateExpression(s.widthExpr, vars));
      const h = Math.max(0.5, evaluateExpression(s.heightExpr, vars));
      const r = Math.max(
        0,
        Math.min(w * 0.48, h * 0.48, evaluateExpression(s.cornerRadiusExpr, vars))
      );
      d = replicad.drawRoundedRectangle(w, h, r).translate(s.cx, s.cy);
    } else if (s.kind === 'circle') {
      const rad = Math.max(0.25, evaluateExpression(s.diameterExpr, vars) * 0.5);
      d = replicad.drawCircle(rad).translate(s.cx, s.cy);
    } else if (s.kind === 'slot') {
      const len = Math.max(2, evaluateExpression(s.lengthExpr, vars));
      const wid = Math.max(1, evaluateExpression(s.widthExpr, vars));
      const r = wid * 0.5;
      d = replicad
        .drawRoundedRectangle(len, wid, r)
        .rotate(s.angleDeg, [0, 0])
        .translate(s.cx, s.cy);
    } else if (s.kind === 'polygon') {
      const rad = Math.max(0.5, evaluateExpression(s.diameterExpr, vars) * 0.5);
      d = replicad.drawPolysides(rad, Math.max(3, Math.round(s.sides))).translate(s.cx, s.cy);
    } else if (s.kind === 'polyline' && s.points.length >= 3) {
      const pen = replicad.draw(s.points[0]);
      for (let i = 1; i < s.points.length; i++) {
        pen.lineTo(s.points[i]);
      }
      let closed = pen.close();
      const fr = evaluateExpression(s.filletRadiusExpr, vars);
      if (fr > 0.05) {
        closed = closed.fillet(fr);
      }
      d = closed;
    }

    if (d && !s.construction) profileItems.push({ drawing: d, operation: s.operation, sourceIndex });
  });

  profileItems.push(...assembleSketchProfileLoops(sk.shapes).map(drawingFromProfileLoop));
  profileItems.sort((a, b) => a.sourceIndex - b.sourceIndex);

  let acc: replicad.Drawing | null = null;
  for (const item of profileItems) {
    if (!acc) {
      if (item.operation === 'cut') return null;
      acc = item.drawing;
    } else if (item.operation === 'cut') {
      acc = acc.cut(item.drawing);
    } else {
      acc = acc.fuse(item.drawing);
    }
  }
  return acc;
}

function buildTorusSolid(
  majorDiam: number,
  tubeDiam: number,
  pos: [number, number, number]
): replicad.Shape3D {
  const majorR = Math.max(2, majorDiam * 0.5);
  const tubeR = Math.max(0.4, Math.min(majorR * 0.92, tubeDiam * 0.5));
  const circle2d = replicad.drawCircle(tubeR).translate(majorR, 0);
  const sk = circle2d.sketchOnPlane('XZ', 0) as replicad.Sketch;
  const revolved = sk.revolve([0, 0, 1], { origin: [0, 0, 0] });
  return revolved.translate(pos[0], pos[1], pos[2]);
}

function buildConeSolid(
  bottomDiam: number,
  topDiam: number,
  height: number,
  pos: [number, number, number]
): replicad.Shape3D {
  const r1 = Math.max(0.5, bottomDiam * 0.5);
  const r2 = Math.max(0, topDiam * 0.5);
  const h = Math.max(0.5, height);

  if (r2 < 0.08) {
    // True pointed cone via revolved right triangle
    const pen = replicad.draw([0, 0]).lineTo([r1, 0]).lineTo([0.05, h]).close();
    const sk = pen.sketchOnPlane('XZ', 0) as replicad.Sketch;
    return sk.revolve([0, 0, 1], { origin: [0, 0, 0] }).translate(pos[0], pos[1], pos[2]);
  }

  const bottomWire = (
    replicad.drawCircle(r1).sketchOnPlane('XY', 0) as replicad.Sketch
  ).wires();
  const topWire = (
    replicad.drawCircle(r2).sketchOnPlane('XY', h) as replicad.Sketch
  ).wires();
  return replicad.loft([bottomWire, topWire], { ruled: true }).translate(pos[0], pos[1], pos[2]);
}

function computeBBoxAndCenter(vertices: Float32Array): {
  bbox: { min: [number, number, number]; max: [number, number, number] };
  cog: [number, number, number];
} {
  let minX = Infinity,
    minY = Infinity,
    minZ = Infinity;
  let maxX = -Infinity,
    maxY = -Infinity,
    maxZ = -Infinity;

  for (let i = 0; i < vertices.length; i += 3) {
    const x = vertices[i];
    const y = vertices[i + 1];
    const z = vertices[i + 2];
    if (x < minX) minX = x;
    if (y < minY) minY = y;
    if (z < minZ) minZ = z;
    if (x > maxX) maxX = x;
    if (y > maxY) maxY = y;
    if (z > maxZ) maxZ = z;
  }

  if (!Number.isFinite(minX)) {
    minX = minY = minZ = 0;
    maxX = maxY = maxZ = 0;
  }

  return {
    bbox: { min: [minX, minY, minZ], max: [maxX, maxY, maxZ] },
    cog: [(minX + maxX) * 0.5, (minY + maxY) * 0.5, (minZ + maxZ) * 0.5],
  };
}

function tessellateBody(rec: BodyRecord): EvaluatedBodyMesh {
  const m = rec.shape.mesh({ tolerance: 0.07, angularTolerance: 0.14 });
  const em = rec.shape.meshEdges({ tolerance: 0.07, angularTolerance: 0.14 });

  const vertices = new Float32Array(m.vertices);
  const normals = new Float32Array(m.normals);
  const triangles = new Uint32Array(m.triangles);
  const edgeLines = new Float32Array(em.lines);

  const faceGroups = m.faceGroups.map((fg) => {
    let sx = 0,
      sy = 0,
      sz = 0;
    let snx = 0,
      sny = 0,
      snz = 0;
    let area = 0;
    const triCount = Math.max(1, Math.floor(fg.count / 3));
    for (let k = 0; k < fg.count; k += 3) {
      const idx0 = triangles[fg.start + k] * 3;
      const idx1 = triangles[fg.start + k + 1] * 3;
      const idx2 = triangles[fg.start + k + 2] * 3;
      sx += (vertices[idx0] + vertices[idx1] + vertices[idx2]) / 3;
      sy += (vertices[idx0 + 1] + vertices[idx1 + 1] + vertices[idx2 + 1]) / 3;
      sz += (vertices[idx0 + 2] + vertices[idx1 + 2] + vertices[idx2 + 2]) / 3;
      snx += normals[idx0];
      sny += normals[idx0 + 1];
      snz += normals[idx0 + 2];

      const ux = vertices[idx1] - vertices[idx0];
      const uy = vertices[idx1 + 1] - vertices[idx0 + 1];
      const uz = vertices[idx1 + 2] - vertices[idx0 + 2];
      const vx = vertices[idx2] - vertices[idx0];
      const vy = vertices[idx2 + 1] - vertices[idx0 + 1];
      const vz = vertices[idx2 + 2] - vertices[idx0 + 2];
      area += 0.5 * Math.hypot(uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx);
    }
    const nl = Math.hypot(snx, sny, snz) || 1;
    return {
      start: fg.start,
      count: fg.count,
      faceId: fg.faceId,
      center: [sx / triCount, sy / triCount, sz / triCount] as [number, number, number],
      normal: [snx / nl, sny / nl, snz / nl] as [number, number, number],
      areaMm2: area,
    };
  });

  const vertexDedupe = new Map<string, [number, number, number]>();
  const edgeGroups = em.edgeGroups.map((eg) => {
    let lengthMm = 0;
    const startFloat = eg.start * 3;
    const floatCount = eg.count * 3;
    for (let i = startFloat; i + 5 < startFloat + floatCount; i += 6) {
      const ax = edgeLines[i],
        ay = edgeLines[i + 1],
        az = edgeLines[i + 2];
      const bx = edgeLines[i + 3],
        by = edgeLines[i + 4],
        bz = edgeLines[i + 5];
      lengthMm += Math.hypot(bx - ax, by - ay, bz - az);
      if (i === startFloat) {
        vertexDedupe.set(`${ax.toFixed(2)},${ay.toFixed(2)},${az.toFixed(2)}`, [ax, ay, az]);
      }
      if (i + 6 >= startFloat + floatCount) {
        vertexDedupe.set(`${bx.toFixed(2)},${by.toFixed(2)},${bz.toFixed(2)}`, [bx, by, bz]);
      }
    }
    const midIdx = startFloat + Math.floor(eg.count / 2) * 3;
    const midpoint: [number, number, number] = [
      edgeLines[midIdx] ?? 0,
      edgeLines[midIdx + 1] ?? 0,
      edgeLines[midIdx + 2] ?? 0,
    ];
    return {
      start: eg.start,
      count: eg.count,
      edgeId: eg.edgeId,
      midpoint,
      lengthMm,
    };
  });

  const vertexPoints = Array.from(vertexDedupe.values())
    .slice(0, 320)
    .map((position, idx) => ({ vertexId: idx, position }));

  const { bbox, cog } = computeBBoxAndCenter(vertices);

  return {
    bodyId: rec.id,
    name: rec.name,
    color: rec.color,
    visible: true,
    vertices,
    normals,
    triangles,
    faceGroups,
    edgeLines,
    edgeGroups,
    vertexPoints,
    bbox,
    centerOfGravity: cog,
    volumeMm3: replicad.measureVolume(rec.shape),
  };
}

async function evaluateDocumentBodies(doc: CadDocumentTab): Promise<{
  bodies: BodyRecord[];
  featureErrors: Record<string, string>;
}> {
  await ensureKernel();

  const { vars } = resolveParameters(doc.parameters);
  const bodies = new Map<string, BodyRecord>();
  const featureErrors: Record<string, string> = {};

  const sketchesById = new Map<string, Sketch2DDocument>();
  for (const sk of doc.sketches) sketchesById.set(sk.id, sk);

  const limit = doc.directMode
    ? doc.features.length
    : Math.min(doc.rollbackIndex, doc.features.length);

  const findTarget = (targetId?: string): BodyRecord | undefined => {
    if (targetId) return bodies.get(targetId);
    const all = Array.from(bodies.values());
    return all[all.length - 1];
  };

  const applyNewOrBoolean = (
    feat: CadFeature & {
      id: string;
      bodyName: string;
      color: string;
      booleanMode?: 'new' | 'union' | 'cut' | 'intersect';
      targetBodyId?: string;
      keepTools?: boolean;
    },
    shape: replicad.Shape3D
  ) => {
    const mode = feat.booleanMode ?? 'new';
    const target = mode !== 'new' ? findTarget(feat.targetBodyId) : undefined;
    if (mode === 'new') {
      bodies.set(feat.id, {
        id: feat.id,
        name: feat.bodyName,
        color: feat.color,
        shape,
      });
      return;
    }
    if (!target) throw new Error(`Boolean ${mode} needs an existing target solid`);

    let nextShape: replicad.Shape3D;
    if (mode === 'union') {
      nextShape = target.shape.fuse(shape);
    } else if (mode === 'cut') {
      nextShape = target.shape.cut(shape);
    } else {
      nextShape = target.shape.intersect(shape);
    }
    bodies.set(target.id, { ...target, shape: nextShape });
    if (feat.keepTools) {
      bodies.set(feat.id, {
        id: feat.id,
        name: `${feat.bodyName} (Tool)`,
        color: feat.color,
        shape,
      });
    }
  };

  for (let i = 0; i < limit; i++) {
    const feat = doc.features[i];
    if (!feat || feat.suppressed) continue;

    try {
      switch (feat.kind) {
        case 'box': {
          const w = Math.max(0.2, evaluateExpression(feat.widthExpr, vars));
          const d = Math.max(0.2, evaluateExpression(feat.depthExpr, vars));
          const h = evaluateExpression(feat.heightExpr, vars);
          const absH = Math.max(0.2, Math.abs(h));
          const px = evaluateExpression(feat.posXExpr, vars);
          const py = evaluateExpression(feat.posYExpr, vars);
          const pz = evaluateExpression(feat.posZExpr, vars) + (h < 0 ? h : 0);
          const s = replicad.makeBaseBox(w, d, absH).translate(px, py, pz);
          applyNewOrBoolean(feat, s);
          break;
        }
        case 'cylinder': {
          const rad = Math.max(0.2, evaluateExpression(feat.diameterExpr, vars) * 0.5);
          const rawH = evaluateExpression(feat.heightExpr, vars);
          const absH = Math.max(0.2, Math.abs(rawH));
          const px = evaluateExpression(feat.posXExpr, vars);
          const py = evaluateExpression(feat.posYExpr, vars);
          const pz = evaluateExpression(feat.posZExpr, vars) + (rawH < 0 ? rawH : 0);
          const dir: [number, number, number] =
            feat.axis === 'X' ? [1, 0, 0] : feat.axis === 'Y' ? [0, 1, 0] : [0, 0, 1];
          const s = replicad.makeCylinder(rad, absH, [px, py, pz], dir);
          applyNewOrBoolean(feat, s);
          break;
        }
        case 'sphere': {
          const rad = Math.max(0.4, evaluateExpression(feat.diameterExpr, vars) * 0.5);
          const px = evaluateExpression(feat.posXExpr, vars);
          const py = evaluateExpression(feat.posYExpr, vars);
          const pz = evaluateExpression(feat.posZExpr, vars);
          const s = replicad.makeSphere(rad).translate(px, py, pz);
          applyNewOrBoolean(feat, s);
          break;
        }
        case 'torus': {
          const md = evaluateExpression(feat.majorDiameterExpr, vars);
          const td = evaluateExpression(feat.tubeDiameterExpr, vars);
          const px = evaluateExpression(feat.posXExpr, vars);
          const py = evaluateExpression(feat.posYExpr, vars);
          const pz = evaluateExpression(feat.posZExpr, vars);
          const s = buildTorusSolid(md, td, [px, py, pz]);
          applyNewOrBoolean(feat, s);
          break;
        }
        case 'cone': {
          const bd = evaluateExpression(feat.bottomDiameterExpr, vars);
          const td = evaluateExpression(feat.topDiameterExpr, vars);
          const h = evaluateExpression(feat.heightExpr, vars);
          const px = evaluateExpression(feat.posXExpr, vars);
          const py = evaluateExpression(feat.posYExpr, vars);
          const pz = evaluateExpression(feat.posZExpr, vars);
          const s = buildConeSolid(bd, td, h, [px, py, pz]);
          applyNewOrBoolean(feat, s);
          break;
        }
        case 'extrude_sketch': {
          const sk = sketchesById.get(feat.sketchId);
          if (!sk) throw new Error(`Sketch '${feat.sketchId}' not found`);
          const drawing = buildSketchDrawing(sk, vars);
          if (!drawing) throw new Error('Sketch contains no closed contours');
          const offset = evaluateExpression(sk.offsetExpr, vars);
          const dist = evaluateExpression(feat.distanceExpr, vars);
          const startOffset = feat.symmetric ? offset - dist * 0.5 : offset;
          const sketched = drawing.sketchOnPlane(sk.plane, startOffset) as replicad.Sketch;
          let s = sketched.extrude(Math.abs(dist) < 0.05 ? 1 : dist);
          if (sk.origin[0] !== 0 || sk.origin[1] !== 0 || sk.origin[2] !== 0) {
            s = s.translate(sk.origin[0], sk.origin[1], sk.origin[2]);
          }
          applyNewOrBoolean(feat, s);
          break;
        }
        case 'revolve_sketch': {
          const sk = sketchesById.get(feat.sketchId);
          if (!sk) throw new Error(`Sketch '${feat.sketchId}' not found`);
          const drawing = buildSketchDrawing(sk, vars);
          if (!drawing) throw new Error('Sketch is empty');
          const offset = evaluateExpression(sk.offsetExpr, vars);
          const sketched = drawing.sketchOnPlane(sk.plane, offset) as replicad.Sketch;
          const axisVec: [number, number, number] = feat.axis === 'X' ? [1, 0, 0] : [0, 0, 1];
          const angle = Math.max(1, Math.min(360, Math.abs(evaluateExpression(feat.angleDegExpr, vars))));
          const s = sketched.revolve(axisVec, { origin: [0, 0, 0], angle });
          bodies.set(feat.id, { id: feat.id, name: feat.bodyName, color: feat.color, shape: s });
          break;
        }
        case 'loft_sketches': {
          const skA = sketchesById.get(feat.sketchIdA);
          const skB = sketchesById.get(feat.sketchIdB);
          if (!skA || !skB) throw new Error('Select two sketches to loft between');
          const dA = buildSketchDrawing(skA, vars);
          const dB = buildSketchDrawing(skB, vars);
          if (!dA || !dB) throw new Error('Sketches must contain closed profiles');
          const offA = evaluateExpression(skA.offsetExpr, vars);
          const offB = evaluateExpression(skB.offsetExpr, vars);
          const wA = (dA.sketchOnPlane(skA.plane, offA) as replicad.Sketch).wires();
          const wB = (dB.sketchOnPlane(skB.plane, offB) as replicad.Sketch).wires();
          const lofted = replicad.loft([wA, wB], { ruled: feat.ruled });
          applyNewOrBoolean(feat, lofted);
          break;
        }
        case 'pipe_sweep': {
          const sk = sketchesById.get(feat.sketchId);
          if (!sk) throw new Error('Sketch spine not found');
          const outerR = Math.max(0.5, evaluateExpression(feat.outerDiameterExpr, vars) * 0.5);
          const wall = Math.max(0, evaluateExpression(feat.wallThicknessExpr, vars));
          const d = buildSketchDrawing(sk, vars);
          if (!d) throw new Error('Empty sketch');
          const offset = evaluateExpression(sk.offsetExpr, vars);
          const spineWire = (d.sketchOnPlane(sk.plane, offset) as replicad.Sketch).wires();
          const startPt = spineWire.startPoint;
          const startTan = spineWire.tangentAt(0);
          const profPlane = new replicad.Plane(
            [startPt.x, startPt.y, startPt.z],
            [1, 0, 0],
            [startTan.x, startTan.y, startTan.z]
          );
          let prof2d = replicad.drawCircle(outerR);
          if (wall > 0.1 && wall < outerR - 0.1) {
            prof2d = prof2d.cut(replicad.drawCircle(outerR - wall));
          }
          const profWire = (prof2d.sketchOnPlane(profPlane) as replicad.Sketch).wires();
          const swept = replicad.genericSweep(profWire, spineWire, {});
          bodies.set(feat.id, { id: feat.id, name: feat.bodyName, color: feat.color, shape: swept });
          break;
        }
        case 'transform_body': {
          const target = findTarget(feat.targetBodyId);
          if (!target) break;
          const mx = evaluateExpression(feat.moveXExpr, vars);
          const my = evaluateExpression(feat.moveYExpr, vars);
          const mz = evaluateExpression(feat.moveZExpr, vars);
          const rx = evaluateExpression(feat.rotXDegExpr, vars);
          const ry = evaluateExpression(feat.rotYDegExpr, vars);
          const rz = evaluateExpression(feat.rotZDegExpr, vars);
          const sc = Math.max(0.05, evaluateExpression(feat.scaleFactorExpr, vars));
          const bb = target.shape.boundingBox;
          const center: [number, number, number] = [
            (bb.bounds[0][0] + bb.bounds[1][0]) * 0.5,
            (bb.bounds[0][1] + bb.bounds[1][1]) * 0.5,
            (bb.bounds[0][2] + bb.bounds[1][2]) * 0.5,
          ];

          let next = target.shape.clone();
          if (Math.abs(sc - 1) > 1e-4) next = next.scale(sc, center);
          if (Math.abs(rx) > 1e-4) next = next.rotate(rx, center, [1, 0, 0]);
          if (Math.abs(ry) > 1e-4) next = next.rotate(ry, center, [0, 1, 0]);
          if (Math.abs(rz) > 1e-4) next = next.rotate(rz, center, [0, 0, 1]);
          if (Math.abs(mx) > 1e-4 || Math.abs(my) > 1e-4 || Math.abs(mz) > 1e-4) {
            next = next.translate(mx, my, mz);
          }

          if (feat.copyBody) {
            bodies.set(feat.id, {
              id: feat.id,
              name: `${target.name} Copy`,
              color: target.color,
              shape: next,
            });
          } else {
            bodies.set(target.id, { ...target, shape: next });
          }
          break;
        }
        case 'fillet': {
          const target = findTarget(feat.targetBodyId);
          if (!target) break;
          const r = Math.max(0.1, evaluateExpression(feat.radiusExpr, vars));
          let next: replicad.Shape3D;
          if (feat.edgeIndices.length > 0) {
            const allEdges = target.shape.edges;
            const picked = feat.edgeIndices
              .map((idx) => allEdges[idx])
              .filter((e): e is replicad.Edge => Boolean(e));
            next =
              picked.length > 0
                ? target.shape.fillet(r, (f) => f.inList(picked))
                : target.shape.fillet(r);
          } else {
            next = target.shape.fillet(r);
          }
          bodies.set(target.id, { ...target, shape: next });
          break;
        }
        case 'chamfer': {
          const target = findTarget(feat.targetBodyId);
          if (!target) break;
          const dist = Math.max(0.1, evaluateExpression(feat.distanceExpr, vars));
          let next: replicad.Shape3D;
          if (feat.edgeIndices.length > 0) {
            const allEdges = target.shape.edges;
            const picked = feat.edgeIndices
              .map((idx) => allEdges[idx])
              .filter((e): e is replicad.Edge => Boolean(e));
            next =
              picked.length > 0
                ? target.shape.chamfer(dist, (f) => f.inList(picked))
                : target.shape.chamfer(dist);
          } else {
            next = target.shape.chamfer(dist);
          }
          bodies.set(target.id, { ...target, shape: next });
          break;
        }
        case 'shell': {
          const target = findTarget(feat.targetBodyId);
          if (!target) break;
          const t = Math.max(0.3, evaluateExpression(feat.thicknessExpr, vars));
          let next: replicad.Shape3D;
          if (feat.faceIndices.length > 0) {
            const allFaces = target.shape.faces;
            const picked = feat.faceIndices
              .map((idx) => allFaces[idx])
              .filter((f): f is replicad.Face => Boolean(f));
            next =
              picked.length > 0
                ? target.shape.shell(t, (f) => f.inList(picked))
                : target.shape.shell(t, (f) => f.inPlane('XY', target.shape.boundingBox.bounds[1][2]));
          } else {
            const topZ = target.shape.boundingBox.bounds[1][2];
            next = target.shape.shell(t, (f) => f.inPlane('XY', topZ));
          }
          bodies.set(target.id, { ...target, shape: next });
          break;
        }
        case 'offset_face': {
          const target = findTarget(feat.targetBodyId);
          if (!target) break;
          const dist = evaluateExpression(feat.distanceExpr, vars);
          const allFaces = target.shape.faces;
          const face = allFaces[feat.faceIndex] ?? allFaces[0];
          if (face && Math.abs(dist) > 0.05) {
            const n = face.normalAt().normalized().multiply(Math.abs(dist));
            const extruded = replicad.basicFaceExtrusion(face, n);
            const next = dist > 0 ? target.shape.fuse(extruded) : target.shape.cut(extruded);
            bodies.set(target.id, { ...target, shape: next });
          }
          break;
        }
        case 'draft_faces': {
          const target = findTarget(feat.targetBodyId);
          if (!target) break;
          const ang = evaluateExpression(feat.angleDegExpr, vars);
          const next = target.shape.draft(
            ang,
            (f) => f.parallelTo(feat.neutralPlane),
            feat.neutralPlane
          );
          bodies.set(target.id, { ...target, shape: next });
          break;
        }
        case 'boolean': {
          const target = bodies.get(feat.targetBodyId);
          const tool = bodies.get(feat.toolBodyId);
          if (!target || !tool || target.id === tool.id) break;
          let next: replicad.Shape3D;
          if (feat.mode === 'union') next = target.shape.fuse(tool.shape);
          else if (feat.mode === 'cut') next = target.shape.cut(tool.shape);
          else next = target.shape.intersect(tool.shape);
          bodies.set(target.id, { ...target, shape: next });
          if (!feat.keepTools) {
            bodies.delete(tool.id);
          }
          break;
        }
        case 'split_body': {
          const target = findTarget(feat.targetBodyId);
          if (!target) break;
          const off = evaluateExpression(feat.offsetExpr, vars);
          const posHalf = target.shape.clone().cutPlane(feat.plane, off, 'positive');
          const negHalf = feat.keepBoth
            ? target.shape.clone().cutPlane(feat.plane, off, 'negative')
            : null;
          if (posHalf) {
            bodies.set(target.id, { ...target, shape: posHalf });
          }
          if (negHalf) {
            bodies.set(`${feat.id}-half`, {
              id: `${feat.id}-half`,
              name: `${target.name} (Half B)`,
              color: target.color,
              shape: negHalf.translate(
                feat.plane === 'YZ' ? -1.5 : 0,
                feat.plane === 'XZ' ? -1.5 : 0,
                feat.plane === 'XY' ? -1.5 : 0
              ),
            });
          }
          break;
        }
        case 'mirror': {
          const target = findTarget(feat.targetBodyId);
          if (!target) break;
          const mirrored = target.shape.clone().mirror(feat.plane);
          if (feat.mergeUnion) {
            bodies.set(target.id, { ...target, shape: target.shape.fuse(mirrored) });
          } else {
            bodies.set(feat.id, {
              id: feat.id,
              name: `${target.name} (Mirror)`,
              color: target.color,
              shape: mirrored,
            });
          }
          break;
        }
        case 'linear_pattern': {
          const target = findTarget(feat.targetBodyId);
          if (!target) break;
          const sx = evaluateExpression(feat.spacingXExpr, vars);
          const sy = evaluateExpression(feat.spacingYExpr, vars);
          let combined = target.shape.clone();
          const cx = Math.max(1, Math.min(16, feat.countX));
          const cy = Math.max(1, Math.min(16, feat.countY));
          for (let ix = 0; ix < cx; ix++) {
            for (let iy = 0; iy < cy; iy++) {
              if (ix === 0 && iy === 0) continue;
              const inst = target.shape.clone().translate(ix * sx, iy * sy, 0);
              if (feat.mergeUnion) {
                combined = combined.fuse(inst);
              } else {
                bodies.set(`${feat.id}-${ix}-${iy}`, {
                  id: `${feat.id}-${ix}-${iy}`,
                  name: `${target.name} [${ix + 1},${iy + 1}]`,
                  color: target.color,
                  shape: inst,
                });
              }
            }
          }
          if (feat.mergeUnion) {
            bodies.set(target.id, { ...target, shape: combined });
          }
          break;
        }
        case 'circular_pattern': {
          const target = findTarget(feat.targetBodyId);
          if (!target) break;
          const count = Math.max(2, Math.min(32, feat.count));
          const totalDeg = evaluateExpression(feat.totalAngleDegExpr, vars);
          const rOff = evaluateExpression(feat.radiusOffsetExpr, vars);
          const base = rOff !== 0 ? target.shape.clone().translate(rOff, 0, 0) : target.shape.clone();
          let combined = base.clone();
          for (let k = 1; k < count; k++) {
            const ang = (totalDeg * k) / count;
            const inst = base.clone().rotate(ang, [0, 0, 0], [0, 0, 1]);
            if (feat.mergeUnion) {
              combined = combined.fuse(inst);
            } else {
              bodies.set(`${feat.id}-${k}`, {
                id: `${feat.id}-${k}`,
                name: `${target.name} #${k + 1}`,
                color: target.color,
                shape: inst,
              });
            }
          }
          if (feat.mergeUnion) {
            bodies.set(target.id, { ...target, shape: combined });
          }
          break;
        }
        case 'imported_brep': {
          const bin = Uint8Array.from(atob(feat.fileContentBase64), (c) => c.charCodeAt(0));
          const blob = new Blob([bin]);
          const imported =
            feat.format === 'step'
              ? await replicad.importSTEP(blob)
              : await replicad.importSTL(blob);
          bodies.set(feat.id, {
            id: feat.id,
            name: feat.bodyName,
            color: feat.color,
            shape: imported.asShape3D(),
          });
          break;
        }
      }
    } catch (err) {
      featureErrors[feat.id] = err instanceof Error ? err.message : String(err);
    }
  }

  return { bodies: Array.from(bodies.values()), featureErrors };
}

export type WorkerRequest =
  | { id: number; type: 'eval'; doc: CadDocumentTab }
  | { id: number; type: 'export'; format: 'step' | 'stl'; doc: CadDocumentTab };

export type WorkerResponse =
  | {
      id: number;
      type: 'eval_ok';
      meshes: EvaluatedBodyMesh[];
      featureErrors: Record<string, string>;
      evalMs: number;
    }
  | { id: number; type: 'export_ok'; bytes: ArrayBuffer; mime: string; ext: string }
  | { id: number; type: 'error'; error: string };

let requestQueue: Promise<void> = Promise.resolve();

async function handleWorkerRequest(req: WorkerRequest): Promise<void> {
  try {
    if (req.type === 'eval') {
      const t0 = performance.now();
      const { bodies, featureErrors } = await evaluateDocumentBodies(req.doc);
      const meshes = bodies.map(tessellateBody);
      const transferables: Transferable[] = [];
      for (const m of meshes) {
        transferables.push(
          m.vertices.buffer,
          m.normals.buffer,
          m.triangles.buffer,
          m.edgeLines.buffer
        );
      }
      const resp: WorkerResponse = {
        id: req.id,
        type: 'eval_ok',
        meshes,
        featureErrors,
        evalMs: Math.round(performance.now() - t0),
      };
      (self as unknown as DedicatedWorkerGlobalScope).postMessage(resp, transferables);
    } else if (req.type === 'export') {
      const { bodies } = await evaluateDocumentBodies(req.doc);
      if (bodies.length === 0) throw new Error('Scene contains no solid bodies to export');

      if (req.format === 'step') {
        const stepBlob = replicad.exportSTEP(
          bodies.map((b) => ({ shape: b.shape, name: b.name, color: b.color }))
        );
        const bytes = await stepBlob.arrayBuffer();
        const resp: WorkerResponse = {
          id: req.id,
          type: 'export_ok',
          bytes,
          mime: 'application/step',
          ext: 'step',
        };
        (self as unknown as DedicatedWorkerGlobalScope).postMessage(resp, [bytes]);
      } else {
        const compound =
          bodies.length === 1
            ? bodies[0].shape
            : (replicad.compoundShapes(bodies.map((b) => b.shape)) as replicad.Shape3D);
        const stlBlob = compound.blobSTL({ binary: true, tolerance: 0.04, angularTolerance: 0.1 });
        const bytes = await stlBlob.arrayBuffer();
        const resp: WorkerResponse = {
          id: req.id,
          type: 'export_ok',
          bytes,
          mime: 'model/stl',
          ext: 'stl',
        };
        (self as unknown as DedicatedWorkerGlobalScope).postMessage(resp, [bytes]);
      }
    }
  } catch (err) {
    const resp: WorkerResponse = {
      id: req.id,
      type: 'error',
      error: err instanceof Error ? err.message : String(err),
    };
    self.postMessage(resp);
  }
}

self.onmessage = (event: MessageEvent<WorkerRequest>) => {
  const req = event.data;
  requestQueue = requestQueue.then(() => handleWorkerRequest(req));
};
