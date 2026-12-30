import { describe, it, expect, beforeEach } from 'vitest';
import { buildTool, toJsonSchema, toTypeScript, validate, validateExamples, type ParamSpec, type ToolDefinition } from '../src/index';

describe('L1 · flat params to JSON schema', () => {
  it('maps primitive types and keeps descriptions', () => {
    expect(toJsonSchema({ type: 'string', description: 'City name' })).toEqual({ type: 'string', description: 'City name' });
    expect(toJsonSchema({ type: 'integer' })).toEqual({ type: 'integer' });
    expect(toJsonSchema({ type: 'boolean' })).toEqual({ type: 'boolean' });
  });

  it('builds a tool with an object input schema; every param required by default', () => {
    const tool = buildTool('get_weather', 'Get the weather', {
      city: { type: 'string', description: 'City name' },
      days: { type: 'integer' },
    });
    expect(tool).toEqual({
      name: 'get_weather',
      description: 'Get the weather',
      input_schema: {
        type: 'object',
        properties: { city: { type: 'string', description: 'City name' }, days: { type: 'integer' } },
        required: ['city', 'days'],
        additionalProperties: false,
      },
    });
  });

  it('a tool with no params has an empty object schema', () => {
    expect(buildTool('ping', 'Health check', {}).input_schema).toEqual({
      type: 'object', properties: {}, required: [], additionalProperties: false,
    });
  });

  it('rejects invalid tool names and empty descriptions', () => {
    expect(() => buildTool('get weather', 'x', {})).toThrow(/name/);
    expect(() => buildTool('a'.repeat(65), 'x', {})).toThrow(/name/);
    expect(() => buildTool('ok', '  ', {})).toThrow(/description/);
  });

  it('rejects unsupported types', () => {
    expect(() => toJsonSchema({ type: 'date' } as unknown as ParamSpec)).toThrow(TypeError);
  });
});

describe('L2 · optional, enums, arrays and nested objects', () => {
  it('optional params are left out of required', () => {
    const tool = buildTool('search', 'Search docs', { q: { type: 'string' }, limit: { type: 'integer', optional: true } });
    expect(tool.input_schema.required).toEqual(['q']);
  });

  it('string enums', () => {
    expect(toJsonSchema({ type: 'string', enum: ['c', 'f'] })).toEqual({ type: 'string', enum: ['c', 'f'] });
    expect(() => toJsonSchema({ type: 'string', enum: [] })).toThrow(/enum/);
    expect(() => toJsonSchema({ type: 'string', enum: ['a', 'a'] })).toThrow(/enum/);
  });

  it('arrays and nested objects get their own required list', () => {
    const schema = toJsonSchema({
      type: 'object',
      description: 'Location',
      properties: { lat: { type: 'number' }, label: { type: 'string', optional: true }, tags: { type: 'array', items: { type: 'string' } } },
    });
    expect(schema).toEqual({
      type: 'object',
      description: 'Location',
      properties: { lat: { type: 'number' }, label: { type: 'string' }, tags: { type: 'array', items: { type: 'string' } } },
      required: ['lat', 'tags'],
      additionalProperties: false,
    });
  });

  it('the optional flag never leaks into the schema', () => {
    const s = toJsonSchema({ type: 'number', optional: true });
    expect(s).toEqual({ type: 'number' });
  });
});

describe('L3 · TypeScript types and example validation', () => {
  const params: Record<string, ParamSpec> = {
    city: { type: 'string', description: 'City name' },
    unit: { type: 'string', enum: ['c', 'f'], optional: true },
    days: { type: 'integer' },
    tags: { type: 'array', items: { type: 'string', enum: ['a', 'b'] } },
    loc: { type: 'object', properties: { lat: { type: 'number' }, lng: { type: 'number', optional: true } } },
  };
  let tool: ToolDefinition;
  beforeEach(() => { tool = buildTool('get_weather', 'Get the weather', params); });

  it('generates a TypeScript type', () => {
    expect(toTypeScript('get_weather', params)).toBe(
      [
        'type GetWeather = {',
        '  /** City name */',
        '  city: string;',
        '  unit?: "c" | "f";',
        '  days: number;',
        '  tags: ("a" | "b")[];',
        '  loc: { lat: number; lng?: number };',
        '};',
      ].join('\n'),
    );
  });

  it('handles empty params, odd keys and arrays of objects', () => {
    expect(toTypeScript('search-docs', {})).toBe('type SearchDocs = {};');
    expect(toTypeScript('x', { 'content-type': { type: 'string' }, rows: { type: 'array', items: { type: 'object', properties: {} } } }))
      .toBe('type X = {\n  "content-type": string;\n  rows: {}[];\n};');
  });

  it('a valid value has no errors', () => {
    expect(validate(tool.input_schema, { city: 'Pune', days: 3, tags: ['a'], loc: { lat: 18.5 } })).toEqual([]);
  });

  it('reports wrong types, enums, missing and extra properties with paths', () => {
    const errors = validate(tool.input_schema, { city: 7, unit: 'k', days: 1.5, tags: ['a', 'z'], loc: { lng: 1 }, extra: true });
    expect(errors).toEqual([
      '$.city: expected string',
      '$.unit: must be one of c, f',
      '$.days: expected integer',
      '$.tags[1]: must be one of a, b',
      '$.loc.lat: is required',
      '$.extra: is not allowed',
    ]);
  });

  it('rejects null, arrays and non-finite numbers where objects or numbers are expected', () => {
    expect(validate(tool.input_schema, null)).toEqual(['$: expected object']);
    expect(validate(tool.input_schema, [])).toEqual(['$: expected object']);
    expect(validate({ type: 'number' }, Number.NaN)).toEqual(['$: expected number']);
  });

  it('validateExamples returns only the invalid examples, with their index', () => {
    const good = { city: 'Pune', days: 1, tags: [], loc: { lat: 1 } };
    const result = validateExamples(tool, [good, { ...good, days: 'two' }, good]);
    expect(result).toEqual([{ index: 1, errors: ['$.days: expected integer'] }]);
  });
});
