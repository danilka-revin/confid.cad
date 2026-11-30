import React from 'react';
import { Box, Eye, EyeOff, History, Layers, PenTool, Plus, Sliders, Trash2 } from 'lucide-react';
import { DICTIONARY } from '../i18n/strings';
import { useStudioStore } from '../store/useStudioStore';

export const SceneOutlinerIsland: React.FC = () => {
  const locale = useStudioStore((s) => s.locale);
  const t = DICTIONARY[locale];
  const doc = useStudioStore((s) => s.document);
  const meshData = useStudioStore((s) => s.meshData);
  const hiddenFeatureIds = useStudioStore((s) => s.hiddenFeatureIds);
  const toggleFeatureVisibility = useStudioStore((s) => s.toggleFeatureVisibility);
  const selectedEntity = useStudioStore((s) => s.selectedEntity);
  const selectEntity = useStudioStore((s) => s.selectEntity);
  const selectedFeatureId = useStudioStore((s) => s.selectedFeatureId);
  const selectFeature = useStudioStore((s) => s.selectFeature);
  const activeSketchId = useStudioStore((s) => s.activeSketchId);
  const startSketch = useStudioStore((s) => s.startSketchOnPlaneOrSelection);
  const deleteSketch = useStudioStore((s) => s.deleteSketch);
  const deleteFeature = useStudioStore((s) => s.deleteFeature);
  const setParametersModalOpen = useStudioStore((s) => s.setParametersModalOpen);

  const solids = meshData?.solids ?? [];

  return (
    <aside className="pointer-events-auto tactile-island rounded-[12px] w-[240px] max-h-full flex flex-col overflow-hidden shrink-0">
      <div className="h-9 px-3 border-b border-[var(--border-hairline)] flex items-center justify-between shrink-0">
        <span className="text-[12px] font-medium text-[var(--text-primary)]">{t.sceneTree}</span>
        <button
          onClick={() => setParametersModalOpen(true)}
          className="h-6 px-2 rounded-[5px] tactile-control flex items-center gap-1 text-[11px] font-mono-num text-[var(--accent)]"
        >
          <Sliders size={11} />
          <span>fx ({doc.parameters.length})</span>
        </button>
      </div>

      <div className="p-2 flex flex-col gap-3 overflow-y-auto">
        {/* Solid Bodies */}
        <div className="flex flex-col gap-1">
          <div className="px-1.5 flex items-center justify-between text-[11px] text-[var(--text-muted)]">
            <span>{t.bodies}</span>
            <span className="font-mono-num">{solids.length}</span>
          </div>

          {solids.length === 0 && (
            <div className="px-2 py-2 rounded-[6px] bg-[var(--bg-deepest)]/60 text-[11px] text-[var(--text-muted)]">
              0 solids
            </div>
          )}

          {solids.map((solid) => {
            const hidden = hiddenFeatureIds.includes(solid.featureId);
            const isSelected = selectedEntity?.solidId === solid.featureId;
            return (
              <div
                key={solid.featureId}
                onClick={() => {
                  selectEntity({
                    kind: 'body',
                    solidId: solid.featureId,
                    faceIndices: [],
                    edgeIndices: [],
                  });
                  selectFeature(solid.featureId);
                }}
                className={`h-8 px-2 rounded-[6px] flex items-center justify-between gap-2 cursor-pointer transition-colors ${
                  isSelected
                    ? 'bg-[var(--accent-soft)] text-[var(--accent)] border border-[var(--accent-border)]'
                    : 'hover:bg-[var(--bg-raised)] text-[var(--text-primary)] border border-transparent'
                }`}
              >
                <div className="flex items-center gap-2 min-w-0">
                  <span
                    className="w-2.5 h-2.5 rounded-full shrink-0 border border-white/20"
                    style={{ backgroundColor: solid.color }}
                  />
                  <span className={`text-[12px] truncate ${hidden ? 'opacity-45' : ''}`}>
                    {solid.name}
                  </span>
                </div>
                <button
                  onClick={(e) => {
                    e.stopPropagation();
                    toggleFeatureVisibility(solid.featureId);
                  }}
                  className="text-[var(--text-muted)] hover:text-[var(--text-primary)]"
                >
                  {hidden ? <EyeOff size={13} /> : <Eye size={13} />}
                </button>
              </div>
            );
          })}
        </div>

        {/* 2D/3D Sketches */}
        <div className="flex flex-col gap-1">
          <div className="px-1.5 flex items-center justify-between text-[11px] text-[var(--text-muted)]">
            <span>{t.sketches}</span>
            <button
              onClick={() => startSketch('XY')}
              title="+ Sketch XY"
              className="text-[var(--text-secondary)] hover:text-[var(--accent)]"
            >
              <Plus size={13} />
            </button>
          </div>

          {doc.sketches.map((sk) => {
            const isAct = activeSketchId === sk.id;
            return (
              <div
                key={sk.id}
                onClick={() =>
                  useStudioStore.setState({
                    activeSketchId: sk.id,
                    activeTool: 'sketch_rect',
                  })
                }
                className={`h-8 px-2 rounded-[6px] flex items-center justify-between cursor-pointer group ${
                  isAct
                    ? 'bg-[var(--positive)]/15 text-[var(--positive)] border border-[var(--positive)]/40'
                    : 'hover:bg-[var(--bg-raised)] text-[var(--text-secondary)]'
                }`}
              >
                <div className="flex items-center gap-2 truncate">
                  <PenTool size={13} strokeWidth={1.5} className="text-[var(--positive)] shrink-0" />
                  <span className="text-[12px] truncate">{sk.name}</span>
                </div>
                <div className="flex items-center gap-1.5">
                  <span className="font-mono-num text-[10px] text-[var(--text-muted)]">{sk.plane}</span>
                  <button
                    onClick={(ev) => {
                      ev.stopPropagation();
                      deleteSketch(sk.id);
                    }}
                    className="opacity-0 group-hover:opacity-80 hover:text-[var(--negative)]"
                  >
                    <Trash2 size={11} />
                  </button>
                </div>
              </div>
            );
          })}
        </div>

        {/* Construction Workplanes (Click to immediately sketch on plane!) */}
        <div className="flex flex-col gap-1">
          <div className="px-1.5 text-[11px] text-[var(--text-muted)]">{t.planes}</div>
          {(
            [
              { pl: 'XY' as const, label: 'XY (Top · Z=0)' },
              { pl: 'XZ' as const, label: 'XZ (Front · Y=0)' },
              { pl: 'YZ' as const, label: 'YZ (Right · X=0)' },
            ]
          ).map(({ pl, label }) => (
            <button
              key={pl}
              onClick={() => startSketch(pl)}
              className="h-7 px-2 rounded-[6px] flex items-center justify-between text-[11px] text-[var(--text-secondary)] hover:bg-[var(--bg-raised)] hover:text-[var(--text-primary)]"
            >
              <span className="flex items-center gap-2">
                <Layers size={12} strokeWidth={1.5} className="text-[var(--text-muted)]" />
                <span>{label}</span>
              </span>
              <span className="text-[10px] font-mono-num text-[var(--positive)]">+Sketch</span>
            </button>
          ))}
        </div>

        {/* Parametric Feature Stack */}
        {doc.features.length > 0 && (
          <div className="flex flex-col gap-1 pt-2 border-t border-[var(--border-hairline)]">
            <div className="px-1.5 flex items-center justify-between text-[11px] text-[var(--text-muted)]">
              <span className="flex items-center gap-1">
                <History size={11} />
                <span>{t.history}</span>
              </span>
              <span className="font-mono-num">{doc.features.length}</span>
            </div>
            {doc.features.map((f, idx) => {
              const isSel = selectedFeatureId === f.id;
              return (
                <div
                  key={f.id}
                  onClick={() => selectFeature(f.id)}
                  className={`h-7 px-2 rounded-[5px] flex items-center justify-between text-[11px] cursor-pointer group ${
                    isSel
                      ? 'bg-[var(--bg-raised)] text-[var(--accent)] border border-[var(--accent-border)]'
                      : 'text-[var(--text-secondary)] hover:bg-[var(--bg-raised)]'
                  } ${f.suppressed ? 'opacity-40 line-through' : ''}`}
                >
                  <span className="truncate flex items-center gap-1.5">
                    <Box size={11} className="shrink-0 opacity-60" />
                    <span>{idx + 1}. {f.name}</span>
                  </span>
                  <button
                    onClick={(ev) => {
                      ev.stopPropagation();
                      deleteFeature(f.id);
                    }}
                    className="opacity-0 group-hover:opacity-80 hover:text-[var(--negative)]"
                  >
                    <Trash2 size={11} />
                  </button>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </aside>
  );
};
