import { describe, it, expect, vi } from 'vitest';
import {
  validate,
  parse,
  formatPath,
  formatErrors,
  generateStructured,
  StructuredOutputError,
  FEEDBACK_HEADER,
  type Schema,
  type ChatMessage,
  type LLM,
} from '../src/index';

const person: Schema = {
  type: 'object',
  required: ['name', 'age'],
  additionalProperties: false,
  properties: {
    name: { type: 'string', minLength: 1, maxLength: 20 },
    age: { type: 'integer', minimum: 0, maximum: 150 },
    email: { type: 'string', pattern: '^[^@\\s]+@[^@\\s]+$' },
    role: { type: 'string', enum: ['admin', 'user'], default: 'user' },
    tags: { type: 'array', items: { type: 'string' }, maxItems: 3, default: [] },
    manager: { type: 'string', nullable: true },
  },
};
const codes = (errs: { path: unknown; code: string }[]) => errs.map((e) => [e.path, e.code]);

describe('L1 · validate against a schema subset', () => {
  it('formatPath turns a path array into $-notation', () => {
    expect(formatPath([])).toBe('$');
    expect(formatPath(['items', 2, 'price'])).toBe('$.items[2].price');
  });

  it('a valid object has no errors', () => {
    expect(validate({ name: 'Asha', age: 30, email: 'a@b.co', role: 'admin', tags: ['x'], manager: null }, person)).toEqual([]);
  });

  it('reports type errors with paths and does not look inside the wrong type', () => {
    const errs = validate({ name: 5, age: 1.5, tags: 'x' }, person);
    expect(codes(errs)).toEqual([
      [['name'], 'type'],
      [['age'], 'type'],
      [['tags'], 'type'],
    ]);
    expect(errs[1]!.message).toBe('expected integer, got number');
    expect(validate([], { type: 'object', properties: {} })[0]!.message).toBe('expected object, got array');
  });

  it('reports missing required fields and unknown properties', () => {
    expect(codes(validate({ nick: 'a' }, person))).toEqual([
      [['name'], 'required'],
      [['age'], 'required'],
      [['nick'], 'unknown_property'],
    ]);
  });

  it('checks lengths, ranges, patterns, enums and array sizes', () => {
    const errs = validate({ name: '', age: 200, email: 'nope', role: 'root', tags: ['a', 'b', 'c', 'd'] }, person);
    expect(codes(errs)).toEqual([
      [['name'], 'too_short'],
      [['age'], 'too_big'],
      [['email'], 'pattern'],
      [['role'], 'enum'],
      [['tags'], 'too_long'],
    ]);
  });

  it('validates nested array items with index paths; null only where nullable', () => {
    const errs = validate({ name: 'A', age: 1, tags: ['ok', 3], email: null }, person);
    expect(codes(errs)).toEqual([
      [['email'], 'type'],
      [['tags', 1], 'type'],
    ]);
  });
});

describe('L2 · defaults and coercion', () => {
  it('fills defaults for missing fields without sharing the default object', () => {
    const a = parse({ name: 'A', age: 1 }, person);
    const b = parse({ name: 'B', age: 2 }, person);
    expect(a).toEqual({ ok: true, data: { name: 'A', age: 1, role: 'user', tags: [] } });
    if (a.ok && b.ok) {
      (a.data as { tags: string[] }).tags.push('changed');
      expect((b.data as { tags: string[] }).tags).toEqual([]);
    }
  });

  it('does not coerce unless asked', () => {
    const r = parse({ name: 'A', age: '42' }, person);
    expect(r.ok).toBe(false);
    if (!r.ok) expect(codes(r.errors)).toEqual([[['age'], 'type']]);
  });

  it('coerces numeric strings, boolean strings and numbers-to-strings', () => {
    const schema: Schema = {
      type: 'object',
      properties: { n: { type: 'number' }, i: { type: 'integer' }, b: { type: 'boolean' }, s: { type: 'string' } },
    };
    expect(parse({ n: ' 3.5 ', i: '-7', b: 'false', s: 12 }, schema, { coerce: true })).toEqual({
      ok: true,
      data: { n: 3.5, i: -7, b: false, s: '12' },
    });
  });

  it('refuses unsafe coercions', () => {
    const schema: Schema = { type: 'object', properties: { i: { type: 'integer' }, n: { type: 'number' }, b: { type: 'boolean' } } };
    const r = parse({ i: '2.5', n: 'twelve', b: 'yes' }, schema, { coerce: true });
    expect(r.ok).toBe(false);
    if (!r.ok) expect(codes(r.errors)).toEqual([[['i'], 'type'], [['n'], 'type'], [['b'], 'type']]);
  });

  it('constraints apply after coercion, and the input is not mutated', () => {
    const input = { name: 'A', age: '151' };
    const r = parse(input, person, { coerce: true });
    expect(r.ok).toBe(false);
    if (!r.ok) expect(codes(r.errors)).toEqual([[['age'], 'too_big']]);
    expect(input).toEqual({ name: 'A', age: '151' });
  });

  it('keeps extra keys when additionalProperties is not false', () => {
    const schema: Schema = { type: 'object', properties: { a: { type: 'number' } } };
    expect(parse({ a: 1, extra: true }, schema)).toEqual({ ok: true, data: { a: 1, extra: true } });
  });
});

describe('L3 · retry loop with a mock LLM', () => {
  const ask: ChatMessage[] = [{ role: 'user', content: 'Extract the person.' }];
  const scripted = (...outputs: string[]) => {
    let i = 0;
    return vi.fn<LLM>(async () => outputs[Math.min(i++, outputs.length - 1)]!);
  };

  it('returns on the first valid answer', async () => {
    const llm = scripted('{"name":"Asha","age":"31"}');
    const r = await generateStructured({ llm, schema: person, messages: ask });
    expect(r).toEqual({ data: { name: 'Asha', age: 31, role: 'user', tags: [] }, attempts: 1 });
    expect(llm).toHaveBeenCalledTimes(1);
  });

  it('feeds the errors back and succeeds on a later attempt', async () => {
    const llm = scripted('{"name":"Asha"}', '{"name":"Asha","age":31}');
    const r = await generateStructured({ llm, schema: person, messages: ask });
    expect(r.attempts).toBe(2);
    const second = llm.mock.calls[1]![0];
    expect(second).toHaveLength(3);
    expect(second[1]).toEqual({ role: 'assistant', content: '{"name":"Asha"}' });
    expect(second[2]!.role).toBe('user');
    expect(second[2]!.content).toContain(FEEDBACK_HEADER);
    expect(second[2]!.content).toContain('- $.age: is required');
  });

  it('treats invalid JSON as an error to feed back', async () => {
    const llm = scripted('Sure! {name: Asha}', '{"name":"Asha","age":3}');
    await generateStructured({ llm, schema: person, messages: ask });
    expect(llm.mock.calls[1]![0][2]!.content).toMatch(/invalid JSON/);
  });

  it('gives up after maxAttempts with the last errors and output', async () => {
    const llm = scripted('{"name":"A","age":-1}');
    const p = generateStructured({ llm, schema: person, messages: ask, maxAttempts: 2 });
    await expect(p).rejects.toBeInstanceOf(StructuredOutputError);
    const err = (await p.catch((e) => e)) as StructuredOutputError;
    expect(err.attempts).toBe(2);
    expect(err.lastOutput).toBe('{"name":"A","age":-1}');
    expect(codes(err.errors)).toEqual([[['age'], 'too_small']]);
    expect(llm).toHaveBeenCalledTimes(2);
  });

  it('does not mutate the caller messages; formatErrors is one line per error', async () => {
    const msgs = [...ask];
    await generateStructured({ llm: scripted('{}', '{"name":"A","age":1}'), schema: person, messages: msgs });
    expect(msgs).toEqual(ask);
    expect(
      formatErrors([
        { path: ['a'], code: 'type', message: 'x' },
        { path: [0], code: 'required', message: 'y' },
      ]),
    ).toBe('- $.a: x\n- $[0]: y');
  });

  it('rejects maxAttempts below 1, and does not retry when the LLM itself throws', async () => {
    await expect(generateStructured({ llm: scripted('{}'), schema: person, messages: ask, maxAttempts: 0 })).rejects.toThrow(RangeError);
    const failing = vi.fn<LLM>(async () => {
      throw new Error('rate limited');
    });
    await expect(generateStructured({ llm: failing, schema: person, messages: ask })).rejects.toThrow(/rate limited/);
    expect(failing).toHaveBeenCalledTimes(1);
  });
});
