// Write your solution here. The tests import from this file.
// Keep the exported names and signatures; change everything else freely.

export type Param = string | number | boolean | null;
export type Op = '=' | '!=' | '<' | '<=' | '>' | '>=' | 'LIKE';
export type Direction = 'ASC' | 'DESC';
export type JoinType = 'INNER' | 'LEFT'; // L2

export interface SqlQuery {
  text: string;
  params: Param[];
}

// L2: nested conditions
export type Condition =
  | { column: string; op: Op; value: Param }
  | { column: string; in: Param[] }
  | { and: Condition[] }
  | { or: Condition[] };

/** Quotes an identifier: users.id -> "users"."id" (L1 uses it; L3 hardens it). */
export function quoteIdent(name: string): string {
  throw new Error('TODO');
}

export class SelectBuilder {
  constructor(table: string, columns: string[]) {
    throw new Error('TODO');
  }

  where(column: string, op: Op, value: Param): this;
  where(condition: Condition): this; // L2
  where(a: string | Condition, op?: Op, value?: Param): this {
    throw new Error('TODO');
  }

  orderBy(column: string, dir: Direction = 'ASC'): this {
    throw new Error('TODO');
  }

  limit(n: number): this {
    throw new Error('TODO');
  }

  offset(n: number): this {
    throw new Error('TODO');
  }

  // L2
  whereIn(column: string, values: Param[]): this {
    throw new Error('TODO');
  }

  join(table: string, leftColumn: string, rightColumn: string, type: JoinType = 'INNER'): this {
    throw new Error('TODO');
  }

  toSQL(): SqlQuery {
    throw new Error('TODO');
  }
}

// L3
export class InsertBuilder {
  constructor(table: string, rows: Record<string, Param>[]) {
    throw new Error('TODO');
  }

  returning(columns: string[]): this {
    throw new Error('TODO');
  }

  toSQL(): SqlQuery {
    throw new Error('TODO');
  }
}

// L3
export class UpdateBuilder {
  constructor(table: string, set: Record<string, Param>) {
    throw new Error('TODO');
  }

  where(column: string, op: Op, value: Param): this;
  where(condition: Condition): this;
  where(a: string | Condition, op?: Op, value?: Param): this {
    throw new Error('TODO');
  }

  whereIn(column: string, values: Param[]): this {
    throw new Error('TODO');
  }

  returning(columns: string[]): this {
    throw new Error('TODO');
  }

  toSQL(): SqlQuery {
    throw new Error('TODO');
  }
}

export function select(table: string, columns: string[] = ['*']): SelectBuilder {
  throw new Error('TODO');
}

// L3
export function insert(table: string, rows: Record<string, Param> | Record<string, Param>[]): InsertBuilder {
  throw new Error('TODO');
}

// L3
export function update(table: string, set: Record<string, Param>): UpdateBuilder {
  throw new Error('TODO');
}
