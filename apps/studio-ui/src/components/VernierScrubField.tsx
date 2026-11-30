import React, { useRef, useState } from 'react';
import { evaluateExpression, resolveParameters } from '../lib/expressions';
import { playMechanicalTick } from '../lib/sound';
import { useStudioStore } from '../store/useStudioStore';

interface VernierScrubFieldProps {
  label: string;
  valueExpr: string;
  unit?: string;
  step?: number;
  min?: number;
  onChange: (nextExpr: string) => void;
}

export const VernierScrubField: React.FC<VernierScrubFieldProps> = ({
  label,
  valueExpr,
  unit = 'mm',
  step = 0.5,
  min = -10000,
  onChange,
}) => {
  const doc = useStudioStore((s) => s.document);
  const soundEnabled = useStudioStore((s) => s.soundEnabled);
  const [scrubbing, setScrubbing] = useState(false);
  const [hudPos, setHudPos] = useState<{ x: number; y: number } | null>(null);
  const startRef = useRef<{ x: number; baseVal: number; lastWhole: number }>({
    x: 0,
    baseVal: 0,
    lastWhole: 0,
  });

  const { vars } = resolveParameters(doc.parameters);
  let evaluated = 0;
  let hasError = false;
  try {
    evaluated = evaluateExpression(valueExpr, vars);
  } catch {
    hasError = true;
  }

  const handleLabelPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    e.preventDefault();
    (e.currentTarget as HTMLDivElement).setPointerCapture(e.pointerId);
    setScrubbing(true);
    setHudPos({ x: e.clientX, y: e.clientY });
    startRef.current = {
      x: e.clientX,
      baseVal: Number.isFinite(evaluated) ? evaluated : 10,
      lastWhole: Math.round(evaluated),
    };
  };

  const handleLabelPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!scrubbing) return;
    setHudPos({ x: e.clientX, y: e.clientY });
    const dx = e.clientX - startRef.current.x;
    const mult = e.shiftKey ? 5 : e.altKey ? 0.05 : 1;
    const rawNext = Math.max(min, startRef.current.baseVal + (dx / 6) * step * mult);
    const rounded = Math.round(rawNext * 100) / 100;
    const whole = Math.round(rounded);
    if (whole !== startRef.current.lastWhole) {
      startRef.current.lastWhole = whole;
      playMechanicalTick(soundEnabled, 'step');
    }
    onChange(String(rounded));
  };

  const handleLabelPointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!scrubbing) return;
    (e.currentTarget as HTMLDivElement).releasePointerCapture(e.pointerId);
    setScrubbing(false);
    setHudPos(null);
  };

  const vernierOffsetPx = ((evaluated * 10) % 40 + 40) % 40;

  return (
    <div className="flex flex-col gap-1">
      <div className="flex items-center justify-between">
        <div
          onPointerDown={handleLabelPointerDown}
          onPointerMove={handleLabelPointerMove}
          onPointerUp={handleLabelPointerUp}
          title="Drag horizontally to scrub value (Shift ×5, Alt ×0.05)"
          className="text-[12px] text-[var(--text-secondary)] cursor-ew-resize flex items-center gap-1.5 hover:text-[var(--text-primary)]"
        >
          <span>{label}</span>
          <span className="text-[10px] text-[var(--text-muted)] font-mono-num">↔</span>
        </div>
        <span className="text-[11px] font-mono-num text-[var(--text-muted)]">
          {hasError ? 'expr?' : `= ${evaluated.toFixed(2)} ${unit}`}
        </span>
      </div>

      <div
        className={`flex items-center h-8 px-2.5 rounded-[6px] tactile-control ${
          hasError ? 'border-[var(--negative)]' : scrubbing ? 'border-[var(--accent)]' : ''
        }`}
      >
        <input
          type="text"
          value={valueExpr}
          onChange={(e) => onChange(e.target.value)}
          className="w-full bg-transparent outline-none font-mono-num text-[12px] text-[var(--text-primary)]"
          spellCheck={false}
        />
        <span className="text-[11px] font-mono-num text-[var(--text-muted)] ml-1.5">{unit}</span>
      </div>

      {scrubbing && hudPos && (
        <div
          style={{ left: hudPos.x + 16, top: hudPos.y - 34 }}
          className="fixed z-50 pointer-events-none tactile-island rounded-[8px] px-3 py-1.5 flex flex-col gap-1 min-w-[148px]"
        >
          <div className="flex items-center justify-between gap-3">
            <span className="text-[11px] text-[var(--text-secondary)]">{label}</span>
            <span className="text-[12px] font-mono-num font-medium text-[var(--accent)]">
              {evaluated.toFixed(2)} {unit}
            </span>
          </div>
          {/* Live analog micrometer vernier tick scale */}
          <div className="relative h-3 overflow-hidden rounded-[3px] bg-[var(--bg-deepest)] border border-[var(--border-hairline)]">
            <div
              style={{ transform: `translateX(${-vernierOffsetPx}px)` }}
              className="absolute inset-y-0 left-0 w-[240px] flex items-end"
            >
              {Array.from({ length: 30 }).map((_, idx) => (
                <div
                  key={idx}
                  className="w-[8px] shrink-0 flex justify-center"
                >
                  <div
                    className={`w-[1px] ${
                      idx % 5 === 0
                        ? 'h-2.5 bg-[var(--accent)]'
                        : 'h-1.5 bg-[var(--text-muted)] opacity-60'
                    }`}
                  />
                </div>
              ))}
            </div>
            <div className="absolute inset-y-0 left-1/2 w-[1.5px] bg-[var(--accent)]" />
          </div>
        </div>
      )}
    </div>
  );
};
