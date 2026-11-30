import React from 'react';
import { Eye, EyeOff, FastForward, Rewind, Trash2, Zap } from 'lucide-react';
import { DICTIONARY } from '../i18n/strings';
import { useStudioStore } from '../store/useStudioStore';

export const ParametricTimelineBar: React.FC = () => {
  const doc = useStudioStore((s) => s.document);
  const locale = useStudioStore((s) => s.locale);
  const t = DICTIONARY[locale];
  const selectedFeatureId = useStudioStore((s) => s.selectedFeatureId);
  const selectFeature = useStudioStore((s) => s.selectFeature);
  const setRollbackIndex = useStudioStore((s) => s.setRollbackIndex);
  const toggleDirectMode = useStudioStore((s) => s.toggleDirectMode);
  const toggleSuppressFeature = useStudioStore((s) => s.toggleSuppressFeature);
  const deleteFeature = useStudioStore((s) => s.deleteFeature);
  const meshData = useStudioStore((s) => s.meshData);

  // Stay completely invisible on an empty canvas — zero bottom visual clutter!
  if (doc.features.length === 0) return null;

  const rollback = doc.directMode ? doc.features.length : doc.rollbackIndex;
  const featureErrors = meshData?.featureErrors ?? {};
  const evalMs = meshData?.evalMs ?? 0;

  return (
    <div className="pointer-events-auto tactile-island rounded-[10px] h-9 px-2.5 flex items-center gap-2 max-w-[640px]">
      <button
        onClick={toggleDirectMode}
        title="Toggle Parametric History vs History-Free Direct Mode"
        className={`h-6 px-2 rounded-[5px] flex items-center gap-1 text-[11px] shrink-0 ${
          doc.directMode
            ? 'bg-[var(--accent-soft)] text-[var(--accent)] border border-[var(--accent-border)]'
            : 'tactile-control text-[var(--text-secondary)]'
        }`}
      >
        <Zap size={12} strokeWidth={1.6} />
        <span>{doc.directMode ? t.directMode : t.timelineMode}</span>
      </button>

      {!doc.directMode && (
        <div className="flex items-center gap-0.5 shrink-0">
          <button
            onClick={() => setRollbackIndex(Math.max(0, rollback - 1))}
            disabled={rollback <= 0}
            className="w-6 h-6 rounded-[5px] tactile-control flex items-center justify-center text-[var(--text-secondary)] disabled:opacity-35"
          >
            <Rewind size={11} />
          </button>
          <button
            onClick={() => setRollbackIndex(doc.features.length)}
            disabled={rollback >= doc.features.length}
            className="w-6 h-6 rounded-[5px] tactile-control flex items-center justify-center text-[var(--text-secondary)] disabled:opacity-35"
          >
            <FastForward size={11} />
          </button>
        </div>
      )}

      <div className="flex items-center gap-1 overflow-x-auto py-0.5 max-w-[380px]">
        {doc.features.map((feat, idx) => {
          const isRolledOut = !doc.directMode && idx >= rollback;
          const isSelected = selectedFeatureId === feat.id;
          const err = featureErrors[feat.id];

          return (
            <div
              key={feat.id}
              onClick={() => selectFeature(feat.id)}
              title={err ? `Error: ${err}` : feat.name}
              className={`group h-6 px-2 rounded-[5px] flex items-center gap-1 text-[11px] cursor-pointer shrink-0 border transition-colors ${
                err
                  ? 'border-[var(--negative)] bg-[rgba(229,72,77,0.12)] text-[var(--negative)]'
                  : isSelected
                  ? 'border-[var(--accent-border)] bg-[var(--accent-soft)] text-[var(--accent)]'
                  : isRolledOut || feat.suppressed
                  ? 'border-transparent text-[var(--text-muted)] opacity-45 line-through'
                  : 'border-[var(--border-hairline)] bg-[var(--bg-raised)] text-[var(--text-primary)]'
              }`}
            >
              <span className="font-mono-num text-[10px] text-[var(--text-muted)]">{idx + 1}</span>
              <span className="max-w-[96px] truncate">{feat.name}</span>
              <button
                onClick={(e) => {
                  e.stopPropagation();
                  toggleSuppressFeature(feat.id);
                }}
                className="opacity-0 group-hover:opacity-100 text-[var(--text-muted)] hover:text-[var(--text-primary)]"
              >
                {feat.suppressed ? <EyeOff size={11} /> : <Eye size={11} />}
              </button>
              <button
                onClick={(e) => {
                  e.stopPropagation();
                  deleteFeature(feat.id);
                }}
                className="opacity-0 group-hover:opacity-100 text-[var(--text-muted)] hover:text-[var(--negative)]"
              >
                <Trash2 size={11} />
              </button>
            </div>
          );
        })}
      </div>

      <div className="pl-2 border-l border-[var(--border-hairline)] text-[10px] font-mono-num text-[var(--text-muted)] shrink-0">
        {evalMs}ms
      </div>
    </div>
  );
};
