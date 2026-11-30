import React from 'react';
import {
  Box,
  Circle,
  Columns2,
  Combine,
  CornerUpRight,
  Cylinder,
  Layers,
  Maximize2,
  MoveVertical,
  PenTool,
  Scissors,
  X,
} from 'lucide-react';
import { DICTIONARY } from '../i18n/strings';
import { useStudioStore } from '../store/useStudioStore';

export const RadialOptionWheel: React.FC = () => {
  const pos = useStudioStore((s) => s.radialMenuPos);
  const setRadialMenuPos = useStudioStore((s) => s.setRadialMenuPos);
  const setActiveTool = useStudioStore((s) => s.setActiveTool);
  const openOperationDialog = useStudioStore((s) => s.openOperationDialog);
  const startSketch = useStudioStore((s) => s.startSketchOnPlaneOrSelection);
  const locale = useStudioStore((s) => s.locale);
  const t = DICTIONARY[locale];

  if (!pos) return null;

  const closeAnd = (fn: () => void) => () => {
    setRadialMenuPos(null);
    fn();
  };

  const items = [
    { label: t.toolBox, key: 'B', icon: Box, run: closeAnd(() => setActiveTool('draw_box')) },
    { label: t.toolCylinder, key: 'Y', icon: Cylinder, run: closeAnd(() => setActiveTool('draw_cylinder')) },
    { label: t.toolSketchPlane, key: 'S', icon: PenTool, run: closeAnd(() => startSketch()) },
    { label: t.toolExtrude, key: 'E', icon: MoveVertical, run: closeAnd(() => openOperationDialog('extrude')) },
    { label: t.toolFillet, key: 'F', icon: Circle, run: closeAnd(() => openOperationDialog('fillet')) },
    { label: t.toolChamfer, key: 'C', icon: CornerUpRight, run: closeAnd(() => openOperationDialog('chamfer')) },
    { label: t.toolPushPull, key: 'Q', icon: Maximize2, run: closeAnd(() => openOperationDialog('offset_face')) },
    { label: t.toolShell, key: 'H', icon: Layers, run: closeAnd(() => openOperationDialog('shell')) },
    { label: t.toolBoolean, key: 'A', icon: Combine, run: closeAnd(() => openOperationDialog('boolean')) },
    { label: t.toolSplit, key: 'K', icon: Scissors, run: closeAnd(() => openOperationDialog('split_body')) },
    { label: t.toolMirror, key: 'M', icon: Columns2, run: closeAnd(() => openOperationDialog('mirror')) },
  ];

  const radius = 124;

  return (
    <div
      onClick={() => setRadialMenuPos(null)}
      className="fixed inset-0 z-50 bg-black/15"
    >
      <div
        style={{ left: pos.x, top: pos.y }}
        onClick={(e) => e.stopPropagation()}
        className="fixed -translate-x-1/2 -translate-y-1/2 w-0 h-0"
      >
        <button
          onClick={() => setRadialMenuPos(null)}
          className="absolute -translate-x-1/2 -translate-y-1/2 w-10 h-10 rounded-full tactile-island flex items-center justify-center text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
        >
          <X size={16} strokeWidth={1.5} />
        </button>

        {items.map((item, idx) => {
          const angle = (idx / items.length) * Math.PI * 2 - Math.PI / 2;
          const x = Math.cos(angle) * radius;
          const y = Math.sin(angle) * radius;
          const Icon = item.icon;
          return (
            <button
              key={item.key}
              onClick={item.run}
              style={{ left: x, top: y }}
              className="absolute -translate-x-1/2 -translate-y-1/2 h-8 px-3 rounded-[8px] tactile-island hover:border-[var(--accent)] flex items-center gap-1.5 whitespace-nowrap text-[12px] text-[var(--text-primary)] transition-[border-color,transform] hover:scale-[1.03]"
            >
              <Icon size={14} strokeWidth={1.5} className="text-[var(--accent)]" />
              <span>{item.label}</span>
              <span className="font-mono-num text-[10px] text-[var(--text-muted)]">{item.key}</span>
            </button>
          );
        })}
      </div>
    </div>
  );
};
