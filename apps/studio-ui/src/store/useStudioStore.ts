import { create } from 'zustand';
import type { Locale } from '../i18n/strings';
import { evaluateExpression, resolveParameters, type ParameterRow } from '../lib/expressions';
import { fixedConstraintForShape, solveSketchConstraints } from '../lib/sketchConstraints';
import { playMechanicalTick } from '../lib/sound';
import type {
  CadDocumentTab,
  CadFeature,
  EvaluatedBodyMesh,
  InteractiveTool,
  SelectionFilter,
  ShadingMode,
  Sketch2DDocument,
  SketchConstraint,
  SketchConstraintKind,
  SketchShape2D,
} from '../types/cad';
import { cadKernel } from '../worker/kernelClient';

export interface SubShapeSelection {
  bodyId: string;
  faceIds: number[];
  edgeIds: number[];
  vertexId?: number;
  point: [number, number, number];
  normal?: [number, number, number];
}

export interface ViewportCreationSession {
  tool: 'draw_box' | 'draw_cylinder' | 'draw_sphere' | 'draw_torus' | 'draw_cone';
  step: 1 | 2 | 3;
  basePlaneZ: number;
  startPt: [number, number, number];
  currentPt: [number, number, number];
  heightMm: number;
  booleanMode: 'new' | 'union' | 'cut' | 'intersect';
  targetBodyId?: string;
}

export type BooleanMode = 'new' | 'union' | 'cut' | 'intersect';

export interface LegacySelectedEntity {
  solidId: string;
  kind: 'body' | 'face' | 'edge' | 'vertex';
  faceIndices: number[];
  edgeIndices: number[];
  vertexIndex?: number;
}

export interface LegacySolidMesh {
  featureId: string; name: string; color: string; vertices: Float32Array; normals: Float32Array; triangles: Uint32Array;
  edgeLines: Float32Array; centerOfGravity: [number, number, number];
  bbox: [number, number, number, number, number, number]; volumeMm3: number; areaMm2: number;
  faceGroups: { faceIndex: number; start: number; count: number; areaMm2: number; center: [number, number, number]; normal: [number, number, number] }[];
  edgeGroups: { edgeIndex: number; start: number; count: number; midpoint: [number, number, number]; lengthMm: number }[];
}

export interface LegacyMeshData { solids: LegacySolidMesh[]; featureErrors: Record<string, string>; evalMs: number }

export interface LegacyActiveOperation {
  kind: ActiveOperationDialog['kind']; title: string; primaryLabel: string; primaryExpr: string;
  secondaryLabel?: string; secondaryExpr?: string; tertiaryLabel?: string; tertiaryExpr?: string;
  quaternaryLabel?: string; quaternaryExpr?: string;
  booleanMode: BooleanMode; keepTools?: boolean; symmetric?: boolean;
  plane: 'XY' | 'XZ' | 'YZ'; axis: 'X' | 'Y' | 'Z'; sketchId?: string; targetBodyId?: string; secondaryBodyId?: string;
}

export interface ActiveOperationDialog {
  kind:
    | 'extrude'
    | 'revolve'
    | 'loft'
    | 'pipe'
    | 'fillet'
    | 'chamfer'
    | 'shell'
    | 'offset_face'
    | 'draft'
    | 'boolean'
    | 'split_body'
    | 'mirror'
    | 'linear_pattern'
    | 'circular_pattern'
    | 'transform';
  primaryExpr: string;
  secondaryExpr: string;
  tertiaryExpr: string;
  quaternaryExpr?: string;
  booleanMode: 'new' | 'union' | 'cut' | 'intersect';
  keepTools: boolean;
  symmetric: boolean;
  plane: 'XY' | 'XZ' | 'YZ';
  axis?: 'X' | 'Y' | 'Z';
  targetBodyId?: string;
  sketchIdA?: string;
  sketchIdB?: string;
}

export function createCleanEmptyDocument(index = 1): CadDocumentTab {
  return {
    id: `doc-empty-${Date.now().toString(36)}-${index}`,
    title: `Untitled-${index}.kcad`,
    surfaceId: 'anodized_graphite',
    directMode: false,
    rollbackIndex: 0,
    dirty: false,
    parameters: [
      {
        id: 'p-w',
        name: 'width',
        expression: '50 mm',
        unit: 'mm',
        value: 50,
        comment: 'Default reference width',
      },
      {
        id: 'p-t',
        name: 'wall',
        expression: '3 mm',
        unit: 'mm',
        value: 3,
        comment: 'Wall thickness',
      },
    ],
    sketches: [],
    features: [],
  };
}

interface StudioState {
  locale: Locale;
  theme: 'dark' | 'light';
  soundEnabled: boolean;
  zenMode: boolean;
  outlinerOpen: boolean;
  document: CadDocumentTab;
  meshData: LegacyMeshData;
  hiddenFeatureIds: string[];
  selectedEntity: LegacySelectedEntity | null;
  activeOperation: LegacyActiveOperation | null;
  showGrid: boolean;
  sectionCutEnabled: boolean;
  sectionCutZ: number;
  kernelBusy: boolean;

  activeTool: InteractiveTool;
  selectionFilter: SelectionFilter;
  shadingMode: ShadingMode;
  sectionEnabled: boolean;
  sectionOffsetMm: number;
  sectionAxis: 'X' | 'Y' | 'Z';
  cameraPresetRequest: { view: 'iso' | 'front' | 'top' | 'right' | 'fit'; seq: number };
  orthographic: boolean;
  gridSnapMm: number;
  cursorWorld: [number, number, number];

  tabs: CadDocumentTab[];
  activeTabId: string;
  undoStack: CadDocumentTab[];
  redoStack: CadDocumentTab[];

  kernelStatus: 'booting' | 'ready' | 'busy' | 'error';
  kernelError: string | null;
  evalMs: number;
  meshes: EvaluatedBodyMesh[];
  hiddenBodyIds: Record<string, boolean>;
  featureErrors: Record<string, string>;

  selected: SubShapeSelection | null;
  secondaryBodyId: string | null;
  selectedFeatureId: string | null;

  // In-place 3D Sketching state
  activeSketchId: string | null;
  selectedSketchShapeId: string | null;
  selectedSketchShapeIds: string[];
  sketchDrawMode: 'add' | 'cut';
  polylineDraft: [number, number][];

  // Interactive 3D Viewport Primitive Creation
  creationSession: ViewportCreationSession | null;
  activeDialog: ActiveOperationDialog | null;

  parametersModalOpen: boolean;
  commandPaletteOpen: boolean;
  radialMenuPos: { x: number; y: number } | null;
  pressedKeys: Record<string, boolean>;
  statusToast: string | null;

  // Actions
  setLocale: (loc: Locale) => void;
  toggleTheme: () => void;
  toggleSound: () => void;
  toggleZenMode: () => void;
  toggleOutliner: () => void;

  setActiveTool: (tool: InteractiveTool) => void;
  setSelectionFilter: (f: SelectionFilter) => void;
  setShadingMode: (m: ShadingMode) => void;
  setSectionPlane: (enabled: boolean, offset?: number, axis?: 'X' | 'Y' | 'Z') => void;
  requestCameraView: (view: 'iso' | 'front' | 'top' | 'right' | 'fit') => void;
  toggleOrthographic: () => void;
  setGridSnapMm: (snap: number) => void;
  setCursorWorld: (pt: [number, number, number]) => void;

  getActiveDoc: () => CadDocumentTab;
  openDocumentTab: (doc: CadDocumentTab) => Promise<void>;
  switchTab: (tabId: string) => Promise<void>;
  closeTab: (tabId: string) => Promise<void>;
  createNewEmptyProject: () => Promise<void>;
  createNewEmptyPart: () => Promise<void>;
  rebuildMesh: () => Promise<void>;
  toggleGrid: () => void;
  toggleSectionCut: () => void;
  setSectionCutZ: (z: number) => void;
  toggleFeatureVisibility: (bodyId: string) => void;
  setSecondaryBodyId: (bodyId: string | null) => void;
  selectEntity: (entity: LegacySelectedEntity | null, additive?: boolean) => void;
  deleteSketch: (sketchId: string) => Promise<void>;
  updateActiveOperation: (patch: Partial<LegacyActiveOperation>) => void;
  commitActiveOperation: () => Promise<void>;
  cancelActiveOperation: () => void;
  updateParameters: (rows: ParameterRow[]) => Promise<void>;

  recomputeActiveDoc: () => Promise<void>;

  selectSubShape: (
    hit: {
      bodyId: string;
      faceId?: number;
      edgeId?: number;
      vertexId?: number;
      point: [number, number, number];
      normal?: [number, number, number];
    } | null,
    additive?: boolean
  ) => void;
  toggleBodyVisibility: (bodyId: string) => void;
  selectFeature: (featureId: string | null) => void;
  setRollbackIndex: (idx: number) => Promise<void>;
  toggleDirectMode: () => Promise<void>;
  toggleSuppressFeature: (featureId: string) => Promise<void>;
  deleteFeature: (featureId: string) => Promise<void>;
  deleteSelectedEntity: () => Promise<void>;
  duplicateSelectedBody: () => Promise<void>;
  updateFeatureFields: (featureId: string, patch: Partial<CadFeature>) => Promise<void>;
  setDocumentSurface: (surfaceId: string) => void;
  setBodyColor: (bodyId: string, colorHex: string) => Promise<void>;

  updateParameterTable: (rows: ParameterRow[]) => Promise<void>;

  // In-place Sketching on Face or Plane
  startSketchOnPlaneOrSelection: (planeHint?: 'XY' | 'XZ' | 'YZ') => void;
  finishActiveSketch: () => void;
  setSelectedSketchShape: (shapeId: string | null, additive?: boolean) => void;
  setSketchDrawMode: (mode: 'add' | 'cut') => void;
  upsertSketchConstraint: (sketchId: string, shapeId: string, kind: SketchConstraintKind, valueExpr?: string, otherShapeId?: string) => Promise<void>;
  removeSketchConstraint: (sketchId: string, shapeId: string, kind: SketchConstraintKind, otherShapeId?: string) => Promise<void>;
  addSketchShape: (sketchId: string, shape: SketchShape2D) => Promise<void>;
  updateSketchShape: (sketchId: string, shapeId: string, patch: Partial<SketchShape2D>) => Promise<void>;
  deleteSketchShape: (sketchId: string, shapeId: string) => Promise<void>;
  pushPolylinePoint: (pt: [number, number]) => Promise<void>;

  // Interactive 3D Primitive Drawing
  setCreationSession: (session: ViewportCreationSession | null) => void;
  commitCreationSession: () => Promise<void>;

  // Operation Dialogs & Direct Gizmo Drags
  openOperationDialog: (kind: ActiveOperationDialog['kind']) => void;
  updateOperationDialog: (patch: Partial<ActiveOperationDialog>) => void;
  commitOperationDialog: () => Promise<void>;
  cancelOperationDialog: () => void;

  commitGizmoTransform: (
    bodyId: string,
    deltaMove: [number, number, number],
    deltaRotDeg: [number, number, number],
    copy: boolean
  ) => Promise<void>;

  appendFeature: (feat: CadFeature) => Promise<void>;

  undo: () => Promise<void>;
  redo: () => Promise<void>;

  setParametersModalOpen: (open: boolean) => void;
  setCommandPaletteOpen: (open: boolean) => void;
  setRadialMenuPos: (pos: { x: number; y: number } | null) => void;
  setKeyPressed: (key: string, down: boolean) => void;
  showToast: (msg: string) => void;
}

const initialEmptyDoc = createCleanEmptyDocument(1);

export const useStudioStore = create<StudioState>((set, get) => {
  let meshSource: EvaluatedBodyMesh[] | null = null;
  let cachedMeshData: LegacyMeshData = { solids: [], featureErrors: {}, evalMs: 0 };
  let hiddenSource: Record<string, boolean> | null = null;
  let cachedHiddenIds: string[] = [];
  let selectionSource: SubShapeSelection | null = null;
  let cachedSelection: LegacySelectedEntity | null = null;
  let dialogSource: ActiveOperationDialog | null = null;
  let cachedOperation: LegacyActiveOperation | null = null;
  let operationSecondaryBody: string | null = null;
  let operationSelectionSource: SubShapeSelection | null = null;
  let latestEvaluation = 0;

  const setDerived = (
    partial: Partial<StudioState> | ((state: StudioState) => Partial<StudioState>)
  ) =>
    set((state) => {
      const patch = typeof partial === 'function' ? partial(state) : partial;
      const merged = { ...state, ...patch };
      const doc = merged.tabs.find((tab) => tab.id === merged.activeTabId) ?? merged.tabs[0];

      if (
        meshSource !== merged.meshes ||
        cachedMeshData.featureErrors !== merged.featureErrors ||
        cachedMeshData.evalMs !== merged.evalMs
      ) {
        meshSource = merged.meshes;
        const solids: LegacySolidMesh[] = merged.meshes.map((mesh) => ({
          featureId: mesh.bodyId,
          name: mesh.name,
          color: mesh.color,
          vertices: mesh.vertices,
          normals: mesh.normals,
          triangles: mesh.triangles,
          edgeLines: mesh.edgeLines,
          centerOfGravity: mesh.centerOfGravity,
          bbox: [mesh.bbox.min[0], mesh.bbox.max[0], mesh.bbox.min[1], mesh.bbox.max[1], mesh.bbox.min[2], mesh.bbox.max[2]],
          volumeMm3: mesh.volumeMm3,
          areaMm2: mesh.faceGroups.reduce((sum, face) => sum + face.areaMm2, 0),
          faceGroups: mesh.faceGroups.map((face) => ({
            faceIndex: face.faceId,
            start: face.start,
            count: face.count,
            areaMm2: face.areaMm2,
            center: face.center,
            normal: face.normal,
          })),
          edgeGroups: mesh.edgeGroups.map((edge) => ({
            edgeIndex: edge.edgeId,
            start: edge.start,
            count: edge.count,
            midpoint: edge.midpoint,
            lengthMm: edge.lengthMm,
          })),
        }));
        cachedMeshData = { solids, featureErrors: merged.featureErrors, evalMs: merged.evalMs };
      }

      if (hiddenSource !== merged.hiddenBodyIds) {
        hiddenSource = merged.hiddenBodyIds;
        cachedHiddenIds = Object.keys(merged.hiddenBodyIds).filter((id) => merged.hiddenBodyIds[id]);
      }

      if (selectionSource !== merged.selected) {
        selectionSource = merged.selected;
        cachedSelection = merged.selected
          ? {
              solidId: merged.selected.bodyId,
              kind: merged.selected.vertexId !== undefined
                ? 'vertex'
                : merged.selected.edgeIds.length
                  ? 'edge'
                  : merged.selected.faceIds.length
                    ? 'face'
                    : 'body',
              faceIndices: merged.selected.faceIds,
              edgeIndices: merged.selected.edgeIds,
              vertexIndex: merged.selected.vertexId,
            }
          : null;
      }

      if (
        dialogSource !== merged.activeDialog ||
        operationSecondaryBody !== merged.secondaryBodyId ||
        operationSelectionSource !== merged.selected
      ) {
        dialogSource = merged.activeDialog;
        operationSecondaryBody = merged.secondaryBodyId;
        operationSelectionSource = merged.selected;
        const dialog = merged.activeDialog;
        const selection = merged.selected;
        const labels: Record<ActiveOperationDialog['kind'], [string, string, string, string, string]> = {
          extrude: ['Extrude', 'Distance', '', '', ''],
          revolve: ['Revolve', 'Angle', '', '', ''],
          loft: ['Loft', '', '', '', ''],
          pipe: ['Pipe', 'Diameter', 'Wall', '', ''],
          fillet: ['Fillet', 'Radius', '', '', ''],
          chamfer: ['Chamfer', 'Distance', '', '', ''],
          shell: ['Shell', 'Thickness', '', '', ''],
          offset_face: ['Push / Pull', 'Distance', '', '', ''],
          draft: ['Draft', 'Angle', '', '', ''],
          boolean: ['Boolean', '', '', '', ''],
          split_body: ['Split Body', 'Offset', '', '', ''],
          mirror: ['Mirror', '', '', '', ''],
          linear_pattern: ['Linear Pattern', 'Spacing X', 'Spacing Y', 'Count X', 'Count Y'],
          circular_pattern: ['Circular Pattern', 'Angle', 'Radius', 'Count', ''],
          transform: ['Transform', 'Move X', 'Move Y', 'Move Z', ''],
        };
        if (dialog) {
          const [title, primaryLabel, secondaryLabel, tertiaryLabel, quaternaryLabel] = labels[dialog.kind];
          cachedOperation = {
            ...dialog,
            title,
            primaryLabel,
            secondaryLabel: secondaryLabel || undefined,
            tertiaryLabel: tertiaryLabel || undefined,
            quaternaryLabel: quaternaryLabel || undefined,
            axis: dialog.axis ?? 'Z',
            sketchId: dialog.sketchIdA,
            targetBodyId: dialog.targetBodyId ?? selection?.bodyId,
            secondaryBodyId: merged.secondaryBodyId ?? undefined,
          };
        } else {
          cachedOperation = null;
        }
      }

      return {
        ...patch,
        document: doc,
        meshData: cachedMeshData,
        hiddenFeatureIds: cachedHiddenIds,
        selectedEntity: cachedSelection,
        activeOperation: cachedOperation,
        showGrid: merged.showGrid ?? true,
        sectionCutEnabled: merged.sectionEnabled,
        sectionCutZ: merged.sectionOffsetMm,
        kernelBusy: merged.kernelStatus === 'busy' || merged.kernelStatus === 'booting',
      };
    });
  return ({
  locale: 'ru',
  theme: 'dark',
  soundEnabled: true,
  zenMode: false,
  outlinerOpen: true,
  document: initialEmptyDoc,
  meshData: { solids: [], featureErrors: {}, evalMs: 0 },
  hiddenFeatureIds: [],
  selectedEntity: null,
  activeOperation: null,
  showGrid: true,
  sectionCutEnabled: false,
  sectionCutZ: 0,
  kernelBusy: true,

  activeTool: 'select',
  selectionFilter: 'face',
  shadingMode: 'studio',
  sectionEnabled: false,
  sectionOffsetMm: 0,
  sectionAxis: 'Y',
  cameraPresetRequest: { view: 'iso', seq: 1 },
  orthographic: false,
  gridSnapMm: 1,
  cursorWorld: [0, 0, 0],

  tabs: [initialEmptyDoc],
  activeTabId: initialEmptyDoc.id,
  undoStack: [],
  redoStack: [],

  kernelStatus: 'booting',
  kernelError: null,
  evalMs: 0,
  meshes: [],
  hiddenBodyIds: {},
  featureErrors: {},

  selected: null,
  secondaryBodyId: null,
  selectedFeatureId: null,

  activeSketchId: null,
  selectedSketchShapeId: null,
  selectedSketchShapeIds: [],
  sketchDrawMode: 'add',
  polylineDraft: [],

  creationSession: null,
  activeDialog: null,

  parametersModalOpen: false,
  commandPaletteOpen: false,
  radialMenuPos: null,
  pressedKeys: {},
  statusToast: null,

  setLocale: (locale) => setDerived({ locale }),

  toggleTheme: () => {
    const next = get().theme === 'dark' ? 'light' : 'dark';
    if (typeof document !== 'undefined') {
      document.documentElement.setAttribute('data-theme', next);
    }
    setDerived({ theme: next });
  },

  toggleSound: () => setDerived((s) => ({ soundEnabled: !s.soundEnabled })),
  toggleZenMode: () => setDerived((s) => ({ zenMode: !s.zenMode })),
  toggleOutliner: () => setDerived((s) => ({ outlinerOpen: !s.outlinerOpen })),

  setActiveTool: (tool) => {
    const { activeSketchId } = get();
    if (activeSketchId && !tool.startsWith('sketch_')) return;
    if (!activeSketchId && tool.startsWith('sketch_')) return;
    playMechanicalTick(get().soundEnabled, 'step');
    setDerived({
      activeTool: tool,
      creationSession: null,
      polylineDraft: [],
      radialMenuPos: null,
    });
  },

  setSelectionFilter: (selectionFilter) => {
    if (get().activeSketchId) return;
    playMechanicalTick(get().soundEnabled, 'step');
    setDerived({ selectionFilter, activeTool: 'select', creationSession: null });
  },

  setShadingMode: (shadingMode) => setDerived({ shadingMode }),

  setSectionPlane: (enabled, offset, axis) =>
    setDerived((s) => ({
      sectionEnabled: enabled,
      sectionOffsetMm: offset ?? s.sectionOffsetMm,
      sectionAxis: axis ?? s.sectionAxis,
    })),

  requestCameraView: (view) =>
    setDerived((s) => ({ cameraPresetRequest: { view, seq: s.cameraPresetRequest.seq + 1 } })),

  toggleOrthographic: () => setDerived((s) => ({ orthographic: !s.orthographic })),
  setGridSnapMm: (gridSnapMm) => setDerived({ gridSnapMm }),
  setCursorWorld: (cursorWorld) => setDerived({ cursorWorld }),

  getActiveDoc: () => {
    const { tabs, activeTabId } = get();
    return tabs.find((t) => t.id === activeTabId) ?? tabs[0];
  },

  openDocumentTab: async (doc) => {
    const existing = get().tabs.find((t) => t.id === doc.id);
    const tabToUse = existing ? { ...doc, id: `${doc.id}-${Date.now().toString(36)}` } : doc;
    setDerived((s) => ({
      tabs: [...s.tabs, tabToUse],
      activeTabId: tabToUse.id,
      selected: null,
      secondaryBodyId: null,
      activeSketchId: null,
      selectedSketchShapeId: null,
      selectedSketchShapeIds: [],
      creationSession: null,
      activeDialog: null,
      selectedFeatureId: tabToUse.features[tabToUse.features.length - 1]?.id ?? null,
    }));
    await get().recomputeActiveDoc();
  },

  switchTab: async (tabId) => {
    const target = get().tabs.find((t) => t.id === tabId);
    if (!target) return;
    setDerived({
      activeTabId: tabId,
      selected: null,
      secondaryBodyId: null,
      activeSketchId: null,
      selectedSketchShapeId: null,
      selectedSketchShapeIds: [],
      creationSession: null,
      activeDialog: null,
      selectedFeatureId: target.features[target.features.length - 1]?.id ?? null,
    });
    await get().recomputeActiveDoc();
  },

  closeTab: async (tabId) => {
    const { tabs, activeTabId } = get();
    if (tabs.length <= 1) {
      const clean = createCleanEmptyDocument(1);
      setDerived({ tabs: [clean], activeTabId: clean.id, meshes: [], selected: null, activeSketchId: null, selectedSketchShapeId: null, selectedSketchShapeIds: [] });
      await get().recomputeActiveDoc();
      return;
    }
    const nextTabs = tabs.filter((t) => t.id !== tabId);
    const isClosingActive = activeTabId === tabId;
    const nextActive = isClosingActive ? nextTabs[0].id : activeTabId;
    setDerived({
      tabs: nextTabs,
      activeTabId: nextActive,
      ...(isClosingActive ? {
        selected: null,
        activeSketchId: null,
        selectedSketchShapeId: null,
        selectedSketchShapeIds: [],
        activeTool: 'select' as const,
        activeDialog: null,
        selectedFeatureId: nextTabs.find((tab) => tab.id === nextActive)?.features.slice(-1)[0]?.id ?? null,
      } : {}),
    });
    await get().recomputeActiveDoc();
  },

  createNewEmptyProject: async () => {
    const nextNum = get().tabs.length + 1;
    const clean = createCleanEmptyDocument(nextNum);
    await get().openDocumentTab(clean);
  },

  recomputeActiveDoc: async () => {
    const doc = get().getActiveDoc();
    const requestId = ++latestEvaluation;
    setDerived({ kernelStatus: get().kernelStatus === 'booting' ? 'booting' : 'busy', kernelError: null });
    try {
      const { meshes, featureErrors, evalMs } = await cadKernel.evaluate(doc);
      if (requestId !== latestEvaluation) return;
      setDerived({
        meshes,
        featureErrors,
        evalMs,
        kernelStatus: 'ready',
      });
      try {
        localStorage.setItem('confid_cad_autosave_v1', JSON.stringify(doc));
      } catch {
        // Ignore storage quota
      }
    } catch (err) {
      if (requestId !== latestEvaluation) return;
      setDerived({
        kernelStatus: 'error',
        kernelError: err instanceof Error ? err.message : String(err),
      });
    }
  },

  selectSubShape: (hit, additive = false) => {
    if (!hit) {
      setDerived({ selected: null, secondaryBodyId: null });
      return;
    }
    playMechanicalTick(get().soundEnabled, 'snap');
    const prev = get().selected;

    if (additive && prev) {
      if (prev.bodyId !== hit.bodyId) {
        setDerived({ secondaryBodyId: hit.bodyId });
        return;
      }
      const nextEdges =
        hit.edgeId !== undefined
          ? prev.edgeIds.includes(hit.edgeId)
            ? prev.edgeIds.filter((id) => id !== hit.edgeId)
            : [...prev.edgeIds, hit.edgeId]
          : prev.edgeIds;
      const nextFaces =
        hit.faceId !== undefined
          ? prev.faceIds.includes(hit.faceId)
            ? prev.faceIds.filter((id) => id !== hit.faceId)
            : [...prev.faceIds, hit.faceId]
          : prev.faceIds;
      setDerived({
        selected: {
          ...prev,
          edgeIds: nextEdges,
          faceIds: nextFaces,
          vertexId: hit.vertexId !== undefined ? (prev.vertexId === hit.vertexId ? undefined : hit.vertexId) : prev.vertexId,
          point: hit.point,
          normal: hit.normal ?? prev.normal,
        },
      });
      return;
    }

    setDerived({
      selected: {
        bodyId: hit.bodyId,
        faceIds: hit.faceId !== undefined ? [hit.faceId] : [],
        edgeIds: hit.edgeId !== undefined ? [hit.edgeId] : [],
        vertexId: hit.vertexId,
        point: hit.point,
        normal: hit.normal,
      },
      secondaryBodyId: null,
    });
  },

  toggleBodyVisibility: (bodyId) =>
    setDerived((s) => ({
      hiddenBodyIds: { ...s.hiddenBodyIds, [bodyId]: !s.hiddenBodyIds[bodyId] },
    })),

  selectFeature: (selectedFeatureId) => setDerived({ selectedFeatureId }),

  setRollbackIndex: async (idx) => {
    const doc = get().getActiveDoc();
    const clamped = Math.max(0, Math.min(doc.features.length, idx));
    setDerived((s) => ({
      tabs: s.tabs.map((t) => (t.id === doc.id ? { ...t, rollbackIndex: clamped } : t)),
    }));
    playMechanicalTick(get().soundEnabled, 'step');
    await get().recomputeActiveDoc();
  },

  toggleDirectMode: async () => {
    const doc = get().getActiveDoc();
    setDerived((s) => ({
      tabs: s.tabs.map((t) => (t.id === doc.id ? { ...t, directMode: !t.directMode } : t)),
    }));
    await get().recomputeActiveDoc();
  },

  toggleSuppressFeature: async (featureId) => {
    const doc = get().getActiveDoc();
    const nextDoc: CadDocumentTab = {
      ...doc,
      dirty: true,
      features: doc.features.map((f) =>
        f.id === featureId ? { ...f, suppressed: !f.suppressed } : f
      ),
    };
    setDerived((s) => ({
      undoStack: [...s.undoStack.slice(-30), doc],
      tabs: s.tabs.map((t) => (t.id === doc.id ? nextDoc : t)),
    }));
    await get().recomputeActiveDoc();
  },

  deleteFeature: async (featureId) => {
    const doc = get().getActiveDoc();
    const nextFeatures = doc.features.filter((f) => f.id !== featureId);
    const nextDoc: CadDocumentTab = {
      ...doc,
      dirty: true,
      features: nextFeatures,
      rollbackIndex: Math.min(doc.rollbackIndex, nextFeatures.length),
    };
    setDerived((s) => ({
      undoStack: [...s.undoStack.slice(-30), doc],
      tabs: s.tabs.map((t) => (t.id === doc.id ? nextDoc : t)),
      selectedFeatureId: nextFeatures[nextFeatures.length - 1]?.id ?? null,
    }));
    await get().recomputeActiveDoc();
  },

  deleteSelectedEntity: async () => {
    const { selected, selectedFeatureId } = get();
    if (selected) {
      await get().deleteFeature(selected.bodyId);
      setDerived({ selected: null });
    } else if (selectedFeatureId) {
      await get().deleteFeature(selectedFeatureId);
    }
  },

  duplicateSelectedBody: async () => {
    const sel = get().selected;
    const targetBodyId = sel?.bodyId ?? get().meshes[get().meshes.length - 1]?.bodyId;
    if (!targetBodyId) return;
    await get().appendFeature({
      id: `dup-${Date.now().toString(36)}`,
      name: 'Duplicate Solid',
      suppressed: false,
      kind: 'transform_body',
      targetBodyId,
      moveXExpr: '24',
      moveYExpr: '0',
      moveZExpr: '0',
      rotXDegExpr: '0',
      rotYDegExpr: '0',
      rotZDegExpr: '0',
      scaleFactorExpr: '1',
      copyBody: true,
    });
  },

  updateFeatureFields: async (featureId, patch) => {
    const doc = get().getActiveDoc();
    const nextDoc: CadDocumentTab = {
      ...doc,
      dirty: true,
      features: doc.features.map((f) =>
        f.id === featureId ? ({ ...f, ...patch } as CadFeature) : f
      ),
    };
    setDerived((s) => ({
      tabs: s.tabs.map((t) => (t.id === doc.id ? nextDoc : t)),
    }));
    await get().recomputeActiveDoc();
  },

  setDocumentSurface: (surfaceId) => {
    const doc = get().getActiveDoc();
    setDerived((s) => ({
      tabs: s.tabs.map((t) => (t.id === doc.id ? { ...t, surfaceId, dirty: true } : t)),
    }));
  },

  setBodyColor: async (bodyId, colorHex) => {
    await get().updateFeatureFields(bodyId, { color: colorHex } as Partial<CadFeature>);
  },

  updateParameterTable: async (rows) => {
    const doc = get().getActiveDoc();
    const { rows: resolved } = resolveParameters(rows);
    const nextDoc: CadDocumentTab = { ...doc, parameters: resolved, dirty: true };
    setDerived((s) => ({
      undoStack: [...s.undoStack.slice(-30), doc],
      tabs: s.tabs.map((t) => (t.id === doc.id ? nextDoc : t)),
    }));
    await get().recomputeActiveDoc();
  },

  startSketchOnPlaneOrSelection: (planeHint) => {
    if (get().activeSketchId) return;
    const doc = get().getActiveDoc();
    const sel = get().selected;

    let plane: 'XY' | 'XZ' | 'YZ' = planeHint ?? 'XY';
    let offset = 0;

    if (!planeHint && sel?.normal) {
      const [nx, ny, nz] = sel.normal;
      if (Math.abs(nz) >= Math.abs(nx) && Math.abs(nz) >= Math.abs(ny)) {
        plane = 'XY';
        offset = Math.round(sel.point[2] * 100) / 100;
      } else if (Math.abs(ny) >= Math.abs(nx)) {
        plane = 'XZ';
        offset = Math.round(sel.point[1] * 100) / 100;
      } else {
        plane = 'YZ';
        offset = Math.round(sel.point[0] * 100) / 100;
      }
    }

    const newSk: Sketch2DDocument = {
      id: `sk-${Date.now().toString(36)}`,
      name: `Sketch ${doc.sketches.length + 1} (${plane}${offset ? ` @ ${offset}mm` : ''})`,
      plane,
      offsetExpr: String(offset),
      origin: [0, 0, 0],
      normal: plane === 'XY' ? [0, 0, 1] : plane === 'XZ' ? [0, 1, 0] : [1, 0, 0],
      shapes: [],
    };

    const nextDoc: CadDocumentTab = {
      ...doc,
      sketches: [...doc.sketches, newSk],
      dirty: true,
    };

    setDerived((s) => ({
      tabs: s.tabs.map((t) => (t.id === doc.id ? nextDoc : t)),
      activeSketchId: newSk.id,
      selectedSketchShapeId: null,
      selectedSketchShapeIds: [],
      activeTool: 'sketch_rect',
      polylineDraft: [],
    }));

    if (plane === 'XY') get().requestCameraView('top');
    else if (plane === 'XZ') get().requestCameraView('front');
    else get().requestCameraView('right');
  },

  finishActiveSketch: () => {
    setDerived({ activeSketchId: null, selectedSketchShapeId: null, selectedSketchShapeIds: [], activeTool: 'select', polylineDraft: [] });
    get().requestCameraView('iso');
  },

  setSelectedSketchShape: (shapeId, additive = false) => setDerived((state) => {
    if (shapeId === null) return { selectedSketchShapeId: null, selectedSketchShapeIds: [] };
    if (!additive) return { selectedSketchShapeId: shapeId, selectedSketchShapeIds: [shapeId] };
    const current = state.selectedSketchShapeIds;
    const nextIds = current.includes(shapeId) ? current.filter((id) => id !== shapeId) : [...current, shapeId];
    return {
      selectedSketchShapeIds: nextIds,
      selectedSketchShapeId: nextIds.includes(shapeId) ? shapeId : nextIds[nextIds.length - 1] ?? null,
    };
  }),

  setSketchDrawMode: (sketchDrawMode) => setDerived({ sketchDrawMode }),

  upsertSketchConstraint: async (sketchId, shapeId, kind, valueExpr, otherShapeId) => {
    const doc = get().getActiveDoc();
    const sketch = doc.sketches.find((item) => item.id === sketchId);
    const shape = sketch?.shapes.find((item) => item.id === shapeId);
    if (!sketch || !shape) return;

    const otherShape = otherShapeId ? sketch.shapes.find((item) => item.id === otherShapeId) : null;
    const pairKind = ['parallel', 'perpendicular', 'equal', 'coincident'].includes(kind);
    const compatible = kind === 'fixed'
      || (shape.kind === 'line' && ['horizontal', 'vertical', 'length'].includes(kind))
      || (shape.kind === 'ellipse' && ['major_diameter', 'minor_diameter'].includes(kind))
      || (shape.kind === 'rect' && ['width', 'height', 'corner_radius'].includes(kind))
      || (shape.kind === 'circle' && kind === 'diameter')
      || (shape.kind === 'arc' && kind === 'radius')
      || (pairKind && shape.kind === 'line' && otherShape?.kind === 'line' && otherShape.id !== shapeId)
      || ((kind === 'coincident' || kind === 'tangent') && (shape.kind === 'line' || shape.kind === 'arc') && otherShape
        && (otherShape.kind === 'line' || otherShape.kind === 'arc') && otherShape.id !== shapeId
        && (kind !== 'tangent' || shape.kind !== otherShape.kind));
    if (!compatible) return;

    const vars = Object.fromEntries(doc.parameters.map((parameter) => [parameter.name, parameter.value]));
    if (valueExpr !== undefined) {
      try {
        const value = evaluateExpression(valueExpr, vars);
        if (!Number.isFinite(value) || (kind === 'corner_radius' ? value < 0 : value <= 0)) throw new Error('Dimension must be positive');
        if (kind === 'corner_radius' && shape.kind === 'rect') {
          const width = evaluateExpression(shape.widthExpr, vars);
          const height = evaluateExpression(shape.heightExpr, vars);
          if (value > Math.min(width, height) * 0.5) throw new Error('Corner radius exceeds half the smallest side');
        }
      } catch {
        get().showToast(get().locale === 'ru' ? 'Введите корректный размер больше нуля' : 'Enter a valid dimension greater than zero');
        return;
      }
    }

    let nextConstraint: SketchConstraint;
    if (kind === 'fixed') {
      const fixed = fixedConstraintForShape(shape, vars);
      if (!fixed) return;
      nextConstraint = fixed;
    } else {
      nextConstraint = { id: `constraint-${Date.now().toString(36)}`, shapeId, kind, valueExpr, otherShapeId };
    }

    if ((kind === 'coincident' || kind === 'tangent') && otherShape
      && (shape.kind === 'line' || shape.kind === 'arc')
      && (otherShape.kind === 'line' || otherShape.kind === 'arc')) {
      const endpointsA = [{ key: 'start' as const, point: shape.start }, { key: 'end' as const, point: shape.end }];
      const endpointsB = [{ key: 'start' as const, point: otherShape.start }, { key: 'end' as const, point: otherShape.end }];
      let bestDistance = Infinity;
      for (const pointA of endpointsA) for (const pointB of endpointsB) {
        const distance = Math.hypot(pointA.point[0] - pointB.point[0], pointA.point[1] - pointB.point[1]);
        if (distance < bestDistance) {
          bestDistance = distance;
          nextConstraint.pointA = pointA.key;
          nextConstraint.pointB = pointB.key;
        }
      }
    }

    const previousConstraints = sketch.constraints ?? [];
    const existing = previousConstraints.find((constraint) => constraint.shapeId === shapeId && constraint.kind === kind && constraint.otherShapeId === otherShapeId);
    if (existing) nextConstraint.id = existing.id;
    const nextConstraints = previousConstraints.filter((constraint) => {
      if (constraint.shapeId !== shapeId) return true;
      if (constraint.kind === kind) return false;
      if (kind === 'horizontal' && constraint.kind === 'vertical') return false;
      if (kind === 'vertical' && constraint.kind === 'horizontal') return false;
      if (kind === 'fixed' && constraint.kind !== 'fixed') return false;
      return !(kind !== 'fixed' && constraint.kind === 'fixed');
    }).concat(nextConstraint);
    const solvedShapes = solveSketchConstraints({ shapes: sketch.shapes, constraints: nextConstraints }, vars);
    const nextSketch = { ...sketch, constraints: nextConstraints, shapes: solvedShapes };
    const nextDoc: CadDocumentTab = {
      ...doc,
      sketches: doc.sketches.map((item) => item.id === sketchId ? nextSketch : item),
      dirty: true,
    };
    setDerived((state) => ({
      undoStack: [...state.undoStack.slice(-30), doc],
      tabs: state.tabs.map((tab) => tab.id === doc.id ? nextDoc : tab),
    }));
    await get().recomputeActiveDoc();
  },

  removeSketchConstraint: async (sketchId, shapeId, kind, otherShapeId) => {
    const doc = get().getActiveDoc();
    const sketch = doc.sketches.find((item) => item.id === sketchId);
    if (!sketch) return;
    const nextConstraints = (sketch.constraints ?? []).filter((constraint) => !(constraint.shapeId === shapeId && constraint.kind === kind && constraint.otherShapeId === otherShapeId));
    const vars = Object.fromEntries(doc.parameters.map((parameter) => [parameter.name, parameter.value]));
    const nextSketch = {
      ...sketch,
      constraints: nextConstraints,
      shapes: solveSketchConstraints({ shapes: sketch.shapes, constraints: nextConstraints }, vars),
    };
    const nextDoc: CadDocumentTab = {
      ...doc,
      sketches: doc.sketches.map((item) => item.id === sketchId ? nextSketch : item),
      dirty: true,
    };
    setDerived((state) => ({
      undoStack: [...state.undoStack.slice(-30), doc],
      tabs: state.tabs.map((tab) => tab.id === doc.id ? nextDoc : tab),
    }));
    await get().recomputeActiveDoc();
  },

  addSketchShape: async (sketchId, shape) => {
    const doc = get().getActiveDoc();
    const sketch = doc.sketches.find((item) => item.id === sketchId);
    if (!sketch) return;
    if (shape.operation === 'cut' && !sketch.shapes.some((item) => item.kind !== 'line' && item.operation === 'add')) {
      get().showToast(get().locale === 'ru' ? 'Сначала добавьте профиль, затем создавайте вырез' : 'Add a profile before drawing a cut');
      return;
    }
    const nextSketches = doc.sketches.map((sk) =>
      sk.id === sketchId ? { ...sk, shapes: [...sk.shapes, shape] } : sk
    );
    const nextDoc: CadDocumentTab = { ...doc, sketches: nextSketches, dirty: true };
    setDerived((s) => ({
      undoStack: [...s.undoStack.slice(-30), doc],
      selectedSketchShapeId: null,
      selectedSketchShapeIds: [],
      tabs: s.tabs.map((t) => (t.id === doc.id ? nextDoc : t)),
    }));
    playMechanicalTick(get().soundEnabled, 'commit');
    await get().recomputeActiveDoc();
  },

  updateSketchShape: async (sketchId, shapeId, patch) => {
    const doc = get().getActiveDoc();
    const nextSketches = doc.sketches.map((sk) =>
      sk.id === sketchId
        ? {
            ...sk,
            shapes: sk.shapes.map((sh) =>
              sh.id === shapeId ? ({ ...sh, ...patch } as SketchShape2D) : sh
            ),
          }
        : sk
    );
    const nextDoc: CadDocumentTab = { ...doc, sketches: nextSketches, dirty: true };
    setDerived((s) => ({
      tabs: s.tabs.map((t) => (t.id === doc.id ? nextDoc : t)),
    }));
    await get().recomputeActiveDoc();
  },

  deleteSketchShape: async (sketchId, shapeId) => {
    const doc = get().getActiveDoc();
    const nextSketches = doc.sketches.map((sk) =>
      sk.id === sketchId
        ? {
            ...sk,
            shapes: sk.shapes.filter((shape) => shape.id !== shapeId),
            constraints: (sk.constraints ?? []).filter((constraint) => constraint.shapeId !== shapeId && constraint.otherShapeId !== shapeId),
          }
        : sk
    );
    const nextDoc: CadDocumentTab = { ...doc, sketches: nextSketches, dirty: true };
    setDerived((s) => ({
      undoStack: [...s.undoStack.slice(-30), doc],
      selectedSketchShapeId: s.selectedSketchShapeId === shapeId ? null : s.selectedSketchShapeId,
      selectedSketchShapeIds: s.selectedSketchShapeIds.filter((id) => id !== shapeId),
      tabs: s.tabs.map((t) => (t.id === doc.id ? nextDoc : t)),
    }));
    await get().recomputeActiveDoc();
  },

  pushPolylinePoint: async (pt) => {
    const { activeSketchId, polylineDraft, sketchDrawMode } = get();
    if (!activeSketchId) return;

    if (polylineDraft.length >= 3) {
      const first = polylineDraft[0];
      if (Math.hypot(pt[0] - first[0], pt[1] - first[1]) < 3.0) {
        await get().addSketchShape(activeSketchId, {
          id: `poly-${Date.now().toString(36)}`,
          kind: 'polyline',
          points: polylineDraft,
          filletRadiusExpr: '0',
          operation: sketchDrawMode,
        });
        setDerived({ polylineDraft: [] });
        return;
      }
    }
    playMechanicalTick(get().soundEnabled, 'snap');
    setDerived({ polylineDraft: [...polylineDraft, pt] });
  },

  setCreationSession: (creationSession) => setDerived({ creationSession }),

  commitCreationSession: async () => {
    const sess = get().creationSession;
    if (!sess) return;
    const doc = get().getActiveDoc();
    const id = `feat-${Date.now().toString(36)}`;
    const idx = doc.features.length + 1;

    let feat: CadFeature | null = null;

    if (sess.tool === 'draw_box') {
      const w = Math.max(1, Math.abs(sess.currentPt[0] - sess.startPt[0]));
      const d = Math.max(1, Math.abs(sess.currentPt[1] - sess.startPt[1]));
      const px = Math.min(sess.currentPt[0], sess.startPt[0]).toFixed(2);
      const py = Math.min(sess.currentPt[1], sess.startPt[1]).toFixed(2);
      const h = (Math.abs(sess.heightMm) < 0.5 ? 16 : sess.heightMm).toFixed(2);
      feat = {
        id,
        name: `Box ${idx}`,
        suppressed: false,
        kind: 'box',
        bodyName: `Box ${idx}`,
        color: '#9ea4ad',
        widthExpr: w.toFixed(2),
        depthExpr: d.toFixed(2),
        heightExpr: h,
        posXExpr: px,
        posYExpr: py,
        posZExpr: sess.basePlaneZ.toFixed(2),
        booleanMode: sess.booleanMode,
        targetBodyId: sess.targetBodyId,
      };
    } else if (sess.tool === 'draw_cylinder') {
      const rad = Math.max(
        1,
        Math.hypot(sess.currentPt[0] - sess.startPt[0], sess.currentPt[1] - sess.startPt[1])
      );
      const h = (Math.abs(sess.heightMm) < 0.5 ? 20 : sess.heightMm).toFixed(2);
      feat = {
        id,
        name: `Cylinder ${idx}`,
        suppressed: false,
        kind: 'cylinder',
        bodyName: `Cylinder ${idx}`,
        color: '#9ea4ad',
        diameterExpr: (rad * 2).toFixed(2),
        heightExpr: h,
        posXExpr: sess.startPt[0].toFixed(2),
        posYExpr: sess.startPt[1].toFixed(2),
        posZExpr: sess.basePlaneZ.toFixed(2),
        axis: 'Z',
        booleanMode: sess.booleanMode,
        targetBodyId: sess.targetBodyId,
      };
    } else if (sess.tool === 'draw_sphere') {
      const rad = Math.max(
        2,
        Math.hypot(sess.currentPt[0] - sess.startPt[0], sess.currentPt[1] - sess.startPt[1])
      );
      feat = {
        id,
        name: `Sphere ${idx}`,
        suppressed: false,
        kind: 'sphere',
        bodyName: `Sphere ${idx}`,
        color: '#9ea4ad',
        diameterExpr: (rad * 2).toFixed(2),
        posXExpr: sess.startPt[0].toFixed(2),
        posYExpr: sess.startPt[1].toFixed(2),
        posZExpr: sess.startPt[2].toFixed(2),
        booleanMode: sess.booleanMode,
        targetBodyId: sess.targetBodyId,
      };
    } else if (sess.tool === 'draw_torus') {
      const majorR = Math.max(
        6,
        Math.hypot(sess.currentPt[0] - sess.startPt[0], sess.currentPt[1] - sess.startPt[1])
      );
      const tubeD = Math.max(2, Math.abs(sess.heightMm) || majorR * 0.45);
      feat = {
        id,
        name: `Torus ${idx}`,
        suppressed: false,
        kind: 'torus',
        bodyName: `Torus ${idx}`,
        color: '#9ea4ad',
        majorDiameterExpr: (majorR * 2).toFixed(2),
        tubeDiameterExpr: tubeD.toFixed(2),
        posXExpr: sess.startPt[0].toFixed(2),
        posYExpr: sess.startPt[1].toFixed(2),
        posZExpr: (sess.basePlaneZ + tubeD * 0.5).toFixed(2),
        booleanMode: sess.booleanMode,
        targetBodyId: sess.targetBodyId,
      };
    } else if (sess.tool === 'draw_cone') {
      const rad = Math.max(
        2,
        Math.hypot(sess.currentPt[0] - sess.startPt[0], sess.currentPt[1] - sess.startPt[1])
      );
      const h = Math.max(2, Math.abs(sess.heightMm) || 24);
      const pz = sess.heightMm < 0 ? sess.basePlaneZ - h : sess.basePlaneZ;
      feat = {
        id,
        name: `Cone ${idx}`,
        suppressed: false,
        kind: 'cone',
        bodyName: `Cone ${idx}`,
        color: '#9ea4ad',
        bottomDiameterExpr: (rad * 2).toFixed(2),
        topDiameterExpr: '0',
        heightExpr: h.toFixed(2),
        posXExpr: sess.startPt[0].toFixed(2),
        posYExpr: sess.startPt[1].toFixed(2),
        posZExpr: pz.toFixed(2),
        booleanMode: sess.booleanMode,
        targetBodyId: sess.targetBodyId,
      };
    }

    setDerived({ creationSession: null, activeTool: 'select' });
    if (feat) {
      await get().appendFeature(feat);
    }
  },

  openOperationDialog: (kind) => {
    const doc = get().getActiveDoc();
    const defaults: Record<ActiveOperationDialog['kind'], [string, string, string]> = {
      extrude: ['20', '0', '0'],
      revolve: ['360', '0', '0'],
      loft: ['0', '0', '0'],
      pipe: ['8', '1.2', '0'],
      fillet: ['3.0', '0', '0'],
      chamfer: ['2.0', '0', '0'],
      shell: ['2.4', '0', '0'],
      offset_face: ['6.0', '0', '0'],
      draft: ['5', '0', '0'],
      boolean: ['0', '0', '0'],
      split_body: ['0', '0', '0'],
      mirror: ['0', '0', '0'],
      linear_pattern: ['36', '36', '3'],
      circular_pattern: ['360', '30', '6'],
      transform: ['0', '0', '0'],
    };
    const [p, s, t] = defaults[kind];
    setDerived({
      activeDialog: {
        kind,
        primaryExpr: p,
        secondaryExpr: s,
        tertiaryExpr: t,
        quaternaryExpr: kind === 'linear_pattern' ? '1' : undefined,
        booleanMode: kind === 'extrude' && get().meshes.length === 0 ? 'new' : kind === 'boolean' ? 'cut' : 'new',
        keepTools: false,
        symmetric: false,
        plane: 'YZ',
        axis: 'Z',
        targetBodyId: get().selected?.bodyId,
        sketchIdA: doc.sketches[0]?.id,
        sketchIdB: doc.sketches[1]?.id,
      },
      radialMenuPos: null,
    });
  },

  updateOperationDialog: (patch) =>
    setDerived((s) => (s.activeDialog ? { activeDialog: { ...s.activeDialog, ...patch } } : {})),

  cancelOperationDialog: () => setDerived({ activeDialog: null }),

  commitOperationDialog: async () => {
    const dlg = get().activeDialog;
    if (!dlg) return;
    const doc = get().getActiveDoc();
    const sel = get().selected;
    const meshes = get().meshes;
    const targetBodyId = dlg.targetBodyId ?? sel?.bodyId ?? meshes[meshes.length - 1]?.bodyId ?? '';
    const id = `feat-${Date.now().toString(36)}`;
    const idx = doc.features.length + 1;

    let feat: CadFeature | null = null;

    switch (dlg.kind) {
      case 'extrude': {
        const skId = get().activeSketchId ?? doc.sketches[doc.sketches.length - 1]?.id;
        if (skId && (!sel || sel.faceIds.length === 0)) {
          feat = {
            id,
            name: `Extrude ${idx}`,
            suppressed: false,
            kind: 'extrude_sketch',
            bodyName: `Extrude ${idx}`,
            color: '#9ea4ad',
            sketchId: skId,
            distanceExpr: dlg.primaryExpr,
            symmetric: dlg.symmetric,
            booleanMode: dlg.booleanMode,
            targetBodyId,
            keepTools: dlg.keepTools,
          };
          setDerived({ activeSketchId: null, activeTool: 'select' });
        } else if (targetBodyId) {
          feat = {
            id,
            name: `Extrude Face ${idx}`,
            suppressed: false,
            kind: 'offset_face',
            targetBodyId,
            faceIndex: sel?.faceIds[0] ?? 0,
            distanceExpr: dlg.primaryExpr,
          };
        }
        break;
      }
      case 'revolve': {
        const skId = get().activeSketchId ?? doc.sketches[doc.sketches.length - 1]?.id;
        if (skId) {
          feat = {
            id,
            name: `Revolve ${idx}`,
            suppressed: false,
            kind: 'revolve_sketch',
            bodyName: `Revolve ${idx}`,
            color: '#9ea4ad',
            sketchId: skId,
            angleDegExpr: dlg.primaryExpr,
            axis: dlg.axis === 'X' ? 'X' : 'Z',
          };
          setDerived({ activeSketchId: null, activeTool: 'select' });
        }
        break;
      }
      case 'loft': {
        if (dlg.sketchIdA && dlg.sketchIdB && dlg.sketchIdA !== dlg.sketchIdB) {
          feat = {
            id,
            name: `Loft ${idx}`,
            suppressed: false,
            kind: 'loft_sketches',
            bodyName: `Loft ${idx}`,
            color: '#9ea4ad',
            sketchIdA: dlg.sketchIdA,
            sketchIdB: dlg.sketchIdB,
            ruled: false,
            booleanMode: dlg.booleanMode,
            targetBodyId,
          };
        }
        break;
      }
      case 'pipe': {
        const skId = get().activeSketchId ?? doc.sketches[doc.sketches.length - 1]?.id;
        if (skId) {
          feat = {
            id,
            name: `Pipe ${idx}`,
            suppressed: false,
            kind: 'pipe_sweep',
            bodyName: `Pipe ${idx}`,
            color: '#9ea4ad',
            sketchId: skId,
            outerDiameterExpr: dlg.primaryExpr,
            wallThicknessExpr: dlg.secondaryExpr,
          };
          setDerived({ activeSketchId: null, activeTool: 'select' });
        }
        break;
      }
      case 'fillet':
        if (targetBodyId) {
          feat = {
            id,
            name: `Fillet R${dlg.primaryExpr}`,
            suppressed: false,
            kind: 'fillet',
            targetBodyId,
            edgeIndices: sel?.edgeIds ?? [],
            radiusExpr: dlg.primaryExpr,
          };
        }
        break;
      case 'chamfer':
        if (targetBodyId) {
          feat = {
            id,
            name: `Chamfer ${dlg.primaryExpr}mm`,
            suppressed: false,
            kind: 'chamfer',
            targetBodyId,
            edgeIndices: sel?.edgeIds ?? [],
            distanceExpr: dlg.primaryExpr,
          };
        }
        break;
      case 'shell':
        if (targetBodyId) {
          feat = {
            id,
            name: `Shell ${dlg.primaryExpr}mm`,
            suppressed: false,
            kind: 'shell',
            targetBodyId,
            faceIndices: sel?.faceIds ?? [],
            thicknessExpr: dlg.primaryExpr,
          };
        }
        break;
      case 'offset_face':
        if (targetBodyId) {
          feat = {
            id,
            name: `Push/Pull ${dlg.primaryExpr}mm`,
            suppressed: false,
            kind: 'offset_face',
            targetBodyId,
            faceIndex: sel?.faceIds[0] ?? 0,
            distanceExpr: dlg.primaryExpr,
          };
        }
        break;
      case 'draft':
        if (targetBodyId) {
          feat = {
            id,
            name: `Draft ${dlg.primaryExpr}°`,
            suppressed: false,
            kind: 'draft_faces',
            targetBodyId,
            angleDegExpr: dlg.primaryExpr,
            neutralPlane: dlg.plane,
          };
        }
        break;
      case 'boolean': {
        const toolId =
          get().secondaryBodyId ??
          meshes.find((m) => m.bodyId !== targetBodyId)?.bodyId;
        if (targetBodyId && toolId) {
          feat = {
            id,
            name: `Boolean ${dlg.booleanMode}`,
            suppressed: false,
            kind: 'boolean',
            mode: dlg.booleanMode === 'new' ? 'cut' : dlg.booleanMode,
            targetBodyId,
            toolBodyId: toolId,
            keepTools: dlg.keepTools,
          };
        }
        break;
      }
      case 'split_body':
        if (targetBodyId) {
          feat = {
            id,
            name: `Split (${dlg.plane})`,
            suppressed: false,
            kind: 'split_body',
            targetBodyId,
            plane: dlg.plane,
            offsetExpr: dlg.primaryExpr,
            keepBoth: true,
          };
        }
        break;
      case 'mirror':
        if (targetBodyId) {
          feat = {
            id,
            name: `Mirror (${dlg.plane})`,
            suppressed: false,
            kind: 'mirror',
            targetBodyId,
            plane: dlg.plane,
            mergeUnion: dlg.booleanMode === 'union',
          };
        }
        break;
      case 'linear_pattern':
        if (targetBodyId) {
          feat = {
            id,
            name: `Linear Array ×${dlg.tertiaryExpr}`,
            suppressed: false,
            kind: 'linear_pattern',
            targetBodyId,
            countX: Math.max(1, Math.round(Number(dlg.tertiaryExpr) || 3)),
            spacingXExpr: dlg.primaryExpr,
            countY: Math.max(1, Math.round(Number(dlg.quaternaryExpr) || 1)),
            spacingYExpr: dlg.secondaryExpr,
            mergeUnion: false,
          };
        }
        break;
      case 'circular_pattern':
        if (targetBodyId) {
          feat = {
            id,
            name: `Radial Array ×${dlg.tertiaryExpr}`,
            suppressed: false,
            kind: 'circular_pattern',
            targetBodyId,
            count: Math.max(2, Math.round(Number(dlg.tertiaryExpr) || 6)),
            totalAngleDegExpr: dlg.primaryExpr,
            radiusOffsetExpr: dlg.secondaryExpr,
            mergeUnion: false,
          };
        }
        break;
      case 'transform':
        if (targetBodyId) {
          feat = {
            id,
            name: `Move / Rotate ${idx}`,
            suppressed: false,
            kind: 'transform_body',
            targetBodyId,
            moveXExpr: dlg.primaryExpr,
            moveYExpr: dlg.secondaryExpr,
            moveZExpr: dlg.tertiaryExpr,
            rotXDegExpr: '0',
            rotYDegExpr: '0',
            rotZDegExpr: '0',
            scaleFactorExpr: '1',
            copyBody: dlg.keepTools,
          };
        }
        break;
    }

    setDerived({ activeDialog: null });
    if (feat) {
      await get().appendFeature(feat);
    }
  },

  commitGizmoTransform: async (bodyId, deltaMove, deltaRotDeg, copy) => {
    if (
      Math.hypot(...deltaMove) < 0.05 &&
      Math.hypot(...deltaRotDeg) < 0.2
    ) {
      return;
    }
    await get().appendFeature({
      id: `tr-${Date.now().toString(36)}`,
      name: copy ? 'Duplicate & Move' : 'Transform Solid',
      suppressed: false,
      kind: 'transform_body',
      targetBodyId: bodyId,
      moveXExpr: deltaMove[0].toFixed(2),
      moveYExpr: deltaMove[1].toFixed(2),
      moveZExpr: deltaMove[2].toFixed(2),
      rotXDegExpr: deltaRotDeg[0].toFixed(1),
      rotYDegExpr: deltaRotDeg[1].toFixed(1),
      rotZDegExpr: deltaRotDeg[2].toFixed(1),
      scaleFactorExpr: '1',
      copyBody: copy,
    });
  },

  appendFeature: async (feat) => {
    const doc = get().getActiveDoc();
    const insertAt = doc.directMode
      ? doc.features.length
      : Math.min(doc.rollbackIndex, doc.features.length);
    const nextFeatures = [
      ...doc.features.slice(0, insertAt),
      feat,
      ...doc.features.slice(insertAt),
    ];
    const nextDoc: CadDocumentTab = {
      ...doc,
      dirty: true,
      features: nextFeatures,
      rollbackIndex: insertAt + 1,
    };
    setDerived((s) => ({
      undoStack: [...s.undoStack.slice(-30), doc],
      redoStack: [],
      tabs: s.tabs.map((t) => (t.id === doc.id ? nextDoc : t)),
      selectedFeatureId: feat.id,
    }));
    playMechanicalTick(get().soundEnabled, 'commit');
    await get().recomputeActiveDoc();
  },

  undo: async () => {
    const { undoStack, redoStack } = get();
    if (undoStack.length === 0) return;
    const prev = undoStack[undoStack.length - 1];
    const cur = get().getActiveDoc();
    setDerived((s) => ({
      undoStack: s.undoStack.slice(0, -1),
      redoStack: [...redoStack, cur],
      tabs: s.tabs.map((t) => (t.id === cur.id ? prev : t)),
      selected: null,
    }));
    playMechanicalTick(get().soundEnabled, 'step');
    await get().recomputeActiveDoc();
  },

  redo: async () => {
    const { redoStack } = get();
    if (redoStack.length === 0) return;
    const next = redoStack[redoStack.length - 1];
    const cur = get().getActiveDoc();
    setDerived((s) => ({
      redoStack: s.redoStack.slice(0, -1),
      undoStack: [...s.undoStack, cur],
      tabs: s.tabs.map((t) => (t.id === cur.id ? next : t)),
      selected: null,
    }));
    playMechanicalTick(get().soundEnabled, 'step');
    await get().recomputeActiveDoc();
  },

  setParametersModalOpen: (parametersModalOpen) => setDerived({ parametersModalOpen }),
  setCommandPaletteOpen: (commandPaletteOpen) => setDerived({ commandPaletteOpen }),
  setRadialMenuPos: (radialMenuPos) => setDerived({ radialMenuPos }),
  setKeyPressed: (key, down) =>
    setDerived((s) => ({ pressedKeys: { ...s.pressedKeys, [key.toUpperCase()]: down } })),

  showToast: (msg) => {
    setDerived({ statusToast: msg });
    setTimeout(() => {
      if (get().statusToast === msg) {
        setDerived({ statusToast: null });
      }
    }, 3200);
  },
  createNewEmptyPart: async () => get().createNewEmptyProject(),
  rebuildMesh: async () => get().recomputeActiveDoc(),
  toggleGrid: () => setDerived((state) => ({ showGrid: !state.showGrid })),
  toggleSectionCut: () => setDerived((state) => ({ sectionEnabled: !state.sectionEnabled })),
  setSectionCutZ: (z) => setDerived({ sectionOffsetMm: z }),
  toggleFeatureVisibility: (id) => get().toggleBodyVisibility(id),
  setSecondaryBodyId: (bodyId) => setDerived({ secondaryBodyId: bodyId }),
  selectEntity: (entity, additive = false) => {
    if (!entity) { get().selectSubShape(null); return; }
    const mesh = get().meshes.find((item) => item.bodyId === entity.solidId);
    const face = entity.faceIndices.length
      ? mesh?.faceGroups.find((group) => group.faceId === entity.faceIndices[0])
      : undefined;
    const edge = entity.edgeIndices.length
      ? mesh?.edgeGroups.find((group) => group.edgeId === entity.edgeIndices[0])
      : undefined;
    const vertex = entity.kind === 'vertex'
      ? mesh?.vertexPoints.find((point) => point.vertexId === entity.vertexIndex)
      : undefined;
    const point = face?.center ?? edge?.midpoint ?? vertex?.position ?? mesh?.centerOfGravity ?? [0, 0, 0];
    get().selectSubShape({
      bodyId: entity.solidId,
      faceId: entity.faceIndices[0],
      edgeId: entity.edgeIndices[0],
      vertexId: vertex?.vertexId,
      point,
      normal: face?.normal,
    }, additive);
  },
  deleteSketch: async (sketchId) => {
    const doc = get().getActiveDoc();
    const nextDoc = { ...doc, sketches: doc.sketches.filter((sketch) => sketch.id !== sketchId), dirty: true };
    setDerived((state) => ({
      tabs: state.tabs.map((tab) => tab.id === doc.id ? nextDoc : tab),
      activeSketchId: state.activeSketchId === sketchId ? null : state.activeSketchId,
      selectedSketchShapeId: state.activeSketchId === sketchId ? null : state.selectedSketchShapeId,
      selectedSketchShapeIds: state.activeSketchId === sketchId ? [] : state.selectedSketchShapeIds,
    }));
    await get().recomputeActiveDoc();
  },
  updateActiveOperation: (patch) => { const dialog = get().activeDialog; if (!dialog) return; const next = { ...dialog }; if (patch.primaryExpr !== undefined) next.primaryExpr = patch.primaryExpr; if (patch.secondaryExpr !== undefined) next.secondaryExpr = patch.secondaryExpr; if (patch.tertiaryExpr !== undefined) next.tertiaryExpr = patch.tertiaryExpr; if (patch.quaternaryExpr !== undefined) next.quaternaryExpr = patch.quaternaryExpr; if (patch.booleanMode !== undefined) next.booleanMode = patch.booleanMode; if (patch.keepTools !== undefined) next.keepTools = patch.keepTools; if (patch.symmetric !== undefined) next.symmetric = patch.symmetric; if (patch.plane !== undefined) next.plane = patch.plane; if (patch.axis !== undefined) next.axis = patch.axis; if (patch.targetBodyId !== undefined) next.targetBodyId = patch.targetBodyId; if (patch.sketchId !== undefined) next.sketchIdA = patch.sketchId; setDerived({ activeDialog: next }); },
  commitActiveOperation: async () => get().commitOperationDialog(),
  cancelActiveOperation: () => get().cancelOperationDialog(),
  updateParameters: async (rows) => get().updateParameterTable(rows),
  });
});
