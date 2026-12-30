import { describe, it, expect } from 'vitest';
import { AccessControl, permissionMatches, type Policy } from '../src/index';

describe('L1 · roles and permissions', () => {
  it('grants what a role allows and nothing else', () => {
    const ac = new AccessControl();
    ac.defineRole('viewer', ['doc:read']);
    ac.assignRole('asha', 'viewer');
    expect(ac.can('asha', 'doc:read')).toBe(true);
    expect(ac.can('asha', 'doc:delete')).toBe(false);
    expect(ac.can('stranger', 'doc:read')).toBe(false);
  });

  it('combines permissions from several roles', () => {
    const ac = new AccessControl();
    ac.defineRole('viewer', ['doc:read']);
    ac.defineRole('billing', ['invoice:read', 'invoice:pay']);
    ac.assignRole('ravi', 'viewer');
    ac.assignRole('ravi', 'billing');
    expect(ac.can('ravi', 'doc:read')).toBe(true);
    expect(ac.can('ravi', 'invoice:pay')).toBe(true);
  });

  it('supports wildcards per segment and a global *', () => {
    expect(permissionMatches('doc:*', 'doc:read')).toBe(true);
    expect(permissionMatches('doc:*', 'invoice:read')).toBe(false);
    expect(permissionMatches('*:read', 'invoice:read')).toBe(true);
    expect(permissionMatches('doc:*', 'doc:comment:delete')).toBe(false);
    expect(permissionMatches('*', 'anything:at:all')).toBe(true);
    const ac = new AccessControl();
    ac.defineRole('docAdmin', ['doc:*']);
    ac.assignRole('u', 'docAdmin');
    expect(ac.can('u', 'doc:delete')).toBe(true);
    expect(ac.can('u', 'user:delete')).toBe(false);
  });

  it('revoking a role removes its permissions', () => {
    const ac = new AccessControl();
    ac.defineRole('viewer', ['doc:read']);
    ac.assignRole('u', 'viewer');
    ac.revokeRole('u', 'viewer');
    expect(ac.can('u', 'doc:read')).toBe(false);
  });

  it('rejects unknown roles and malformed permissions', () => {
    const ac = new AccessControl();
    expect(() => ac.assignRole('u', 'ghost')).toThrow(/unknown role/);
    expect(() => ac.defineRole('bad', ['doc:'])).toThrow(/permission/);
    expect(() => ac.defineRole('bad', [''])).toThrow(/permission/);
  });
});

describe('L2 · inheritance and deny overrides', () => {
  function org() {
    const ac = new AccessControl();
    ac.defineRole('viewer', ['doc:read']);
    ac.defineRole('editor', ['doc:edit'], { inherits: ['viewer'] });
    ac.defineRole('admin', ['user:*'], { inherits: ['editor'] });
    return ac;
  }

  it('inherits permissions through several levels', () => {
    const ac = org();
    ac.assignRole('a', 'admin');
    expect(ac.can('a', 'doc:read')).toBe(true);
    expect(ac.can('a', 'doc:edit')).toBe(true);
    expect(ac.can('a', 'user:invite')).toBe(true);
    expect(ac.effectiveRoles('a')).toEqual(['admin', 'editor', 'viewer']);
  });

  it('a parent does not get its children’s permissions', () => {
    const ac = org();
    ac.assignRole('v', 'viewer');
    expect(ac.can('v', 'doc:edit')).toBe(false);
  });

  it('deny overrides allow, even from another role', () => {
    const ac = org();
    ac.defineRole('contractor', [], { deny: ['user:*'] });
    ac.assignRole('c', 'admin');
    ac.assignRole('c', 'contractor');
    expect(ac.can('c', 'user:invite')).toBe(false);
    expect(ac.can('c', 'doc:edit')).toBe(true);
  });

  it('a deny on a parent role is inherited', () => {
    const ac = new AccessControl();
    ac.defineRole('base', ['report:*'], { deny: ['report:export'] });
    ac.defineRole('analyst', ['report:export'], { inherits: ['base'] });
    ac.assignRole('x', 'analyst');
    expect(ac.can('x', 'report:view')).toBe(true);
    expect(ac.can('x', 'report:export')).toBe(false);
  });

  it('rejects unknown parents and inheritance cycles', () => {
    const ac = org();
    expect(() => ac.defineRole('x', [], { inherits: ['ghost'] })).toThrow(/unknown role/);
    expect(() => ac.defineRole('self', [], { inherits: ['self'] })).toThrow(/cycle/);
    // Redefining viewer to inherit from admin would loop admin → editor → viewer → admin.
    expect(() => ac.defineRole('viewer', ['doc:read'], { inherits: ['admin'] })).toThrow(/cycle/);
    ac.assignRole('a', 'admin');
    expect(ac.effectiveRoles('a')).toEqual(['admin', 'editor', 'viewer']);
  });
});

describe('L3 · attribute policies with explanations', () => {
  const ownerCanEdit: Policy = {
    id: 'owner-edit',
    effect: 'allow',
    actions: ['doc:edit', 'doc:delete'],
    condition: ({ user, resource }) => resource.ownerId === user.id,
  };
  const businessHoursOnly: Policy = {
    id: 'payouts-business-hours',
    effect: 'deny',
    actions: ['payout:*'],
    condition: ({ context }) => typeof context.hour !== 'number' || context.hour < 9 || context.hour >= 18,
  };

  function setup() {
    const ac = new AccessControl();
    ac.defineRole('viewer', ['doc:read']);
    ac.defineRole('editor', ['doc:edit'], { inherits: ['viewer'] });
    ac.defineRole('finance', ['payout:*']);
    ac.defineRole('intern', [], { deny: ['doc:delete'] });
    ac.addPolicy(ownerCanEdit);
    ac.addPolicy(businessHoursOnly);
    return ac;
  }

  it('an owner can edit their own document but not someone else’s', () => {
    const ac = setup();
    ac.assignRole('meera', 'viewer');
    expect(ac.check({ userId: 'meera', action: 'doc:edit', resource: { ownerId: 'meera' } })).toEqual({
      allowed: true,
      reason: 'allow',
      by: 'policy:owner-edit',
    });
    expect(ac.check({ userId: 'meera', action: 'doc:edit', resource: { ownerId: 'ravi' } })).toEqual({
      allowed: false,
      reason: 'default-deny',
    });
  });

  it('explains which role granted access, including inherited ones', () => {
    const ac = setup();
    ac.assignRole('e', 'editor');
    expect(ac.check({ userId: 'e', action: 'doc:read' })).toEqual({ allowed: true, reason: 'allow', by: 'role:viewer' });
    expect(ac.check({ userId: 'e', action: 'doc:edit' })).toEqual({ allowed: true, reason: 'allow', by: 'role:editor' });
  });

  it('a time-based deny policy beats a role allow', () => {
    const ac = setup();
    ac.assignRole('f', 'finance');
    expect(ac.check({ userId: 'f', action: 'payout:create', context: { hour: 11 } }).allowed).toBe(true);
    expect(ac.check({ userId: 'f', action: 'payout:create', context: { hour: 22 } })).toEqual({
      allowed: false,
      reason: 'explicit-deny',
      by: 'policy:payouts-business-hours',
    });
  });

  it('a role deny beats an allow policy', () => {
    const ac = setup();
    ac.assignRole('i', 'intern');
    expect(ac.check({ userId: 'i', action: 'doc:delete', resource: { ownerId: 'i' } })).toEqual({
      allowed: false,
      reason: 'explicit-deny',
      by: 'role:intern',
    });
  });

  it('policies can use user attributes', () => {
    const ac = setup();
    ac.addPolicy({
      id: 'same-department',
      effect: 'allow',
      actions: ['report:read'],
      condition: ({ user, resource }) => user.attributes.department === resource.department,
    });
    ac.setUserAttributes('k', { department: 'risk' });
    expect(ac.check({ userId: 'k', action: 'report:read', resource: { department: 'risk' } }).allowed).toBe(true);
    expect(ac.check({ userId: 'k', action: 'report:read', resource: { department: 'sales' } }).allowed).toBe(false);
  });

  it('fails closed when a condition throws', () => {
    const ac = setup();
    ac.addPolicy({ id: 'buggy-allow', effect: 'allow', actions: ['x:read'], condition: () => { throw new Error('bug'); } });
    ac.addPolicy({ id: 'buggy-deny', effect: 'deny', actions: ['y:read'], condition: () => { throw new Error('bug'); } });
    ac.defineRole('all', ['*']);
    ac.assignRole('u', 'all');
    expect(ac.check({ userId: 'nobody', action: 'x:read' })).toEqual({ allowed: false, reason: 'default-deny' });
    expect(ac.check({ userId: 'u', action: 'y:read' })).toEqual({ allowed: false, reason: 'explicit-deny', by: 'policy:buggy-deny' });
  });

  it('rejects duplicate policy ids', () => {
    const ac = setup();
    expect(() => ac.addPolicy(ownerCanEdit)).toThrow(/exists/);
  });
});
