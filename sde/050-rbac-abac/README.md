# 050 · Access control: RBAC, then ABAC

**Topic:** authorization, security design · **Asked at:** SaaS and platform teams at Atlassian, Freshworks, Zoho, Postman, Microsoft, and in "design permissions for Google Docs / a multi-tenant admin panel" rounds

Build an authorization engine. Start with **RBAC** (role-based access control: users get roles, roles grant permissions), add role inheritance and deny rules, then add **ABAC** (attribute-based access control: rules that look at the user, the resource and the context, such as "owners can edit their own documents"). Write your code in `src/index.ts`, then run the tests.

```bash
npm test -- 050                # your code
npm run test:solution -- 050   # the reference solution
```

Permissions are strings of `:`-separated segments, like `doc:read` or `payout:create`. Every segment must be non-empty, otherwise throw an `Error` containing `permission`.

---

## L1 · Roles and permissions

```ts
const ac = new AccessControl();
ac.defineRole('viewer', ['doc:read']);
ac.defineRole('docAdmin', ['doc:*']);
ac.assignRole('asha', 'viewer');
ac.can('asha', 'doc:read');    // true
ac.can('asha', 'doc:delete');  // false
```

- `permissionMatches(pattern, permission)`: a `*` segment matches any one segment (`doc:*` matches `doc:read`, `*:read` matches `invoice:read`). Otherwise segments must be equal, and the number of segments must be the same. A pattern that is exactly `*` matches every permission.
- `defineRole(name, permissions)` defines a role. Defining a name again **replaces** the role.
- `assignRole(userId, role)` throws an `Error` containing `unknown role` for an undefined role. Assigning the same role twice has no extra effect. `revokeRole(userId, role)` removes it.
- `can(userId, permission)` is `true` if any of the user's roles has a matching permission. Users with no roles get `false`.

## L2 · Inheritance and deny overrides

- `defineRole(name, permissions, { inherits, deny })`.
  - `inherits`: parent roles whose permissions (and denies) this role also gets, through any number of levels. Each parent must already exist (`Error` containing `unknown role`).
  - A role must never end up inheriting from itself, directly (`inherits: ['self']`) or through a chain (for example, redefining `viewer` to inherit `admin` when `admin` already inherits `viewer`). Throw an `Error` containing `cycle` and leave the old definition in place.
  - `deny`: permission patterns this role forbids.
- **Deny wins.** If any of the user's effective roles denies the permission, `can` is `false`, even if another role allows it.
- `effectiveRoles(userId)` returns the user's roles plus all inherited roles: breadth-first, starting with directly assigned roles in assignment order, with no duplicates. For `admin → editor → viewer` that is `['admin', 'editor', 'viewer']`.

## L3 · Attribute policies with an explanation

- `addPolicy({ id, effect: 'allow' | 'deny', actions, condition })`. `actions` are permission patterns. `condition(ctx)` receives `{ user: { id, roles, attributes }, action, resource, context }` (`roles` = effective roles). A duplicate `id` throws an `Error` containing `exists`.
- `setUserAttributes(userId, attrs)` stores attributes such as `{ department: 'risk' }` (default `{}`).
- `check({ userId, action, resource = {}, context = {} })` returns a `Decision`: `{ allowed, reason, by? }`. Evaluate in this order and stop at the first match:
  1. a **role deny** (effective roles in order): `{ allowed: false, reason: 'explicit-deny', by: 'role:<name>' }`
  2. a **deny policy** whose action matches and whose condition returns `true` (policies in the order added): `by: 'policy:<id>'`
  3. a **role allow**: `{ allowed: true, reason: 'allow', by: 'role:<name>' }`. `<name>` is the role that actually holds the permission (for an inherited permission, the ancestor's name).
  4. an **allow policy**: `by: 'policy:<id>'`
  5. otherwise `{ allowed: false, reason: 'default-deny' }` with no `by`.
- **Fail closed:** if a condition throws, treat an allow policy as not matching and a deny policy as matching.
- `can(userId, permission)` is now `check({ userId, action: permission }).allowed`.

---

When you're done, or stuck, read [SOLUTION.md](./SOLUTION.md).
