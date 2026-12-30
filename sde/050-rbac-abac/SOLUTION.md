# 050 · Access control (RBAC then ABAC): Solution and analysis

## Why interviewers ask this

- **Every B2B product needs it**, and it's hard to change later. "Admins can do everything, members can view" turns into "finance can approve payouts under ₹1 lakh during business hours, and contractors can never export data". Interviewers want to see a model that can grow from the first rule to the second without being rewritten.
- **Security reasoning matters more than code volume.** The key ideas are default-deny, deny overrides allow, failing closed on errors, and being able to explain a decision. Auditors and support teams constantly ask "why could this user see that?".
- **It's in many real systems.** AWS IAM (explicit deny beats allow, default deny), Kubernetes RBAC, Google Zanzibar and its open-source descendants (SpiceDB, OpenFGA), Open Policy Agent, and Casbin all use some combination of these ideas.

**At SDE-2 level, they expect you to:** implement RBAC with wildcards and inheritance correctly, state and justify a clear evaluation order, handle cycles, and explain when RBAC alone isn't enough.

## The key idea

RBAC answers "what does this **role** allow?". ABAC answers "is this allowed **for this user, on this resource, right now**?". Combine them with a fixed precedence:

```
                          ┌───────────────────────────────┐
request ─► effective roles │ 1. any role deny?     → DENY  │
           (BFS over       │ 2. any deny policy?   → DENY  │   deny always wins
            inheritance)   │ 3. any role allow?    → ALLOW │
                           │ 4. any allow policy?  → ALLOW │
                           │ 5. nothing matched    → DENY  │   default deny
                           └───────────────────────────────┘
                                         │
                            Decision { allowed, reason, by }
```

Inheritance is a graph walk:

```
admin (user:*) ──inherits──► editor (doc:edit) ──inherits──► viewer (doc:read)

effectiveRoles(admin user) = [admin, editor, viewer]
check(doc:read) → allowed, by role:viewer     (the role that actually holds it)
```

## L1 → L2 → L3

| Level | What's added | Design decision |
| --- | --- | --- |
| L1 | Roles, assignments, wildcards | Segment-wise pattern matching. Validate permission strings when roles are defined. |
| L2 | Inheritance, deny rules | Breadth-first walk with a visited list. Cycle check when a role is defined. Deny over all effective roles beats any allow. |
| L3 | Policies with conditions, explanations | One ordered evaluation that returns *why*. Exceptions in conditions fail closed. |

### Why deny overrides allow

Denies exist to set limits that hold however many roles someone collects. "Contractors can never manage users" must stay true even if a contractor is also given `admin` by mistake. If allow could beat deny, every new role assignment would need checking against every deny. AWS IAM uses the same rule: an explicit deny in any policy wins.

### Why default deny

If nothing matches, the safe answer is no. A new permission like `report:export` added to the code is then unavailable to everyone until a role grants it, rather than available to everyone until someone remembers to block it.

### Why check cycles when a role is defined?

A cycle (`viewer → admin → editor → viewer`) would make a naive recursive walk loop forever on every request. The visited list in the walk prevents the infinite loop, but a cycle is almost always a configuration mistake, so it's better to reject it immediately with a clear error than to accept odd results silently.

### Why fail closed?

A policy condition is code, and code has bugs: `resource.owner.id` throws when `owner` is missing. If an exception in an allow rule counted as allow, a bug would grant access. If an exception in a deny rule counted as "not matching", a bug would remove a safety limit. So exceptions make allow rules not apply and make deny rules apply.

### Why return an explanation?

"Why can Ravi see the payroll report?" has to be answerable. Returning `by: 'role:viewer'` or `by: 'policy:owner-edit'` makes support, audits and debugging straightforward. It's also what makes a "policy simulator" UI possible.

## Solution

See [`solution/index.ts`](./solution/index.ts). The important parts:

```ts
export function permissionMatches(pattern: string, permission: string): boolean {
  if (pattern === '*') return true;
  const a = pattern.split(':');
  const b = permission.split(':');
  return a.length === b.length && a.every((seg, i) => seg === '*' || seg === b[i]);
}

defineRole(name: string, permissions: string[], options: RoleOptions = {}): void {
  // ... validate permission strings
  for (const parent of options.inherits ?? []) {
    if (!this.roles.has(parent) && parent !== name) throw new Error(`unknown role "${parent}"`);
    if (parent === name || this.ancestors([parent]).includes(name)) {
      throw new Error(`role "${name}" would create an inheritance cycle`);
    }
  }
  this.roles.set(name, { permissions, inherits, deny });
}

check(req: AccessRequest): Decision {
  const roles = this.effectiveRoles(req.userId);
  const ctx = { user: { id: req.userId, roles, attributes: ... }, action: req.action, resource: req.resource ?? {}, context: req.context ?? {} };
  const applicable = this.policies.filter((p) => p.actions.some((a) => permissionMatches(a, req.action)));

  for (const r of roles)
    if (this.roles.get(r)!.deny.some((d) => permissionMatches(d, req.action)))
      return { allowed: false, reason: 'explicit-deny', by: `role:${r}` };
  for (const p of applicable)
    if (p.effect === 'deny' && evaluate(p, ctx, true))
      return { allowed: false, reason: 'explicit-deny', by: `policy:${p.id}` };
  for (const r of roles)
    if (this.roles.get(r)!.permissions.some((g) => permissionMatches(g, req.action)))
      return { allowed: true, reason: 'allow', by: `role:${r}` };
  for (const p of applicable)
    if (p.effect === 'allow' && evaluate(p, ctx, false))
      return { allowed: true, reason: 'allow', by: `policy:${p.id}` };
  return { allowed: false, reason: 'default-deny' };
}

function evaluate(p: Policy, ctx: PolicyContext, onError: boolean): boolean {
  try { return p.condition(ctx) === true; } catch { return onError; }
}
```

## Complexity

With R = effective roles, P = permissions per role, Q = policies, and s = segments per permission:

| Operation | Time | Notes |
| --- | --- | --- |
| `permissionMatches` | O(s) | |
| `effectiveRoles` | O(R²) here | `includes` on a small array. Use a `Set` for large hierarchies. |
| `check` / `can` | O(R·P·s + Q·s + cost of conditions) | Fine for dozens of roles. Cache effective permissions per user if it's on a hot path. |
| `defineRole` | O(roles) | The cycle check walks the ancestors. |
| Space | O(roles · P + assignments + Q) | |

## Common mistakes

1. **Default allow**, so anything not mentioned is permitted.
2. **Letting allow beat deny**, or making the result depend on the order roles were assigned.
3. **Recursing through inheritance without a visited set**, which hangs on a cycle.
4. **Treating `doc:*` as a prefix match** (`startsWith('doc:')`), which also matches `doc:comment:delete` and anything added later under `doc`. Matching by segment count is more predictable.
5. **Swallowing condition errors as "allow"**, or letting them crash the whole request with a 500 instead of a clean deny.
6. **Checking permissions only in the UI.** Hiding a button isn't authorization. The API must call `check` on every request.
7. **Hard-coding role names in business logic** (`if (user.role === 'admin')`). Check permissions instead, so roles can change without code changes.
8. **No explanation**, so nobody can answer "why does this user have access?" during an incident.

## The tests, and what they prove

| Test | Why it exists |
| --- | --- |
| grants only what a role allows | Basic RBAC and default deny (mistake 1). |
| several roles combine | Union of permissions. |
| wildcards | Per-segment `*`, global `*`, and no prefix matching (mistake 4). |
| revoking a role | Assignments can be removed. |
| unknown roles, malformed permissions | Input validation. |
| multi-level inheritance | Transitive walk and the BFS order of `effectiveRoles`. |
| parents don't get children's permissions | Inheritance goes one way only. |
| deny from another role wins | Mistake 2. |
| inherited deny | Denies travel down the hierarchy too. |
| unknown parents and cycles | Self-cycle and an indirect cycle via redefinition, with the old definition kept (mistake 3). |
| owner can edit own document | Classic ABAC on resource attributes. |
| explains which role granted it | `by` names the ancestor that holds the permission. |
| time-based deny beats role allow | Context attributes, and precedence. |
| role deny beats allow policy | Precedence between the two kinds of rule. |
| user attributes | Department-based access. |
| fails closed | Mistake 5 for both effects. |
| duplicate policy ids | Ids must be unique for explanations to be meaningful. |

## How to test

```bash
cd practice/sde
npm test -- 050
npx vitest 050                  # watch mode
npx vitest run 050 -t "L2"      # one level
npm run test:solution -- 050
```

## Follow-up questions to expect

- **"How would you model Google Docs sharing (per-document viewers and editors)?"** Per-resource roles don't fit well into global RBAC. Use relationship-based access control (ReBAC), as in Google's Zanzibar paper: store tuples like `doc:42#editor@user:asha` and `folder:7#viewer@group:finance`, and answer checks by walking the relationship graph. SpiceDB and OpenFGA implement this.
- **"Multi-tenant SaaS: an admin in company A must not touch company B."** Make the tenant part of every role assignment (`assignRole(userId, role, tenantId)`) and every check, or add a top-level deny policy `resource.tenantId !== user.tenantId`. Enforce it in the data layer too (for example Postgres row-level security), so a missed check doesn't leak data.
- **"Checks are on every request. How do you make them fast?"** Precompute each user's effective permissions when roles change and cache them (in memory or Redis) with a version number. Invalidate on role changes. ABAC conditions still run per request, so keep them cheap and pure.
- **"How do you put policies in config instead of code?"** Use a policy language such as Rego (Open Policy Agent), AWS Cedar, or Casbin models. Policies become data that can be reviewed, versioned and tested separately, and evaluated by a sidecar or library.
- **"How do you test an authorization system?"** Write a table of (user, action, resource, expected decision) cases, especially denies. Run it in CI whenever roles or policies change. Log every decision with its `by` field so you can audit production behaviour.
- **"Should the decision be made in the gateway or in each service?"** Coarse checks (is this user allowed to call this API at all) fit the gateway. Fine-grained checks that need resource data (does this user own this document) belong in the service that loads the resource. Most systems do both.
