import React, { useEffect, useState } from 'react';
import { analyzeSketch } from '../lib/sketchConstraints';
import { getThreePointArc } from '../lib/sketchGeometry';
import { DICTIONARY } from '../i18n/strings';
import { useStudioStore } from '../store/useStudioStore';
import type { SketchConstraintKind } from '../types/cad';

interface DimensionFieldProps {
  label: string;
  value: string;
  onCommit: (value: string) => void;
}

const DimensionField: React.FC<DimensionFieldProps> = ({ label, value, onCommit }) => {
  const [draft, setDraft] = useState(value);
  useEffect(() => setDraft(value), [value]);
  return (
    <label className="flex flex-col gap-1 text-[10px] text-[var(--text-muted)]">
      <span>{label}</span>
      <input
        value={draft}
        onChange={(event) => setDraft(event.target.value)}
        onBlur={() => { if (draft !== value) onCommit(draft); }}
        onKeyDown={(event) => {
          if (event.key === 'Enter') {
            (event.currentTarget as HTMLInputElement).blur();
          }
        }}
        className="h-7 w-full rounded-[5px] bg-[var(--bg-deepest)] border border-[var(--border-hairline)] px-2 font-mono-num text-[11px] text-[var(--text-primary)] outline-none focus:border-[var(--accent-border)]"
      />
    </label>
  );
};

export const SketchConstraintInspector: React.FC = () => {
  const locale = useStudioStore((state) => state.locale);
  const t = DICTIONARY[locale];
  const doc = useStudioStore((state) => state.document);
  const activeSketchId = useStudioStore((state) => state.activeSketchId);
  const selectedShapeId = useStudioStore((state) => state.selectedSketchShapeId);
  const upsertConstraint = useStudioStore((state) => state.upsertSketchConstraint);
  const removeConstraint = useStudioStore((state) => state.removeSketchConstraint);
  const updateSketchShape = useStudioStore((state) => state.updateSketchShape);
  const selectedShapeIds = useStudioStore((state) => state.selectedSketchShapeIds);
  const sketch = doc.sketches.find((item) => item.id === activeSketchId);
  if (!sketch) return null;

  const selectedShapes = sketch.shapes.filter((shape) => selectedShapeIds.includes(shape.id));
  const selectedShape = selectedShapes.length === 1 ? selectedShapes[0] : selectedShapes.length > 1 ? undefined : sketch.shapes.find((shape) => shape.id === selectedShapeId);
  const constraints = sketch.constraints ?? [];
  const selectedConstraints = constraints.filter((constraint) => constraint.shapeId === selectedShape?.id);
  const has = (kind: SketchConstraintKind) => selectedConstraints.some((constraint) => constraint.kind === kind);
  const vars = Object.fromEntries(doc.parameters.map((parameter) => [parameter.name, parameter.value]));
  const diagnostics = analyzeSketch(sketch, vars);
  const fixed = has('fixed');

  const toggle = (kind: SketchConstraintKind) => {
    if (!selectedShape) return;
    if (has(kind)) void removeConstraint(sketch.id, selectedShape.id, kind);
    else void upsertConstraint(sketch.id, selectedShape.id, kind);
  };
  const setDimension = (kind: SketchConstraintKind, value: string) => {
    if (selectedShape) void upsertConstraint(sketch.id, selectedShape.id, kind, value);
  };
  const setPolygonSides = (value: string) => {
    if (!selectedShape || selectedShape.kind !== 'polygon') return;
    const sides = Number(value);
    if (Number.isInteger(sides) && sides >= 3 && sides <= 64) {
      void updateSketchShape(sketch.id, selectedShape.id, { sides });
    }
  };
  const selectedLinePair = selectedShapes.length === 2 && selectedShapes.every((shape) => shape.kind === 'line');
  const selectedEndpointPair = selectedShapes.length === 2 && selectedShapes.every((shape) => shape.kind === 'line' || shape.kind === 'arc');
  const selectedLineArcPair = selectedShapes.length === 2 && selectedShapes.some((shape) => shape.kind === 'line') && selectedShapes.some((shape) => shape.kind === 'arc');
  const pairConstraint = (kind: SketchConstraintKind) => constraints.find((constraint) =>
    constraint.kind === kind && constraint.otherShapeId
      && ((constraint.shapeId === selectedShapes[0]?.id && constraint.otherShapeId === selectedShapes[1]?.id)
        || (constraint.shapeId === selectedShapes[1]?.id && constraint.otherShapeId === selectedShapes[0]?.id))
  );
  const togglePair = (kind: SketchConstraintKind) => {
    if (kind === 'coincident' && !selectedEndpointPair) return;
    if (kind === 'tangent' && !selectedLineArcPair) return;
    if (!['coincident', 'tangent'].includes(kind) && !selectedLinePair) return;
    const existing = pairConstraint(kind);
    if (existing) void removeConstraint(sketch.id, existing.shapeId, kind, existing.otherShapeId);
    else {
      const firstFixed = constraints.some((constraint) => constraint.shapeId === selectedShapes[0].id && constraint.kind === 'fixed');
      const secondFixed = constraints.some((constraint) => constraint.shapeId === selectedShapes[1].id && constraint.kind === 'fixed');
      if (firstFixed && secondFixed) return;
      const reference = secondFixed ? selectedShapes[1] : selectedShapes[0];
      const moving = secondFixed ? selectedShapes[0] : selectedShapes[1];
      void upsertConstraint(sketch.id, reference.id, kind, undefined, moving.id);
    }
  };

  const status = sketch.shapes.length === 0
    ? { label: t.emptySketch, className: 'text-[var(--text-muted)] bg-[var(--bg-raised)]' }
    : diagnostics.conflicts || diagnostics.invalidDimensions
      ? { label: t.constraintConflict, className: 'text-[var(--negative)] bg-[var(--negative)]/10' }
      : diagnostics.degreesOfFreedom === 0
        ? { label: t.fullyConstrained, className: 'text-[var(--positive)] bg-[var(--positive)]/10' }
        : { label: t.underConstrained, className: 'text-[var(--accent)] bg-[var(--accent-soft)]' };

  let lineLength = '';
  if (selectedShape?.kind === 'line') {
    lineLength = Math.hypot(selectedShape.end[0] - selectedShape.start[0], selectedShape.end[1] - selectedShape.start[1]).toFixed(2);
  }
  const currentLength = selectedConstraints.find((constraint) => constraint.kind === 'length')?.valueExpr ?? lineLength;
  const arcRadius = selectedShape?.kind === 'arc'
    ? getThreePointArc(selectedShape.start, selectedShape.mid, selectedShape.end)?.radius.toFixed(2) ?? ''
    : '';
  const currentRadius = selectedConstraints.find((constraint) => constraint.kind === 'radius')?.valueExpr ?? arcRadius;

  return (
    <section className="rounded-[8px] border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-2.5 flex flex-col gap-2">
      <div className="flex items-center justify-between gap-2">
        <span className="text-[11px] font-medium text-[var(--text-primary)]">{t.sketchStatus}</span>
        <span className={`rounded-full px-2 py-0.5 text-[9px] font-medium ${status.className}`}>{status.label}</span>
      </div>
      <div className="grid grid-cols-2 gap-1 text-[10px] font-mono-num text-[var(--text-secondary)]">
        <span>{t.dofLabel}</span><span className="text-right">{diagnostics.degreesOfFreedom}</span>
        <span>{t.constraintCountLabel}</span><span className="text-right">{diagnostics.constraintCount}</span>
      </div>
      {(selectedLinePair || selectedEndpointPair) && (
        <div className="border-t border-[var(--border-hairline)] pt-2 flex flex-col gap-2">
          <div className="text-[10px] text-[var(--text-muted)]">{t.sketchSelection}</div>
          <div className="grid grid-cols-2 gap-1">
            {(selectedLinePair
              ? ([
                ['coincident', t.coincidentConstraint],
                ['parallel', t.parallelConstraint],
                ['perpendicular', t.perpendicularConstraint],
                ['equal', t.equalConstraint],
              ] as const)
              : selectedLineArcPair
                ? ([['coincident', t.coincidentConstraint], ['tangent', t.tangentConstraint]] as const)
                : ([['coincident', t.coincidentConstraint]] as const)
            ).map(([kind, label]) => (
              <button key={kind} disabled={selectedShapes.every((shape) => constraints.some((constraint) => constraint.shapeId === shape.id && constraint.kind === 'fixed')) && !pairConstraint(kind)} onClick={() => togglePair(kind)} className={`h-7 rounded-[5px] text-[9px] disabled:opacity-40 ${pairConstraint(kind) ? 'bg-[var(--accent-soft)] text-[var(--accent)]' : 'tactile-control text-[var(--text-secondary)]'}`}>
                {label}
              </button>
            ))}
          </div>
        </div>
      )}
      {selectedShape && (
        <div className="border-t border-[var(--border-hairline)] pt-2 flex flex-col gap-2">
          <div className="text-[10px] text-[var(--text-muted)]">{t.sketchSelection}: {selectedShape.kind}</div>
          {selectedShape.kind === 'line' && (
            <>
              <div className="grid grid-cols-2 gap-1">
                <button onClick={() => toggle('horizontal')} className={`h-7 rounded-[5px] text-[10px] ${has('horizontal') ? 'bg-[var(--accent-soft)] text-[var(--accent)]' : 'tactile-control text-[var(--text-secondary)]'}`}>{t.addHorizontal}</button>
                <button onClick={() => toggle('vertical')} className={`h-7 rounded-[5px] text-[10px] ${has('vertical') ? 'bg-[var(--accent-soft)] text-[var(--accent)]' : 'tactile-control text-[var(--text-secondary)]'}`}>{t.addVertical}</button>
              </div>
              <DimensionField label={`${t.setLength} (mm)`} value={currentLength} onCommit={(value) => setDimension('length', value)} />
            </>
          )}
          {selectedShape.kind === 'rect' && (
            <div className="grid grid-cols-2 gap-1.5">
              <DimensionField label={`${t.setWidth} (mm)`} value={selectedShape.widthExpr} onCommit={(value) => setDimension('width', value)} />
              <DimensionField label={`${t.setHeight} (mm)`} value={selectedShape.heightExpr} onCommit={(value) => setDimension('height', value)} />
              <DimensionField label={`${t.setCornerRadius} (mm)`} value={selectedShape.cornerRadiusExpr} onCommit={(value) => setDimension('corner_radius', value)} />
            </div>
          )}
          {selectedShape.kind === 'circle' && (
            <DimensionField label={`${t.setDiameter} (mm)`} value={selectedShape.diameterExpr} onCommit={(value) => setDimension('diameter', value)} />
          )}
          {selectedShape.kind === 'ellipse' && (
            <div className="grid grid-cols-2 gap-1.5">
              <DimensionField label={`${t.setMajorDiameter} (mm)`} value={selectedShape.majorDiameterExpr} onCommit={(value) => setDimension('major_diameter', value)} />
              <DimensionField label={`${t.setMinorDiameter} (mm)`} value={selectedShape.minorDiameterExpr} onCommit={(value) => setDimension('minor_diameter', value)} />
            </div>
          )}
          {selectedShape.kind === 'polygon' && (
            <DimensionField label={t.setSides} value={String(selectedShape.sides)} onCommit={setPolygonSides} />
          )}
          {selectedShape.kind === 'arc' && (
            <DimensionField label={`${t.setRadius} (mm)`} value={currentRadius} onCommit={(value) => setDimension('radius', value)} />
          )}
          <button
            onClick={() => void updateSketchShape(sketch.id, selectedShape.id, { construction: !selectedShape.construction })}
            className={`h-7 rounded-[5px] text-[10px] ${selectedShape.construction ? 'bg-[var(--accent-soft)] text-[var(--accent)]' : 'tactile-control text-[var(--text-secondary)]'}`}
          >
            {selectedShape.construction ? t.regularGeometry : t.constructionGeometry}
          </button>
          {(selectedShape.kind === 'line' || selectedShape.kind === 'arc' || selectedShape.kind === 'ellipse' || selectedShape.kind === 'rect' || selectedShape.kind === 'circle') && (
            <button onClick={() => toggle('fixed')} className={`h-7 rounded-[5px] text-[10px] ${fixed ? 'bg-[var(--positive)]/15 text-[var(--positive)]' : 'tactile-control text-[var(--text-secondary)]'}`}>
              {fixed ? t.unfixGeometry : t.fixGeometry}
            </button>
          )}
        </div>
      )}
      {!selectedShape && !selectedEndpointPair && <p className="text-[10px] leading-relaxed text-[var(--text-muted)]">{selectedShapes.length === 1 ? t.relationHint : t.selectSketchHint}</p>}
    </section>
  );
};
