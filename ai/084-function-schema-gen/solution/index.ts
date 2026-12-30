type Base = { description?: string; optional?: boolean };

export type ParamSpec =
  | (Base & { type: 'string'; enum?: string[] })
  | (Base & { type: 'number' | 'integer' | 'boolean' })
  | (Base & { type: 'array'; items: ParamSpec })
  | (Base & { type: 'object'; properties: Record<string, ParamSpec> });

export type JsonSchema = {
  type: 'string' | 'number' | 'integer' | 'boolean' | 'array' | 'object';
  description?: string;
  enum?: string[];
  items?: JsonSchema;
  properties?: Record<string, JsonSchema>;
  required?: string[];
  additionalProperties?: false;
};

export type ToolDefinition = { name: string; description: string; input_schema: JsonSchema };

const NAME_RE = /^[a-zA-Z0-9_-]{1,64}$/;
const PRIMITIVES = new Set(['string', 'number', 'integer', 'boolean']);

function objectSchema(props: Record<string, ParamSpec>, description?: string): JsonSchema {
  const properties: Record<string, JsonSchema> = {};
  const required: string[] = [];
  for (const [key, spec] of Object.entries(props)) {
    properties[key] = toJsonSchema(spec);
    if (!spec.optional) required.push(key);
  }
  return {
    type: 'object',
    ...(description ? { description } : {}),
    properties,
    required,
    additionalProperties: false, // models invent extra fields; refuse them
  };
}

export function toJsonSchema(spec: ParamSpec): JsonSchema {
  const desc = spec.description ? { description: spec.description } : {};
  switch (spec.type) {
    case 'string': {
      if (spec.enum !== undefined) {
        if (spec.enum.length === 0) throw new Error('enum must not be empty');
        if (new Set(spec.enum).size !== spec.enum.length) throw new Error('enum values must be unique');
        return { type: 'string', ...desc, enum: [...spec.enum] };
      }
      return { type: 'string', ...desc };
    }
    case 'number':
    case 'integer':
    case 'boolean':
      return { type: spec.type, ...desc };
    case 'array':
      return { type: 'array', ...desc, items: toJsonSchema(spec.items) };
    case 'object':
      return objectSchema(spec.properties, spec.description);
    default:
      throw new TypeError(`unsupported type: ${(spec as { type: string }).type}`);
  }
}

export function buildTool(name: string, description: string, params: Record<string, ParamSpec>): ToolDefinition {
  if (!NAME_RE.test(name)) throw new Error(`invalid tool name "${name}": use 1-64 letters, digits, _ or -`);
  if (!description.trim()) throw new Error('tool description must not be empty');
  return { name, description, input_schema: objectSchema(params) };
}

// ---------- L3: TypeScript ----------

const IDENT_RE = /^[A-Za-z_$][A-Za-z0-9_$]*$/;
const propName = (k: string) => (IDENT_RE.test(k) ? k : JSON.stringify(k));

function pascal(name: string): string {
  return name
    .split(/[_\-\s]+/)
    .filter(Boolean)
    .map((p) => p[0]!.toUpperCase() + p.slice(1))
    .join('');
}

function tsType(spec: ParamSpec): string {
  switch (spec.type) {
    case 'string':
      return spec.enum ? spec.enum.map((v) => JSON.stringify(v)).join(' | ') : 'string';
    case 'number':
    case 'integer':
      return 'number';
    case 'boolean':
      return 'boolean';
    case 'array': {
      const inner = tsType(spec.items);
      return (inner.includes(' | ') ? `(${inner})` : inner) + '[]';
    }
    case 'object': {
      const entries = Object.entries(spec.properties);
      if (entries.length === 0) return '{}';
      return `{ ${entries.map(([k, s]) => `${propName(k)}${s.optional ? '?' : ''}: ${tsType(s)}`).join('; ')} }`;
    }
  }
}

export function toTypeScript(name: string, params: Record<string, ParamSpec>): string {
  const typeName = pascal(name);
  const entries = Object.entries(params);
  if (entries.length === 0) return `type ${typeName} = {};`;
  const lines = [`type ${typeName} = {`];
  for (const [k, s] of entries) {
    if (s.description) lines.push(`  /** ${s.description} */`);
    lines.push(`  ${propName(k)}${s.optional ? '?' : ''}: ${tsType(s)};`);
  }
  lines.push('};');
  return lines.join('\n');
}

// ---------- L3: validation ----------

function check(schema: JsonSchema, value: unknown, path: string, errors: string[]): void {
  switch (schema.type) {
    case 'string':
      if (typeof value !== 'string') { errors.push(`${path}: expected string`); return; }
      if (schema.enum && !schema.enum.includes(value)) errors.push(`${path}: must be one of ${schema.enum.join(', ')}`);
      return;
    case 'number':
      if (typeof value !== 'number' || !Number.isFinite(value)) errors.push(`${path}: expected number`);
      return;
    case 'integer':
      if (!Number.isInteger(value)) errors.push(`${path}: expected integer`);
      return;
    case 'boolean':
      if (typeof value !== 'boolean') errors.push(`${path}: expected boolean`);
      return;
    case 'array':
      if (!Array.isArray(value)) { errors.push(`${path}: expected array`); return; }
      value.forEach((v, i) => check(schema.items!, v, `${path}[${i}]`, errors));
      return;
    case 'object': {
      if (typeof value !== 'object' || value === null || Array.isArray(value)) { errors.push(`${path}: expected object`); return; }
      const obj = value as Record<string, unknown>;
      const props = schema.properties ?? {};
      const required = new Set(schema.required ?? []);
      for (const [k, s] of Object.entries(props)) {
        if (!(k in obj) || obj[k] === undefined) {
          if (required.has(k)) errors.push(`${path}.${k}: is required`);
          continue;
        }
        check(s, obj[k], `${path}.${k}`, errors);
      }
      if (schema.additionalProperties === false) {
        for (const k of Object.keys(obj)) if (!(k in props)) errors.push(`${path}.${k}: is not allowed`);
      }
      return;
    }
  }
}

export function validate(schema: JsonSchema, value: unknown): string[] {
  const errors: string[] = [];
  check(schema, value, '$', errors);
  return errors;
}

export function validateExamples(tool: ToolDefinition, examples: unknown[]): Array<{ index: number; errors: string[] }> {
  const out: Array<{ index: number; errors: string[] }> = [];
  examples.forEach((ex, index) => {
    const errors = validate(tool.input_schema, ex);
    if (errors.length) out.push({ index, errors });
  });
  return out;
}
