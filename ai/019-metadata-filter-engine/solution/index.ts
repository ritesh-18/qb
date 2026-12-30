export type Scalar = string | number | boolean;
export type Comparison =
  | { eq: [string, Scalar] }
  | { ne: [string, Scalar] }
  | { gt: [string, number | string] }
  | { gte: [string, number | string] }
  | { lt: [string, number | string] }
  | { lte: [string, number | string] }
  | { in: [string, Scalar[]] };
export type Filter = { and: Filter[] } | { or: Filter[] } | { not: Filter } | Comparison;

export type FieldType = 'string' | 'number' | 'boolean';
export type Schema = Record<string, FieldType>;
export type Metadata = Record<string, unknown>;
export type Predicate = (meta: Metadata) => boolean;
export type SqlOptions = { column?: string; startIndex?: number };

export class FilterError extends Error {
  override name = 'FilterError';
}

type CmpOp = 'eq' | 'ne' | 'gt' | 'gte' | 'lt' | 'lte';
const CMP_OPS: readonly string[] = ['eq', 'ne', 'gt', 'gte', 'lt', 'lte'];
const RANGE_OPS: readonly string[] = ['gt', 'gte', 'lt', 'lte'];
const SQL_OP: Record<CmpOp, string> = { eq: '=', ne: '<>', gt: '>', gte: '>=', lt: '<', lte: '<=' };
const IDENT = /^[A-Za-z_][A-Za-z0-9_]*$/;

/** A validated, normalised filter tree. Values are copied, so later edits to the input don't leak in. */
type Node =
  | { kind: 'and' | 'or'; children: Node[] }
  | { kind: 'not'; child: Node }
  | { kind: 'cmp'; op: CmpOp; field: string; value: Scalar }
  | { kind: 'in'; field: string; values: Scalar[] };

const isScalar = (v: unknown): v is Scalar => typeof v === 'string' || typeof v === 'number' || typeof v === 'boolean';
const describe = (v: unknown) => JSON.stringify(v);

function checkField(field: unknown, schema: Schema | undefined): string {
  if (typeof field !== 'string' || field === '') throw new FilterError(`field must be a non-empty string, got ${describe(field)}`);
  if (schema && !Object.hasOwn(schema, field)) throw new FilterError(`unknown field: ${field}`);
  return field;
}

function checkValue(field: string, value: unknown, schema: Schema | undefined): Scalar {
  if (!isScalar(value)) throw new FilterError(`value for ${field} must be a string, number or boolean`);
  const type = schema?.[field];
  if (type && typeof value !== type) throw new FilterError(`type mismatch: ${field} is ${type}, got ${typeof value}`);
  return value;
}

function parse(f: unknown, schema: Schema | undefined): Node {
  if (typeof f !== 'object' || f === null || Array.isArray(f)) throw new FilterError(`filter must be an object, got ${describe(f)}`);
  const keys = Object.keys(f);
  if (keys.length !== 1) throw new FilterError(`filter object must have exactly one operator, got ${describe(keys)}`);
  const op = keys[0]!;
  const arg = (f as Record<string, unknown>)[op];

  if (op === 'and' || op === 'or') {
    if (!Array.isArray(arg)) throw new FilterError(`${op} needs an array of filters`);
    return { kind: op, children: arg.map((c) => parse(c, schema)) };
  }
  if (op === 'not') return { kind: 'not', child: parse(arg, schema) };

  if (op !== 'in' && !CMP_OPS.includes(op)) throw new FilterError(`unknown operator: ${op}`);
  if (!Array.isArray(arg) || arg.length !== 2) throw new FilterError(`${op} needs [field, value]`);
  const field = checkField(arg[0], schema);

  if (op === 'in') {
    if (!Array.isArray(arg[1])) throw new FilterError(`in needs an array of values for ${field}`);
    return { kind: 'in', field, values: arg[1].map((v: unknown) => checkValue(field, v, schema)) };
  }
  // Check the operator against the field type first: "gt on a boolean" is the clearer error.
  if (RANGE_OPS.includes(op) && (typeof arg[1] === 'boolean' || schema?.[field] === 'boolean')) {
    throw new FilterError(`operator ${op} is not supported for booleans (${field})`);
  }
  const value = checkValue(field, arg[1], schema);
  return { kind: 'cmp', op: op as CmpOp, field, value };
}

function cmp(op: CmpOp, actual: unknown, value: Scalar): boolean {
  if (actual === undefined || actual === null) return false; // missing field: every comparison is false
  switch (op) {
    case 'eq': return actual === value;
    case 'ne': return actual !== value;
    default: {
      // Ranges only compare number with number or string with string.
      if (typeof actual !== typeof value || (typeof actual !== 'number' && typeof actual !== 'string')) return false;
      const a = actual as number | string, v = value as number | string;
      return op === 'gt' ? a > v : op === 'gte' ? a >= v : op === 'lt' ? a < v : a <= v;
    }
  }
}

function build(n: Node): Predicate {
  switch (n.kind) {
    case 'and': {
      const cs = n.children.map(build);
      return (m) => cs.every((c) => c(m));
    }
    case 'or': {
      const cs = n.children.map(build);
      return (m) => cs.some((c) => c(m));
    }
    case 'not': {
      const c = build(n.child);
      return (m) => !c(m);
    }
    case 'cmp': {
      const { op, field, value } = n;
      return (m) => cmp(op, m[field], value);
    }
    case 'in': {
      const { field } = n;
      const set = new Set<unknown>(n.values);
      return (m) => m[field] !== undefined && m[field] !== null && set.has(m[field]);
    }
  }
}

// ---------- L1 ----------

export function evaluate(filter: Filter, meta: Metadata): boolean {
  return build(parse(filter, undefined))(meta);
}

// ---------- L2 ----------

export function compile(filter: Filter, schema?: Schema): Predicate {
  return build(parse(filter, schema));
}

// ---------- L3 ----------

export function toSql(filter: Filter, schema: Schema, opts: SqlOptions = {}): { sql: string; params: unknown[] } {
  const column = opts.column ?? 'metadata';
  let next = opts.startIndex ?? 1;
  if (!IDENT.test(column)) throw new FilterError(`invalid column name: ${column}`);
  if (!Number.isInteger(next) || next < 1) throw new FilterError('startIndex must be a positive integer');
  const params: unknown[] = [];

  const expr = (field: string) => {
    // Field names go into the SQL text, so only allow plain identifiers.
    if (!IDENT.test(field)) throw new FilterError(`invalid field name for SQL: ${field}`);
    const text = `${column}->>'${field}'`;
    const type = schema[field];
    return type === 'number' ? `(${text})::numeric` : type === 'boolean' ? `(${text})::boolean` : text;
  };
  const param = (v: unknown) => {
    params.push(v);
    return `$${next++}`;
  };

  // COALESCE(..., FALSE) turns SQL's NULL (missing key) into FALSE, matching evaluate() under NOT.
  const gen = (n: Node): string => {
    switch (n.kind) {
      case 'and':
      case 'or':
        if (n.children.length === 0) return n.kind === 'and' ? 'TRUE' : 'FALSE';
        return `(${n.children.map(gen).join(n.kind === 'and' ? ' AND ' : ' OR ')})`;
      case 'not':
        return `(NOT ${gen(n.child)})`;
      case 'cmp':
        return `COALESCE(${expr(n.field)} ${SQL_OP[n.op]} ${param(n.value)}, FALSE)`;
      case 'in':
        return `COALESCE(${expr(n.field)} = ANY(${param([...n.values])}), FALSE)`;
    }
  };

  const sql = gen(parse(filter, schema));
  return { sql, params };
}
