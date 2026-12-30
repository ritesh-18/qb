export type GuardCode =
  | 'PARSE'
  | 'COMMENT'
  | 'NOT_SELECT'
  | 'MULTI_STATEMENT'
  | 'FORBIDDEN_KEYWORD'
  | 'UNSUPPORTED'
  | 'TABLE_NOT_ALLOWED'
  | 'COLUMN_NOT_ALLOWED'
  | 'PARAM';

export class SqlGuardError extends Error {
  constructor(readonly code: GuardCode, message: string) {
    super(message);
    this.name = 'SqlGuardError';
  }
}

export type Policy = { tables: Record<string, string[]>; maxLimit: number };
export type TenantScope = { column: string; tenantId: string; tables?: string[] };

type Kind = 'word' | 'qident' | 'string' | 'number' | 'punct' | 'param';
type Tok = { kind: Kind; text: string; value: string; start: number; end: number };

const FORBIDDEN = new Set([
  'insert', 'update', 'delete', 'drop', 'alter', 'create', 'truncate', 'grant', 'revoke', 'merge',
  'exec', 'execute', 'call', 'copy', 'attach', 'detach', 'pragma', 'into', 'vacuum', 'lock',
]);

const KEYWORDS = new Set([
  'select', 'from', 'where', 'and', 'or', 'not', 'as', 'join', 'inner', 'left', 'right', 'outer', 'full',
  'cross', 'on', 'using', 'group', 'by', 'order', 'asc', 'desc', 'limit', 'offset', 'having', 'in', 'is',
  'null', 'like', 'ilike', 'between', 'distinct', 'case', 'when', 'then', 'else', 'end', 'true', 'false',
  'union', 'intersect', 'except', 'all', 'with', 'exists', 'any', 'nulls', 'first', 'last', 'interval',
  'current_date', 'current_timestamp',
]);

const MULTI_OPS = ['<=', '>=', '<>', '!=', '||', '::'];

function tokenize(sql: string): Tok[] {
  const out: Tok[] = [];
  let i = 0;
  while (i < sql.length) {
    const c = sql[i]!;
    if (/\s/.test(c)) { i++; continue; }
    const start = i;
    if ((c === '-' && sql[i + 1] === '-') || (c === '/' && sql[i + 1] === '*')) {
      // Comments can hide a second statement from naive checks. Refuse them.
      throw new SqlGuardError('COMMENT', 'SQL comments are not allowed');
    }
    if (c === "'" || c === '"') {
      i++;
      let value = '';
      for (;;) {
        if (i >= sql.length) throw new SqlGuardError('PARSE', 'unterminated quote');
        if (sql[i] === c) {
          if (sql[i + 1] === c) { value += c; i += 2; continue; } // doubled quote = escaped quote
          i++;
          break;
        }
        value += sql[i++];
      }
      out.push({ kind: c === "'" ? 'string' : 'qident', text: sql.slice(start, i), value: c === '"' ? value.toLowerCase() : value, start, end: i });
      continue;
    }
    const word = /^[A-Za-z_][A-Za-z0-9_]*/.exec(sql.slice(i));
    if (word) {
      i += word[0].length;
      out.push({ kind: 'word', text: word[0], value: word[0].toLowerCase(), start, end: i });
      continue;
    }
    const num = /^\d+(\.\d+)?/.exec(sql.slice(i));
    if (num) {
      i += num[0].length;
      out.push({ kind: 'number', text: num[0], value: num[0], start, end: i });
      continue;
    }
    const param = /^(\$\d+|\?)/.exec(sql.slice(i));
    if (param) {
      i += param[0].length;
      out.push({ kind: 'param', text: param[0], value: param[0], start, end: i });
      continue;
    }
    const op = MULTI_OPS.find((o) => sql.startsWith(o, i)) ?? c;
    i += op.length;
    out.push({ kind: 'punct', text: op, value: op, start, end: i });
  }
  return out;
}

const isP = (t: Tok | undefined, p: string) => t?.kind === 'punct' && t.value === p;
const isW = (t: Tok | undefined, w: string) => t?.kind === 'word' && t.value === w;
const isIdent = (t: Tok | undefined) =>
  !!t && (t.kind === 'qident' || (t.kind === 'word' && !KEYWORDS.has(t.value)));

/** L1: tokens of one read-only statement, without a trailing semicolon. */
function parseReadOnly(sql: string): Tok[] {
  const toks = tokenize(sql);
  if (isP(toks[toks.length - 1], ';')) toks.pop();
  if (toks.some((t) => isP(t, ';'))) throw new SqlGuardError('MULTI_STATEMENT', 'only one statement is allowed');
  const first = toks[0];
  if (!isW(first, 'select') && !isW(first, 'with')) throw new SqlGuardError('NOT_SELECT', 'only SELECT queries are allowed');
  const bad = toks.find((t) => t.kind === 'word' && FORBIDDEN.has(t.value));
  if (bad) throw new SqlGuardError('FORBIDDEN_KEYWORD', `keyword not allowed: ${bad.value.toUpperCase()}`);
  return toks;
}

export function assertSelectOnly(sql: string): void {
  parseReadOnly(sql);
}

type TableRef = { table: string; alias: string | undefined; from: number; to: number }; // token index range

function findTableRefs(toks: Tok[]): TableRef[] {
  const refs: TableRef[] = [];
  for (let i = 0; i < toks.length; i++) {
    if (!isW(toks[i], 'from') && !isW(toks[i], 'join')) continue;
    let j = i + 1;
    for (;;) {
      const name = toks[j];
      if (!name || isP(name, '(')) break; // derived table: its inner FROM is handled on its own
      if (!isIdent(name)) throw new SqlGuardError('PARSE', `expected a table name at "${name.text}"`);
      if (isP(toks[j + 1], '.')) {
        throw new SqlGuardError('TABLE_NOT_ALLOWED', 'schema-qualified table names are not allowed');
      }
      let to = j;
      let alias: string | undefined;
      if (isW(toks[j + 1], 'as') && isIdent(toks[j + 2])) { alias = toks[j + 2]!.value; to = j + 2; }
      else if (isIdent(toks[j + 1])) { alias = toks[j + 1]!.value; to = j + 1; }
      refs.push({ table: name.value, alias, from: j, to });
      if (!isP(toks[to + 1], ',')) break;
      j = to + 2; // FROM a, b
    }
  }
  return refs;
}

type Edit = { start: number; end: number; text: string };

function analyse(sql: string, policy: Policy) {
  if (!Number.isInteger(policy.maxLimit) || policy.maxLimit < 1) throw new RangeError('maxLimit must be a positive integer');
  const toks = parseReadOnly(sql);
  if (!isW(toks[0], 'select')) throw new SqlGuardError('UNSUPPORTED', 'WITH queries are not supported by the policy check');
  const allowed = new Map(Object.entries(policy.tables).map(([t, cols]) => [t.toLowerCase(), new Set(cols.map((c) => c.toLowerCase()))]));

  const refs = findTableRefs(toks);
  for (const r of refs) {
    if (!allowed.has(r.table)) throw new SqlGuardError('TABLE_NOT_ALLOWED', `table not allowed: ${r.table}`);
  }

  // Names that refer to a table: the table itself or its alias.
  const tableOf = new Map<string, string>();
  for (const r of refs) { tableOf.set(r.table, r.table); if (r.alias) tableOf.set(r.alias, r.table); }
  // Other names that are not real columns: AS aliases and derived-table aliases.
  const aliases = new Set<string>();
  toks.forEach((t, i) => {
    if ((isW(toks[i - 1], 'as') || isP(toks[i - 1], ')')) && isIdent(t)) aliases.add(t.value);
  });
  const skip = new Set<number>();
  for (const r of refs) for (let k = r.from; k <= r.to; k++) skip.add(k);
  const visible = new Set<string>();
  for (const r of refs) for (const c of allowed.get(r.table)!) visible.add(c);

  for (let i = 0; i < toks.length; i++) {
    const t = toks[i]!;
    if (skip.has(i)) continue;
    if (isP(t, '*')) {
      const prev = toks[i - 1];
      if (isW(prev, 'select') || isW(prev, 'distinct') || isP(prev, ',')) {
        throw new SqlGuardError('COLUMN_NOT_ALLOWED', 'SELECT * is not allowed: name the columns');
      }
      continue;
    }
    if (!isIdent(t) || isW(toks[i - 1], 'as')) continue;
    if (t.kind === 'word' && isP(toks[i + 1], '(')) continue; // function name
    if (isP(toks[i + 1], '.')) {
      const col = toks[i + 2];
      const table = tableOf.get(t.value);
      i += 2;
      if (!table) {
        if (aliases.has(t.value)) continue; // column of a derived table, already checked inside it
        throw new SqlGuardError('TABLE_NOT_ALLOWED', `unknown table or alias: ${t.value}`);
      }
      if (isP(col, '*')) throw new SqlGuardError('COLUMN_NOT_ALLOWED', `${t.value}.* is not allowed: name the columns`);
      if (!col || !allowed.get(table)!.has(col.value)) {
        throw new SqlGuardError('COLUMN_NOT_ALLOWED', `column not allowed: ${table}.${col?.value}`);
      }
      continue;
    }
    if (aliases.has(t.value) || tableOf.has(t.value)) continue;
    if (!visible.has(t.value)) throw new SqlGuardError('COLUMN_NOT_ALLOWED', `column not allowed: ${t.value}`);
  }

  // LIMIT: only the top level (paren depth 0) limits the rows returned.
  const edits: Edit[] = [];
  let depth = 0;
  let limitAt = -1;
  toks.forEach((t, i) => {
    if (isP(t, '(')) depth++;
    else if (isP(t, ')')) depth--;
    else if (depth === 0 && isW(t, 'limit')) limitAt = i;
  });
  const end = toks[toks.length - 1]!.end;
  if (limitAt === -1) {
    edits.push({ start: end, end, text: ` LIMIT ${policy.maxLimit}` });
  } else {
    const n = toks[limitAt + 1];
    if (n?.kind === 'number' && Number.isInteger(Number(n.value))) {
      if (Number(n.value) > policy.maxLimit) edits.push({ start: n.start, end: n.end, text: String(policy.maxLimit) });
    } else if (isW(n, 'all')) {
      edits.push({ start: n!.start, end: n!.end, text: String(policy.maxLimit) });
    } else {
      throw new SqlGuardError('PARSE', 'LIMIT must be followed by an integer');
    }
  }
  return { toks, refs, edits, end };
}

function apply(sql: string, end: number, edits: Edit[]): string {
  let out = sql.slice(0, end); // drops a trailing semicolon and whitespace
  for (const e of [...edits].sort((a, b) => b.start - a.start)) out = out.slice(0, e.start) + e.text + out.slice(e.end);
  return out.trim();
}

export function enforcePolicy(sql: string, policy: Policy): string {
  const { edits, end } = analyse(sql, policy);
  return apply(sql, end, edits);
}

export function injectTenantFilter(sql: string, policy: Policy, scope: TenantScope): { sql: string; params: string[] } {
  if (!/^[A-Za-z_][A-Za-z0-9_]*$/.test(scope.column)) throw new Error(`invalid tenant column name: ${scope.column}`);
  if (typeof scope.tenantId !== 'string' || scope.tenantId === '') throw new Error('tenantId must be a non-empty string');
  if (tokenize(sql).some((t) => t.kind === 'param')) {
    throw new SqlGuardError('PARAM', 'generated SQL must not contain placeholders');
  }
  const { toks, refs, edits, end } = analyse(sql, policy);
  const scoped = new Set((scope.tables ?? Object.keys(policy.tables)).map((t) => t.toLowerCase()));
  for (const r of refs) {
    if (!scoped.has(r.table)) continue;
    const name = toks[r.from]!.text;
    const alias = r.alias !== undefined ? toks[r.to]!.text : name;
    // Wrapping the table keeps the filter correct whatever the WHERE clause says (OR, subqueries, joins).
    edits.push({
      start: toks[r.from]!.start,
      end: toks[r.to]!.end,
      text: `(SELECT * FROM ${name} WHERE ${scope.column} = $1) AS ${alias}`,
    });
  }
  return { sql: apply(sql, end, edits), params: [scope.tenantId] };
}
