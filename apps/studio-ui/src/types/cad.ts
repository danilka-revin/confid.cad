import type { ParameterRow } from '../lib/expressions';

export type SelectionFilter = 'vertex' | 'edge' | 'face' | 'body';

export type ShadingMode = 'studio' | 'anodized' | 'ceramic' | 'zebra' | 'wireframe';
export type ConstructionPlane = 'XY' | 'XZ' | 'YZ';

export type InteractiveTool =
  | 'select'
  | 'move'
  | 'rotate'
  | 'draw_box'
  | 'draw_cylinder'
  | 'draw_sphere'
  | 'draw_torus'
  | 'draw_cone'
  | 'sketch_select'
  | 'sketch_line'
  | 'sketch_arc'
  | 'sketch_ellipse'
  | 'sketch_rect'
  | 'sketch_circle'
  | 'sketch_slot'
  | 'sketch_polygon'
  | 'sketch_polyline';

export type SketchShape2D =
  | {
      id: string;
      kind: 'line';
      start: [number, number];
      end: [number, number];
      operation: 'add' | 'cut';
      construction?: boolean;
    }
  | {
      id: string;
      kind: 'arc';
      start: [number, number];
      mid: [number, number];
      end: [number, number];
      operation: 'add' | 'cut';
      construction?: boolean;
    }
  | {
      id: string;
      kind: 'ellipse';
      cx: number;
      cy: number;
      majorDiameterExpr: string;
      minorDiameterExpr: string;
      angleDeg: number;
      operation: 'add' | 'cut';
      construction?: boolean;
    }
  | {
      id: string;
      kind: 'rect';
      cx: number;
      cy: number;
      widthExpr: string;
      heightExpr: string;
      cornerRadiusExpr: string;
      operation: 'add' | 'cut';
      construction?: boolean;
    }
  | {
      id: string;
      kind: 'circle';
      cx: number;
      cy: number;
      diameterExpr: string;
      operation: 'add' | 'cut';
      construction?: boolean;
    }
  | {
      id: string;
      kind: 'slot';
      cx: number;
      cy: number;
      lengthExpr: string;
      widthExpr: string;
      angleDeg: number;
      operation: 'add' | 'cut';
      construction?: boolean;
    }
  | {
      id: string;
      kind: 'polygon';
      cx: number;
      cy: number;
      sides: number;
      diameterExpr: string;
      operation: 'add' | 'cut';
      construction?: boolean;
    }
  | {
      id: string;
      kind: 'polyline';
      points: [number, number][];
      filletRadiusExpr: string;
      operation: 'add' | 'cut';
      construction?: boolean;
    };

export type SketchConstraintKind = 'horizontal' | 'vertical' | 'parallel' | 'perpendicular' | 'equal' | 'coincident' | 'tangent' | 'length' | 'width' | 'height' | 'diameter' | 'radius' | 'major_diameter' | 'minor_diameter' | 'corner_radius' | 'fixed';

export interface SketchConstraint {
  id: string;
  shapeId: string;
  kind: SketchConstraintKind;
  otherShapeId?: string;
  pointA?: 'start' | 'end';
  pointB?: 'start' | 'end';
  valueExpr?: string;
  fixedValues?: number[];
}

export interface Sketch2DDocument {
  id: string;
  name: string;
  plane: 'XY' | 'XZ' | 'YZ';
  offsetExpr: string;
  origin: [number, number, number];
  normal: [number, number, number];
  shapes: SketchShape2D[];
  constraints?: SketchConstraint[];
}

export type CadFeature =
  | {
      id: string;
      name: string;
      suppressed: boolean;
      kind: 'box';
      bodyName: string;
      color: string;
      widthExpr: string;
      depthExpr: string;
      heightExpr: string;
      posXExpr: string;
      posYExpr: string;
      posZExpr: string;
      booleanMode: 'new' | 'union' | 'cut' | 'intersect';
      targetBodyId?: string;
      keepTools?: boolean;
    }
  | {
      id: string;
      name: string;
      suppressed: boolean;
      kind: 'cylinder';
      bodyName: string;
      color: string;
      diameterExpr: string;
      heightExpr: string;
      posXExpr: string;
      posYExpr: string;
      posZExpr: string;
      axis: 'Z' | 'X' | 'Y';
      booleanMode: 'new' | 'union' | 'cut' | 'intersect';
      targetBodyId?: string;
      keepTools?: boolean;
    }
  | {
      id: string;
      name: string;
      suppressed: boolean;
      kind: 'sphere';
      bodyName: string;
      color: string;
      diameterExpr: string;
      posXExpr: string;
      posYExpr: string;
      posZExpr: string;
      booleanMode: 'new' | 'union' | 'cut' | 'intersect';
      targetBodyId?: string;
      keepTools?: boolean;
    }
  | {
      id: string;
      name: string;
      suppressed: boolean;
      kind: 'torus';
      bodyName: string;
      color: string;
      majorDiameterExpr: string;
      tubeDiameterExpr: string;
      posXExpr: string;
      posYExpr: string;
      posZExpr: string;
      booleanMode: 'new' | 'union' | 'cut' | 'intersect';
      targetBodyId?: string;
    }
  | {
      id: string;
      name: string;
      suppressed: boolean;
      kind: 'cone';
      bodyName: string;
      color: string;
      bottomDiameterExpr: string;
      topDiameterExpr: string;
      heightExpr: string;
      posXExpr: string;
      posYExpr: string;
      posZExpr: string;
      booleanMode: 'new' | 'union' | 'cut' | 'intersect';
      targetBodyId?: string;
    }
  | {
      id: string;
      name: string;
      suppressed: boolean;
      kind: 'extrude_sketch';
      bodyName: string;
      color: string;
      sketchId: string;
      distanceExpr: string;
      draftDegExpr?: string;
      symmetric: boolean;
      booleanMode: 'new' | 'union' | 'cut' | 'intersect';
      targetBodyId?: string;
      keepTools?: boolean;
    }
  | {
      id: string;
      name: string;
      suppressed: boolean;
      kind: 'revolve_sketch';
      bodyName: string;
      color: string;
      sketchId: string;
      angleDegExpr: string;
      axis: 'X' | 'Z';
    }
  | {
      id: string;
      name: string;
      suppressed: boolean;
      kind: 'loft_sketches';
      bodyName: string;
      color: string;
      sketchIdA: string;
      sketchIdB: string;
      ruled: boolean;
      booleanMode: 'new' | 'union' | 'cut' | 'intersect';
      targetBodyId?: string;
    }
  | {
      id: string;
      name: string;
      suppressed: boolean;
      kind: 'pipe_sweep';
      bodyName: string;
      color: string;
      sketchId: string;
      outerDiameterExpr: string;
      wallThicknessExpr: string;
    }
  | {
      id: string;
      name: string;
      suppressed: boolean;
      kind: 'transform_body';
      targetBodyId: string;
      moveXExpr: string;
      moveYExpr: string;
      moveZExpr: string;
      rotXDegExpr: string;
      rotYDegExpr: string;
      rotZDegExpr: string;
      scaleFactorExpr: string;
      copyBody: boolean;
    }
  | {
      id: string;
      name: string;
      suppressed: boolean;
      kind: 'fillet';
      targetBodyId: string;
      edgeIndices: number[];
      radiusExpr: string;
    }
  | {
      id: string;
      name: string;
      suppressed: boolean;
      kind: 'chamfer';
      targetBodyId: string;
      edgeIndices: number[];
      distanceExpr: string;
    }
  | {
      id: string;
      name: string;
      suppressed: boolean;
      kind: 'shell';
      targetBodyId: string;
      faceIndices: number[];
      thicknessExpr: string;
    }
  | {
      id: string;
      name: string;
      suppressed: boolean;
      kind: 'offset_face';
      targetBodyId: string;
      faceIndex: number;
      distanceExpr: string;
    }
  | {
      id: string;
      name: string;
      suppressed: boolean;
      kind: 'draft_faces';
      targetBodyId: string;
      angleDegExpr: string;
      neutralPlane: 'XY' | 'XZ' | 'YZ';
    }
  | {
      id: string;
      name: string;
      suppressed: boolean;
      kind: 'boolean';
      mode: 'union' | 'cut' | 'intersect';
      targetBodyId: string;
      toolBodyId: string;
      keepTools: boolean;
    }
  | {
      id: string;
      name: string;
      suppressed: boolean;
      kind: 'split_body';
      targetBodyId: string;
      plane: 'XY' | 'XZ' | 'YZ';
      offsetExpr: string;
      keepBoth: boolean;
    }
  | {
      id: string;
      name: string;
      suppressed: boolean;
      kind: 'mirror';
      targetBodyId: string;
      plane: 'XY' | 'XZ' | 'YZ';
      mergeUnion: boolean;
    }
  | {
      id: string;
      name: string;
      suppressed: boolean;
      kind: 'linear_pattern';
      targetBodyId: string;
      countX: number;
      spacingXExpr: string;
      countY: number;
      spacingYExpr: string;
      mergeUnion: boolean;
    }
  | {
      id: string;
      name: string;
      suppressed: boolean;
      kind: 'circular_pattern';
      targetBodyId: string;
      count: number;
      totalAngleDegExpr: string;
      radiusOffsetExpr: string;
      mergeUnion: boolean;
    }
  | {
      id: string;
      name: string;
      suppressed: boolean;
      kind: 'imported_brep';
      bodyName: string;
      color: string;
      format: 'step' | 'stl';
      fileContentBase64: string;
    };

export interface EvaluatedBodyMesh {
  bodyId: string;
  name: string;
  color: string;
  visible: boolean;
  vertices: Float32Array;
  normals: Float32Array;
  triangles: Uint32Array;
  faceGroups: {
    start: number;
    count: number;
    faceId: number;
    center: [number, number, number];
    normal: [number, number, number];
    areaMm2: number;
  }[];
  edgeLines: Float32Array;
  edgeGroups: {
    start: number;
    count: number;
    edgeId: number;
    midpoint: [number, number, number];
    lengthMm: number;
  }[];
  vertexPoints: { vertexId: number; position: [number, number, number] }[];
  bbox: { min: [number, number, number]; max: [number, number, number] };
  centerOfGravity: [number, number, number];
  volumeMm3: number;
}

export interface StudioSurfacePreset {
  id: string;
  nameEn: string;
  nameRu: string;
  colorHex: string;
  roughness: number;
  metalness: number;
}

export const STUDIO_SURFACES: StudioSurfacePreset[] = [
  {
    id: 'anodized_graphite',
    nameEn: 'Anodized Aluminum',
    nameRu: 'Матовый алюминий',
    colorHex: '#9ea4ad',
    roughness: 0.32,
    metalness: 0.78,
  },
  {
    id: 'titanium_dark',
    nameEn: 'Dark Titanium',
    nameRu: 'Тёмный титан',
    colorHex: '#6c717a',
    roughness: 0.36,
    metalness: 0.82,
  },
  {
    id: 'machined_brass',
    nameEn: 'Machined Brass',
    nameRu: 'Точёная латунь',
    colorHex: '#d4a853',
    roughness: 0.26,
    metalness: 0.88,
  },
  {
    id: 'warm_ceramic',
    nameEn: 'Industrial Clay',
    nameRu: 'Скульптурная глина',
    colorHex: '#cfc9be',
    roughness: 0.68,
    metalness: 0.06,
  },
  {
    id: 'ember_polymer',
    nameEn: 'Amber Engineering Polymer',
    nameRu: 'Инженерный полимер',
    colorHex: '#d97706',
    roughness: 0.44,
    metalness: 0.12,
  },
];

export interface CadDocumentTab {
  id: string;
  title: string;
  surfaceId: string;
  directMode: boolean;
  rollbackIndex: number;
  parameters: ParameterRow[];
  sketches: Sketch2DDocument[];
  features: CadFeature[];
  dirty: boolean;
}
