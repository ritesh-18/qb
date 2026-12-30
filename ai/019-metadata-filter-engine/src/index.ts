// Write your solution here. Keep exported names and signatures.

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

// Given to you: throw this for every invalid filter.
export class FilterError extends Error {
  override name = 'FilterError';
}

// L1
export function evaluate(filter: Filter, meta: Metadata): boolean {
  throw new Error('TODO');
}

// L2
export function compile(filter: Filter, schema?: Schema): Predicate {
  throw new Error('TODO');
}

// L3
export function toSql(filter: Filter, schema: Schema, opts: SqlOptions = {}): { sql: string; params: unknown[] } {
  throw new Error('TODO');
}
