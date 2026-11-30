import React, { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { TransformControls } from 'three/examples/jsm/controls/TransformControls.js';
import { DICTIONARY } from '../i18n/strings';
import { useStudioStore } from '../store/useStudioStore';
import type { ConstructionPlane, SketchShape2D } from '../types/cad';
import { NavigationGizmo } from '../components/NavigationGizmo';
import { snapSketchPoint } from '../lib/sketchSnapping';
import { closestSketchShape } from '../lib/sketchConstraints';
import { evaluateExpression } from '../lib/expressions';
import { closestPointOnProjectedPolyline, edgeLineFloatRange, findFaceGroupForTriangle, isPointVisibleAtHit, triangleBoundaryEdges } from '../lib/selectionPicking';
import { ellipsePoints, threePointArcPoints } from '../lib/sketchGeometry';

function snapVal(v: number, snap: number): number {
  if (snap <= 0) return Math.round(v * 100) / 100;
  return Math.round(v / snap) * snap;
}

function clearAndDisposeGroup(group: THREE.Group): void {
  group.traverse((object) => {
    const drawable = object as THREE.Mesh | THREE.Line;
    drawable.geometry?.dispose();
    const material = drawable.material;
    if (Array.isArray(material)) material.forEach((item) => item.dispose());
    else material?.dispose();
  });
  group.clear();
}

function getPlaneBasis(plane: ConstructionPlane, offset = 0, customNormal?: [number, number, number], customOrigin?: [number, number, number]) {
  if (customNormal && customOrigin) {
    const n = new THREE.Vector3(customNormal[0], customNormal[1], customNormal[2]).normalize();
    const o = new THREE.Vector3(customOrigin[0], customOrigin[1], customOrigin[2]);
    const ref = Math.abs(n.z) < 0.9 ? new THREE.Vector3(0, 0, 1) : new THREE.Vector3(1, 0, 0);
    const u = new THREE.Vector3().crossVectors(ref, n).normalize();
    const v = new THREE.Vector3().crossVectors(n, u).normalize();
    return { origin: o, normal: n, u, v, threePlane: new THREE.Plane().setFromNormalAndCoplanarPoint(n, o) };
  }

  if (plane === 'XZ') {
    const origin = new THREE.Vector3(0, offset, 0);
    const normal = new THREE.Vector3(0, 1, 0);
    return {
      origin,
      normal,
      u: new THREE.Vector3(1, 0, 0),
      v: new THREE.Vector3(0, 0, 1),
      threePlane: new THREE.Plane(normal, -offset),
    };
  }
  if (plane === 'YZ') {
    const origin = new THREE.Vector3(offset, 0, 0);
    const normal = new THREE.Vector3(1, 0, 0);
    return {
      origin,
      normal,
      u: new THREE.Vector3(0, 1, 0),
      v: new THREE.Vector3(0, 0, 1),
      threePlane: new THREE.Plane(normal, -offset),
    };
  }
  const origin = new THREE.Vector3(0, 0, offset);
  const normal = new THREE.Vector3(0, 0, 1);
  return {
    origin,
    normal,
    u: new THREE.Vector3(1, 0, 0),
    v: new THREE.Vector3(0, 1, 0),
    threePlane: new THREE.Plane(normal, -offset),
  };
}

export const BRepViewport3D: React.FC = () => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const rendererRef = useRef<THREE.WebGLRenderer | null>(null);
  const sceneRef = useRef<THREE.Scene | null>(null);
  const cameraRef = useRef<THREE.OrthographicCamera | null>(null);
  const controlsRef = useRef<OrbitControls | null>(null);
  const transformRef = useRef<TransformControls | null>(null);
  const gizmoDummyRef = useRef<THREE.Object3D | null>(null);

  const solidGroupRef = useRef<THREE.Group | null>(null);
  const edgeGroupRef = useRef<THREE.Group | null>(null);
  const selectionHighlightGroupRef = useRef<THREE.Group | null>(null);
  const previewGroupRef = useRef<THREE.Group | null>(null);
  const sketchGroupRef = useRef<THREE.Group | null>(null);
  const gridGroupRef = useRef<THREE.Group | null>(null);

  const locale = useStudioStore((s) => s.locale);
  const t = DICTIONARY[locale];
  const theme = useStudioStore((s) => s.theme);
  const meshData = useStudioStore((s) => s.meshData);
  const kernelMeshes = useStudioStore((s) => s.meshes);
  const doc = useStudioStore((s) => s.document);
  const hiddenIds = useStudioStore((s) => s.hiddenFeatureIds);
  const shadingMode = useStudioStore((s) => s.shadingMode);
  const showGrid = useStudioStore((s) => s.showGrid);
  const gridSnapMm = useStudioStore((s) => s.gridSnapMm);
  const sectionCutEnabled = useStudioStore((s) => s.sectionCutEnabled);
  const sectionCutZ = useStudioStore((s) => s.sectionCutZ);
  const cameraPresetRequest = useStudioStore((s) => s.cameraPresetRequest);

  const activeTool = useStudioStore((s) => s.activeTool);
  const selectionFilter = useStudioStore((s) => s.selectionFilter);
  const selectedEntity = useStudioStore((s) => s.selectedEntity);
  const selectEntity = useStudioStore((s) => s.selectEntity);
  const secondaryBodyId = useStudioStore((s) => s.secondaryBodyId);
  const setSecondaryBodyId = useStudioStore((s) => s.setSecondaryBodyId);
  const activeOp = useStudioStore((s) => s.activeOperation);

  const creationSession = useStudioStore((s) => s.creationSession);
  const setCreationSession = useStudioStore((s) => s.setCreationSession);
  const commitCreationSession = useStudioStore((s) => s.commitCreationSession);

  const activeSketchId = useStudioStore((s) => s.activeSketchId);
  const selectedSketchShapeId = useStudioStore((s) => s.selectedSketchShapeId);
  const selectedSketchShapeIds = useStudioStore((s) => s.selectedSketchShapeIds);
  const setSelectedSketchShape = useStudioStore((s) => s.setSelectedSketchShape);
  const sketchDrawMode = useStudioStore((s) => s.sketchDrawMode);
  const addSketchShape = useStudioStore((s) => s.addSketchShape);
  const startSketch = useStudioStore((s) => s.startSketchOnPlaneOrSelection);
  const openOperationDialog = useStudioStore((s) => s.openOperationDialog);
  const commitGizmoTransform = useStudioStore((s) => s.commitGizmoTransform);

  const [cursorCoords, setCursorCoords] = useState<[number, number, number]>([0, 0, 0]);
  const [sketchDraftStart, setSketchDraftStart] = useState<[number, number] | null>(null);
  const [sketchDraftCurr, setSketchDraftCurr] = useState<[number, number] | null>(null);
  const [sketchArcMid, setSketchArcMid] = useState<[number, number] | null>(null);
  const [sketchEllipseMajor, setSketchEllipseMajor] = useState<[number, number] | null>(null);
  const [polyPoints, setPolyPoints] = useState<[number, number][]>([]);

  useEffect(() => {
    setSketchDraftStart(null);
    setSketchDraftCurr(null);
    setSketchArcMid(null);
    setSketchEllipseMajor(null);
    setPolyPoints([]);
  }, [activeSketchId, activeTool]);

  // Initialize Three.js WebGL Viewport (Z-up engineering convention)
  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;

    THREE.Object3D.DEFAULT_UP.set(0, 0, 1);

    const scene = new THREE.Scene();
    sceneRef.current = scene;

    const aspect = el.clientWidth / Math.max(1, el.clientHeight);
    const camera = new THREE.OrthographicCamera(-100 * aspect, 100 * aspect, 100, -100, 0.1, 15000);
    camera.position.set(175, -195, 145);
    camera.up.set(0, 0, 1);
    cameraRef.current = camera;

    const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    renderer.setSize(el.clientWidth, el.clientHeight);
    renderer.localClippingEnabled = true;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.08;
    el.appendChild(renderer.domElement);
    rendererRef.current = renderer;

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = true;
    controls.dampingFactor = 0.09;
    controls.target.set(0, 0, 12);
    controlsRef.current = controls;

    // 3-Point Engineering Studio Rig
    const hemi = new THREE.HemisphereLight(0xffffff, 0x3b4252, 0.95);
    hemi.position.set(0, 0, 300);
    scene.add(hemi);

    const keyLight = new THREE.DirectionalLight(0xfffcf5, 1.35);
    keyLight.position.set(220, -180, 290);
    scene.add(keyLight);

    const fillLight = new THREE.DirectionalLight(0xdbeafe, 0.55);
    fillLight.position.set(-240, 200, 120);
    scene.add(fillLight);

    const rimLight = new THREE.DirectionalLight(0x93c5fd, 0.38);
    rimLight.position.set(0, 260, -140);
    scene.add(rimLight);

    const gridGroup = new THREE.Group();
    const sketchGroup = new THREE.Group();
    const solidGroup = new THREE.Group();
    const edgeGroup = new THREE.Group();
    const selectionHighlightGroup = new THREE.Group();
    const previewGroup = new THREE.Group();

    scene.add(gridGroup);
    scene.add(sketchGroup);
    scene.add(solidGroup);
    scene.add(edgeGroup);
    scene.add(selectionHighlightGroup);
    scene.add(previewGroup);

    gridGroupRef.current = gridGroup;
    sketchGroupRef.current = sketchGroup;
    solidGroupRef.current = solidGroup;
    edgeGroupRef.current = edgeGroup;
    selectionHighlightGroupRef.current = selectionHighlightGroup;
    previewGroupRef.current = previewGroup;

    // Real 3D TransformControls Gizmo for interactive Move / Rotate
    const dummy = new THREE.Object3D();
    scene.add(dummy);
    gizmoDummyRef.current = dummy;

    const tControls = new TransformControls(camera, renderer.domElement);
    tControls.setSize(0.85);
    tControls.getHelper().visible = false;
    tControls.enabled = false;
    tControls.attach(dummy);
    // TransformControls in modern Three.js uses getHelper() or inherits Object3D
    const helperObj = typeof (tControls as unknown as { getHelper?: () => THREE.Object3D }).getHelper === 'function'
      ? (tControls as unknown as { getHelper: () => THREE.Object3D }).getHelper()
      : (tControls as unknown as THREE.Object3D);
    scene.add(helperObj);
    transformRef.current = tControls;

    let startPos = new THREE.Vector3();
    let startEuler = new THREE.Euler();
    let altDuplicate = false;

    const onKeyDown = (ke: KeyboardEvent) => {
      if (ke.altKey) altDuplicate = true;
    };
    const onKeyUp = (ke: KeyboardEvent) => {
      if (!ke.altKey) altDuplicate = false;
    };
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);

    tControls.addEventListener('dragging-changed', (event) => {
      const isDragging = Boolean((event as unknown as { value: boolean }).value);
      controls.enabled = !isDragging;
      if (isDragging) {
        startPos = dummy.position.clone();
        startEuler = dummy.rotation.clone();
      } else {
        const state = useStudioStore.getState();
        const selId = state.selectedEntity?.solidId;
        if (!selId) return;
        const dx = Math.round((dummy.position.x - startPos.x) * 10) / 10;
        const dy = Math.round((dummy.position.y - startPos.y) * 10) / 10;
        const dz = Math.round((dummy.position.z - startPos.z) * 10) / 10;
        const rx = Math.round(THREE.MathUtils.radToDeg(dummy.rotation.x - startEuler.x) * 10) / 10;
        const ry = Math.round(THREE.MathUtils.radToDeg(dummy.rotation.y - startEuler.y) * 10) / 10;
        const rz = Math.round(THREE.MathUtils.radToDeg(dummy.rotation.z - startEuler.z) * 10) / 10;

        if (Math.abs(dx) > 0.05 || Math.abs(dy) > 0.05 || Math.abs(dz) > 0.05 || Math.abs(rx) > 0.1 || Math.abs(ry) > 0.1 || Math.abs(rz) > 0.1) {
          state.commitGizmoTransform(selId, [dx, dy, dz], [rx, ry, rz], altDuplicate);
        }
      }
    });

    let rafId = 0;
    const animate = () => {
      rafId = requestAnimationFrame(animate);
      controls.update();
      renderer.render(scene, camera);
    };
    animate();

    const ro = new ResizeObserver(() => {
      if (!el) return;
      const w = Math.max(1, el.clientWidth);
      const h = Math.max(1, el.clientHeight);
      camera.left = -100 * (w / h);
      camera.right = 100 * (w / h);
      camera.top = 100;
      camera.bottom = -100;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
    });
    ro.observe(el);

    return () => {
      cancelAnimationFrame(rafId);
      ro.disconnect();
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      tControls.dispose();
      controls.dispose();
      renderer.dispose();
      if (renderer.domElement.parentNode === el) {
        el.removeChild(renderer.domElement);
      }
    };
  }, [commitGizmoTransform]);

  // Snap camera squarely onto the requested construction plane, like a conventional CAD sketch workspace.
  useEffect(() => {
    const camera = cameraRef.current;
    const controls = controlsRef.current;
    if (!camera || !controls) return;

    const viewportState = useStudioStore.getState();
    const activeSketch = viewportState.document.sketches.find((sketch) => sketch.id === viewportState.activeSketchId);
    const meshes = viewportState.meshes;
    const sceneBounds = meshes.reduce(
      (bounds, mesh) => ({
        min: [Math.min(bounds.min[0], mesh.bbox.min[0]), Math.min(bounds.min[1], mesh.bbox.min[1]), Math.min(bounds.min[2], mesh.bbox.min[2])] as [number, number, number],
        max: [Math.max(bounds.max[0], mesh.bbox.max[0]), Math.max(bounds.max[1], mesh.bbox.max[1]), Math.max(bounds.max[2], mesh.bbox.max[2])] as [number, number, number],
      }),
      { min: [Infinity, Infinity, Infinity] as [number, number, number], max: [-Infinity, -Infinity, -Infinity] as [number, number, number] }
    );
    const hasBounds = meshes.length > 0;
    const target = activeSketch
      ? activeSketch.plane === 'XY'
        ? new THREE.Vector3(0, 0, Number.parseFloat(activeSketch.offsetExpr) || 0)
        : activeSketch.plane === 'XZ'
          ? new THREE.Vector3(0, Number.parseFloat(activeSketch.offsetExpr) || 0, 0)
          : new THREE.Vector3(Number.parseFloat(activeSketch.offsetExpr) || 0, 0, 0)
      : hasBounds
        ? new THREE.Vector3(
            (sceneBounds.min[0] + sceneBounds.max[0]) / 2,
            (sceneBounds.min[1] + sceneBounds.max[1]) / 2,
            (sceneBounds.min[2] + sceneBounds.max[2]) / 2
          )
        : new THREE.Vector3(0, 0, 0);
    const maxExtent = hasBounds
      ? Math.max(sceneBounds.max[0] - sceneBounds.min[0], sceneBounds.max[1] - sceneBounds.min[1], sceneBounds.max[2] - sceneBounds.min[2])
      : 100;
    const distance = Math.max(500, maxExtent * 3);
    camera.zoom = Math.min(3, Math.max(0.15, 180 / Math.max(100, maxExtent)));
    const directions: Record<typeof cameraPresetRequest.view, [number, number, number]> = {
      top: [0, 0, 1],
      front: [0, -1, 0],
      right: [1, 0, 0],
      iso: [1, -1, 0.72],
      fit: [1, -1, 0.72],
    };
    const direction = new THREE.Vector3(...directions[cameraPresetRequest.view]).normalize();
    const up = cameraPresetRequest.view === 'top'
      ? new THREE.Vector3(0, 1, 0)
      : new THREE.Vector3(0, 0, 1);
    camera.up.copy(up);
    camera.position.copy(target).addScaledVector(direction, distance);
    camera.lookAt(target);
    camera.updateProjectionMatrix();
    controls.target.copy(target);
    controls.update();
  }, [cameraPresetRequest]);

  // Theme & Engineering Grid Update
  useEffect(() => {
    const scene = sceneRef.current;
    const gridGroup = gridGroupRef.current;
    if (!scene || !gridGroup) return;

    scene.background = new THREE.Color(theme === 'dark' ? '#0f0f10' : '#f7f4ee');
    gridGroup.clear();

    if (showGrid) {
      const majorColor = theme === 'dark' ? 0x2b2d31 : 0xd6d0c4;
      const minorColor = theme === 'dark' ? 0x18191b : 0xe9e4da;
      const activeSketch = doc.sketches.find((sketch) => sketch.id === activeSketchId);
      const offset = activeSketch ? Number.parseFloat(activeSketch.offsetExpr) || 0 : 0;
      const grid = new THREE.GridHelper(400, 40, majorColor, minorColor);
      if (!activeSketch || activeSketch.plane === 'XY') {
        grid.rotation.x = Math.PI / 2;
        grid.position.z = activeSketch ? offset : 0;
      } else if (activeSketch.plane === 'XZ') {
        grid.position.y = offset;
      } else {
        grid.rotation.z = Math.PI / 2;
        grid.position.x = offset;
      }
      gridGroup.add(grid);

      // Crisp X (red), Y (green), Z (blue) origin axes
      const axisLen = 70;
      const makeAxis = (to: [number, number, number], hex: number) => {
        const g = new THREE.BufferGeometry().setFromPoints([
          new THREE.Vector3(0, 0, 0.08),
          new THREE.Vector3(to[0], to[1], to[2]),
        ]);
        return new THREE.Line(g, new THREE.LineBasicMaterial({ color: hex, transparent: true, opacity: 0.7 }));
      };
      gridGroup.add(makeAxis([axisLen, 0, 0.08], 0xef4444));
      gridGroup.add(makeAxis([0, axisLen, 0.08], 0x22c55e));
      gridGroup.add(makeAxis([0, 0, axisLen * 0.7], 0x3b82f6));
    }
  }, [theme, showGrid, activeSketchId, doc.sketches]);

  // Sync Gizmo Mode & Position with Selected Solid
  useEffect(() => {
    const tControls = transformRef.current;
    const dummy = gizmoDummyRef.current;
    if (!tControls || !dummy) return;

    const targetSolid = meshData?.solids.find((s) => s.featureId === selectedEntity?.solidId);
    if ((activeTool === 'move' || activeTool === 'rotate') && targetSolid) {
      dummy.position.set(
        targetSolid.centerOfGravity[0],
        targetSolid.centerOfGravity[1],
        targetSolid.centerOfGravity[2]
      );
      dummy.rotation.set(0, 0, 0);
      tControls.setMode(activeTool === 'move' ? 'translate' : 'rotate');
      tControls.setTranslationSnap(gridSnapMm > 0 ? gridSnapMm : null);
      tControls.setRotationSnap(THREE.MathUtils.degToRad(5));
      tControls.getHelper().visible = true;
      tControls.enabled = true;
    } else {
      tControls.getHelper().visible = false;
      tControls.enabled = false;
    }
  }, [activeTool, selectedEntity, meshData, gridSnapMm]);

  // Rebuild Exact OpenCascade B-Rep Solids, Faces, Edges & Multi-Selection Highlights
  useEffect(() => {
    const solidGroup = solidGroupRef.current;
    const edgeGroup = edgeGroupRef.current;
    if (!solidGroup || !edgeGroup) return;

    solidGroup.clear();
    edgeGroup.clear();
    if (!meshData) return;

    const clipPlanes = sectionCutEnabled
      ? [new THREE.Plane(new THREE.Vector3(0, 0, -1), sectionCutZ)]
      : [];

    for (const solid of meshData.solids) {
      if (hiddenIds.includes(solid.featureId)) continue;

      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.BufferAttribute(solid.vertices, 3));
      geo.setAttribute('normal', new THREE.BufferAttribute(solid.normals, 3));
      geo.setIndex(new THREE.BufferAttribute(solid.triangles, 1));

      const isBodySelected = selectedEntity?.solidId === solid.featureId && selectedEntity.kind === 'body';
      const isSecondaryTool = secondaryBodyId === solid.featureId;

      const baseColor = new THREE.Color(solid.color || '#8c96a6');
      if (isBodySelected) baseColor.lerp(new THREE.Color('#3b82f6'), 0.3);
      if (isSecondaryTool) baseColor.lerp(new THREE.Color('#f59e0b'), 0.4);

      const materialFinish = {
        studio: { roughness: 0.34, metalness: 0.45 },
        anodized: { roughness: 0.24, metalness: 0.82 },
        ceramic: { roughness: 0.72, metalness: 0.04 },
        zebra: { roughness: 0.16, metalness: 0.58 },
        wireframe: { roughness: 0.34, metalness: 0.45 },
      }[shadingMode];
      const mat = shadingMode === 'wireframe'
        ? new THREE.MeshBasicMaterial({ color: baseColor, wireframe: true, clippingPlanes: clipPlanes })
        : new THREE.MeshStandardMaterial({
            color: baseColor,
            roughness: materialFinish.roughness,
            metalness: materialFinish.metalness,
            polygonOffset: true,
            polygonOffsetFactor: 1,
            polygonOffsetUnits: 1,
            clippingPlanes: clipPlanes,
          });

      const mesh = new THREE.Mesh(geo, mat);
      mesh.userData = { solidId: solid.featureId, faceGroups: solid.faceGroups };
      solidGroup.add(mesh);

      // B-Rep Topological Edges
      if (shadingMode !== 'ceramic' && shadingMode !== 'wireframe' && solid.edgeLines.length > 0) {
        for (const eg of solid.edgeGroups) {
          const isEdgeSelected =
            selectedEntity?.solidId === solid.featureId && selectedEntity.edgeIndices.includes(eg.edgeIndex);
          const [lineStart, lineEnd] = edgeLineFloatRange(eg.start, eg.count);
          const slice = solid.edgeLines.slice(lineStart, lineEnd);
          if (slice.length < 6) continue;
          const pts: THREE.Vector3[] = [];
          for (let k = 0; k + 2 < slice.length; k += 3) {
            pts.push(new THREE.Vector3(slice[k], slice[k + 1], slice[k + 2]));
          }
          const lineGeo = new THREE.BufferGeometry().setFromPoints(pts);
          const lineMat = new THREE.LineBasicMaterial({
            color: isEdgeSelected ? 0x38bdf8 : theme === 'dark' ? 0x090a0b : 0x262626,
            linewidth: isEdgeSelected ? 2 : 1,
          });
          const line = new THREE.Line(lineGeo, lineMat);
          line.userData = { solidId: solid.featureId, edgeId: eg.edgeIndex };
          edgeGroup.add(line);
        }
      }
    }
  }, [meshData, hiddenIds, shadingMode, selectedEntity, secondaryBodyId, sectionCutEnabled, sectionCutZ, theme]);

  // Dedicated high-contrast overlays for selected B-Rep topology.
  useEffect(() => {
    const group = selectionHighlightGroupRef.current;
    if (!group) return;
    clearAndDisposeGroup(group);
    if (!selectedEntity) return;
    const solid = kernelMeshes.find((item) => item.bodyId === selectedEntity.solidId);
    if (!solid) return;

    for (const faceId of selectedEntity.faceIndices) {
      const face = solid.faceGroups.find((item) => item.faceId === faceId);
      if (!face) continue;
      const indices = solid.triangles.slice(face.start, face.start + face.count);
      const geometry = new THREE.BufferGeometry();
      geometry.setAttribute('position', new THREE.BufferAttribute(solid.vertices, 3));
      geometry.setAttribute('normal', new THREE.BufferAttribute(solid.normals, 3));
      geometry.setIndex(new THREE.BufferAttribute(indices, 1));
      const fill = new THREE.Mesh(
        geometry,
        new THREE.MeshBasicMaterial({
          color: 0xf5a623,
          transparent: true,
          opacity: 0.43,
          side: THREE.DoubleSide,
          depthTest: true,
          depthWrite: false,
          polygonOffset: true,
          polygonOffsetFactor: -2,
          polygonOffsetUnits: -2,
          toneMapped: false,
        })
      );
      fill.renderOrder = 8;
      group.add(fill);

      const boundary = triangleBoundaryEdges(indices);
      const boundaryPositions = new Float32Array(boundary.length * 6);
      boundary.forEach(([a, b], edgeIndex) => {
        for (let axis = 0; axis < 3; axis++) {
          boundaryPositions[edgeIndex * 6 + axis] = solid.vertices[a * 3 + axis];
          boundaryPositions[edgeIndex * 6 + 3 + axis] = solid.vertices[b * 3 + axis];
        }
      });
      if (boundaryPositions.length) {
        const outlineGeometry = new THREE.BufferGeometry();
        outlineGeometry.setAttribute('position', new THREE.BufferAttribute(boundaryPositions, 3));
        const outline = new THREE.LineSegments(
          outlineGeometry,
          new THREE.LineBasicMaterial({ color: 0xffd166, depthTest: true, depthWrite: false, toneMapped: false })
        );
        outline.renderOrder = 9;
        group.add(outline);
      }
    }

    const viewportHeight = Math.max(1, containerRef.current?.clientHeight ?? 1);
    const worldPerPixel = 200 / (Math.max(0.1, cameraRef.current?.zoom ?? 1) * viewportHeight);
    const coreRadius = Math.max(0.16, worldPerPixel * 1.45);
    const worldUp = new THREE.Vector3(0, 1, 0);
    const addEdgeStroke = (a: THREE.Vector3, b: THREE.Vector3, radius: number, material: THREE.MeshBasicMaterial) => {
      const delta = b.clone().sub(a);
      const length = delta.length();
      if (length < 1e-5) return;
      const stroke = new THREE.Mesh(new THREE.CylinderGeometry(radius, radius, length, 8, 1, false), material);
      stroke.position.copy(a).add(b).multiplyScalar(0.5);
      stroke.quaternion.setFromUnitVectors(worldUp, delta.multiplyScalar(1 / length));
      stroke.renderOrder = 10;
      group.add(stroke);
    };

    for (const edgeId of selectedEntity.edgeIndices) {
      const edge = solid.edgeGroups.find((item) => item.edgeId === edgeId);
      if (!edge) continue;
      const [floatStart, floatEnd] = edgeLineFloatRange(edge.start, edge.count);
      const values = solid.edgeLines.subarray(floatStart, floatEnd);
      const points: THREE.Vector3[] = [];
      for (let index = 0; index + 2 < values.length; index += 3) {
        points.push(new THREE.Vector3(values[index], values[index + 1], values[index + 2]));
      }
      const haloMaterial = new THREE.MeshBasicMaterial({ color: 0x082f49, transparent: true, opacity: 0.75, depthTest: true, depthWrite: false, toneMapped: false });
      const coreMaterial = new THREE.MeshBasicMaterial({ color: 0x38d9ff, depthTest: true, depthWrite: false, toneMapped: false });
      for (let index = 1; index < points.length; index++) {
        addEdgeStroke(points[index - 1], points[index], coreRadius * 2.1, haloMaterial);
        addEdgeStroke(points[index - 1], points[index], coreRadius, coreMaterial);
      }
    }

    if (selectedEntity.kind === 'vertex' && selectedEntity.vertexIndex !== undefined) {
      const vertex = solid.vertexPoints.find((item) => item.vertexId === selectedEntity.vertexIndex);
      if (vertex) {
        const position = new THREE.Vector3(...vertex.position);
        const halo = new THREE.Mesh(
          new THREE.SphereGeometry(Math.max(1.25, worldPerPixel * 7), 20, 14),
          new THREE.MeshBasicMaterial({ color: 0x06131c, depthTest: true, depthWrite: false, toneMapped: false })
        );
        halo.position.copy(position);
        halo.renderOrder = 11;
        group.add(halo);
        const marker = new THREE.Mesh(
          new THREE.SphereGeometry(Math.max(0.72, worldPerPixel * 4), 20, 14),
          new THREE.MeshBasicMaterial({ color: 0x42e8ff, depthTest: true, depthWrite: false, toneMapped: false })
        );
        marker.position.copy(position);
        marker.renderOrder = 12;
        group.add(marker);
      }
    }
  }, [kernelMeshes, selectedEntity]);

  // Render 2D Sketches directly in 3D space (on XY/XZ/YZ or Planar Face!)
  useEffect(() => {
    const sketchGroup = sketchGroupRef.current;
    if (!sketchGroup) return;
    sketchGroup.clear();
    const renderVars = Object.fromEntries(doc.parameters.map((parameter) => [parameter.name, parameter.value]));
    const dimensionValue = (expression: string) => {
      try { return evaluateExpression(expression, renderVars); }
      catch { return Number.parseFloat(expression) || 0; }
    };

    for (const sk of doc.sketches) {
      const isAct = sk.id === activeSketchId;
      const basis = getPlaneBasis(sk.plane, Number.parseFloat(sk.offsetExpr) || 0);

      if (isAct) {
        // Translucent active sketch workplane indicator
        const planeGeo = new THREE.PlaneGeometry(180, 180);
        const planeMesh = new THREE.Mesh(
          planeGeo,
          new THREE.MeshBasicMaterial({
            color: 0x22c55e,
            transparent: true,
            opacity: 0.06,
            side: THREE.DoubleSide,
            depthWrite: false,
          })
        );
        const m4 = new THREE.Matrix4().makeBasis(basis.u, basis.v, basis.normal);
        planeMesh.setRotationFromMatrix(m4);
        planeMesh.position.copy(basis.origin);
        sketchGroup.add(planeMesh);
      }

      const to3D = (x2: number, y2: number) =>
        basis.origin.clone().addScaledVector(basis.u, x2).addScaledVector(basis.v, y2).addScaledVector(basis.normal, 0.12);

      const drawLoop = (pts2: [number, number][], colorHex: number, closed = true, dashed = false) => {
        if (pts2.length < 2) return;
        const pts3 = pts2.map(([px, py]) => to3D(px, py));
        if (closed) pts3.push(pts3[0].clone());
        const g = new THREE.BufferGeometry().setFromPoints(pts3);
        const material = dashed
          ? new THREE.LineDashedMaterial({ color: colorHex, dashSize: 2.4, gapSize: 1.4 })
          : new THREE.LineBasicMaterial({ color: colorHex });
        const line = new THREE.Line(g, material);
        if (dashed) line.computeLineDistances();
        sketchGroup.add(line);
      };

      const strokeCol = isAct ? 0x22c55e : 0x3b82f6;

      for (const sh of sk.shapes) {
        const isSketchSelected = selectedSketchShapeIds.includes(sh.id) || sh.id === selectedSketchShapeId;
        const shapeColor = isSketchSelected ? 0x38bdf8 : sh.construction ? 0x64748b : sh.operation === 'cut' ? 0xef4444 : strokeCol;
        if (sh.kind === 'line') {
          drawLoop([sh.start, sh.end], isSketchSelected ? shapeColor : sh.construction ? shapeColor : isAct ? 0xfbbf24 : shapeColor, false, Boolean(sh.construction));
        } else if (sh.kind === 'arc') {
          drawLoop(threePointArcPoints(sh.start, sh.mid, sh.end), shapeColor, false, Boolean(sh.construction));
        } else if (sh.kind === 'ellipse') {
          drawLoop(ellipsePoints(sh.cx, sh.cy, dimensionValue(sh.majorDiameterExpr) / 2, dimensionValue(sh.minorDiameterExpr) / 2, sh.angleDeg), shapeColor, true, Boolean(sh.construction));
        } else if (sh.kind === 'rect') {
          drawLoop([
            [sh.cx - dimensionValue(sh.widthExpr) / 2, sh.cy - dimensionValue(sh.heightExpr) / 2],
            [sh.cx + dimensionValue(sh.widthExpr) / 2, sh.cy - dimensionValue(sh.heightExpr) / 2],
            [sh.cx + dimensionValue(sh.widthExpr) / 2, sh.cy + dimensionValue(sh.heightExpr) / 2],
            [sh.cx - dimensionValue(sh.widthExpr) / 2, sh.cy + dimensionValue(sh.heightExpr) / 2],
          ], shapeColor, true, Boolean(sh.construction));
        } else if (sh.kind === 'circle') {
          const pts: [number, number][] = [];
          for (let i = 0; i < 48; i++) {
            const a = (i / 48) * Math.PI * 2;
            pts.push([sh.cx + Math.cos(a) * dimensionValue(sh.diameterExpr) / 2, sh.cy + Math.sin(a) * dimensionValue(sh.diameterExpr) / 2]);
          }
          drawLoop(pts, shapeColor, true, Boolean(sh.construction));
        } else if (sh.kind === 'polygon') {
          const pts: [number, number][] = [];
          const n = Math.max(3, sh.sides);
          for (let i = 0; i < n; i++) {
            const a = (i / n) * Math.PI * 2;
            pts.push([sh.cx + Math.cos(a) * dimensionValue(sh.diameterExpr) / 2, sh.cy + Math.sin(a) * dimensionValue(sh.diameterExpr) / 2]);
          }
          drawLoop(pts, shapeColor, true, Boolean(sh.construction));
        } else if (sh.kind === 'slot') {
          const length = dimensionValue(sh.lengthExpr);
          const r = dimensionValue(sh.widthExpr) / 2;
          const dx = Math.cos(sh.angleDeg * Math.PI / 180) * length / 2;
          const dy = Math.sin(sh.angleDeg * Math.PI / 180) * length / 2;
          const x1 = sh.cx - dx, y1 = sh.cy - dy, x2 = sh.cx + dx, y2 = sh.cy + dy;
          const baseA = Math.atan2(dy, dx);
          const pts: [number, number][] = [];
          for (let i = 0; i <= 16; i++) { const a = baseA - Math.PI / 2 + (i / 16) * Math.PI; pts.push([x2 + Math.cos(a) * r, y2 + Math.sin(a) * r]); }
          for (let i = 0; i <= 16; i++) { const a = baseA + Math.PI / 2 + (i / 16) * Math.PI; pts.push([x1 + Math.cos(a) * r, y1 + Math.sin(a) * r]); }
          drawLoop(pts, shapeColor, true, Boolean(sh.construction));
        } else if (sh.kind === 'polyline') {
          drawLoop(sh.points, shapeColor, true, Boolean(sh.construction));
        }
      }

      // Live rubber-band preview while sketching in 3D
      if (isAct && sketchDraftStart && sketchDraftCurr) {
        const [x0, y0] = sketchDraftStart;
        const [x1, y1] = sketchDraftCurr;
        if (activeTool === 'sketch_line') {
          drawLoop([[x0, y0], [x1, y1]], 0xfbbf24, false);
        } else if (activeTool === 'sketch_arc') {
          drawLoop(sketchArcMid ? threePointArcPoints([x0, y0], sketchArcMid, [x1, y1]) : [[x0, y0], [x1, y1]], 0xfbbf24, false);
          if (sketchArcMid) drawLoop([[x0, y0], sketchArcMid], 0x94a3b8, false);
        } else if (activeTool === 'sketch_ellipse') {
          if (sketchEllipseMajor) {
            const axisX = sketchEllipseMajor[0] - x0;
            const axisY = sketchEllipseMajor[1] - y0;
            const majorRadius = Math.hypot(axisX, axisY);
            const angle = Math.atan2(axisY, axisX);
            const minorRadius = Math.abs(-Math.sin(angle) * (x1 - x0) + Math.cos(angle) * (y1 - y0));
            drawLoop(ellipsePoints(x0, y0, majorRadius, minorRadius, angle * 180 / Math.PI), 0xfbbf24);
            drawLoop([[x0, y0], sketchEllipseMajor], 0x94a3b8, false);
          } else {
            drawLoop([[x0, y0], [x1, y1]], 0xfbbf24, false);
          }
        } else if (activeTool === 'sketch_rect') {
          drawLoop([[x0, y0], [x1, y0], [x1, y1], [x0, y1]], 0xfbbf24);
        } else if (activeTool === 'sketch_circle' || activeTool === 'sketch_polygon') {
          const r = Math.hypot(x1 - x0, y1 - y0);
          const n = activeTool === 'sketch_polygon' ? 6 : 40;
          const pts: [number, number][] = [];
          for (let i = 0; i < n; i++) {
            const a = (i / n) * Math.PI * 2;
            pts.push([x0 + Math.cos(a) * r, y0 + Math.sin(a) * r]);
          }
          drawLoop(pts, 0xfbbf24);
        } else if (activeTool === 'sketch_slot') {
          drawLoop([[x0, y0], [x1, y1]], 0xfbbf24, false);
        }
      }

      if (isAct && polyPoints.length > 0 && sketchDraftCurr) {
        drawLoop([...polyPoints, sketchDraftCurr], 0xfbbf24, false);
      }

      if (isAct && sketchDraftCurr) {
        const marker = new THREE.Mesh(
          new THREE.SphereGeometry(1.35, 12, 8),
          new THREE.MeshBasicMaterial({ color: 0x38bdf8, depthTest: false })
        );
        marker.position.copy(to3D(sketchDraftCurr[0], sketchDraftCurr[1]));
        marker.renderOrder = 20;
        sketchGroup.add(marker);
      }
    }
  }, [doc.sketches, doc.parameters, activeSketchId, sketchDraftStart, sketchDraftCurr, sketchArcMid, sketchEllipseMajor, polyPoints, activeTool, selectedSketchShapeId, selectedSketchShapeIds]);

  // Render Live Translucent Ghost Solid during Interactive 3-Click Primitive Creation!
  useEffect(() => {
    const previewGroup = previewGroupRef.current;
    if (!previewGroup) return;
    previewGroup.clear();
    if (!creationSession) return;

    const dragX = creationSession.currentPt[0] - creationSession.startPt[0];
    const dragY = creationSession.currentPt[1] - creationSession.startPt[1];
    const w = Math.max(1, Math.abs(dragX) * (creationSession.tool === 'draw_box' ? 1 : 2));
    const d = Math.max(1, Math.abs(dragY) * (creationSession.tool === 'draw_box' ? 1 : 2));
    const h = Math.max(1, Math.abs(creationSession.heightMm));
    const [bx, by, bz] = creationSession.startPt;
    const isCut = creationSession.booleanMode === 'cut';

    let geo: THREE.BufferGeometry;
    const centerPos = new THREE.Vector3(bx, by, bz);

    if (creationSession.tool === 'draw_box') {
      geo = new THREE.BoxGeometry(w, d, h);
      centerPos.x = bx + dragX / 2;
      centerPos.y = by + dragY / 2;
      centerPos.z = bz + (creationSession.heightMm >= 0 ? h / 2 : -h / 2);
    } else if (creationSession.tool === 'draw_cylinder') {
      geo = new THREE.CylinderGeometry(w / 2, w / 2, h, 36);
      geo.rotateX(Math.PI / 2);
      centerPos.z = bz + (creationSession.heightMm >= 0 ? h / 2 : -h / 2);
    } else if (creationSession.tool === 'draw_cone') {
      geo = new THREE.CylinderGeometry(Math.max(1, w * 0.2), w / 2, h, 36);
      geo.rotateX(Math.PI / 2);
      centerPos.z = bz + h / 2;
    } else if (creationSession.tool === 'draw_torus') {
      geo = new THREE.TorusGeometry(Math.max(4, w / 2), Math.max(1.5, h * 0.25), 20, 44);
    } else {
      geo = new THREE.SphereGeometry(Math.max(2, w / 2), 32, 24);
      centerPos.z = bz;
    }

    const ghostMat = new THREE.MeshPhysicalMaterial({
      color: isCut ? 0xef4444 : 0x3b82f6,
      transparent: true,
      opacity: 0.36,
      roughness: 0.2,
    });
    const ghostMesh = new THREE.Mesh(geo, ghostMat);
    ghostMesh.position.copy(centerPos);
    previewGroup.add(ghostMesh);

    const edges = new THREE.LineSegments(
      new THREE.EdgesGeometry(geo, 22),
      new THREE.LineBasicMaterial({ color: isCut ? 0xf87171 : 0x60a5fa })
    );
    edges.position.copy(centerPos);
    previewGroup.add(edges);
  }, [creationSession]);

  // Raycast Helper
  const getRayFromPointer = (ev: React.PointerEvent<HTMLDivElement>) => {
    const el = containerRef.current;
    const camera = cameraRef.current;
    if (!el || !camera) return null;
    const rect = el.getBoundingClientRect();
    const ndc = new THREE.Vector2(
      ((ev.clientX - rect.left) / rect.width) * 2 - 1,
      -((ev.clientY - rect.top) / rect.height) * 2 + 1
    );
    const raycaster = new THREE.Raycaster();
    raycaster.params.Line = { threshold: Math.max(0.25, (200 * 8) / (Math.max(0.1, camera.zoom) * Math.max(1, el.clientHeight))) };
    raycaster.setFromCamera(ndc, camera);
    return raycaster;
  };

  const sketchVars = Object.fromEntries(doc.parameters.map((parameter) => [parameter.name, parameter.value]));

  const sketchSnapTolerance = () => {
    const el = containerRef.current;
    const camera = cameraRef.current;
    if (!el || !camera) return 1;
    return Math.max(0.15, (12 * 200) / (camera.zoom * Math.max(1, el.clientHeight)));
  };

  const pointerDownPos = useRef<{ x: number; y: number }>({ x: 0, y: 0 });

  const handlePointerMove = (ev: React.PointerEvent<HTMLDivElement>) => {
    const raycaster = getRayFromPointer(ev);
    if (!raycaster) return;

    // 1. Active Sketch Plane Intersection
    if (activeSketchId) {
      const sk = doc.sketches.find((s) => s.id === activeSketchId);
      if (sk) {
        const basis = getPlaneBasis(sk.plane, Number.parseFloat(sk.offsetExpr) || 0);
        const hitPt = new THREE.Vector3();
        if (raycaster.ray.intersectPlane(basis.threePlane, hitPt)) {
          const rel = hitPt.clone().sub(basis.origin);
          const anchor = activeTool === 'sketch_arc' && sketchArcMid
            ? sketchArcMid
            : activeTool === 'sketch_ellipse' && sketchEllipseMajor
              ? sketchEllipseMajor
              : sketchDraftStart ?? (activeTool === 'sketch_polyline' ? polyPoints[polyPoints.length - 1] : null);
          const [sx, sy] = snapSketchPoint(sk, [rel.dot(basis.u), rel.dot(basis.v)], gridSnapMm, sketchSnapTolerance(), anchor, sketchVars);
          setSketchDraftCurr([sx, sy]);
          const snappedWorld = basis.origin.clone().addScaledVector(basis.u, sx).addScaledVector(basis.v, sy);
          setCursorCoords([snappedWorld.x, snappedWorld.y, snappedWorld.z].map((value) => Math.round(value * 1000) / 1000) as [number, number, number]);
          return;
        }
      }
    }

    // 2. Interactive 3-Step Primitive Creation Update
    if (creationSession) {
      const baseZ = creationSession.startPt[2];
      if (creationSession.step === 1) {
        const horizPlane = new THREE.Plane(new THREE.Vector3(0, 0, 1), -baseZ);
        const pt = new THREE.Vector3();
        if (raycaster.ray.intersectPlane(horizPlane, pt)) {
          const sx = snapVal(pt.x, gridSnapMm);
          const sy = snapVal(pt.y, gridSnapMm);
            setCreationSession({
            ...creationSession,
            currentPt: [sx, sy, baseZ],
          });
        }
      } else if (creationSession.step === 2) {
        const camDir = new THREE.Vector3();
        cameraRef.current?.getWorldDirection(camDir);
        camDir.z = 0;
        if (camDir.lengthSq() < 0.01) camDir.set(0, 1, 0);
        camDir.normalize();
        const vertPlane = new THREE.Plane().setFromNormalAndCoplanarPoint(
          camDir,
          new THREE.Vector3(creationSession.startPt[0], creationSession.startPt[1], baseZ)
        );
        const pt = new THREE.Vector3();
        if (raycaster.ray.intersectPlane(vertPlane, pt)) {
          const rawH = snapVal(pt.z - baseZ, gridSnapMm);
          const nextMode =
            rawH < -1 && creationSession.targetBodyId ? 'cut' : creationSession.booleanMode === 'cut' && rawH > 1 ? 'union' : creationSession.booleanMode;
          setCreationSession({
            ...creationSession,
            heightMm: Math.abs(rawH) < 2 ? 2 : rawH,
            booleanMode: nextMode,
          });
        }
      }
    }

    // Track cursor coordinates on ground XY plane
    const groundPt = new THREE.Vector3();
    if (raycaster.ray.intersectPlane(new THREE.Plane(new THREE.Vector3(0, 0, 1), 0), groundPt)) {
      setCursorCoords([
        snapVal(groundPt.x, gridSnapMm),
        snapVal(groundPt.y, gridSnapMm),
        0,
      ]);
    }
  };

  const handlePointerDown = (ev: React.PointerEvent<HTMLDivElement>) => {
    pointerDownPos.current = { x: ev.clientX, y: ev.clientY };
  };

  const handlePointerUp = (ev: React.PointerEvent<HTMLDivElement>) => {
    if (ev.button !== 0) return;
    const dist = Math.hypot(ev.clientX - pointerDownPos.current.x, ev.clientY - pointerDownPos.current.y);
    if (dist > 5) return; // Was an OrbitControls camera drag

    const raycaster = getRayFromPointer(ev);
    if (!raycaster) return;

    // A. In-place 3D Sketching Clicks
    if (activeSketchId && activeTool.startsWith('sketch_')) {
      const sk = doc.sketches.find((s) => s.id === activeSketchId);
      if (!sk) return;
      const basis = getPlaneBasis(sk.plane, Number.parseFloat(sk.offsetExpr) || 0);
      const hitPt = new THREE.Vector3();
      if (!raycaster.ray.intersectPlane(basis.threePlane, hitPt)) return;

      const rel = hitPt.clone().sub(basis.origin);
      const rawSketchPoint: [number, number] = [rel.dot(basis.u), rel.dot(basis.v)];
      const anchor = activeTool === 'sketch_arc' && sketchArcMid
        ? sketchArcMid
        : activeTool === 'sketch_ellipse' && sketchEllipseMajor
          ? sketchEllipseMajor
          : sketchDraftStart ?? (activeTool === 'sketch_polyline' ? polyPoints[polyPoints.length - 1] : null);
      const [sx, sy] = snapSketchPoint(sk, rawSketchPoint, gridSnapMm, sketchSnapTolerance(), anchor, sketchVars);

      if (activeTool === 'sketch_select') {
        setSelectedSketchShape(closestSketchShape(sk, rawSketchPoint, sketchSnapTolerance(), sketchVars), ev.shiftKey);
        return;
      }

      if (activeTool === 'sketch_arc' && sketchDraftStart) {
        if (!sketchArcMid) {
          setSketchArcMid([sx, sy]);
          setSketchDraftCurr([sx, sy]);
        } else {
          addSketchShape(activeSketchId, {
            id: `sh_${Date.now()}`,
            kind: 'arc',
            start: sketchDraftStart,
            mid: sketchArcMid,
            end: [sx, sy],
            operation: sketchDrawMode,
          });
          setSketchDraftStart(null);
          setSketchDraftCurr([sx, sy]);
          setSketchArcMid(null);
        }
        return;
      }

      if (activeTool === 'sketch_ellipse' && sketchDraftStart) {
        if (!sketchEllipseMajor) {
          setSketchEllipseMajor([sx, sy]);
          setSketchDraftCurr([sx, sy]);
        } else {
          const axisX = sketchEllipseMajor[0] - sketchDraftStart[0];
          const axisY = sketchEllipseMajor[1] - sketchDraftStart[1];
          const majorRadius = Math.hypot(axisX, axisY);
          const angle = Math.atan2(axisY, axisX);
          const minorRadius = Math.abs(-Math.sin(angle) * (sy - sketchDraftStart[1]) + Math.cos(angle) * (sx - sketchDraftStart[0]));
          const majorDiameter = Math.max(1, majorRadius * 2);
          const minorDiameter = Math.max(1, Math.min(majorDiameter, minorRadius * 2));
          addSketchShape(activeSketchId, {
            id: `sh_${Date.now()}`,
            kind: 'ellipse',
            cx: sketchDraftStart[0],
            cy: sketchDraftStart[1],
            majorDiameterExpr: String(Math.round(majorDiameter * 1000) / 1000),
            minorDiameterExpr: String(Math.round(minorDiameter * 1000) / 1000),
            angleDeg: angle * 180 / Math.PI,
            operation: sketchDrawMode,
          });
          setSketchDraftStart(null);
          setSketchDraftCurr([sx, sy]);
          setSketchEllipseMajor(null);
        }
        return;
      }

      if (activeTool === 'sketch_polyline') {
        if (polyPoints.length >= 3 && Math.hypot(sx - polyPoints[0][0], sy - polyPoints[0][1]) <= sketchSnapTolerance()) {
          addSketchShape(activeSketchId, {
            id: `sh_${Date.now()}`,
            kind: 'polyline',
            points: polyPoints,
            filletRadiusExpr: '0',
            operation: sketchDrawMode,
          });
          setPolyPoints([]);
        } else {
          setPolyPoints([...polyPoints, [sx, sy]]);
        }
        return;
      }

      if (!sketchDraftStart) {
        setSketchDraftStart([sx, sy]);
        setSketchDraftCurr([sx, sy]);
      } else {
        const [x0, y0] = sketchDraftStart;
        const id = `sh_${Date.now()}`;
        let shape: SketchShape2D | null = null;
        if (activeTool === 'sketch_line') {
          shape = { id, kind: 'line', start: [x0, y0], end: [sx, sy], operation: sketchDrawMode };
        } else if (activeTool === 'sketch_rect') {
          shape = {
            id,
            kind: 'rect',
            cx: (x0 + sx) / 2,
            cy: (y0 + sy) / 2,
            widthExpr: String(Math.max(2, Math.abs(sx - x0))),
            heightExpr: String(Math.max(2, Math.abs(sy - y0))),
            cornerRadiusExpr: '0',
            operation: sketchDrawMode,
          };
        } else if (activeTool === 'sketch_circle') {
          shape = {
            id,
            kind: 'circle',
            cx: x0,
            cy: y0,
            diameterExpr: String(Math.max(4, Math.round(Math.hypot(sx - x0, sy - y0) * 20) / 10)),
            operation: sketchDrawMode,
          };
        } else if (activeTool === 'sketch_polygon') {
          shape = {
            id,
            kind: 'polygon',
            cx: x0,
            cy: y0,
            diameterExpr: String(Math.max(6, Math.round(Math.hypot(sx - x0, sy - y0) * 20) / 10)),
            sides: 6,
            operation: sketchDrawMode,
          };
        } else if (activeTool === 'sketch_slot') {
          shape = {
            id,
            kind: 'slot',
            cx: (x0 + sx) / 2,
            cy: (y0 + sy) / 2,
            lengthExpr: String(Math.max(12, Math.hypot(sx - x0, sy - y0))),
            widthExpr: '12',
            angleDeg: Math.atan2(sy - y0, sx - x0) * 180 / Math.PI,
            operation: sketchDrawMode,
          };
        }
        if (shape) addSketchShape(activeSketchId, shape);
        setSketchDraftStart(null);
      }
      return;
    }

    // B. Interactive 3-Step 3D Primitive Drawing directly on Grid or Solid Face!
    if (activeTool.startsWith('draw_')) {
      if (!creationSession) {
        // Step 0 -> 1: Pick base point on existing solid face OR ground grid
        const solidHits = solidGroupRef.current ? raycaster.intersectObjects(solidGroupRef.current.children, false) : [];
        if (solidHits.length > 0 && solidHits[0].object.userData.solidId) {
          const hit = solidHits[0];
          const pt = hit.point;
          setCreationSession({
            tool: activeTool as typeof creationSession extends null ? never : NonNullable<typeof creationSession>['tool'],
            step: 1,
            basePlaneZ: Math.round(pt.z * 10) / 10,
            startPt: [snapVal(pt.x, gridSnapMm), snapVal(pt.y, gridSnapMm), Math.round(pt.z * 10) / 10],
            currentPt: [pt.x, pt.y, pt.z],
            heightMm: 18,
            booleanMode: 'union',
            targetBodyId: hit.object.userData.solidId,
          });
          return;
        }

        const groundPt = new THREE.Vector3();
        if (raycaster.ray.intersectPlane(new THREE.Plane(new THREE.Vector3(0, 0, 1), 0), groundPt)) {
          const bx = snapVal(groundPt.x, gridSnapMm);
          const by = snapVal(groundPt.y, gridSnapMm);
          setCreationSession({
            tool: activeTool as 'draw_box',
            step: 1,
            basePlaneZ: 0,
            startPt: [bx, by, 0],
            currentPt: [bx, by, 0],
            heightMm: 20,
            booleanMode: 'new',
          });
        }
        return;
      }

      if (creationSession.step === 1) {
        if (creationSession.tool === 'draw_sphere') {
          commitCreationSession();
        } else {
          setCreationSession({ ...creationSession, step: 2 });
        }
        return;
      }

      if (creationSession.step === 2) {
        commitCreationSession();
        return;
      }
    }

    // C. B-Rep topological picking uses screen-space tolerances and front-surface visibility.
    const additive = ev.shiftKey;
    const surfaceHits = solidGroupRef.current
      ? raycaster.intersectObjects(solidGroupRef.current.children, false)
      : [];
    const surfaceHit = surfaceHits.find((item) => item.object.userData?.solidId);
    const rect = containerRef.current?.getBoundingClientRect();
    const camera = cameraRef.current;
    const viewDirection = camera ? camera.getWorldDirection(new THREE.Vector3()) : null;
    const worldPerPixel = rect && camera ? 200 / (Math.max(0.1, camera.zoom) * Math.max(1, rect.height)) : 1;
    const visiblePointAtProjection = (point: [number, number, number], projected: THREE.Vector3, solidId: string) => {
      if (!camera || !solidGroupRef.current) return false;
      const pointRay = new THREE.Raycaster();
      pointRay.setFromCamera(new THREE.Vector2(projected.x, projected.y), camera);
      const pointHits = pointRay.intersectObjects(solidGroupRef.current.children, false);
      const front = pointHits.find((item) => item.object.userData?.solidId);
      return Boolean(front
        && front.object.userData.solidId === solidId
        && front.point.distanceTo(new THREE.Vector3(...point)) <= Math.max(0.35, worldPerPixel * 3));
    };

    if (selectionFilter === 'vertex') {
      const solidId = surfaceHit?.object.userData.solidId as string;
      const solid = solidId ? kernelMeshes.find((item) => item.bodyId === solidId) : undefined;
      if (solid && rect && camera && surfaceHit && viewDirection) {
        let nearest: { vertexId: number; position: [number, number, number] } | null = null;
        let nearestPx = Infinity;
        for (const vertex of solid.vertexPoints) {
          const projected = new THREE.Vector3(...vertex.position).project(camera);
          if (projected.z < -1 || projected.z > 1) continue;
          const px = rect.left + (projected.x + 1) * rect.width / 2;
          const py = rect.top + (1 - projected.y) * rect.height / 2;
          const distance = Math.hypot(px - ev.clientX, py - ev.clientY);
          if (distance < nearestPx && isPointVisibleAtHit(
            vertex.position,
            surfaceHit.point.toArray() as [number, number, number],
            camera.position.toArray() as [number, number, number],
            viewDirection.toArray() as [number, number, number],
            worldPerPixel * 12
          ) && visiblePointAtProjection(vertex.position, projected, solidId)) {
            nearestPx = distance;
            nearest = vertex;
          }
        }
        if (nearest && nearestPx <= 12) {
          selectEntity({ kind: 'vertex', solidId, faceIndices: [], edgeIndices: [], vertexIndex: nearest.vertexId }, additive);
          return;
        }
      }
      if (!additive) selectEntity(null);
      return;
    }

    if (selectionFilter === 'edge') {
      const solidId = surfaceHit?.object.userData.solidId as string;
      const solid = solidId ? kernelMeshes.find((item) => item.bodyId === solidId) : undefined;
      if (solid && rect && camera && surfaceHit && viewDirection) {
        let best: { edgeId: number; distancePx: number } | null = null;
        const cursor: [number, number] = [ev.clientX - rect.left, ev.clientY - rect.top];
        for (const edge of solid.edgeGroups) {
          const [floatStart, floatEnd] = edgeLineFloatRange(edge.start, edge.count);
          const values = solid.edgeLines.subarray(floatStart, floatEnd);
          const projectedPoints: { screen: [number, number]; world: [number, number, number] }[] = [];
          for (let index = 0; index + 2 < values.length; index += 3) {
            const world: [number, number, number] = [values[index], values[index + 1], values[index + 2]];
            const projected = new THREE.Vector3(...world).project(camera);
            projectedPoints.push({
              screen: [(projected.x + 1) * rect.width / 2, (1 - projected.y) * rect.height / 2],
              world,
            });
          }
          const candidate = closestPointOnProjectedPolyline(projectedPoints, cursor);
          if (!candidate || candidate.distancePx >= (best?.distancePx ?? 10.5)) continue;
          if (!isPointVisibleAtHit(
            candidate.worldPoint,
            surfaceHit.point.toArray() as [number, number, number],
            camera.position.toArray() as [number, number, number],
            viewDirection.toArray() as [number, number, number],
            worldPerPixel * 12
          )) continue;
          const projectedCandidate = new THREE.Vector3(...candidate.worldPoint).project(camera);
          if (!visiblePointAtProjection(candidate.worldPoint, projectedCandidate, solidId)) continue;
          best = { edgeId: edge.edgeId, distancePx: candidate.distancePx };
        }
        if (best && best.distancePx <= 10.5) {
          selectEntity({ kind: 'edge', solidId, faceIndices: [], edgeIndices: [best.edgeId] }, additive);
          return;
        }
      }
      if (!additive) selectEntity(null);
      return;
    }

    if (solidGroupRef.current) {
      const hits = raycaster.intersectObjects(solidGroupRef.current.children, false);
      const validHit = hits.find((h) => h.object.userData?.solidId);
      if (validHit) {
        const solidId = validHit.object.userData.solidId as string;
        const faceGroups = (validHit.object.userData.faceGroups ?? []) as {
          faceIndex: number;
          start: number;
          count: number;
        }[];
        const matchedFace = findFaceGroupForTriangle(faceGroups, validHit.faceIndex ?? 0);

        // Alt+Click sets secondary tool body when Boolean dialog is open
        if (ev.altKey || (activeOp?.kind === 'boolean' && selectedEntity?.solidId && selectedEntity.solidId !== solidId)) {
          setSecondaryBodyId(solidId);
          return;
        }


        if (selectionFilter === 'face') {
          if (matchedFace) {
            selectEntity(
              {
                kind: 'face',
                solidId,
                faceIndices: [matchedFace.faceIndex],
                edgeIndices: [],
              },
              additive
            );
          } else if (!additive) selectEntity(null);
          return;
        }

        selectEntity(
          {
            kind: 'body',
            solidId,
            faceIndices: selectionFilter === 'body' || !matchedFace ? [] : [matchedFace.faceIndex],
            edgeIndices: [],
          },
          additive
        );
        return;
      }
    }

    if (!additive) selectEntity(null);
  };

  // Double-click a planar face -> immediately Push/Pull or Sketch on that face!
  const handleDoubleClick = () => {
    if (selectedEntity?.kind === 'face' && selectedEntity.faceIndices.length > 0) {
      openOperationDialog('offset_face');
    }
  };

  const snapCameraTo = (pos: [number, number, number]) => {
    const cam = cameraRef.current;
    const ctrl = controlsRef.current;
    if (!cam || !ctrl) return;
    cam.position.set(pos[0], pos[1], pos[2]);
    ctrl.target.set(0, 0, 12);
    ctrl.update();
  };

  const isEmptyScene = doc.features.length === 0 && doc.sketches.length === 0 && !creationSession && !activeSketchId;

  return (
    <div
      ref={containerRef}
      onPointerMove={handlePointerMove}
      onPointerDown={handlePointerDown}
      onPointerUp={handlePointerUp}
      onDoubleClick={handleDoubleClick}
      className="relative w-full h-full overflow-hidden select-none"
      style={{
        cursor:
          activeTool === 'sketch_select'
            ? 'pointer'
            : activeTool.startsWith('draw_') || activeTool.startsWith('sketch_')
              ? 'crosshair'
              : 'default',
      }}
    >
      {/* Subtle Non-Blocking Empty Canvas Hint */}
      {isEmptyScene && (
        <div className="pointer-events-none absolute inset-x-0 bottom-8 flex justify-center z-10">
          <div className="tactile-island rounded-full px-4 py-1.5 flex items-center gap-2.5 text-[12px] text-[var(--text-secondary)] opacity-85">
            <span className="w-1.5 h-1.5 rounded-full bg-[var(--accent)]" />
            <span>{t.emptyCanvasTitle}:</span>
            <span className="text-[var(--text-primary)]">{t.emptyCanvasHint}</span>
          </div>
        </div>
      )}

      {/* Compact world-coordinate and view dock, kept clear of the modeling tools */}
      <div className="pointer-events-none absolute right-[296px] bottom-3 z-10 flex flex-col items-end gap-2">
        {selectedEntity?.kind === 'face' && !activeSketchId && (
          <button
            onClick={() => startSketch()}
            className="pointer-events-auto tactile-island rounded-[8px] px-2.5 py-1 text-[11px] text-[var(--positive)] hover:border-[var(--positive)] transition-colors"
          >
            + {t.toolSketchPlane} (Face #{selectedEntity.faceIndices[0]})
          </button>
        )}
        <NavigationGizmo onSnapView={snapCameraTo} cursorCoords={cursorCoords} snapStepMm={gridSnapMm} />
      </div>
    </div>
  );
};
