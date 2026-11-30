import React from 'react';
import { DICTIONARY } from '../i18n/strings';
import { useStudioStore } from '../store/useStudioStore';
import { STUDIO_SURFACES } from '../types/cad';
import { VernierScrubField } from './VernierScrubField';
import { SketchConstraintInspector } from './SketchConstraintInspector';

export const InspectorIsland: React.FC = () => {
  const locale = useStudioStore((s) => s.locale);
  const t = DICTIONARY[locale];

  const doc = useStudioStore((s) => s.document);
  const meshData = useStudioStore((s) => s.meshData);
  const kernelMeshes = useStudioStore((s) => s.meshes);
  const selectedEntity = useStudioStore((s) => s.selectedEntity);
  const activeSketchId = useStudioStore((s) => s.activeSketchId);
  const selectedFeatureId = useStudioStore((s) => s.selectedFeatureId);
  const updateFeatureFields = useStudioStore((s) => s.updateFeatureFields);
  const openOperationDialog = useStudioStore((s) => s.openOperationDialog);
  const sectionCutEnabled = useStudioStore((s) => s.sectionEnabled);
  const sectionCutZ = useStudioStore((s) => s.sectionOffsetMm);
  const setSectionCutZ = useStudioStore((s) => s.setSectionCutZ);
  const kernelBusy = useStudioStore((s) => s.kernelStatus === 'busy' || s.kernelStatus === 'booting');
  const kernelError = useStudioStore((s) => s.kernelError);

  const feat = doc.features.find(
    (f) => f.id === (selectedFeatureId ?? selectedEntity?.solidId)
  );
  const solid = meshData?.solids.find((s) => s.featureId === selectedEntity?.solidId);

  const selectedFaceGroup =
    solid && selectedEntity?.faceIndices.length
      ? solid.faceGroups.find((fg) => fg.faceIndex === selectedEntity.faceIndices[0])
      : undefined;

  const selectedEdgeGroup =
    solid && selectedEntity?.edgeIndices.length
      ? solid.edgeGroups.find((eg) => eg.edgeIndex === selectedEntity.edgeIndices[0])
      : undefined;
  const selectedVertex = selectedEntity?.kind === 'vertex' && selectedEntity.vertexIndex !== undefined
    ? kernelMeshes.find((item) => item.bodyId === selectedEntity.solidId)?.vertexPoints.find((vertex) => vertex.vertexId === selectedEntity.vertexIndex)
    : undefined;

  return (
    <aside className="pointer-events-auto tactile-island rounded-[12px] w-[276px] max-h-full flex flex-col overflow-hidden shrink-0">
      <div className="h-9 px-3 border-b border-[var(--border-hairline)] flex items-center justify-between shrink-0">
        <span className="text-[12px] font-medium text-[var(--text-primary)]">{t.inspector}</span>
        {kernelBusy ? (
          <span className="text-[11px] font-mono-num text-[var(--accent)]">OCCT...</span>
        ) : (
          selectedEntity && (
            <span className="font-mono-num text-[11px] text-[var(--accent)]">
              {selectedEntity.kind === 'vertex'
                ? `Vertex #${selectedEntity.vertexIndex}`
                : selectedEntity.kind === 'edge'
                  ? `${selectedEntity.edgeIndices.length} Edge${selectedEntity.edgeIndices.length === 1 ? '' : 's'}`
                  : selectedEntity.kind === 'face'
                    ? `${selectedEntity.faceIndices.length} Face${selectedEntity.faceIndices.length === 1 ? '' : 's'}`
                    : t.selBody}
            </span>
          )
        )}
      </div>

      <div className="p-3 flex flex-col gap-3.5 overflow-y-auto">
        {kernelError && (
          <div className="p-2 rounded-[7px] bg-[var(--negative)]/15 border border-[var(--negative)]/40 text-[11px] text-[var(--negative)]">
            {kernelError}
          </div>
        )}

        <SketchConstraintInspector />

        {/* Selected Sub-Shape Live Measurements + Context Actions */}
        {solid && !activeSketchId && (
          <div className="tactile-card rounded-[8px] p-2.5 flex flex-col gap-1.5">
            <div className="flex items-center justify-between text-[11px]">
              <span className="text-[var(--text-muted)]">{t.dimensionsLabel}</span>
              <span className="font-mono-num text-[var(--text-primary)]">
                {(solid.bbox[3] - solid.bbox[0]).toFixed(1)} × {(solid.bbox[4] - solid.bbox[1]).toFixed(1)} ×{' '}
                {(solid.bbox[5] - solid.bbox[2]).toFixed(1)} mm
              </span>
            </div>
            <div className="flex items-center justify-between text-[11px]">
              <span className="text-[var(--text-muted)]">{t.volumeLabel}</span>
              <span className="font-mono-num text-[var(--text-secondary)]">
                {(solid.volumeMm3 / 1000).toFixed(2)} cm³
              </span>
            </div>
            <div className="flex items-center justify-between text-[11px]">
              <span className="text-[var(--text-muted)]">{t.areaLabel}</span>
              <span className="font-mono-num text-[var(--text-secondary)]">
                {(solid.areaMm2 / 100).toFixed(2)} cm²
              </span>
            </div>

            {selectedFaceGroup && (
              <div className="pt-1.5 mt-1 border-t border-[var(--border-hairline)] flex items-center justify-between text-[11px]">
                <span className="text-[var(--accent)]">Face #{selectedFaceGroup.faceIndex}</span>
                <span className="font-mono-num">{selectedFaceGroup.areaMm2.toFixed(1)} mm²</span>
              </div>
            )}

            {selectedEdgeGroup && (
              <div className="pt-1.5 mt-1 border-t border-[var(--border-hairline)] flex items-center justify-between text-[11px]">
                <span className="text-[var(--accent)]">Edge #{selectedEdgeGroup.edgeIndex}</span>
                <span className="font-mono-num">{selectedEdgeGroup.lengthMm.toFixed(2)} mm</span>
              </div>
            )}

            {selectedVertex && (
              <div className="pt-1.5 mt-1 border-t border-[var(--border-hairline)] flex flex-col gap-1 text-[10px]">
                <span className="text-[var(--accent)]">Vertex #{selectedVertex.vertexId}</span>
                <span className="font-mono-num text-[var(--text-secondary)]">
                  X {selectedVertex.position[0].toFixed(2)} · Y {selectedVertex.position[1].toFixed(2)} · Z {selectedVertex.position[2].toFixed(2)} mm
                </span>
              </div>
            )}

            {/* Instant Context Shortcuts for Picked Sub-Shape */}
            {selectedEntity?.kind === 'edge' && (
              <div className="grid grid-cols-2 gap-1 pt-1">
                <button
                  onClick={() => openOperationDialog('fillet')}
                  className="h-7 rounded-[6px] bg-[var(--accent-soft)] text-[var(--accent)] text-[11px] font-medium"
                >
                  {t.toolFillet} (F)
                </button>
                <button
                  onClick={() => openOperationDialog('chamfer')}
                  className="h-7 rounded-[6px] tactile-control text-[11px] text-[var(--text-primary)]"
                >
                  {t.toolChamfer} (C)
                </button>
              </div>
            )}

            {selectedEntity?.kind === 'face' && (
              <div className="grid grid-cols-2 gap-1 pt-1">
                <button
                  onClick={() => openOperationDialog('offset_face')}
                  className="h-7 rounded-[6px] bg-[var(--accent-soft)] text-[var(--accent)] text-[11px] font-medium"
                >
                  {t.toolPushPull} (Q)
                </button>
                <button
                  onClick={() => openOperationDialog('shell')}
                  className="h-7 rounded-[6px] tactile-control text-[11px] text-[var(--text-primary)]"
                >
                  {t.toolShell} (H)
                </button>
              </div>
            )}
          </div>
        )}

        {/* Parametric Feature Live Editor */}
        {feat && !activeSketchId ? (
          <div className="flex flex-col gap-2.5">
            <div className="flex items-center justify-between">
              <input
                type="text"
                value={feat.name}
                onChange={(e) => updateFeatureFields(feat.id, { name: e.target.value })}
                className="bg-transparent text-[12px] font-medium text-[var(--text-primary)] outline-none border-b border-transparent focus:border-[var(--accent)]"
              />
              <span className="text-[10px] font-mono-num px-1.5 py-0.5 rounded bg-[var(--bg-raised)] text-[var(--text-muted)]">
                {feat.kind}
              </span>
            </div>

            {feat.kind === 'box' && (
              <>
                <VernierScrubField
                  label="Width X"
                  valueExpr={feat.widthExpr}
                  min={1}
                  onChange={(v) => updateFeatureFields(feat.id, { widthExpr: v })}
                />
                <VernierScrubField
                  label="Depth Y"
                  valueExpr={feat.depthExpr}
                  min={1}
                  onChange={(v) => updateFeatureFields(feat.id, { depthExpr: v })}
                />
                <VernierScrubField
                  label="Height Z"
                  valueExpr={feat.heightExpr}
                  min={1}
                  onChange={(v) => updateFeatureFields(feat.id, { heightExpr: v })}
                />
              </>
            )}

            {feat.kind === 'cylinder' && (
              <>
                <VernierScrubField
                  label="Radius R"
                  valueExpr={`(${feat.diameterExpr}) / 2`}
                  min={0.5}
                  onChange={(v) => updateFeatureFields(feat.id, { diameterExpr: `(${v}) * 2` })}
                />
                <VernierScrubField
                  label="Height Z"
                  valueExpr={feat.heightExpr}
                  min={1}
                  onChange={(v) => updateFeatureFields(feat.id, { heightExpr: v })}
                />
              </>
            )}

            {feat.kind === 'sphere' && (
              <VernierScrubField
                label="Radius R"
                valueExpr={`(${feat.diameterExpr}) / 2`}
                min={1}
                onChange={(v) => updateFeatureFields(feat.id, { diameterExpr: `(${v}) * 2` })}
              />
            )}

            {feat.kind === 'torus' && (
              <>
                <VernierScrubField
                  label="Major Radius"
                  valueExpr={feat.majorDiameterExpr}
                  min={2}
                  onChange={(v) => updateFeatureFields(feat.id, { majorDiameterExpr: `(${v}) * 2` })}
                />
                <VernierScrubField
                  label="Tube Radius"
                  valueExpr={feat.tubeDiameterExpr}
                  min={0.5}
                  onChange={(v) => updateFeatureFields(feat.id, { tubeDiameterExpr: `(${v}) * 2` })}
                />
              </>
            )}

            {feat.kind === 'cone' && (
              <>
                <VernierScrubField
                  label="Base Radius"
                  valueExpr={feat.bottomDiameterExpr}
                  min={1}
                  onChange={(v) => updateFeatureFields(feat.id, { bottomDiameterExpr: `(${v}) * 2` })}
                />
                <VernierScrubField
                  label="Top Radius"
                  valueExpr={feat.topDiameterExpr}
                  min={0}
                  onChange={(v) => updateFeatureFields(feat.id, { topDiameterExpr: `(${v}) * 2` })}
                />
                <VernierScrubField
                  label="Height Z"
                  valueExpr={feat.heightExpr}
                  min={1}
                  onChange={(v) => updateFeatureFields(feat.id, { heightExpr: v })}
                />
              </>
            )}

            {feat.kind === 'extrude_sketch' && (
              <VernierScrubField
                label="Distance"
                valueExpr={feat.distanceExpr}
                onChange={(v) => updateFeatureFields(feat.id, { distanceExpr: v })}
              />
            )}

            {feat.kind === 'revolve_sketch' && (
              <VernierScrubField
                label="Angle"
                unit="deg"
                valueExpr={feat.angleDegExpr}
                min={5}
                onChange={(v) => updateFeatureFields(feat.id, { angleDegExpr: v })}
              />
            )}

            {feat.kind === 'pipe_sweep' && (
              <VernierScrubField
                label="Outer Radius"
                valueExpr={feat.outerDiameterExpr}
                min={0.5}
                onChange={(v) => updateFeatureFields(feat.id, { outerDiameterExpr: `(${v}) * 2` })}
              />
            )}

            {feat.kind === 'fillet' && (
              <VernierScrubField
                label="Fillet Radius"
                valueExpr={feat.radiusExpr}
                min={0.2}
                step={0.25}
                onChange={(v) => updateFeatureFields(feat.id, { radiusExpr: v })}
              />
            )}

            {feat.kind === 'chamfer' && (
              <VernierScrubField
                label="Chamfer Distance"
                valueExpr={feat.distanceExpr}
                min={0.2}
                step={0.25}
                onChange={(v) => updateFeatureFields(feat.id, { distanceExpr: v })}
              />
            )}

            {feat.kind === 'shell' && (
              <VernierScrubField
                label="Wall Thickness"
                valueExpr={feat.thicknessExpr}
                min={0.4}
                step={0.25}
                onChange={(v) => updateFeatureFields(feat.id, { thicknessExpr: v })}
              />
            )}

            {feat.kind === 'offset_face' && (
              <VernierScrubField
                label="Offset Distance"
                valueExpr={feat.distanceExpr}
                step={0.5}
                onChange={(v) => updateFeatureFields(feat.id, { distanceExpr: v })}
              />
            )}

            {feat.kind === 'split_body' && (
              <VernierScrubField
                label="Plane Offset"
                valueExpr={feat.offsetExpr}
                step={1}
                onChange={(v) => updateFeatureFields(feat.id, { offsetExpr: v })}
              />
            )}

            {feat.kind === 'circular_pattern' && (
              <>
                <VernierScrubField
                  label="Count"
                  unit="×"
                  step={1}
                  min={2}
                  valueExpr={String(feat.count)}
                  onChange={(v) => updateFeatureFields(feat.id, { count: Math.max(2, Math.round(Number(v) || 2)) })}
                />
                <VernierScrubField
                  label="Radius"
                  valueExpr={feat.radiusOffsetExpr}
                  min={1}
                  onChange={(v) => updateFeatureFields(feat.id, { radiusOffsetExpr: v })}
                />
              </>
            )}

            {/* Surface Finish / Color Swatch Picker */}
            {'color' in feat && typeof feat.color === 'string' && (
              <div className="flex flex-col gap-1.5 pt-2 border-t border-[var(--border-hairline)]">
                <span className="text-[11px] text-[var(--text-muted)]">{t.surfaceFinish}</span>
                <div className="flex items-center gap-1.5 flex-wrap">
                  {STUDIO_SURFACES.map((surf) => (
                    <button
                      key={surf.id}
                      onClick={() => updateFeatureFields(feat.id, { color: surf.colorHex })}
                      title={locale === 'ru' ? surf.nameRu : surf.nameEn}
                      className={`w-6 h-6 rounded-full border transition-transform ${
                        feat.color === surf.colorHex
                          ? 'scale-110 border-[var(--accent)] ring-2 ring-[var(--accent)]/30'
                          : 'border-white/15 hover:scale-105'
                      }`}
                      style={{ backgroundColor: surf.colorHex }}
                    />
                  ))}
                </div>
              </div>
            )}
          </div>
        ) : (
          <div className="text-[12px] text-[var(--text-muted)] py-2">{t.noSelection}</div>
        )}

        {/* Section Cut Z Plane Slider when enabled */}
        {sectionCutEnabled && (
          <div className="pt-2 border-t border-[var(--border-hairline)] flex flex-col gap-1.5">
            <div className="flex items-center justify-between text-[11px]">
              <span className="text-[var(--accent)]">{t.sectionCut} Z</span>
              <span className="font-mono-num">{sectionCutZ.toFixed(1)} mm</span>
            </div>
            <input
              type="range"
              min={-100}
              max={150}
              step={1}
              value={sectionCutZ}
              onChange={(e) => setSectionCutZ(Number(e.target.value))}
              className="w-full accent-[var(--accent)]"
            />
          </div>
        )}
      </div>
    </aside>
  );
};
