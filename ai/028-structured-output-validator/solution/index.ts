type Common = { default?: unknown; nullable?: boolean };
export type Schema =
  | ({ type: 'string'; minLength?: number; maxLength?: number; pattern?: string; enum?: string[] } & Common)
  | ({ type: 'number' | 'integer'; minimum?: number; maximum?: number; enum?: number[] } & Common)
  | ({ type: 'boolean' } & Common)
  | ({ type: 'array'; items: Schema; minItems?: number; maxItems?: number } & Common)
  | ({
      type: 'object';
      properties: Record<string, Schema>;
      required?: string[];
      additionalProperties?: boolean;
    } & Common);

export type Path = Array<string | number>;
export type ErrorCode =
  | 'type'
  | 'required'
  | 'enum'
  | 'too_short'
  | 'too_long'
  | 'too_small'
  | 'too_big'
  | 'pattern'
  | 'unknown_property'
  | 'invalid_json';
export type ValidationError = { path: Path; code: ErrorCode; message: string };
export type ParseResult<T = unknown> = { ok: true; data: T } | { ok: false; errors: ValidationError[] };

export function formatPath(path: Path): string {
  return '$' + path.map((p) => (typeof p === 'number' ? `[${p}]` : `.${p}`)).join('');
}

export function formatErrors(errors: ValidationError[]): string {
  return errors.map((e) => `- ${formatPath(e.path)}: ${e.message}`).join('\n');
}

function typeName(v: unknown): string {
  if (v === null) return 'null';
  if (Array.isArray(v)) return 'array';
  return typeof v;
}

function matchesType(v: unknown, type: Schema['type']): boolean {
  switch (type) {
    case 'integer':
      return Number.isInteger(v);
    case 'number':
      return typeof v === 'number' && Number.isFinite(v);
    case 'array':
      return Array.isArray(v);
    case 'object':
      return typeof v === 'object' && v !== null && !Array.isArray(v);
    default:
      return typeof v === type;
  }
}

/** Safe, explicit coercions only. Returns the input unchanged if no rule applies. */
function coerceValue(v: unknown, type: Schema['type']): unknown {
  if (typeof v === 'string' && (type === 'number' || type === 'integer')) {
    const t = v.trim();
    if (/^-?\d+(\.\d+)?$/.test(t)) return Number(t);
  }
  if (typeof v === 'string' && type === 'boolean') {
    if (v === 'true') return true;
    if (v === 'false') return false;
  }
  if ((typeof v === 'number' || typeof v === 'boolean') && type === 'string') return String(v);
  return v;
}

type Opts = { coerce: boolean; defaults: boolean };

function walk(value: unknown, schema: Schema, path: Path, opts: Opts, errors: ValidationError[]): unknown {
  if (value === null && schema.nullable) return null;
  let v = opts.coerce ? coerceValue(value, schema.type) : value;
  if (!matchesType(v, schema.type)) {
    errors.push({ path, code: 'type', message: `expected ${schema.type}, got ${typeName(value)}` });
    return value;
  }
  const err = (code: ErrorCode, message: string) => errors.push({ path, code, message });

  switch (schema.type) {
    case 'string': {
      const s = v as string;
      if (schema.minLength !== undefined && s.length < schema.minLength) err('too_short', `must have at least ${schema.minLength} characters`);
      if (schema.maxLength !== undefined && s.length > schema.maxLength) err('too_long', `must have at most ${schema.maxLength} characters`);
      if (schema.pattern !== undefined && !new RegExp(schema.pattern).test(s)) err('pattern', `must match ${schema.pattern}`);
      if (schema.enum && !schema.enum.includes(s)) err('enum', `must be one of: ${schema.enum.join(', ')}`);
      return s;
    }
    case 'number':
    case 'integer': {
      const n = v as number;
      if (schema.minimum !== undefined && n < schema.minimum) err('too_small', `must be >= ${schema.minimum}`);
      if (schema.maximum !== undefined && n > schema.maximum) err('too_big', `must be <= ${schema.maximum}`);
      if (schema.enum && !schema.enum.includes(n)) err('enum', `must be one of: ${schema.enum.join(', ')}`);
      return n;
    }
    case 'boolean':
      return v;
    case 'array': {
      const arr = v as unknown[];
      if (schema.minItems !== undefined && arr.length < schema.minItems) err('too_short', `must have at least ${schema.minItems} items`);
      if (schema.maxItems !== undefined && arr.length > schema.maxItems) err('too_long', `must have at most ${schema.maxItems} items`);
      return arr.map((item, i) => walk(item, schema.items, [...path, i], opts, errors));
    }
    case 'object': {
      const obj = v as Record<string, unknown>;
      const out: Record<string, unknown> = {};
      const required = new Set(schema.required ?? []);
      for (const [key, sub] of Object.entries(schema.properties)) {
        let item = obj[key];
        if (item === undefined && opts.defaults && sub.default !== undefined) item = structuredClone(sub.default);
        if (item === undefined) {
          if (required.has(key)) errors.push({ path: [...path, key], code: 'required', message: 'is required' });
          continue;
        }
        out[key] = walk(item, sub, [...path, key], opts, errors);
      }
      for (const key of Object.keys(obj)) {
        if (key in schema.properties) continue;
        if (schema.additionalProperties === false) {
          errors.push({ path: [...path, key], code: 'unknown_property', message: 'is not allowed' });
        } else {
          out[key] = obj[key];
        }
      }
      return out;
    }
  }
}

// ---------- L1 ----------

export function validate(value: unknown, schema: Schema): ValidationError[] {
  const errors: ValidationError[] = [];
  walk(value, schema, [], { coerce: false, defaults: false }, errors);
  return errors;
}

// ---------- L2 ----------

export function parse<T = unknown>(value: unknown, schema: Schema, options: { coerce?: boolean } = {}): ParseResult<T> {
  const errors: ValidationError[] = [];
  const data = walk(value, schema, [], { coerce: options.coerce ?? false, defaults: true }, errors);
  return errors.length ? { ok: false, errors } : { ok: true, data: data as T };
}

// ---------- L3 ----------

export type ChatMessage = { role: 'system' | 'user' | 'assistant'; content: string };
export type LLM = (messages: ChatMessage[]) => Promise<string>;

export const FEEDBACK_HEADER = 'Your reply did not match the required JSON schema. Problems:';
export const FEEDBACK_FOOTER = 'Reply again with only the corrected JSON.';

export class StructuredOutputError extends Error {
  constructor(
    readonly attempts: number,
    readonly errors: ValidationError[],
    readonly lastOutput: string,
  ) {
    super(`no valid output after ${attempts} attempts`);
    this.name = 'StructuredOutputError';
  }
}

export type GenerateOptions = {
  llm: LLM;
  schema: Schema;
  messages: ChatMessage[];
  maxAttempts?: number;
  coerce?: boolean;
};

export async function generateStructured<T = unknown>(opts: GenerateOptions): Promise<{ data: T; attempts: number }> {
  const maxAttempts = opts.maxAttempts ?? 3;
  if (!Number.isInteger(maxAttempts) || maxAttempts < 1) throw new RangeError('maxAttempts must be >= 1');
  const history = [...opts.messages]; // never mutate the caller's array
  let errors: ValidationError[] = [];
  let output = '';

  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    output = await opts.llm([...history]);
    let value: unknown;
    try {
      value = JSON.parse(output);
    } catch (e) {
      errors = [{ path: [], code: 'invalid_json', message: `invalid JSON: ${(e as Error).message}` }];
    }
    if (value !== undefined) {
      const res = parse<T>(value, opts.schema, { coerce: opts.coerce ?? true });
      if (res.ok) return { data: res.data, attempts: attempt };
      errors = res.errors;
    }
    // Show the model its own answer and exactly what was wrong.
    history.push({ role: 'assistant', content: output });
    history.push({ role: 'user', content: `${FEEDBACK_HEADER}\n${formatErrors(errors)}\n${FEEDBACK_FOOTER}` });
  }
  throw new StructuredOutputError(maxAttempts, errors, output);
}
