export type UnitType = 'mm' | 'cm' | 'in' | 'deg' | 'unitless';

export interface ParameterRow {
  id: string;
  name: string;
  expression: string;
  unit: UnitType;
  value: number;
  comment: string;
  error?: string;
}

const UNIT_SCALE: Record<string, number> = {
  mm: 1,
  cm: 10,
  m: 1000,
  in: 25.4,
  inch: 25.4,
  deg: 1,
  rad: 180 / Math.PI,
};

type Tok =
  | { kind: 'num'; val: number }
  | { kind: 'id'; val: string }
  | { kind: 'op'; val: '+' | '-' | '*' | '/' | '^' | '(' | ')' | ',' };

function tokenize(input: string): Tok[] {
  const tokens: Tok[] = [];
  let i = 0;
  const s = input.trim();
  while (i < s.length) {
    const ch = s[i];
    if (/\s/.test(ch)) {
      i++;
      continue;
    }
    if (/[0-9.]/.test(ch)) {
      const start = i;
      let dot = ch === '.';
      i++;
      while (i < s.length && (/[0-9]/.test(s[i]) || (!dot && s[i] === '.'))) {
        if (s[i] === '.') dot = true;
        i++;
      }
      let num = Number(s.slice(start, i));
      if (Number.isNaN(num)) throw new Error(`Invalid number at ${start}`);

      const wsSaved = i;
      while (i < s.length && s[i] === ' ') i++;
      const uStart = i;
      while (i < s.length && /[a-zA-Z]/.test(s[i])) i++;
      if (i > uStart) {
        const suffix = s.slice(uStart, i);
        if (suffix in UNIT_SCALE) {
          num *= UNIT_SCALE[suffix];
        } else {
          i = wsSaved;
        }
      } else {
        i = wsSaved;
      }
      tokens.push({ kind: 'num', val: num });
      continue;
    }
    if (/[a-zA-Z_]/.test(ch)) {
      const start = i;
      i++;
      while (i < s.length && /[a-zA-Z0-9_]/.test(s[i])) i++;
      tokens.push({ kind: 'id', val: s.slice(start, i) });
      continue;
    }
    if ('+-*/^(),'.includes(ch)) {
      tokens.push({ kind: 'op', val: ch as '+' | '-' | '*' | '/' | '^' | '(' | ')' | ',' });
      i++;
      continue;
    }
    throw new Error(`Unexpected character '${ch}'`);
  }
  if (tokens.length === 0) throw new Error('Empty expression');
  return tokens;
}

export function evaluateExpression(
  expr: string | number,
  vars: Record<string, number> = {}
): number {
  if (typeof expr === 'number') return expr;
  const trimmed = String(expr).trim();
  if (!trimmed) return 0;

  const tokens = tokenize(trimmed);
  let pos = 0;

  const peek = (): Tok | undefined => tokens[pos];
  const next = (): Tok | undefined => tokens[pos++];

  const parseExpr = (): number => {
    let left = parseTerm();
    while (peek()?.kind === 'op' && (peek()!.val === '+' || peek()!.val === '-')) {
      const op = next()!.val;
      const right = parseTerm();
      left = op === '+' ? left + right : left - right;
    }
    return left;
  };

  const parseTerm = (): number => {
    let left = parsePower();
    while (peek()?.kind === 'op' && (peek()!.val === '*' || peek()!.val === '/')) {
      const op = next()!.val;
      const right = parsePower();
      if (op === '/') {
        if (Math.abs(right) < 1e-12) throw new Error('Division by zero');
        left /= right;
      } else {
        left *= right;
      }
    }
    return left;
  };

  const parsePower = (): number => {
    const base = parseUnary();
    if (peek()?.kind === 'op' && peek()!.val === '^') {
      next();
      return Math.pow(base, parsePower());
    }
    return base;
  };

  const parseUnary = (): number => {
    if (peek()?.kind === 'op' && peek()!.val === '+') {
      next();
      return parseUnary();
    }
    if (peek()?.kind === 'op' && peek()!.val === '-') {
      next();
      return -parseUnary();
    }
    return parsePrimary();
  };

  const parsePrimary = (): number => {
    const t = next();
    if (!t) throw new Error('Unexpected end of expression');
    if (t.kind === 'num') return t.val;
    if (t.kind === 'op' && t.val === '(') {
      const v = parseExpr();
      const close = next();
      if (!close || close.kind !== 'op' || close.val !== ')') {
        throw new Error('Unbalanced parentheses');
      }
      return v;
    }
    if (t.kind === 'id') {
      const name = t.val;
      if (peek()?.kind === 'op' && peek()!.val === '(') {
        next();
        const args: number[] = [];
        if (!(peek()?.kind === 'op' && peek()!.val === ')')) {
          while (true) {
            args.push(parseExpr());
            if (peek()?.kind === 'op' && peek()!.val === ',') {
              next();
            } else {
              break;
            }
          }
        }
        const close = next();
        if (!close || close.kind !== 'op' || close.val !== ')') {
          throw new Error('Unbalanced function call');
        }
        const deg = (d: number) => (d * Math.PI) / 180;
        switch (name) {
          case 'sin':
            return Math.sin(deg(args[0] ?? 0));
          case 'cos':
            return Math.cos(deg(args[0] ?? 0));
          case 'tan':
            return Math.tan(deg(args[0] ?? 0));
          case 'sqrt':
            return Math.sqrt(Math.max(0, args[0] ?? 0));
          case 'abs':
            return Math.abs(args[0] ?? 0);
          case 'floor':
            return Math.floor(args[0] ?? 0);
          case 'ceil':
            return Math.ceil(args[0] ?? 0);
          case 'round':
            return Math.round(args[0] ?? 0);
          case 'min':
            return Math.min(...args);
          case 'max':
            return Math.max(...args);
          case 'pow':
            return Math.pow(args[0] ?? 0, args[1] ?? 1);
          default:
            throw new Error(`Unknown function '${name}'`);
        }
      }
      if (name === 'PI' || name === 'pi') return Math.PI;
      if (name === 'TAU' || name === 'tau') return Math.PI * 2;
      if (name === 'E') return Math.E;
      if (name in vars) return vars[name];
      throw new Error(`Unknown variable '${name}'`);
    }
    throw new Error(`Unexpected token '${String(t.val)}'`);
  };

  const result = parseExpr();
  if (pos < tokens.length) {
    throw new Error(`Unexpected trailing token`);
  }
  return result;
}

export function resolveParameters(rows: ParameterRow[]): {
  rows: ParameterRow[];
  vars: Record<string, number>;
} {
  const byName = new Map<string, ParameterRow>();
  for (const r of rows) byName.set(r.name, r);

  const vars: Record<string, number> = {};
  const visiting = new Set<string>();
  const errors = new Map<string, string>();

  const resolveOne = (name: string): number => {
    if (name in vars) return vars[name];
    if (visiting.has(name)) {
      throw new Error(`Circular reference '${name}'`);
    }
    const row = byName.get(name);
    if (!row) throw new Error(`Unknown parameter '${name}'`);
    visiting.add(name);
    const toks = tokenize(row.expression);
    for (const tk of toks) {
      if (tk.kind === 'id' && byName.has(tk.val) && !(tk.val in vars)) {
        resolveOne(tk.val);
      }
    }
    const val = evaluateExpression(row.expression, vars);
    visiting.delete(name);
    vars[name] = val;
    return val;
  };

  for (const r of rows) {
    try {
      resolveOne(r.name);
    } catch (err) {
      errors.set(r.name, err instanceof Error ? err.message : String(err));
      vars[r.name] = r.value || 0;
    }
  }

  const updated = rows.map((r) => ({
    ...r,
    value: vars[r.name] ?? r.value,
    error: errors.get(r.name),
  }));

  return { rows: updated, vars };
}
