import React from 'react';
import { Check, Sparkles, X } from 'lucide-react';
import { DICTIONARY } from '../i18n/strings';
import { useStudioStore } from '../store/useStudioStore';
import type { BooleanMode } from '../store/useStudioStore';
import { VernierScrubField } from './VernierScrubField';

export const OperationHudPopover: React.FC = () => {
  const locale = useStudioStore((s) => s.locale);
  const t = DICTIONARY[locale];

  const activeTool = useStudioStore((s) => s.activeTool);
  const setActiveTool = useStudioStore((s) => s.setActiveTool);
  const creationSession = useStudioStore((s) => s.creationSession);
  const setCreationSession = useStudioStore((s) => s.setCreationSession);
  const commitCreationSession = useStudioStore((s) => s.commitCreationSession);

  const activeOp = useStudioStore((s) => s.activeOperation);
  const updateActiveOperation = useStudioStore((s) => s.updateActiveOperation);
  const commitActiveOperation = useStudioStore((s) => s.commitActiveOperation);
  const cancelActiveOperation = useStudioStore((s) => s.cancelActiveOperation);

  const activeSketchId = useStudioStore((s) => s.activeSketchId);
  const finishActiveSketch = useStudioStore((s) => s.finishActiveSketch);
  const openOperationDialog = useStudioStore((s) => s.openOperationDialog);
  const doc = useStudioStore((s) => s.document);
  const meshData = useStudioStore((s) => s.meshData);
  const selectedEntity = useStudioStore((s) => s.selectedEntity);
  const secondaryBodyId = useStudioStore((s) => s.secondaryBodyId);
  const setSecondaryBodyId = useStudioStore((s) => s.setSecondaryBodyId);

  const isDrawPrimitive = activeTool.startsWith('draw_');
  const activeSketch = activeSketchId ? doc.sketches.find((s) => s.id === activeSketchId) : null;

  // 1. Live Modal Operation Popover (Fillet, Chamfer, Extrude, Revolve, Shell, Push/Pull, Boolean, Loft, Pipe, Split, Pattern)
  if (activeOp) {
    const bodyList = meshData?.solids ?? [];
    return (
      <div className="pointer-events-auto tactile-island rounded-[12px] px-4 py-3 w-[340px] flex flex-col gap-3 shadow-xl border border-[var(--accent-border)]">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <span className="w-2 h-2 rounded-full bg-[var(--accent)]" />
            <span className="text-[13px] font-medium text-[var(--text-primary)]">{activeOp.title}</span>
          </div>
          <div className="flex items-center gap-1">
            <button
              onClick={commitActiveOperation}
              className="h-7 px-2.5 rounded-[6px] bg-[var(--accent)] text-[var(--accent-ink)] text-[11px] font-medium flex items-center gap-1"
            >
              <Check size={13} />
              <span>{t.applyEnter}</span>
            </button>
            <button
              onClick={cancelActiveOperation}
              className="w-7 h-7 rounded-[6px] tactile-control flex items-center justify-center text-[var(--text-secondary)]"
            >
              <X size={13} />
            </button>
          </div>
        </div>

        {/* Sketch selector for Extrude / Revolve / Pipe */}
        {(activeOp.kind === 'extrude' || activeOp.kind === 'revolve' || activeOp.kind === 'pipe') &&
          doc.sketches.length > 0 && (
            <div className="flex items-center justify-between text-[12px]">
              <span className="text-[var(--text-secondary)]">Sketch</span>
              <select
                value={activeOp.sketchId ?? doc.sketches[doc.sketches.length - 1]?.id}
                onChange={(e) => updateActiveOperation({ sketchId: e.target.value })}
                className="h-7 px-2 rounded-[6px] bg-[var(--bg-deepest)] border border-[var(--border-hairline)] text-[12px] text-[var(--text-primary)]"
              >
                {doc.sketches.map((sk) => (
                  <option key={sk.id} value={sk.id}>
                    {sk.name} ({sk.plane})
                  </option>
                ))}
              </select>
            </div>
          )}

        {/* Boolean Mode selector for Extrude or Boolean op */}
        {(activeOp.kind === 'extrude' || activeOp.kind === 'boolean') && (
          <div className="grid grid-cols-4 gap-1 p-1 rounded-[7px] bg-[var(--bg-deepest)] border border-[var(--border-hairline)]">
            {(
              [
                { id: 'new', label: t.boolNew },
                { id: 'union', label: t.boolUnion },
                { id: 'cut', label: t.boolCut },
                { id: 'intersect', label: t.boolIntersect },
              ] as { id: BooleanMode; label: string }[]
            )
              .filter((m) => (activeOp.kind === 'boolean' ? m.id !== 'new' : true))
              .map((m) => (
                <button
                  key={m.id}
                  onClick={() => updateActiveOperation({ booleanMode: m.id })}
                  className={`h-6 rounded-[5px] text-[11px] transition-colors ${
                    activeOp.booleanMode === m.id
                      ? 'bg-[var(--accent)] text-[var(--accent-ink)] font-medium'
                      : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                  }`}
                >
                  {m.label}
                </button>
              ))}
          </div>
        )}

        {(activeOp.kind === 'extrude' || activeOp.kind === 'boolean') && (
          <div className="flex items-center gap-2">
            {activeOp.kind === 'extrude' && (
              <button
                type="button"
                aria-pressed={activeOp.symmetric ?? false}
                onClick={() => updateActiveOperation({ symmetric: !activeOp.symmetric })}
                className={`h-7 px-2.5 rounded-[6px] text-[11px] ${activeOp.symmetric ? 'bg-[var(--accent-soft)] text-[var(--accent)] border border-[var(--accent-border)]' : 'tactile-control text-[var(--text-secondary)]'}`}
              >
                {t.symmetricFeature}
              </button>
            )}
            <button
              type="button"
              aria-pressed={activeOp.keepTools ?? false}
              onClick={() => updateActiveOperation({ keepTools: !activeOp.keepTools })}
              className={`h-7 px-2.5 rounded-[6px] text-[11px] ${activeOp.keepTools ? 'bg-[var(--accent-soft)] text-[var(--accent)] border border-[var(--accent-border)]' : 'tactile-control text-[var(--text-secondary)]'}`}
            >
              {t.keepTools}
            </button>
          </div>
        )}

        {/* Secondary tool body selector for Boolean */}
        {activeOp.kind === 'boolean' && bodyList.length >= 2 && (
          <div className="flex flex-col gap-1.5 text-[12px]">
            <div className="flex items-center justify-between">
              <span className="text-[var(--text-secondary)]">Target</span>
              <select
                value={activeOp.targetBodyId ?? bodyList[0]?.featureId}
                onChange={(e) => updateActiveOperation({ targetBodyId: e.target.value })}
                className="h-7 px-2 rounded-[6px] bg-[var(--bg-deepest)] border border-[var(--border-hairline)] text-[12px]"
              >
                {bodyList.map((b) => (
                  <option key={b.featureId} value={b.featureId}>
                    {b.name}
                  </option>
                ))}
              </select>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-[var(--text-secondary)]">Tool</span>
              <select
                value={secondaryBodyId ?? activeOp.secondaryBodyId ?? bodyList[1]?.featureId}
                onChange={(e) => {
                  setSecondaryBodyId(e.target.value);
                  updateActiveOperation({ secondaryBodyId: e.target.value });
                }}
                className="h-7 px-2 rounded-[6px] bg-[var(--bg-deepest)] border border-[var(--border-hairline)] text-[12px]"
              >
                {bodyList.map((b) => (
                  <option key={b.featureId} value={b.featureId}>
                    {b.name}
                  </option>
                ))}
              </select>
            </div>
          </div>
        )}

        {/* Plane / Axis selector for Mirror, Split, Revolve, Patterns */}
        {(activeOp.kind === 'mirror' || activeOp.kind === 'split_body' || activeOp.kind === 'draft') && (
          <div className="flex items-center justify-between text-[12px]">
            <span className="text-[var(--text-secondary)]">Plane</span>
            <div className="flex gap-1">
              {(['YZ', 'XZ', 'XY'] as const).map((pl) => (
                <button
                  key={pl}
                  onClick={() => updateActiveOperation({ plane: pl })}
                  className={`h-7 px-2.5 rounded-[5px] font-mono-num text-[11px] ${
                    activeOp.plane === pl
                      ? 'bg-[var(--accent)] text-[var(--accent-ink)]'
                      : 'tactile-control text-[var(--text-secondary)]'
                  }`}
                >
                  {pl}
                </button>
              ))}
            </div>
          </div>
        )}

        {(activeOp.kind === 'revolve' || activeOp.kind === 'circular_pattern') && (
          <div className="flex items-center justify-between text-[12px]">
            <span className="text-[var(--text-secondary)]">Axis</span>
            <div className="flex gap-1">
              {(['X', 'Y', 'Z'] as const).map((ax) => (
                <button
                  key={ax}
                  onClick={() => updateActiveOperation({ axis: ax })}
                  className={`h-7 px-2.5 rounded-[5px] font-mono-num text-[11px] ${
                    activeOp.axis === ax
                      ? 'bg-[var(--accent)] text-[var(--accent-ink)]'
                      : 'tactile-control text-[var(--text-secondary)]'
                  }`}
                >
                  {ax}
                </button>
              ))}
            </div>
          </div>
        )}

          {/* Primary Scrub Field */}
        {activeOp.kind !== 'boolean' && activeOp.kind !== 'loft' && (
          <VernierScrubField
            label={activeOp.primaryLabel}
            valueExpr={activeOp.primaryExpr}
            unit={activeOp.primaryLabel === 'Angle' ? 'deg' : activeOp.primaryLabel === 'Count' ? '×' : 'mm'}
            step={activeOp.kind === 'fillet' || activeOp.kind === 'chamfer' ? 0.5 : 1}
            min={
              activeOp.kind === 'offset_face' || activeOp.kind === 'split_body'
                ? -500
                : 0.2
            }
            onChange={(v) => updateActiveOperation({ primaryExpr: v })}
          />
        )}

        {activeOp.secondaryLabel && activeOp.secondaryExpr !== undefined && (
          <VernierScrubField
            label={activeOp.secondaryLabel}
            valueExpr={activeOp.secondaryExpr}
            unit={activeOp.secondaryLabel.includes('Count') ? '×' : activeOp.secondaryLabel === 'Angle' ? 'deg' : 'mm'}
            step={activeOp.secondaryLabel.includes('Count') ? 1 : 1}
            min={activeOp.secondaryLabel.includes('Count') ? 1 : 0}
            onChange={(v) => updateActiveOperation({ secondaryExpr: v })}
          />
        )}

        {activeOp.tertiaryLabel && activeOp.tertiaryExpr !== undefined && (
          <VernierScrubField
            label={activeOp.tertiaryLabel}
            valueExpr={activeOp.tertiaryExpr}
            unit={activeOp.tertiaryLabel.includes('Count') ? '×' : activeOp.tertiaryLabel.includes('Move') ? 'mm' : 'deg'}
            step={activeOp.tertiaryLabel.includes('Count') ? 1 : 0.5}
            min={activeOp.tertiaryLabel.includes('Count') ? 1 : 0}
            onChange={(v) => updateActiveOperation({ tertiaryExpr: v })}
          />
        )}

        {activeOp.quaternaryLabel && activeOp.quaternaryExpr !== undefined && (
          <VernierScrubField
            label={activeOp.quaternaryLabel}
            valueExpr={activeOp.quaternaryExpr}
            unit="×"
            step={1}
            min={1}
            onChange={(v) => updateActiveOperation({ quaternaryExpr: v })}
          />
        )}

        {selectedEntity && (selectedEntity.edgeIndices.length > 0 || selectedEntity.faceIndices.length > 0) && (
          <div className="text-[11px] font-mono-num text-[var(--text-muted)]">
            {selectedEntity.edgeIndices.length > 0 && `${selectedEntity.edgeIndices.length} edges selected · Shift+Click to add`}
            {selectedEntity.faceIndices.length > 0 && `${selectedEntity.faceIndices.length} faces selected · Shift+Click to add`}
          </div>
        )}
      </div>
    );
  }

  // 2. Interactive 3D Primitive Drawing HUD (Click-Move-Pull in Viewport)
  if (isDrawPrimitive) {
    const promptText = !creationSession
      ? t.promptClickBase
      : creationSession.step === 1
      ? t.promptDragSize
      : t.promptPullHeight;

    return (
      <div className="pointer-events-auto tactile-island rounded-[12px] px-4 py-2.5 flex items-center gap-3 shadow-lg border border-[var(--accent-border)]">
        <Sparkles size={15} className="text-[var(--accent)] shrink-0" />
        <div className="flex flex-col">
          <span className="text-[12px] font-medium text-[var(--text-primary)]">{promptText}</span>
          {creationSession && (
            <span className="text-[11px] font-mono-num text-[var(--accent)]">
              {creationSession.tool === 'draw_box'
                ? `${Math.abs(creationSession.currentPt[0] - creationSession.startPt[0]).toFixed(1)} × ${Math.abs(creationSession.currentPt[1] - creationSession.startPt[1]).toFixed(1)} × ${creationSession.heightMm.toFixed(1)} mm`
                : `R ${(Math.abs(creationSession.currentPt[0] - creationSession.startPt[0])).toFixed(1)} mm · H ${creationSession.heightMm.toFixed(1)} mm`}
            </span>
          )}
        </div>

        {/* Boolean Auto-mode when drawing directly onto an existing solid */}
        {creationSession && (
          <div className="flex items-center gap-1 ml-2">
            {(['new', 'union', 'cut'] as BooleanMode[]).map((bm) => (
              <button
                key={bm}
                onClick={() => setCreationSession({ ...creationSession, booleanMode: bm })}
                className={`h-6 px-2 rounded-[5px] text-[10px] ${
                  creationSession.booleanMode === bm
                    ? 'bg-[var(--accent)] text-[var(--accent-ink)] font-medium'
                    : 'tactile-control text-[var(--text-secondary)]'
                }`}
              >
                {bm === 'new' ? t.boolNew : bm === 'union' ? t.boolUnion : t.boolCut}
              </button>
            ))}
            <button
              onClick={commitCreationSession}
              className="h-7 px-2.5 rounded-[6px] bg-[var(--accent)] text-[var(--accent-ink)] text-[11px] font-medium"
            >
              OK
            </button>
          </div>
        )}

        <button
          onClick={() => {
            setCreationSession(null);
            setActiveTool('select');
          }}
          className="w-6 h-6 rounded-[5px] tactile-control flex items-center justify-center text-[var(--text-secondary)]"
        >
          <X size={12} />
        </button>
      </div>
    );
  }

  // 3. Active In-Place 3D Sketch Floating Bar
  if (activeSketch) {
    return (
      <div className="pointer-events-auto tactile-island rounded-[12px] px-4 py-2 flex items-center gap-3 border border-[var(--positive)]/50">
        <span className="w-2 h-2 rounded-full bg-[var(--positive)]" />
        <div className="flex flex-col">
          <span className="text-[12px] font-medium text-[var(--text-primary)]">
            {activeSketch.name} ({activeSketch.plane}) · {activeSketch.shapes.length} profiles
          </span>
          <span className="text-[11px] text-[var(--text-secondary)]">{t.promptSketchActive}</span>
        </div>
        {activeSketch.shapes.length > 0 && (
          <button
            onClick={() => {
              const sid = activeSketch.id;
              finishActiveSketch();
              openOperationDialog('extrude');
              updateActiveOperation({ sketchId: sid });
            }}
            className="h-7 px-3 rounded-[6px] bg-[var(--accent)] text-[var(--accent-ink)] text-[11px] font-medium"
          >
            {t.extrudeSketchNow}
          </button>
        )}
        <button
          onClick={finishActiveSketch}
          className="h-7 px-2.5 rounded-[6px] bg-[var(--positive)] text-[#08140d] text-[11px] font-medium"
        >
          {t.finishSketch}
        </button>
      </div>
    );
  }

  return null;
};
