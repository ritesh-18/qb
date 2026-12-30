// Write your solution here. The tests import from this file.
// Keep the exported names and signatures; change everything else freely.
//
// The TYPES are given to you because the tests check them with expectTypeOf,
// and the file must compile. Read them carefully (L3 is about them), then
// write the runtime code. Add a constructor and private fields as you like.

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

export class Schema<T> {
  /** Type-only marker so Infer<S> can read T. Never set at runtime. */
  declare readonly _output: T;

  parse(input: unknown): T {
    throw new Error('TODO');
  }

  safeParse(input: unknown): SafeParseResult<T> {
    throw new Error('TODO');
  }

  // L2
  optional(): Schema<T | undefined> {
    throw new Error('TODO');
  }

  refine(check: (value: T) => boolean, message?: string): Schema<T> {
    throw new Error('TODO');
  }

  // L3
  default(value: Exclude<T, undefined>): Schema<Exclude<T, undefined>> {
    throw new Error('TODO');
  }

  transform<U>(fn: (value: T) => U): Schema<U> {
    throw new Error('TODO');
  }
}

// L3: type inference
export type Infer<S extends Schema<any>> = S['_output'];

export type Shape = { [key: string]: Schema<any> };
type OptionalKeys<S extends Shape> = { [K in keyof S]: undefined extends Infer<S[K]> ? K : never }[keyof S];
type RequiredKeys<S extends Shape> = Exclude<keyof S, OptionalKeys<S>>;
type Simplify<T> = { [K in keyof T]: T[K] } & {};
export type ObjectOutput<S extends Shape> = Simplify<
  { [K in RequiredKeys<S>]: Infer<S[K]> } & { [K in OptionalKeys<S>]?: Infer<S[K]> }
>;

function string(): Schema<string> {
  throw new Error('TODO');
}

function number(): Schema<number> {
  throw new Error('TODO');
}

function boolean(): Schema<boolean> {
  throw new Error('TODO');
}

function literal<const L extends string | number | boolean | null>(value: L): Schema<L> {
  throw new Error('TODO');
}

function object<S extends Shape>(shape: S): Schema<ObjectOutput<S>> {
  throw new Error('TODO');
}

// L2
function array<T>(item: Schema<T>): Schema<T[]> {
  throw new Error('TODO');
}

function union<const S extends readonly [Schema<any>, ...Schema<any>[]]>(options: S): Schema<Infer<S[number]>> {
  throw new Error('TODO');
}

export const s = { string, number, boolean, literal, object, array, union };
