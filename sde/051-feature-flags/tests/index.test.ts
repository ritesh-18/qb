import { describe, it, expect } from 'vitest';
import { FeatureFlags, bucket, type FlagDefinition } from '../src/index';

const users = Array.from({ length: 10_000 }, (_, i) => `user-${i}`);

describe('L1 · boolean flags per environment', () => {
  it('is on only in the environments that enable it', () => {
    const ff = new FeatureFlags();
    ff.define({ key: 'new-checkout', environments: { dev: true, staging: true, prod: false } });
    expect(ff.isEnabled('new-checkout', { env: 'dev' })).toBe(true);
    expect(ff.isEnabled('new-checkout', { env: 'prod' })).toBe(false);
  });

  it('unknown flags and unknown environments are off', () => {
    const ff = new FeatureFlags();
    ff.define({ key: 'a', environments: { dev: true } });
    expect(ff.isEnabled('missing', { env: 'dev' })).toBe(false);
    expect(ff.isEnabled('a', { env: 'qa' })).toBe(false);
  });

  it('define replaces an existing flag', () => {
    const ff = new FeatureFlags();
    ff.define({ key: 'a', environments: { prod: false } });
    ff.define({ key: 'a', environments: { prod: true } });
    expect(ff.isEnabled('a', { env: 'prod' })).toBe(true);
  });

  it('later changes to the object passed to define have no effect', () => {
    const ff = new FeatureFlags();
    const def: FlagDefinition = { key: 'a', environments: { prod: false } };
    ff.define(def);
    def.environments.prod = true;
    expect(ff.isEnabled('a', { env: 'prod' })).toBe(false);
  });
});

describe('L2 · percentage rollout with stable hashing', () => {
  it('bucket follows the specified formula and is stable', () => {
    expect(bucket('new-checkout', 'user-42')).toBe(68);
    expect(bucket('dark-mode', 'user-1')).toBe(53.2);
    expect(bucket('dark-mode', 'user-1')).toBe(bucket('dark-mode', 'user-1'));
    for (const u of users.slice(0, 200)) {
      const b = bucket('x', u);
      expect(b).toBeGreaterThanOrEqual(0);
      expect(b).toBeLessThan(100);
    }
  });

  it('enables roughly the requested share of users', () => {
    const ff = new FeatureFlags();
    ff.define({ key: 'new-checkout', environments: { prod: true }, rollout: { prod: 30 } });
    const on = users.filter((u) => ff.isEnabled('new-checkout', { env: 'prod', userId: u })).length;
    expect(on).toBeGreaterThan(2_800);
    expect(on).toBeLessThan(3_200);
  });

  it('0% is nobody, 100% is everybody, and the env switch still applies', () => {
    const ff = new FeatureFlags();
    ff.define({ key: 'z', environments: { prod: true, dev: false }, rollout: { prod: 0, dev: 100 } });
    ff.define({ key: 'all', environments: { prod: true }, rollout: { prod: 100 } });
    expect(users.slice(0, 500).some((u) => ff.isEnabled('z', { env: 'prod', userId: u }))).toBe(false);
    expect(users.slice(0, 500).every((u) => ff.isEnabled('all', { env: 'prod', userId: u }))).toBe(true);
    expect(ff.isEnabled('z', { env: 'dev', userId: 'user-1' })).toBe(false);
  });

  it('raising the percentage only adds users, it never removes them', () => {
    const ff = new FeatureFlags();
    ff.define({ key: 'f', environments: { prod: true }, rollout: { prod: 20 } });
    const at20 = users.filter((u) => ff.isEnabled('f', { env: 'prod', userId: u }));
    ff.define({ key: 'f', environments: { prod: true }, rollout: { prod: 50 } });
    expect(at20.every((u) => ff.isEnabled('f', { env: 'prod', userId: u }))).toBe(true);
  });

  it('different flags pick different users', () => {
    const ff = new FeatureFlags();
    ff.define({ key: 'a', environments: { prod: true }, rollout: { prod: 50 } });
    ff.define({ key: 'b', environments: { prod: true }, rollout: { prod: 50 } });
    const both = users.filter(
      (u) => ff.isEnabled('a', { env: 'prod', userId: u }) && ff.isEnabled('b', { env: 'prod', userId: u }),
    ).length;
    expect(both).toBeGreaterThan(2_200); // about 25% if independent, 50% if the hash ignored the flag key
    expect(both).toBeLessThan(2_800);
  });

  it('without a userId only a full rollout is on; invalid percentages are rejected', () => {
    const ff = new FeatureFlags();
    ff.define({ key: 'half', environments: { prod: true }, rollout: { prod: 50 } });
    ff.define({ key: 'full', environments: { prod: true }, rollout: { prod: 100 } });
    expect(ff.isEnabled('half', { env: 'prod' })).toBe(false);
    expect(ff.isEnabled('full', { env: 'prod' })).toBe(true);
    expect(() => ff.define({ key: 'bad', environments: {}, rollout: { prod: 101 } })).toThrow(RangeError);
    expect(() => ff.define({ key: 'bad', environments: {}, rollout: { prod: -1 } })).toThrow(RangeError);
  });
});

describe('L3 · targeting rules, kill switch and reasons', () => {
  function setup() {
    const ff = new FeatureFlags();
    ff.define({
      key: 'upi-autopay',
      environments: { prod: true },
      rollout: { prod: 10 },
      rules: [
        { id: 'blocked-states', priority: 1, conditions: [{ attribute: 'state', op: 'in', value: ['XX', 'YY'] }], serve: false },
        { id: 'staff', priority: 0, conditions: [{ attribute: 'email_domain', op: 'eq', value: 'acme.in' }], serve: true },
        {
          id: 'premium-in-india',
          priority: 2,
          conditions: [
            { attribute: 'plan', op: 'eq', value: 'premium' },
            { attribute: 'country', op: 'eq', value: 'IN' },
          ],
          serve: true,
        },
      ],
    });
    return ff;
  }
  // A user who falls outside the 10% rollout, so any "on" must come from a rule.
  const outsider = () => users.find((u) => bucket('upi-autopay', u) >= 10)!;

  it('the first matching rule by priority decides, with its id', () => {
    const ff = setup();
    expect(
      ff.evaluate('upi-autopay', { env: 'prod', userId: outsider(), attributes: { email_domain: 'acme.in', state: 'XX' } }),
    ).toEqual({ enabled: true, reason: 'RULE_MATCH', ruleId: 'staff' });
    expect(ff.evaluate('upi-autopay', { env: 'prod', userId: outsider(), attributes: { state: 'XX', plan: 'premium', country: 'IN' } })).toEqual({
      enabled: false,
      reason: 'RULE_MATCH',
      ruleId: 'blocked-states',
    });
  });

  it('all conditions of a rule must match; otherwise fall through to the rollout', () => {
    const ff = setup();
    expect(ff.evaluate('upi-autopay', { env: 'prod', userId: outsider(), attributes: { plan: 'premium', country: 'IN' } })).toMatchObject({
      enabled: true,
      ruleId: 'premium-in-india',
    });
    expect(ff.evaluate('upi-autopay', { env: 'prod', userId: outsider(), attributes: { plan: 'premium', country: 'US' } })).toEqual({
      enabled: false,
      reason: 'ROLLOUT_OUT',
    });
  });

  it('supports neq and notIn, and a missing attribute never matches', () => {
    const ff = new FeatureFlags();
    ff.define({
      key: 'f',
      environments: { prod: true },
      rollout: { prod: 0 },
      rules: [
        { id: 'not-free', priority: 0, conditions: [{ attribute: 'plan', op: 'neq', value: 'free' }], serve: true },
        { id: 'not-eu', priority: 1, conditions: [{ attribute: 'region', op: 'notIn', value: ['eu'] }], serve: true },
      ],
    });
    expect(ff.evaluate('f', { env: 'prod', userId: 'u', attributes: { plan: 'pro' } }).ruleId).toBe('not-free');
    expect(ff.evaluate('f', { env: 'prod', userId: 'u', attributes: { plan: 'free', region: 'apac' } }).ruleId).toBe('not-eu');
    expect(ff.evaluate('f', { env: 'prod', userId: 'u', attributes: {} })).toEqual({ enabled: false, reason: 'ROLLOUT_OUT' });
  });

  it('reports a reason for every outcome', () => {
    const ff = setup();
    ff.define({ key: 'plain', environments: { prod: true, dev: false } });
    expect(ff.evaluate('nope', { env: 'prod' })).toEqual({ enabled: false, reason: 'UNKNOWN_FLAG' });
    expect(ff.evaluate('plain', { env: 'dev' })).toEqual({ enabled: false, reason: 'ENV_OFF' });
    expect(ff.evaluate('plain', { env: 'prod' })).toEqual({ enabled: true, reason: 'ON' });
    const insider = users.find((u) => bucket('upi-autopay', u) < 10)!;
    expect(ff.evaluate('upi-autopay', { env: 'prod', userId: insider })).toEqual({ enabled: true, reason: 'ROLLOUT_IN' });
  });

  it('the environment switch beats targeting rules', () => {
    const ff = setup();
    expect(ff.evaluate('upi-autopay', { env: 'dev', attributes: { email_domain: 'acme.in' } })).toEqual({
      enabled: false,
      reason: 'ENV_OFF',
    });
  });

  it('the kill switch beats everything and survives a redefinition', () => {
    const ff = setup();
    const staff = { env: 'prod', userId: outsider(), attributes: { email_domain: 'acme.in' } };
    ff.kill('upi-autopay');
    expect(ff.evaluate('upi-autopay', staff)).toEqual({ enabled: false, reason: 'KILLED' });
    ff.define({ key: 'upi-autopay', environments: { prod: true } }); // a config push must not undo the kill
    expect(ff.isEnabled('upi-autopay', staff)).toBe(false);
    ff.revive('upi-autopay');
    expect(ff.isEnabled('upi-autopay', staff)).toBe(true);
    expect(() => ff.kill('ghost')).toThrow(/unknown flag/);
  });
});
