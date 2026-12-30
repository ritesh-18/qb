import { describe, it, expect, expectTypeOf, vi } from 'vitest';
import { s, ValidationError, type Infer } from '../src/index';

function issuesOf(fn: () => unknown) {
  try {
    fn();
  } catch (e) {
    if (e instanceof ValidationError) return e.issues;
    throw e;
  }
  throw new Error('expected a ValidationError');
}

describe('L1 · primitives, objects, parse', () => {
  it('primitives return valid input unchanged', () => {
    expect(s.string().parse('hi')).toBe('hi');
    expect(s.number().parse(0)).toBe(0);
    expect(s.boolean().parse(false)).toBe(false);
  });

  it('primitives reject the wrong type with a clear message', () => {
    expect(issuesOf(() => s.string().parse(42))).toEqual([{ path: [], message: 'Expected string, received number' }]);
    expect(issuesOf(() => s.number().parse(Number.NaN))).toEqual([{ path: [], message: 'Expected number, received nan' }]);
    expect(issuesOf(() => s.boolean().parse(null))).toEqual([{ path: [], message: 'Expected boolean, received null' }]);
    expect(issuesOf(() => s.number().parse(undefined))).toEqual([{ path: [], message: 'Required' }]);
  });

  it('objects validate each key, strip unknown keys, and return a new object', () => {
    const User = s.object({ name: s.string(), age: s.number() });
    const input = { name: 'Asha', age: 30, admin: true };
    const out = User.parse(input);
    expect(out).toEqual({ name: 'Asha', age: 30 });
    expect(out).not.toBe(input);
  });

  it('objects collect every issue with its path', () => {
    const User = s.object({ name: s.string(), age: s.number(), active: s.boolean() });
    expect(issuesOf(() => User.parse({ name: 1, active: true }))).toEqual([
      { path: ['name'], message: 'Expected string, received number' },
      { path: ['age'], message: 'Required' },
    ]);
    expect(issuesOf(() => User.parse([]))).toEqual([{ path: [], message: 'Expected object, received array' }]);
  });

  it('safeParse never throws', () => {
    const Name = s.string();
    expect(Name.safeParse('ok')).toEqual({ success: true, data: 'ok' });
    const bad = Name.safeParse(5);
    expect(bad.success).toBe(false);
    if (!bad.success) {
      expect(bad.error).toBeInstanceOf(ValidationError);
      expect(bad.error.message).toBe('(root): Expected string, received number');
    }
  });
});

describe('L2 · arrays, optional, unions, refinements, paths', () => {
  it('arrays validate every item and report the index in the path', () => {
    const Users = s.array(s.object({ name: s.string() }));
    expect(Users.parse([{ name: 'a' }, { name: 'b' }])).toEqual([{ name: 'a' }, { name: 'b' }]);
    expect(issuesOf(() => Users.parse([{ name: 'a' }, { name: 2 }, {}]))).toEqual([
      { path: [1, 'name'], message: 'Expected string, received number' },
      { path: [2, 'name'], message: 'Required' },
    ]);
  });

  it('optional allows undefined and leaves missing keys missing', () => {
    const Profile = s.object({ bio: s.string().optional(), name: s.string() });
    const out = Profile.parse({ name: 'x' });
    expect(out).toEqual({ name: 'x' });
    expect('bio' in out).toBe(false);
    expect(Profile.parse({ name: 'x', bio: 'hi' })).toEqual({ name: 'x', bio: 'hi' });
    expect(issuesOf(() => Profile.parse({ name: 'x', bio: 3 }))).toEqual([
      { path: ['bio'], message: 'Expected string, received number' },
    ]);
  });

  it('union returns the first member that matches', () => {
    const Id = s.union([s.string(), s.number()]);
    expect(Id.parse('a1')).toBe('a1');
    expect(Id.parse(7)).toBe(7);
    expect(issuesOf(() => Id.parse(true))).toEqual([{ path: [], message: 'No union member matched' }]);
  });

  it('literal and union make discriminated shapes', () => {
    const Event = s.union([
      s.object({ type: s.literal('click'), x: s.number() }),
      s.object({ type: s.literal('key'), key: s.string() }),
    ]);
    expect(Event.parse({ type: 'key', key: 'Enter' })).toEqual({ type: 'key', key: 'Enter' });
    expect(issuesOf(() => Event.parse({ type: 'scroll' }))[0]!.message).toBe('No union member matched');
  });

  it('refine runs only after the type check and uses the given message', () => {
    const check = vi.fn((n: number) => n >= 18);
    const Age = s.number().refine(check, 'Must be an adult');
    expect(Age.parse(21)).toBe(21);
    expect(issuesOf(() => Age.parse(12))).toEqual([{ path: [], message: 'Must be an adult' }]);
    expect(issuesOf(() => Age.parse('x'))[0]!.message).toBe('Expected number, received string');
    expect(check).toHaveBeenCalledTimes(2);
    expect(issuesOf(() => s.string().refine((v) => v.length > 0).parse(''))[0]!.message).toBe('Invalid value');
  });

  it('nested paths go all the way down', () => {
    const Org = s.object({ teams: s.array(s.object({ members: s.array(s.string().refine((v) => v.includes('@'), 'Bad email')) })) });
    expect(issuesOf(() => Org.parse({ teams: [{ members: ['a@x.com'] }, { members: ['ok@x', 'nope'] }] }))).toEqual([
      { path: ['teams', 1, 'members', 1], message: 'Bad email' },
    ]);
  });
});

describe('L3 · inference, defaults, transforms', () => {
  it('Infer<typeof schema> gives the right TypeScript type', () => {
    const User = s.object({
      name: s.string(),
      age: s.number().optional(),
      tags: s.array(s.string()),
      role: s.union([s.literal('admin'), s.literal('user')]),
    });
    type User = Infer<typeof User>;
    expectTypeOf<User>().toEqualTypeOf<{
      name: string;
      age?: number | undefined;
      tags: string[];
      role: 'admin' | 'user';
    }>();
    const u: User = User.parse({ name: 'a', tags: [], role: 'user' });
    expect(u).toEqual({ name: 'a', tags: [], role: 'user' });
  });

  it('default fills in missing values and makes the key required in the type', () => {
    const Settings = s.object({ theme: s.string().default('light'), size: s.number().optional().default(12) });
    expectTypeOf<Infer<typeof Settings>>().toEqualTypeOf<{ theme: string; size: number }>();
    expect(Settings.parse({})).toEqual({ theme: 'light', size: 12 });
    expect(Settings.parse({ theme: 'dark', size: 14 })).toEqual({ theme: 'dark', size: 14 });
    expect(issuesOf(() => Settings.parse({ theme: 1 }))[0]!.path).toEqual(['theme']);
  });

  it('default values are copied, so callers cannot share and mutate them', () => {
    const List = s.object({ items: s.array(s.string()).default([]) });
    const a = List.parse({});
    a.items.push('x');
    expect(List.parse({}).items).toEqual([]);
  });

  it('transform changes the output value and type', () => {
    const DateStr = s.string().transform((v) => new Date(v));
    expectTypeOf<Infer<typeof DateStr>>().toEqualTypeOf<Date>();
    expect(DateStr.parse('2026-01-02T00:00:00Z').getUTCFullYear()).toBe(2026);
    expect(issuesOf(() => DateStr.parse(5))[0]!.message).toBe('Expected string, received number');
  });

  it('refine after transform sees the transformed value', () => {
    const Trimmed = s
      .string()
      .transform((v) => v.trim())
      .refine((v) => v.length >= 3, 'Too short');
    expect(Trimmed.parse('  hello ')).toBe('hello');
    expect(issuesOf(() => Trimmed.parse('  hi  '))).toEqual([{ path: [], message: 'Too short' }]);
  });
});
