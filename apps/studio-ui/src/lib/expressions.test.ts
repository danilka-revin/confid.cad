import { describe, expect, it } from 'vitest';
import { evaluateExpression, resolveParameters } from './expressions';

describe('fx Parametric Expression Engine', () => {
  it('evaluates metric & imperial units into millimeters accurately', () => {
    expect(evaluateExpression('24.5 mm')).toBeCloseTo(24.5, 6);
    expect(evaluateExpression('3 cm')).toBeCloseTo(30, 6);
    expect(evaluateExpression('1 in')).toBeCloseTo(25.4, 6);
  });

  it('resolves cross-referenced parameter formulas and math functions', () => {
    const { rows, vars } = resolveParameters([
      { id: '1', name: 'width', expression: '80 mm', unit: 'mm', value: 0, comment: '' },
      { id: '2', name: 'wall', expression: '3.2 mm', unit: 'mm', value: 0, comment: '' },
      {
        id: '3',
        name: 'cavity',
        expression: 'width - wall * 2',
        unit: 'mm',
        value: 0,
        comment: '',
      },
      {
        id: '4',
        name: 'diag',
        expression: 'sqrt(3^2 + 4^2)',
        unit: 'mm',
        value: 0,
        comment: '',
      },
    ]);

    expect(vars.cavity).toBeCloseTo(73.6, 6);
    expect(vars.diag).toBeCloseTo(5, 6);
    expect(rows.every((r) => !r.error)).toBe(true);
  });

  it('flags circular dependencies cleanly without crashing', () => {
    const { rows } = resolveParameters([
      { id: 'a', name: 'a', expression: 'b + 2', unit: 'mm', value: 10, comment: '' },
      { id: 'b', name: 'b', expression: 'a + 2', unit: 'mm', value: 10, comment: '' },
    ]);
    expect(rows.some((r) => Boolean(r.error))).toBe(true);
  });
});
