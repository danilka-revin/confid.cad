import React from 'react';
import {
  Box,
  Circle,
  CircleDashed,
  Columns2,
  Combine,
  Cone,
  Copy,
  CornerUpRight,
  Cylinder,
  Disc,
  GitMerge,
  Layers,
  Maximize2,
  MousePointer,
  Move,
  MoveVertical,
  PenTool,
  RotateCw,
  Scissors,
  Sliders,
  Spline,
  Trash2,
} from 'lucide-react';
import { DICTIONARY } from '../i18n/strings';
import { useStudioStore } from '../store/useStudioStore';
import type { InteractiveTool } from '../types/cad';
import { Keycap } from './Keycap';

export const LeftModelingRail: React.FC = () => {
  const locale = useStudioStore((s) => s.locale);
  const t = DICTIONARY[locale];

  const activeTool = useStudioStore((s) => s.activeTool);
  const setActiveTool = useStudioStore((s) => s.setActiveTool);
  const selectionFilter = useStudioStore((s) => s.selectionFilter);
  const setSelectionFilter = useStudioStore((s) => s.setSelectionFilter);
  const activeSketchId = useStudioStore((s) => s.activeSketchId);
  const sketchDrawMode = useStudioStore((s) => s.sketchDrawMode);
  const setSketchDrawMode = useStudioStore((s) => s.setSketchDrawMode);
  const startSketch = useStudioStore((s) => s.startSketchOnPlaneOrSelection);
  const finishActiveSketch = useStudioStore((s) => s.finishActiveSketch);
  const openOperationDialog = useStudioStore((s) => s.openOperationDialog);
  const duplicateSelectedBody = useStudioStore((s) => s.duplicateSelectedBody);
  const deleteSelectedEntity = useStudioStore((s) => s.deleteSelectedEntity);
  const setParametersModalOpen = useStudioStore((s) => s.setParametersModalOpen);

  const selectGroup: {
    id: InteractiveTool;
    label: string;
    key: string;
    icon: React.ComponentType<{ size?: number; strokeWidth?: number; className?: string }>;
  }[] = [
    { id: 'select', label: t.toolSelect, key: 'V', icon: MousePointer },
    { id: 'move', label: t.toolMove, key: 'G', icon: Move },
    { id: 'rotate', label: t.toolRotate, key: 'R', icon: RotateCw },
  ];

  const primitiveGroup: {
    id: InteractiveTool;
    label: string;
    key: string;
    icon: React.ComponentType<{ size?: number; strokeWidth?: number; className?: string }>;
  }[] = [
    { id: 'draw_box', label: t.toolBox, key: 'B', icon: Box },
    { id: 'draw_cylinder', label: t.toolCylinder, key: 'Y', icon: Cylinder },
    { id: 'draw_sphere', label: t.toolSphere, key: 'O', icon: Circle },
    { id: 'draw_torus', label: t.toolTorus, key: 'T', icon: Disc },
    { id: 'draw_cone', label: t.toolCone, key: 'N', icon: Cone },
  ];

  const featureGroup = [
    { id: 'extrude' as const, label: t.toolExtrude, key: 'E', icon: MoveVertical },
    { id: 'revolve' as const, label: t.toolRevolve, key: 'W', icon: RotateCw },
    { id: 'loft' as const, label: t.toolLoft, key: 'L', icon: GitMerge },
    { id: 'pipe' as const, label: t.toolPipe, key: 'U', icon: Spline },
  ];

  const modifyGroup = [
    { id: 'fillet' as const, label: t.toolFillet, key: 'F', icon: Circle },
    { id: 'chamfer' as const, label: t.toolChamfer, key: 'C', icon: CornerUpRight },
    { id: 'offset_face' as const, label: t.toolPushPull, key: 'Q', icon: Maximize2 },
    { id: 'shell' as const, label: t.toolShell, key: 'H', icon: Layers },
    { id: 'draft' as const, label: t.toolDraft, key: 'D', icon: Sliders },
  ];


  const boolGroup = [
    { id: 'boolean' as const, label: t.toolBoolean, key: 'A', icon: Combine },
    { id: 'split_body' as const, label: t.toolSplit, key: 'K', icon: Scissors },
    { id: 'mirror' as const, label: t.toolMirror, key: 'M', icon: Columns2 },
    { id: 'linear_pattern' as const, label: t.toolLinearPat, key: 'J', icon: Copy },
    { id: 'circular_pattern' as const, label: t.toolCircularPat, key: 'P', icon: Disc },
  ];

  return (
    <aside className="pointer-events-auto tactile-island rounded-[12px] w-[204px] max-h-full p-2 flex flex-col gap-2.5 overflow-y-auto shrink-0">
      {activeSketchId ? (
        <>
          <div className="flex items-center justify-between px-1.5">
            <span className="text-[10px] font-medium uppercase tracking-wide text-[var(--positive)]">{t.sketchToolsTitle}</span>
            <span className="text-[10px] text-[var(--text-muted)]">{t.sketchModeLabel}</span>
          </div>
          <div className="grid grid-cols-2 gap-1 p-1 rounded-[8px] bg-[var(--bg-deepest)] border border-[var(--border-hairline)]">
            {(['add', 'cut'] as const).map((mode) => (
              <button key={mode} onClick={() => setSketchDrawMode(mode)} className={`h-7 rounded-[5px] text-[11px] ${sketchDrawMode === mode ? 'bg-[var(--positive)]/20 text-[var(--positive)] font-medium' : 'text-[var(--text-secondary)] hover:bg-[var(--bg-raised)]'}`}>
                {mode === 'add' ? t.sketchAddMode : t.sketchCutMode}
              </button>
            ))}
          </div>
          <div className="flex flex-col gap-1">
            {([
              { id: 'sketch_select' as const, label: t.toolSelect, key: 'V', icon: MousePointer },
              { id: 'sketch_line' as const, label: t.toolSketchLine, key: '1', icon: Move },
              { id: 'sketch_arc' as const, label: t.toolSketchArc, key: '7', icon: CircleDashed },
              { id: 'sketch_ellipse' as const, label: t.toolSketchEllipse, key: '8', icon: Disc },
              { id: 'sketch_rect' as const, label: t.toolDrawRect, key: '2', icon: Box },
              { id: 'sketch_circle' as const, label: t.toolDrawCircle, key: '3', icon: Circle },
              { id: 'sketch_slot' as const, label: t.toolDrawSlot, key: '4', icon: Disc },
              { id: 'sketch_polygon' as const, label: t.toolDrawPolygon, key: '5', icon: Columns2 },
              { id: 'sketch_polyline' as const, label: t.toolDrawLine, key: '6', icon: Spline },
            ]).map((tool) => {
              const Icon = tool.icon;
              const active = activeTool === tool.id;
              return <button key={tool.id} onClick={() => setActiveTool(tool.id)} title={`${tool.label} (${tool.key})`} className={`h-8 px-2.5 rounded-[7px] flex items-center justify-between gap-2 text-[12px] ${active ? 'bg-[var(--positive)]/20 text-[var(--positive)] border border-[var(--positive)]/40 font-medium' : 'text-[var(--text-primary)] hover:bg-[var(--bg-raised)] border border-transparent'}`}><span className="flex min-w-0 items-center gap-2"><Icon size={14} strokeWidth={1.5} /><span className="truncate">{tool.label}</span></span><Keycap shortcut={tool.key} /></button>;
            })}
          </div>
          <button onClick={finishActiveSketch} className="h-8 rounded-[7px] bg-[var(--positive)] text-[#08140d] font-medium text-[11px]">{t.finishSketch}</button>
        </>
      ) : (
      <>
      {/* Topology Selection Modes (1–4) */}
      <div className="grid grid-cols-4 gap-1 p-1 rounded-[8px] bg-[var(--bg-deepest)] border border-[var(--border-hairline)]">
        {(
          [
            { id: 'vertex', label: t.selVertex, key: '1' },
            { id: 'edge', label: t.selEdge, key: '2' },
            { id: 'face', label: t.selFace, key: '3' },
            { id: 'body', label: t.selBody, key: '4' },
          ] as const
        ).map((f) => {
          const active = selectionFilter === f.id && activeTool === 'select';
          return (
            <button
              key={f.id}
              onClick={() => setSelectionFilter(f.id)}
              title={`${f.label} (${f.key})`}
              className={`h-7 rounded-[5px] flex flex-col items-center justify-center text-[10px] leading-none transition-colors ${
                active
                  ? 'bg-[var(--accent)] text-[var(--accent-ink)] font-medium'
                  : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
              }`}
            >
              <span>{f.label}</span>
            </button>
          );
        })}
      </div>

      {/* Group 1: Select, Gizmo Move, Gizmo Rotate */}
      <div className="flex flex-col gap-1">
        <span className="px-1.5 text-[10px] text-[var(--text-muted)]">{t.catSelectTransform}</span>
        {selectGroup.map((item) => {
          const Icon = item.icon;
          const isAct = activeTool === item.id;
          return (
            <button
              key={item.id}
              onClick={() => setActiveTool(item.id)}
              className={`h-8 px-2.5 rounded-[7px] flex items-center justify-between text-[12px] transition-colors ${
                isAct
                  ? 'bg-[var(--accent-soft)] text-[var(--accent)] border border-[var(--accent-border)]'
                  : 'hover:bg-[var(--bg-raised)] text-[var(--text-primary)] border border-transparent'
              }`}
            >
              <span className="flex items-center gap-2 truncate">
                <Icon size={15} strokeWidth={1.5} />
                <span className="truncate">{item.label}</span>
              </span>
              <Keycap shortcut={item.key} />
            </button>
          );
        })}
      </div>

      <div className="h-[1px] bg-[var(--border-hairline)]" />

      {/* Start a sketch from a selected face or construction plane */}
      <div className="flex flex-col gap-1">
        <span className="px-1.5 text-[10px] text-[var(--text-muted)]">{t.catSketchCurves}</span>
        <button
          onClick={() => startSketch()}
          className="h-8 px-2.5 rounded-[7px] tactile-control flex items-center justify-between text-[12px] text-[var(--text-primary)]"
        >
          <span className="flex items-center gap-2">
            <PenTool size={14} strokeWidth={1.5} className="text-[var(--positive)]" />
            <span>{t.toolSketchPlane}</span>
          </span>
          <Keycap shortcut="S" />
        </button>
      </div>

      <div className="h-[1px] bg-[var(--border-hairline)]" />

      {/* Group 3: Interactive 3D Primitives (Draw directly in viewport!) */}
      <div className="flex flex-col gap-1">
        <span className="px-1.5 text-[10px] text-[var(--text-muted)]">{t.catPrimitives}</span>
        <div className="grid grid-cols-2 gap-1">
          {primitiveGroup.map((item) => {
            const Icon = item.icon;
            const isAct = activeTool === item.id;
            return (
              <button
                key={item.id}
                onClick={() => setActiveTool(item.id)}
                title={`${item.label} (${item.key})`}
                className={`h-8 px-2 rounded-[7px] flex items-center justify-between text-[11px] transition-colors ${
                  isAct
                    ? 'bg-[var(--accent-soft)] text-[var(--accent)] border border-[var(--accent-border)]'
                    : 'tactile-control text-[var(--text-primary)]'
                }`}
              >
                <span className="flex min-w-0 items-center gap-1.5 truncate">
                  <Icon size={14} strokeWidth={1.5} />
                  <span className="truncate">{item.label}</span>
                </span>
                <Keycap shortcut={item.key} />
              </button>
            );
          })}
        </div>
      </div>

      <div className="h-[1px] bg-[var(--border-hairline)]" />

      {/* Sketch-driven solid features */}
      <div className="flex flex-col gap-1">
        <span className="px-1.5 text-[10px] text-[var(--text-muted)]">{t.catFeatures}</span>
        {featureGroup.map((op) => {
          const Icon = op.icon;
          return (
            <button
              key={op.id}
              onClick={() => openOperationDialog(op.id)}
              title={`${op.label} (${op.key})`}
              className="h-8 px-2.5 rounded-[7px] flex items-center justify-between text-[12px] text-[var(--text-primary)] hover:bg-[var(--bg-raised)] transition-colors"
            >
              <span className="flex items-center gap-2 truncate">
                <Icon size={14} strokeWidth={1.5} className="text-[var(--text-secondary)]" />
                <span className="truncate">{op.label}</span>
              </span>
              <Keycap shortcut={op.key} />
            </button>
          );
        })}
      </div>

      <div className="flex flex-col gap-1">
        <span className="px-1.5 text-[10px] text-[var(--text-muted)]">{t.catModifyBrep}</span>
        {modifyGroup.map((op) => {
          const Icon = op.icon;
          return (
            <button
              key={op.id}
              onClick={() => openOperationDialog(op.id)}
              title={`${op.label} (${op.key})`}
              className="h-8 px-2.5 rounded-[7px] flex items-center justify-between text-[12px] text-[var(--text-primary)] hover:bg-[var(--bg-raised)] transition-colors"
            >
              <span className="flex items-center gap-2 truncate">
                <Icon size={14} strokeWidth={1.5} className="text-[var(--text-secondary)]" />
                <span className="truncate">{op.label}</span>
              </span>
              <Keycap shortcut={op.key} />
            </button>
          );
        })}
      </div>

      <div className="h-[1px] bg-[var(--border-hairline)]" />

      {/* Booleans, split, mirror and patterns */}
      <div className="flex flex-col gap-1">
        <span className="px-1.5 text-[10px] text-[var(--text-muted)]">{t.catBooleansPatterns}</span>
        {boolGroup.map((op) => {
          const Icon = op.icon;
          return (
            <button
              key={op.id}
              onClick={() => openOperationDialog(op.id)}
              className="h-8 px-2.5 rounded-[7px] flex items-center justify-between text-[12px] text-[var(--text-primary)] hover:bg-[var(--bg-raised)] transition-colors"
            >
              <span className="flex items-center gap-2 truncate">
                <Icon size={14} strokeWidth={1.5} className="text-[var(--text-secondary)]" />
                <span className="truncate">{op.label}</span>
              </span>
              <Keycap shortcut={op.key} />
            </button>
          );
        })}

        <div className="grid grid-cols-3 gap-1 pt-1">
          <button
            onClick={duplicateSelectedBody}
            title={t.toolDuplicate}
            className="h-7 rounded-[6px] tactile-control flex items-center justify-center text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
          >
            <Copy size={13} />
          </button>
          <button
            onClick={() => setParametersModalOpen(true)}
            title={t.parametersFx}
            className="h-7 rounded-[6px] tactile-control flex items-center justify-center font-mono-num text-[11px] text-[var(--accent)]"
          >
            <Sliders size={12} className="mr-1" />
            fx
          </button>
          <button
            onClick={deleteSelectedEntity}
            title={t.toolDelete}
            className="h-7 rounded-[6px] tactile-control flex items-center justify-center text-[var(--text-secondary)] hover:text-[var(--negative)]"
          >
            <Trash2 size={13} />
          </button>
        </div>
      </div>
      </>
      )}
    </aside>
  );
};
