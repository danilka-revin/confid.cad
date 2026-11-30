import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import initOpenCascade from 'replicad-opencascadejs';
import * as replicad from 'replicad';
import { assembleSketchProfileLoops } from '../lib/sketchProfileLoops';

describe('OpenCascade B-Rep Kernel End-to-End Verification', () => {
  it('initializes OpenCascade, builds boolean + chamfered solids, exports STEP/STL, and projects HLR 2D views', async () => {
    const wasmPath = path.resolve(
      process.cwd(),
      '../../node_modules/replicad-opencascadejs/dist/replicad_single.wasm'
    );
    const wasmBinary = fs.readFileSync(wasmPath);
    const oc = await initOpenCascade({ wasmBinary });
    replicad.setOC(oc);

    // 1. Constrained 2D flange profile -> Extrude -> Boss Fuse -> Bore Cut -> Chamfer
    const flange2d = replicad
      .drawRoundedRectangle(76, 76, 10)
      .cut(replicad.drawCircle(3.3).translate(-26, -26))
      .cut(replicad.drawCircle(3.3).translate(26, -26))
      .cut(replicad.drawCircle(3.3).translate(26, 26))
      .cut(replicad.drawCircle(3.3).translate(-26, 26));

    let solid: replicad.Shape3D = (flange2d.sketchOnPlane('XY', 0) as replicad.Sketch).extrude(14);
    const boss = replicad.makeCylinder(23, 32, [0, 0, 0], [0, 0, 1]);
    const bore = replicad.makeCylinder(13, 40, [0, 0, -2], [0, 0, 1]);
    solid = solid.fuse(boss).cut(bore).chamfer(1.0);

    const mesh = solid.mesh({ tolerance: 0.1, angularTolerance: 0.2 });
    const edges = solid.meshEdges({ tolerance: 0.1, angularTolerance: 0.2 });
    expect(mesh.vertices.length).toBeGreaterThan(300);
    expect(mesh.triangles.length).toBeGreaterThan(300);
    expect(mesh.faceGroups.length).toBeGreaterThan(8);
    expect(edges.edgeGroups.length).toBeGreaterThan(12);
    expect(replicad.measureVolume(solid)).toBeGreaterThan(0);

    // 1b. Primitive builders and additional B-Rep feature operations used by the editor.
    const box = replicad.makeBaseBox(24, 20, 16);
    const cylinder = replicad.makeCylinder(5, 20, [8, 8, 0], [0, 0, 1]);
    const sphere = replicad.makeSphere(6).translate(20, 0, 8);
    expect(replicad.measureVolume(box)).toBeGreaterThan(0);
    expect(replicad.measureVolume(cylinder)).toBeGreaterThan(0);
    expect(replicad.measureVolume(sphere)).toBeGreaterThan(0);

    const extruded = (replicad.drawRoundedRectangle(20, 14, 2).sketchOnPlane('XY', 0) as replicad.Sketch).extrude(12);
    expect(replicad.measureVolume(extruded)).toBeGreaterThan(0);
    const ellipseExtrusion = (replicad.drawEllipse(10, 5).rotate(30, [0, 0]).sketchOnPlane('XY', 0) as replicad.Sketch).extrude(8);
    expect(replicad.measureVolume(ellipseExtrusion)).toBeCloseTo(Math.PI * 10 * 5 * 8, 1);

    const quarterArcProfile = replicad.draw([10, 0])
      .threePointsArcTo([0, 10], [Math.SQRT1_2 * 10, Math.SQRT1_2 * 10])
      .lineTo([0, 0])
      .lineTo([10, 0])
      .done();
    const quarterArcSolid = (quarterArcProfile.sketchOnPlane('XY', 0) as replicad.Sketch).extrude(5);
    expect(replicad.measureVolume(quarterArcSolid)).toBeCloseTo(Math.PI * 100 / 4 * 5, 1);

    const sketchLoop = assembleSketchProfileLoops([
      { id: 'profile-arc', kind: 'arc', start: [10, 0], mid: [0, 10], end: [-10, 0], operation: 'add' },
      { id: 'profile-left', kind: 'line', start: [0, 0], end: [-10, 0], operation: 'add' },
      { id: 'profile-base', kind: 'line', start: [10, 0], end: [0, 0], operation: 'add' },
    ])[0];
    expect(sketchLoop).toBeDefined();
    const firstProfileSegment = sketchLoop.segments[0];
    const profileStart = firstProfileSegment.reversed ? firstProfileSegment.shape.end : firstProfileSegment.shape.start;
    const profilePen = replicad.draw(profileStart);
    for (const segment of sketchLoop.segments) {
      const end = segment.reversed ? segment.shape.start : segment.shape.end;
      if (segment.shape.kind === 'line') profilePen.lineTo(end);
      else profilePen.threePointsArcTo(end, segment.shape.mid);
    }
    const assembledArcSolid = (profilePen.close().sketchOnPlane('XY', 0) as replicad.Sketch).extrude(5);
    expect(replicad.measureVolume(assembledArcSolid)).toBeCloseTo(Math.PI * 100 / 2 * 5, 1);

    const revolvedProfile = replicad.drawCircle(2).translate(10, 0);
    const revolvedSketch = revolvedProfile.sketchOnPlane('XZ', 0) as replicad.Sketch;
    const revolved = revolvedSketch.revolve([0, 0, 1], { origin: [0, 0, 0], angle: 360 });
    const halfRevolved = (revolvedProfile.sketchOnPlane('XZ', 0) as replicad.Sketch).revolve([0, 0, 1], { origin: [0, 0, 0], angle: 180 });
    expect(replicad.measureVolume(revolved)).toBeGreaterThan(0);
    expect(replicad.measureVolume(halfRevolved)).toBeLessThan(replicad.measureVolume(revolved));

    const lowerWire = (replicad.drawCircle(6).sketchOnPlane('XY', 0) as replicad.Sketch).wires();
    const upperWire = (replicad.drawCircle(3).sketchOnPlane('XY', 18) as replicad.Sketch).wires();
    const lofted = replicad.loft([lowerWire, upperWire], { ruled: true });
    expect(replicad.measureVolume(lofted)).toBeGreaterThan(0);

    const roundBox = box.fillet(1.2);
    const bevelBox = box.chamfer(1.0);
    expect(replicad.measureVolume(roundBox)).toBeGreaterThan(0);
    expect(replicad.measureVolume(bevelBox)).toBeGreaterThan(0);

    const shelledBox = box.shell(1.5, (face) => face.inPlane('XY', 16));
    expect(replicad.measureVolume(shelledBox)).toBeGreaterThan(0);

    const cut = box.clone().cut(replicad.makeCylinder(3, 24, [12, 10, -2], [0, 0, 1]));
    const fused = box.clone().fuse(replicad.makeBaseBox(8, 8, 8).translate(20, 0, 0));
    const intersection = box.clone().intersect(replicad.makeBaseBox(12, 12, 12).translate(6, 4, 2));
    expect(replicad.measureVolume(cut)).toBeLessThan(replicad.measureVolume(box));
    expect(replicad.measureVolume(fused)).toBeGreaterThan(replicad.measureVolume(box));
    expect(replicad.measureVolume(intersection)).toBeGreaterThan(0);

    const patterned = box.clone().fuse(box.clone().translate(28, 0, 0)).fuse(box.clone().translate(56, 0, 0));
    expect(replicad.measureVolume(patterned)).toBeGreaterThan(replicad.measureVolume(box) * 2.9);

    // 2. HLR 2D orthographic projection
    const hlr = replicad.drawProjection(solid, 'XZ');
    const visPaths = hlr.visible.toSVGPaths();
    expect(visPaths.length).toBeGreaterThan(0);

    // 3. STEP AP214 & Binary STL export
    const stepBlob = replicad.exportSTEP([{ shape: solid, name: 'ActuatorHousing' }]);
    const stepText = await stepBlob.text();
    expect(stepText).toContain('ISO-10303-21');

    const stlBlob = solid.blobSTL({ binary: true });
    expect(stlBlob.size).toBeGreaterThan(500);
  }, 60000);
});
