import React from 'react';
import { DICTIONARY } from '../i18n/strings';
import { useStudioStore } from '../store/useStudioStore';

interface NavigationGizmoProps {
  onSnapView: (pos: [number, number, number]) => void;
  cursorCoords: [number, number, number];
  snapStepMm: number;
}

export const NavigationGizmo: React.FC<NavigationGizmoProps> = ({ onSnapView, cursorCoords, snapStepMm }) => {
  const locale = useStudioStore((state) => state.locale);
  const t = DICTIONARY[locale];
  const axisColors = ['#ef6468', '#4cc38a', '#60a5fa'];
  const axisNames = ['X', 'Y', 'Z'];

  return (
    <div className="pointer-events-auto tactile-island w-[276px] rounded-[10px] border border-[var(--border-hairline)] p-2.5 flex items-center gap-2.5 shadow-lg">
      <div className="w-[74px] shrink-0 flex flex-col items-center gap-0.5">
        <div className="w-full px-1 text-[8px] font-medium tracking-[0.12em] text-[var(--text-muted)]">{t.orientationView}</div>
        <div className="relative w-[68px] h-[66px] rounded-[7px] bg-[var(--bg-deepest)]/70 border border-[var(--border-hairline)]">
          <svg viewBox="0 0 68 66" className="absolute inset-0 h-full w-full" aria-hidden="true">
            <circle cx="34" cy="35" r="2.2" fill="var(--text-secondary)" />
            <path d="M34 35 L34 12" stroke="#60a5fa" strokeWidth="1.6" />
            <path d="M34 35 L13 48" stroke="#4cc38a" strokeWidth="1.6" />
            <path d="M34 35 L55 48" stroke="#ef6468" strokeWidth="1.6" />
            <path d="M31.5 15.5 L34 11 L36.5 15.5" fill="none" stroke="#60a5fa" strokeWidth="1.6" strokeLinejoin="round" />
            <path d="M17.5 48 L12.5 48.5 L14.5 44" fill="none" stroke="#4cc38a" strokeWidth="1.6" strokeLinejoin="round" />
            <path d="M50.5 44 L55.5 48.5 L50.5 49" fill="none" stroke="#ef6468" strokeWidth="1.6" strokeLinejoin="round" />
          </svg>
          <button onClick={() => onSnapView([0, -0.01, 280])} title="Top view (+Z)" className="absolute left-[26px] top-0.5 h-[17px] w-[17px] rounded-full border border-[#60a5fa]/50 bg-[#60a5fa]/15 font-mono-num text-[9px] text-[#93c5fd] hover:bg-[#60a5fa]/30">Z</button>
          <button onClick={() => onSnapView([0, -280, 12])} title="Front view (−Y)" className="absolute left-0.5 top-[40px] h-[17px] w-[17px] rounded-full border border-[#4cc38a]/50 bg-[#4cc38a]/15 font-mono-num text-[9px] text-[#6ee7b7] hover:bg-[#4cc38a]/30">Y</button>
          <button onClick={() => onSnapView([280, 0, 12])} title="Right view (+X)" className="absolute right-0.5 top-[40px] h-[17px] w-[17px] rounded-full border border-[#ef6468]/50 bg-[#ef6468]/15 font-mono-num text-[9px] text-[#fda4af] hover:bg-[#ef6468]/30">X</button>
          <button onClick={() => onSnapView([175, -195, 145])} title="Isometric view" className="absolute left-[23px] top-[25px] h-[20px] rounded-[5px] tactile-control px-1 font-mono-num text-[8px] text-[var(--text-primary)] hover:border-[var(--accent)]">ISO</button>
        </div>
      </div>

      <div className="min-w-0 flex-1 border-l border-[var(--border-hairline)] pl-2.5 flex flex-col gap-2">
        <div className="flex items-center justify-between gap-2">
          <span className="truncate text-[8px] font-medium tracking-[0.11em] text-[var(--text-muted)]">{t.worldCoordinates}</span>
          <span className="shrink-0 font-mono-num text-[9px] text-[var(--text-muted)]">{t.snapLabel} {snapStepMm === 0 ? 'OFF' : `${snapStepMm} mm`}</span>
        </div>
        <div className="grid grid-cols-3 gap-1">
          {axisNames.map((axis, index) => (
            <div key={axis} className="min-w-0 rounded-[5px] bg-[var(--bg-deepest)] px-1.5 py-1">
              <div className="flex items-center gap-1">
                <span className="h-1.5 w-1.5 rounded-full" style={{ backgroundColor: axisColors[index] }} />
                <span className="font-mono-num text-[9px] font-medium" style={{ color: axisColors[index] }}>{axis}</span>
              </div>
              <div className="mt-0.5 truncate font-mono-num text-[11px] leading-none text-[var(--text-primary)]">{cursorCoords[index].toFixed(2)}</div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};
