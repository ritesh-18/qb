export interface RoleOptions {
  inherits?: string[]; // L2
  deny?: string[]; // L2
}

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

function validate(p: string): string[] {
  const parts = p.split(':');
  if (p.length === 0 || parts.some((s) => s.length === 0)) throw new Error(`invalid permission "${p}"`);
  return parts;
}

/** 'doc:*' matches 'doc:read'; '*' alone matches everything; segment counts must match otherwise. */
export function permissionMatches(pattern: string, permission: string): boolean {
  if (pattern === '*') return true;
  const a = pattern.split(':');
  const b = permission.split(':');
  return a.length === b.length && a.every((seg, i) => seg === '*' || seg === b[i]);
}

interface Role {
  permissions: string[];
  inherits: string[];
  deny: string[];
}

export class AccessControl {
  private readonly roles = new Map<string, Role>();
  private readonly assignments = new Map<string, string[]>();
  private readonly attributes = new Map<string, Record<string, unknown>>();
  private readonly policies: Policy[] = [];

  /** Defines or replaces a role. */
  defineRole(name: string, permissions: string[], options: RoleOptions = {}): void {
    if (!name) throw new Error('role name is required');
    for (const p of [...permissions, ...(options.deny ?? [])]) validate(p);
    const inherits = options.inherits ?? [];
    for (const parent of inherits) {
      if (!this.roles.has(parent) && parent !== name) throw new Error(`unknown role "${parent}"`);
      if (parent === name || this.ancestors([parent]).includes(name)) {
        throw new Error(`role "${name}" would create an inheritance cycle`);
      }
    }
    this.roles.set(name, { permissions: [...permissions], inherits: [...inherits], deny: [...(options.deny ?? [])] });
  }

  assignRole(userId: string, role: string): void {
    if (!this.roles.has(role)) throw new Error(`unknown role "${role}"`);
    const list = this.assignments.get(userId) ?? [];
    if (!list.includes(role)) list.push(role);
    this.assignments.set(userId, list);
  }

  revokeRole(userId: string, role: string): void {
    const list = this.assignments.get(userId);
    if (list) this.assignments.set(userId, list.filter((r) => r !== role));
  }

  /** Direct roles plus everything they inherit, breadth-first, no duplicates. */
  effectiveRoles(userId: string): string[] {
    return this.ancestors(this.assignments.get(userId) ?? []);
  }

  can(userId: string, permission: string): boolean {
    return this.check({ userId, action: permission }).allowed;
  }

  // ---------- L3 ----------

  setUserAttributes(userId: string, attributes: Record<string, unknown>): void {
    this.attributes.set(userId, { ...attributes });
  }

  addPolicy(policy: Policy): void {
    if (this.policies.some((p) => p.id === policy.id)) throw new Error(`policy "${policy.id}" already exists`);
    policy.actions.forEach(validate);
    this.policies.push(policy);
  }

  /** Deny beats allow; anything not explicitly allowed is denied. */
  check(req: AccessRequest): Decision {
    validate(req.action);
    const roles = this.effectiveRoles(req.userId);
    const ctx: PolicyContext = {
      user: { id: req.userId, roles, attributes: this.attributes.get(req.userId) ?? {} },
      action: req.action,
      resource: req.resource ?? {},
      context: req.context ?? {},
    };
    const applicable = this.policies.filter((p) => p.actions.some((a) => permissionMatches(a, req.action)));

    for (const r of roles) {
      if (this.roles.get(r)!.deny.some((d) => permissionMatches(d, req.action))) {
        return { allowed: false, reason: 'explicit-deny', by: `role:${r}` };
      }
    }
    for (const p of applicable) {
      // Fail closed: a deny condition that crashes still denies.
      if (p.effect === 'deny' && evaluate(p, ctx, true)) {
        return { allowed: false, reason: 'explicit-deny', by: `policy:${p.id}` };
      }
    }
    for (const r of roles) {
      if (this.roles.get(r)!.permissions.some((g) => permissionMatches(g, req.action))) {
        return { allowed: true, reason: 'allow', by: `role:${r}` };
      }
    }
    for (const p of applicable) {
      if (p.effect === 'allow' && evaluate(p, ctx, false)) {
        return { allowed: true, reason: 'allow', by: `policy:${p.id}` };
      }
    }
    return { allowed: false, reason: 'default-deny' };
  }

  private ancestors(start: string[]): string[] {
    const seen: string[] = [];
    const queue = [...start];
    while (queue.length) {
      const r = queue.shift()!;
      if (seen.includes(r)) continue;
      const role = this.roles.get(r);
      if (!role) continue;
      seen.push(r);
      queue.push(...role.inherits);
    }
    return seen;
  }
}

function evaluate(p: Policy, ctx: PolicyContext, onError: boolean): boolean {
  try {
    return p.condition(ctx) === true;
  } catch {
    return onError;
  }
}
