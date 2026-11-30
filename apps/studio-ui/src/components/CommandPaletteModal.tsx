import React, { useEffect, useRef, useState } from 'react';
import { Search } from 'lucide-react';
import { DICTIONARY } from '../i18n/strings';
import { useStudioStore } from '../store/useStudioStore';
import { Keycap } from './Keycap';

export const CommandPaletteModal: React.FC = () => {
  const open = useStudioStore((s) => s.commandPaletteOpen);
  const setOpen = useStudioStore((s) => s.setCommandPaletteOpen);
  const setActiveTool = useStudioStore((s) => s.setActiveTool);
  const openOperationDialog = useStudioStore((s) => s.openOperationDialog);
  const startSketch = useStudioStore((s) => s.startSketchOnPlaneOrSelection);
  const activeSketchId = useStudioStore((s) => s.activeSketchId);
  const finishActiveSketch = useStudioStore((s) => s.finishActiveSketch);
  const setSketchDrawMode = useStudioStore((s) => s.setSketchDrawMode);
  const duplicateSelectedBody = useStudioStore((s) => s.duplicateSelectedBody);
  const setParametersModalOpen = useStudioStore((s) => s.setParametersModalOpen);
  const toggleTheme = useStudioStore((s) => s.toggleTheme);
  const toggleZenMode = useStudioStore((s) => s.toggleZenMode);
  const createNewEmptyPart = useStudioStore((s) => s.createNewEmptyPart);
  const locale = useStudioStore((s) => s.locale);
  const t = DICTIONARY[locale];

  const [query, setQuery] = useState('');
  const inputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (open) {
      setQuery('');
      setTimeout(() => inputRef.current?.focus(), 20);
    }
  }, [open]);

  if (!open) return null;

  const commands = [
    { id: 'new', label: t.newProject, key: 'Ctrl+N', run: () => createNewEmptyPart() },
    { id: 'box', label: `${t.toolBox} (Draw 3D Box)`, key: 'B', run: () => setActiveTool('draw_box') },
    { id: 'cyl', label: `${t.toolCylinder} (Draw 3D Cylinder)`, key: 'Y', run: () => setActiveTool('draw_cylinder') },
    { id: 'sph', label: `${t.toolSphere} (Draw 3D Sphere)`, key: 'O', run: () => setActiveTool('draw_sphere') },
    { id: 'tor', label: `${t.toolTorus} (Draw 3D Torus)`, key: 'T', run: () => setActiveTool('draw_torus') },
    { id: 'cone', label: `${t.toolCone} (Draw 3D Cone)`, key: 'N', run: () => setActiveTool('draw_cone') },
    { id: 'move', label: `${t.toolMove} (3D Gizmo)`, key: 'G', run: () => setActiveTool('move') },
    { id: 'rot', label: `${t.toolRotate} (3D Gizmo)`, key: 'R', run: () => setActiveTool('rotate') },
    { id: 'sketch', label: t.toolSketchPlane, key: 'S', run: () => startSketch() },
    ...(activeSketchId ? [
      { id: 'sk-select', label: t.sketchSelection, key: 'V', run: () => setActiveTool('sketch_select') },
      { id: 'sk-line', label: t.toolSketchLine, key: '1', run: () => setActiveTool('sketch_line') },
      { id: 'sk-arc', label: t.toolSketchArc, key: '7', run: () => setActiveTool('sketch_arc') },
      { id: 'sk-ellipse', label: t.toolSketchEllipse, key: '8', run: () => setActiveTool('sketch_ellipse') },
      { id: 'sk-rect', label: t.toolDrawRect, key: '2', run: () => setActiveTool('sketch_rect') },
      { id: 'sk-circle', label: t.toolDrawCircle, key: '3', run: () => setActiveTool('sketch_circle') },
      { id: 'sk-slot', label: t.toolDrawSlot, key: '4', run: () => setActiveTool('sketch_slot') },
      { id: 'sk-polygon', label: t.toolDrawPolygon, key: '5', run: () => setActiveTool('sketch_polygon') },
      { id: 'sk-polyline', label: t.toolDrawLine, key: '6', run: () => setActiveTool('sketch_polyline') },
      { id: 'sk-add', label: t.sketchAddMode, key: '', run: () => setSketchDrawMode('add') },
      { id: 'sk-cut', label: t.sketchCutMode, key: '', run: () => setSketchDrawMode('cut') },
      { id: 'sk-finish', label: t.finishSketch, key: 'Esc', run: () => finishActiveSketch() },
    ] : []),
    { id: 'extrude', label: t.toolExtrude, key: 'E', run: () => openOperationDialog('extrude') },
    { id: 'revolve', label: t.toolRevolve, key: 'W', run: () => openOperationDialog('revolve') },
    { id: 'loft', label: t.toolLoft, key: 'L', run: () => openOperationDialog('loft') },
    { id: 'pipe', label: t.toolPipe, key: 'U', run: () => openOperationDialog('pipe') },
    { id: 'fillet', label: t.toolFillet, key: 'F', run: () => openOperationDialog('fillet') },
    { id: 'chamfer', label: t.toolChamfer, key: 'C', run: () => openOperationDialog('chamfer') },
    { id: 'pushpull', label: t.toolPushPull, key: 'Q', run: () => openOperationDialog('offset_face') },
    { id: 'shell', label: t.toolShell, key: 'H', run: () => openOperationDialog('shell') },
    { id: 'draft', label: t.toolDraft, key: 'D', run: () => openOperationDialog('draft') },
    { id: 'bool', label: t.toolBoolean, key: 'A', run: () => openOperationDialog('boolean') },
    { id: 'split', label: t.toolSplit, key: 'K', run: () => openOperationDialog('split_body') },
    { id: 'mirror', label: t.toolMirror, key: 'M', run: () => openOperationDialog('mirror') },
    { id: 'lpat', label: t.toolLinearPat, key: 'J', run: () => openOperationDialog('linear_pattern') },
    { id: 'cpat', label: t.toolCircularPat, key: 'P', run: () => openOperationDialog('circular_pattern') },
    { id: 'dup', label: t.toolDuplicate, key: 'Ctrl+D', run: () => duplicateSelectedBody() },
    { id: 'fx', label: t.parametersFx, key: 'X', run: () => setParametersModalOpen(true) },
    { id: 'zen', label: t.zenMode, key: 'Tab', run: () => toggleZenMode() },
    { id: 'theme', label: 'Switch Dark Graphite / Light Drafting Theme', key: 'Theme', run: () => toggleTheme() },
  ];

  const filtered = commands.filter((c) =>
    c.label.toLowerCase().includes(query.trim().toLowerCase())
  );

  return (
    <div
      onClick={() => setOpen(false)}
      className="fixed inset-0 z-50 bg-black/45 flex items-start justify-center pt-20 p-4"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="tactile-island rounded-[12px] w-full max-w-[520px] overflow-hidden"
      >
        <div className="h-11 px-3.5 border-b border-[var(--border-hairline)] flex items-center gap-2.5">
          <Search size={16} strokeWidth={1.5} className="text-[var(--text-muted)]" />
          <input
            ref={inputRef}
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && filtered[0]) {
                setOpen(false);
                filtered[0].run();
              }
              if (e.key === 'Escape') setOpen(false);
            }}
            placeholder={t.commandPalettePlaceholder}
            className="w-full bg-transparent outline-none text-[13px] text-[var(--text-primary)]"
          />
          <Keycap shortcut="Esc" />
        </div>

        <div className="max-h-[340px] overflow-y-auto p-1.5 flex flex-col gap-0.5">
          {filtered.map((cmd) => (
            <button
              key={cmd.id}
              onClick={() => {
                setOpen(false);
                cmd.run();
              }}
              className="h-9 px-3 rounded-[8px] flex items-center justify-between text-[13px] text-[var(--text-primary)] hover:bg-[var(--bg-raised)] transition-colors text-left"
            >
              <span>{cmd.label}</span>
              <Keycap shortcut={cmd.key} />
            </button>
          ))}
        </div>
      </div>
    </div>
  );
};
