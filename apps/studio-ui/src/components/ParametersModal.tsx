import React from 'react';
import { Plus, Sliders, Trash2, X } from 'lucide-react';
import { DICTIONARY } from '../i18n/strings';
import type { ParameterRow, UnitType } from '../lib/expressions';
import { useStudioStore } from '../store/useStudioStore';

export const ParametersModal: React.FC = () => {
  const open = useStudioStore((s) => s.parametersModalOpen);
  const setOpen = useStudioStore((s) => s.setParametersModalOpen);
  const doc = useStudioStore((s) => s.document);
  const updateTable = useStudioStore((s) => s.updateParameters);
  const locale = useStudioStore((s) => s.locale);
  const t = DICTIONARY[locale];

  if (!open) return null;

  const updateRow = (id: string, patch: Partial<ParameterRow>) => {
    const next = doc.parameters.map((r) => (r.id === id ? { ...r, ...patch } : r));
    updateTable(next);
  };

  const addRow = () => {
    const idx = doc.parameters.length + 1;
    const next: ParameterRow[] = [
      ...doc.parameters,
      {
        id: `param-${Date.now().toString(36)}`,
        name: `d${idx}`,
        expression: '12 mm',
        unit: 'mm',
        value: 12,
        comment: '',
      },
    ];
    updateTable(next);
  };

  const removeRow = (id: string) => {
    updateTable(doc.parameters.filter((r) => r.id !== id));
  };

  return (
    <div
      onClick={() => setOpen(false)}
      className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-6"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="tactile-island rounded-[14px] w-full max-w-[760px] p-5 flex flex-col gap-4"
      >
        <div className="flex items-center justify-between border-b border-[var(--border-hairline)] pb-3">
          <div className="flex items-center gap-2.5">
            <Sliders size={17} strokeWidth={1.5} className="text-[var(--accent)]" />
            <div>
              <h2 className="text-[15px] font-medium text-[var(--text-primary)]">
                {t.parametersFx}
              </h2>
              <p className="text-[12px] text-[var(--text-muted)]">{t.formulaHint}</p>
            </div>
          </div>
          <button
            onClick={() => setOpen(false)}
            className="w-8 h-8 rounded-[6px] tactile-control flex items-center justify-center text-[var(--text-secondary)]"
          >
            <X size={15} />
          </button>
        </div>

        <div className="overflow-auto max-h-[380px] border border-[var(--border-hairline)] rounded-[8px]">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="h-8 bg-[var(--bg-deepest)] text-[12px] text-[var(--text-muted)] border-b border-[var(--border-hairline)]">
                <th className="px-3 font-normal">{locale === 'ru' ? 'Имя' : 'Name'}</th>
                <th className="px-3 font-normal">{locale === 'ru' ? 'Ед.' : 'Unit'}</th>
                <th className="px-3 font-normal">{locale === 'ru' ? 'Формула / Выражение' : 'Expression'}</th>
                <th className="px-3 font-normal text-right">{locale === 'ru' ? 'Значение' : 'Evaluated'}</th>
                <th className="px-3 font-normal">{locale === 'ru' ? 'Комментарий' : 'Comment'}</th>
                <th className="w-9" />
              </tr>
            </thead>
            <tbody>
              {doc.parameters.map((row) => (
                <tr
                  key={row.id}
                  className="h-9 border-b border-[var(--border-hairline)] last:border-b-0 hover:bg-[var(--bg-raised)]/45"
                >
                  <td className="px-3">
                    <input
                      value={row.name}
                      onChange={(e) =>
                        updateRow(row.id, { name: e.target.value.replace(/[^a-zA-Z0-9_]/g, '') })
                      }
                      className="w-28 bg-transparent outline-none font-mono-num text-[12px] text-[var(--accent)]"
                    />
                  </td>
                  <td className="px-3">
                    <select
                      value={row.unit}
                      onChange={(e) => updateRow(row.id, { unit: e.target.value as UnitType })}
                      className="bg-[var(--bg-raised)] rounded-[4px] px-1.5 py-0.5 font-mono-num text-[11px] text-[var(--text-secondary)] outline-none"
                    >
                      <option value="mm">mm</option>
                      <option value="cm">cm</option>
                      <option value="in">in</option>
                      <option value="deg">deg</option>
                      <option value="unitless">—</option>
                    </select>
                  </td>
                  <td className="px-3">
                    <input
                      value={row.expression}
                      onChange={(e) => updateRow(row.id, { expression: e.target.value })}
                      className="w-full bg-[var(--bg-deepest)] rounded-[5px] px-2 py-1 border border-[var(--border-hairline)] focus:border-[var(--accent)] outline-none font-mono-num text-[12px] text-[var(--text-primary)]"
                    />
                  </td>
                  <td className="px-3 text-right font-mono-num text-[12px]">
                    {row.error ? (
                      <span className="text-[var(--negative)]">{row.error}</span>
                    ) : (
                      <span className="text-[var(--text-primary)]">
                        {row.value.toFixed(2)} {row.unit === 'unitless' ? '' : row.unit}
                      </span>
                    )}
                  </td>
                  <td className="px-3">
                    <input
                      value={row.comment}
                      onChange={(e) => updateRow(row.id, { comment: e.target.value })}
                      placeholder={locale === 'ru' ? 'Примечание...' : 'Note...'}
                      className="w-full bg-transparent outline-none text-[12px] text-[var(--text-secondary)]"
                    />
                  </td>
                  <td className="px-2 text-center">
                    <button
                      onClick={() => removeRow(row.id)}
                      className="text-[var(--text-muted)] hover:text-[var(--negative)]"
                    >
                      <Trash2 size={13} />
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        <div className="flex items-center justify-between">
          <button
            onClick={addRow}
            className="h-8 px-3 rounded-[6px] tactile-control flex items-center gap-1.5 text-[12px] text-[var(--text-primary)]"
          >
            <Plus size={14} />
            <span>{t.addParameter}</span>
          </button>

          <button
            onClick={() => setOpen(false)}
            className="h-8 px-4 rounded-[6px] bg-[var(--accent)] text-[var(--accent-ink)] font-medium text-[12px]"
          >
            {t.applyEnter}
          </button>
        </div>
      </div>
    </div>
  );
};
