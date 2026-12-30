import { describe, it, expect } from 'vitest';
import {
  extractJson,
  parseLlmJson,
  repairJson,
  parseLenient,
  validate,
  buildRepairPrompt,
  checkLlmOutput,
  REPAIR_INSTRUCTION,
  type Schema,
} from '../src/index';

const fence = '```';

describe('L1 · extract JSON from model text', () => {
  it('takes the body of a ```json code fence', () => {
    const text = `Sure! Here you go:\n${fence}json\n{"name": "Asha", "age": 31}\n${fence}\nLet me know if you need more.`;
    expect(extractJson(text)).toBe('{"name": "Asha", "age": 31}');
    expect(parseLlmJson(text)).toEqual({ name: 'Asha', age: 31 });
  });

  it('accepts a fence without a language tag', () => {
    expect(parseLlmJson(`${fence}\n[1, 2, 3]\n${fence}`)).toEqual([1, 2, 3]);
  });

  it('finds a balanced object in prose, ignoring braces inside strings', () => {
    const text = 'The result is {"msg": "use } and { freely", "n": 1} as requested.';
    expect(parseLlmJson(text)).toEqual({ msg: 'use } and { freely', n: 1 });
  });

  it('skips a candidate that is not JSON and takes the next one that is', () => {
    const text = 'Set {x} to the value below:\n{"x": 5}';
    expect(extractJson(text)).toBe('{"x": 5}');
  });

  it('returns the first candidate when none parse, so it can be repaired', () => {
    expect(extractJson("data: {'a': 1,}")).toBe("{'a': 1,}");
  });

  it('returns null when there is no JSON, and parseLlmJson says so', () => {
    expect(extractJson('I cannot help with that.')).toBeNull();
    expect(() => parseLlmJson('I cannot help with that.')).toThrow(/no JSON/);
    expect(() => parseLlmJson('{"a": 1,}')).toThrow(SyntaxError);
  });
});

describe('L2 · repair common mistakes', () => {
  it('removes trailing commas in objects and arrays', () => {
    expect(JSON.parse(repairJson('{"a": [1, 2, 3,], "b": 2,\n}'))).toEqual({ a: [1, 2, 3], b: 2 });
  });

  it('converts single-quoted strings, escaping inner double quotes', () => {
    expect(JSON.parse(repairJson(`{'say': 'he said "hi"', 'it\\'s': 'ok'}`))).toEqual({ say: 'he said "hi"', "it's": 'ok' });
  });

  it('quotes unquoted keys and maps Python literals', () => {
    expect(JSON.parse(repairJson('{name: "Ravi", is_admin: True, manager: None, active: false}'))).toEqual({
      name: 'Ravi',
      is_admin: true,
      manager: null,
      active: false,
    });
  });

  it('strips comments', () => {
    expect(JSON.parse(repairJson('{\n  "a": 1, // the count\n  /* note */ "b": 2\n}'))).toEqual({ a: 1, b: 2 });
  });

  it('never changes text inside strings', () => {
    const s = '{"text": "True, None, x: y, [1,], // not a comment, \'quoted\'"}';
    expect(repairJson(s)).toBe(s);
  });

  it('parseLenient combines extract and repair, and throws SyntaxError when hopeless', () => {
    expect(parseLenient(`${fence}json\n{tags: ['a', 'b',],}\n${fence}`)).toEqual({ tags: ['a', 'b'] });
    expect(() => parseLenient('{"a": }')).toThrow(SyntaxError);
    expect(() => parseLenient('no json here')).toThrow(SyntaxError);
  });
});

describe('L3 · validate and build a repair prompt', () => {
  const schema: Schema = {
    type: 'object',
    required: ['name', 'age', 'tags'],
    properties: {
      name: { type: 'string' },
      age: { type: 'integer' },
      tags: { type: 'array', items: { type: 'string' } },
      level: { type: 'string', enum: ['junior', 'senior'] },
    },
  };

  it('returns no issues for a valid value; number accepts integers', () => {
    expect(validate({ name: 'A', age: 3, tags: [], level: 'senior' }, schema)).toEqual([]);
    expect(validate(3, { type: 'number' })).toEqual([]);
  });

  it('reports every issue with a JSON path', () => {
    expect(validate({ name: 5, tags: ['ok', 7], level: 'mid' }, schema)).toEqual([
      { path: '$.age', message: 'missing required property' },
      { path: '$.name', message: 'expected string, got number' },
      { path: '$.tags[1]', message: 'expected string, got number' },
      { path: '$.level', message: 'must be one of: "junior", "senior"' },
    ]);
  });

  it('distinguishes integer, null and array', () => {
    expect(validate(2.5, { type: 'integer' })).toEqual([{ path: '$', message: 'expected integer, got number' }]);
    expect(validate(null, { type: 'object', properties: {} })).toEqual([{ path: '$', message: 'expected object, got null' }]);
    expect(validate([], { type: 'object', properties: {} })).toEqual([{ path: '$', message: 'expected object, got array' }]);
  });

  it('buildRepairPrompt lists the problems, the schema and the previous answer', () => {
    const p = buildRepairPrompt('{"age":"x"}', [{ path: '$.age', message: 'expected integer, got string' }], schema);
    expect(p.startsWith(REPAIR_INSTRUCTION)).toBe(true);
    expect(p).toContain('Problems:\n- $.age: expected integer, got string');
    expect(p).toContain(JSON.stringify(schema, null, 2));
    expect(p.endsWith('Previous response:\n{"age":"x"}')).toBe(true);
  });

  it('truncates a very long previous answer', () => {
    const p = buildRepairPrompt('x'.repeat(50), [], schema, 10);
    expect(p.endsWith('Previous response:\n' + 'x'.repeat(10) + '\n...[truncated]')).toBe(true);
  });

  it('checkLlmOutput: ok, schema issues, and unparseable output', () => {
    const good = checkLlmOutput(`${fence}json\n{name: 'A', age: 1, tags: ['t',],}\n${fence}`, schema);
    expect(good).toEqual({ ok: true, value: { name: 'A', age: 1, tags: ['t'] } });

    const bad = checkLlmOutput('{"name": "A", "age": "one", "tags": []}', schema);
    expect(bad.ok).toBe(false);
    if (!bad.ok) {
      expect(bad.issues).toEqual([{ path: '$.age', message: 'expected integer, got string' }]);
      expect(bad.repairPrompt).toContain('- $.age: expected integer, got string');
    }

    const broken = checkLlmOutput('Sorry, I cannot do that.', schema);
    expect(broken.ok).toBe(false);
    if (!broken.ok) expect(broken.issues[0]!.message).toMatch(/^invalid JSON/);
  });
});
