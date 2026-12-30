// Write your solution here. Keep exported names and signatures.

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

/** Allowed tables (lowercase) mapped to their allowed columns (lowercase). */
export type Policy = { tables: Record<string, string[]>; maxLimit: number };

export type TenantScope = { column: string; tenantId: string; tables?: string[] };

// L1
export function assertSelectOnly(sql: string): void {
  throw new Error('TODO');
}

// L2
export function enforcePolicy(sql: string, policy: Policy): string {
  throw new Error('TODO');
}

// L3
export function injectTenantFilter(
  sql: string,
  policy: Policy,
  scope: TenantScope,
): { sql: string; params: string[] } {
  throw new Error('TODO');
}
