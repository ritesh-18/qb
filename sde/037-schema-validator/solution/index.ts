export type Path = (string | number)[];

export interface Issue {
  path: Path;
  message: string;
}

export class ValidationError extends Error {
  constructor(readonly issues: Issue[]) {
    super(issues.map((i) => `${i.path.length ? i.path.join('.') : '(root)'}: ${i.message}`).join('; '));
    this.name = 'ValidationError';
  }
}

export type SafeParseResult<T> = { success: true; data: T } | { success: false; error: ValidationError };

type Result<T> = { ok: true; value: T } | { ok: false; issues: Issue[] };
type Runner<T> = (input: unknown, path: Path) => Result<T>;

const ok = <T>(value: T): Result<T> => ({ ok: true, value });
const fail = (path: Path, message: string): Result<never> => ({ ok: false, issues: [{ path, message }] });

function typeName(v: unknown): string {
  if (v === null) return 'null';
  if (Array.isArray(v)) return 'array';
  if (typeof v === 'number' && Number.isNaN(v)) return 'nan';
  return typeof v;
}

function typeIssue(expected: string, input: unknown, path: Path): Result<never> {
  return fail(path, input === undefined ? 'Required' : `Expected ${expected}, received ${typeName(input)}`);
}

export class Schema<T> {
  /** Type-only marker so Infer<S> can read T. Never set at runtime. */
  declare readonly _output: T;

  constructor(private readonly runner: Runner<T>) {}

  /** @internal used by composite schemas to validate a child at a path. */
  _run(input: unknown, path: Path): Result<T> {
    return this.runner(input, path);
  }

  parse(input: unknown): T {
    const r = this.runner(input, []);
    if (!r.ok) throw new ValidationError(r.issues);
    return r.value;
  }

  safeParse(input: unknown): SafeParseResult<T> {
    const r = this.runner(input, []);
    return r.ok ? { success: true, data: r.value } : { success: false, error: new ValidationError(r.issues) };
  }

  optional(): Schema<T | undefined> {
    return new Schema<T | undefined>((input, path) => (input === undefined ? ok(undefined) : this.runner(input, path)));
  }

  /** Runs after this schema succeeds. */
  refine(check: (value: T) => boolean, message = 'Invalid value'): Schema<T> {
    return new Schema<T>((input, path) => {
      const r = this.runner(input, path);
      if (!r.ok) return r;
      return check(r.value) ? r : fail(path, message);
    });
  }

  // L3
  default(value: Exclude<T, undefined>): Schema<Exclude<T, undefined>> {
    return new Schema<Exclude<T, undefined>>((input, path) =>
      input === undefined ? ok(structuredClone(value)) : (this.runner(input, path) as Result<Exclude<T, undefined>>),
    );
  }

  transform<U>(fn: (value: T) => U): Schema<U> {
    return new Schema<U>((input, path) => {
      const r = this.runner(input, path);
      return r.ok ? ok(fn(r.value)) : r;
    });
  }
}

export type Infer<S extends Schema<any>> = S['_output'];

export type Shape = { [key: string]: Schema<any> };
type OptionalKeys<S extends Shape> = { [K in keyof S]: undefined extends Infer<S[K]> ? K : never }[keyof S];
type RequiredKeys<S extends Shape> = Exclude<keyof S, OptionalKeys<S>>;
type Simplify<T> = { [K in keyof T]: T[K] } & {};
export type ObjectOutput<S extends Shape> = Simplify<
  { [K in RequiredKeys<S>]: Infer<S[K]> } & { [K in OptionalKeys<S>]?: Infer<S[K]> }
>;

const isPlainObject = (v: unknown): v is Record<string, unknown> =>
  typeof v === 'object' && v !== null && !Array.isArray(v);

function string(): Schema<string> {
  return new Schema((input, path) => (typeof input === 'string' ? ok(input) : typeIssue('string', input, path)));
}

function number(): Schema<number> {
  return new Schema((input, path) =>
    typeof input === 'number' && !Number.isNaN(input) ? ok(input) : typeIssue('number', input, path),
  );
}

function boolean(): Schema<boolean> {
  return new Schema((input, path) => (typeof input === 'boolean' ? ok(input) : typeIssue('boolean', input, path)));
}

function literal<const L extends string | number | boolean | null>(value: L): Schema<L> {
  return new Schema((input, path) =>
    input === value ? ok(value) : fail(path, `Expected ${JSON.stringify(value)}, received ${JSON.stringify(input) ?? 'undefined'}`),
  );
}

function object<S extends Shape>(shape: S): Schema<ObjectOutput<S>> {
  return new Schema<ObjectOutput<S>>((input, path) => {
    if (!isPlainObject(input)) return typeIssue('object', input, path);
    const out: Record<string, unknown> = {};
    const issues: Issue[] = [];
    for (const [key, schema] of Object.entries(shape)) {
      const present = Object.hasOwn(input, key);
      const r = schema._run(present ? input[key] : undefined, [...path, key]);
      if (!r.ok) issues.push(...r.issues);
      else if (present || r.value !== undefined) out[key] = r.value; // missing optional keys stay missing
    }
    // Unknown keys are stripped.
    return issues.length ? { ok: false, issues } : ok(out as ObjectOutput<S>);
  });
}

function array<T>(item: Schema<T>): Schema<T[]> {
  return new Schema<T[]>((input, path) => {
    if (!Array.isArray(input)) return typeIssue('array', input, path);
    const out: T[] = [];
    const issues: Issue[] = [];
    input.forEach((v, i) => {
      const r = item._run(v, [...path, i]);
      if (r.ok) out.push(r.value);
      else issues.push(...r.issues);
    });
    return issues.length ? { ok: false, issues } : ok(out);
  });
}

function union<const S extends readonly [Schema<any>, ...Schema<any>[]]>(options: S): Schema<Infer<S[number]>> {
  return new Schema<Infer<S[number]>>((input, path) => {
    for (const option of options) {
      const r = option._run(input, path);
      if (r.ok) return r;
    }
    return fail(path, 'No union member matched');
  });
}

export const s = { string, number, boolean, literal, object, array, union };
