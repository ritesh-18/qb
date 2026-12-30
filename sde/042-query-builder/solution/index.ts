export type Param = string | number | boolean | null;
export type Op = '=' | '!=' | '<' | '<=' | '>' | '>=' | 'LIKE';
export type Direction = 'ASC' | 'DESC';
export type JoinType = 'INNER' | 'LEFT';

export interface SqlQuery {
  text: string;
  params: Param[];
}

export type Condition =
  | { column: string; op: Op; value: Param }
  | { column: string; in: Param[] }
  | { and: Condition[] }
  | { or: Condition[] };

const OPS = new Set<string>(['=', '!=', '<', '<=', '>', '>=', 'LIKE']);

/** Quotes an identifier. "a.b" becomes "a"."b"; embedded quotes are doubled. */
export function quoteIdent(name: string): string {
  if (typeof name !== 'string' || name.length === 0) {
    throw new Error('invalid identifier: empty');
  }
  if (name === '*') return '*';
  return name
    .split('.')
    .map((part) => {
      if (part.length === 0 || part.includes('\0')) {
        throw new Error(`invalid identifier: ${JSON.stringify(name)}`);
      }
      if (part === '*') return '*';
      return `"${part.replace(/"/g, '""')}"`;
    })
    .join('.');
}

/** Collects values and hands out $1, $2, ... placeholders in order. */
class Params {
  readonly values: Param[] = [];
  add(v: Param): string {
    if (v === undefined) throw new Error('undefined is not a valid parameter value');
    this.values.push(v);
    return `$${this.values.length}`;
  }
}

function renderCondition(c: Condition, p: Params): string {
  if ('and' in c || 'or' in c) {
    const isAnd = 'and' in c;
    const list = isAnd ? c.and : c.or;
    if (list.length === 0) return isAnd ? '1 = 1' : '1 = 0';
    if (list.length === 1) return renderCondition(list[0]!, p);
    return `(${list.map((x) => renderCondition(x, p)).join(isAnd ? ' AND ' : ' OR ')})`;
  }
  const col = quoteIdent(c.column);
  if ('in' in c) {
    if (!Array.isArray(c.in)) throw new Error('IN expects an array');
    if (c.in.length === 0) return '1 = 0'; // "x IN ()" is a syntax error; nothing matches
    return `${col} IN (${c.in.map((v) => p.add(v)).join(', ')})`;
  }
  if (!OPS.has(c.op)) throw new Error(`invalid operator: ${String(c.op)}`);
  if (c.value === null) {
    if (c.op === '=') return `${col} IS NULL`;
    if (c.op === '!=') return `${col} IS NOT NULL`;
    throw new Error(`cannot compare null with ${c.op}`);
  }
  return `${col} ${c.op} ${p.add(c.value)}`;
}

function renderWhere(wheres: Condition[], p: Params): string {
  if (wheres.length === 0) return '';
  return ' WHERE ' + wheres.map((w) => renderCondition(w, p)).join(' AND ');
}

abstract class WhereBuilder {
  protected wheres: Condition[] = [];

  where(column: string, op: Op, value: Param): this;
  where(condition: Condition): this;
  where(a: string | Condition, op?: Op, value?: Param): this {
    this.wheres.push(typeof a === 'string' ? { column: a, op: op as Op, value: value as Param } : a);
    return this;
  }

  whereIn(column: string, values: Param[]): this {
    this.wheres.push({ column, in: values });
    return this;
  }

  abstract toSQL(): SqlQuery;
}

function checkNonNegInt(n: number, what: string): void {
  if (!Number.isInteger(n) || n < 0) throw new RangeError(`${what} must be a non-negative integer`);
}

export class SelectBuilder extends WhereBuilder {
  private joins: { table: string; left: string; right: string; type: JoinType }[] = [];
  private orders: { column: string; dir: Direction }[] = [];
  private limitN?: number;
  private offsetN?: number;

  constructor(private readonly table: string, private readonly columns: string[]) {
    super();
  }

  join(table: string, leftColumn: string, rightColumn: string, type: JoinType = 'INNER'): this {
    if (type !== 'INNER' && type !== 'LEFT') throw new Error(`invalid join type: ${String(type)}`);
    this.joins.push({ table, left: leftColumn, right: rightColumn, type });
    return this;
  }

  orderBy(column: string, dir: Direction = 'ASC'): this {
    if (dir !== 'ASC' && dir !== 'DESC') throw new Error(`invalid direction: ${String(dir)}`);
    this.orders.push({ column, dir });
    return this;
  }

  limit(n: number): this {
    checkNonNegInt(n, 'limit');
    this.limitN = n;
    return this;
  }

  offset(n: number): this {
    checkNonNegInt(n, 'offset');
    this.offsetN = n;
    return this;
  }

  toSQL(): SqlQuery {
    if (this.columns.length === 0) throw new Error('select needs at least one column');
    const p = new Params();
    let sql = `SELECT ${this.columns.map(quoteIdent).join(', ')} FROM ${quoteIdent(this.table)}`;
    for (const j of this.joins) {
      sql += ` ${j.type} JOIN ${quoteIdent(j.table)} ON ${quoteIdent(j.left)} = ${quoteIdent(j.right)}`;
    }
    sql += renderWhere(this.wheres, p);
    if (this.orders.length) {
      sql += ' ORDER BY ' + this.orders.map((o) => `${quoteIdent(o.column)} ${o.dir}`).join(', ');
    }
    // Safe to inline: both were validated as non-negative integers.
    if (this.limitN !== undefined) sql += ` LIMIT ${this.limitN}`;
    if (this.offsetN !== undefined) sql += ` OFFSET ${this.offsetN}`;
    return { text: sql, params: p.values };
  }
}

export class InsertBuilder {
  private returningCols: string[] = [];

  constructor(private readonly table: string, private readonly rows: Record<string, Param>[]) {}

  returning(columns: string[]): this {
    this.returningCols = columns;
    return this;
  }

  toSQL(): SqlQuery {
    if (this.rows.length === 0) throw new Error('insert needs at least one row');
    const columns = Object.keys(this.rows[0]!);
    if (columns.length === 0) throw new Error('insert needs at least one column');
    const key = [...columns].sort().join('\u0000');
    const p = new Params();
    const tuples = this.rows.map((row) => {
      if (Object.keys(row).sort().join('\u0000') !== key) {
        throw new Error('every row must have the same columns');
      }
      return `(${columns.map((c) => p.add(row[c]!)).join(', ')})`;
    });
    let sql = `INSERT INTO ${quoteIdent(this.table)} (${columns.map(quoteIdent).join(', ')}) VALUES ${tuples.join(', ')}`;
    if (this.returningCols.length) sql += ` RETURNING ${this.returningCols.map(quoteIdent).join(', ')}`;
    return { text: sql, params: p.values };
  }
}

export class UpdateBuilder extends WhereBuilder {
  private returningCols: string[] = [];

  constructor(private readonly table: string, private readonly set: Record<string, Param>) {
    super();
  }

  returning(columns: string[]): this {
    this.returningCols = columns;
    return this;
  }

  toSQL(): SqlQuery {
    const columns = Object.keys(this.set);
    if (columns.length === 0) throw new Error('update needs at least one column');
    // Refuse to build "UPDATE t SET ..." with no WHERE: it would touch every row.
    if (this.wheres.length === 0) throw new Error('UPDATE without WHERE is not allowed');
    const p = new Params();
    const sets = columns.map((c) => `${quoteIdent(c)} = ${p.add(this.set[c]!)}`).join(', ');
    let sql = `UPDATE ${quoteIdent(this.table)} SET ${sets}`;
    sql += renderWhere(this.wheres, p);
    if (this.returningCols.length) sql += ` RETURNING ${this.returningCols.map(quoteIdent).join(', ')}`;
    return { text: sql, params: p.values };
  }
}

export function select(table: string, columns: string[] = ['*']): SelectBuilder {
  return new SelectBuilder(table, columns);
}

export function insert(table: string, rows: Record<string, Param> | Record<string, Param>[]): InsertBuilder {
  return new InsertBuilder(table, Array.isArray(rows) ? rows : [rows]);
}

export function update(table: string, set: Record<string, Param>): UpdateBuilder {
  return new UpdateBuilder(table, set);
}
