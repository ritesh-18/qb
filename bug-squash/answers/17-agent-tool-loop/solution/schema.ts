// A small JSON-schema-like validator for tool arguments.
// Models get argument types wrong surprisingly often ("500" instead of 500),
// so every tool call is checked before its handler runs.

export type ArgType = 'string' | 'number' | 'boolean' | 'array' | 'object';

export interface ParamSchema {
  properties: Record<string, { type: ArgType; enum?: readonly string[] }>;
  required?: readonly string[];
}

export interface ValidationResult {
  valid: boolean;
  errors: string[];
}

function typeName(value: unknown): string {
  if (value === null) return 'null';
  if (Array.isArray(value)) return 'array';
  return typeof value;
}

export function validateArgs(schema: ParamSchema, args: unknown): ValidationResult {
  if (typeName(args) !== 'object') {
    return { valid: false, errors: ['arguments must be a JSON object'] };
  }
  const obj = args as Record<string, unknown>;
  const errors: string[] = [];

  for (const key of schema.required ?? []) {
    if (obj[key] === undefined) errors.push(`missing required argument "${key}"`);
  }

  for (const [key, value] of Object.entries(obj)) {
    const spec = schema.properties[key];
    if (!spec) {
      errors.push(`unknown argument "${key}"`);
      continue;
    }
    const actual = typeName(value);
    if (actual !== spec.type) {
      errors.push(`"${key}" must be ${spec.type}, got ${actual}`);
    } else if (spec.enum && !spec.enum.includes(value as string)) {
      errors.push(`"${key}" must be one of ${spec.enum.join(', ')}`);
    }
  }

  return { valid: errors.length === 0, errors };
}
