// Write your solution here. The tests import from this file.
// Keep the exported names and signatures; change everything else freely.

export interface RoleOptions {
  inherits?: string[]; // L2
  deny?: string[]; // L2
}

// ---------- L3 types ----------

export type Effect = 'allow' | 'deny';

export interface PolicyContext {
  user: { id: string; roles: string[]; attributes: Record<string, unknown> };
  action: string;
  resource: Record<string, unknown>;
  context: Record<string, unknown>;
}

export interface Policy {
  id: string;
  effect: Effect;
  actions: string[]; // permission patterns
  condition: (ctx: PolicyContext) => boolean;
  description?: string;
}

export interface AccessRequest {
  userId: string;
  action: string;
  resource?: Record<string, unknown>;
  context?: Record<string, unknown>;
}

export interface Decision {
  allowed: boolean;
  reason: 'allow' | 'explicit-deny' | 'default-deny';
  by?: string; // 'role:<name>' or 'policy:<id>'
}

/** 'doc:*' matches 'doc:read'; '*' alone matches everything. */
export function permissionMatches(pattern: string, permission: string): boolean {
  throw new Error('TODO');
}

export class AccessControl {
  defineRole(name: string, permissions: string[], options: RoleOptions = {}): void {
    throw new Error('TODO');
  }

  assignRole(userId: string, role: string): void {
    throw new Error('TODO');
  }

  revokeRole(userId: string, role: string): void {
    throw new Error('TODO');
  }

  can(userId: string, permission: string): boolean {
    throw new Error('TODO');
  }

  // L2
  effectiveRoles(userId: string): string[] {
    throw new Error('TODO');
  }

  // L3
  setUserAttributes(userId: string, attributes: Record<string, unknown>): void {
    throw new Error('TODO');
  }

  addPolicy(policy: Policy): void {
    throw new Error('TODO');
  }

  check(req: AccessRequest): Decision {
    throw new Error('TODO');
  }
}
