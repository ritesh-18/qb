import { createHash } from 'node:crypto';

export type AttributeValue = string | number | boolean;

export interface EvalContext {
  env: string;
  userId?: string;
  attributes?: Record<string, AttributeValue>; // L3
}

export type Operator = 'eq' | 'neq' | 'in' | 'notIn';

export interface Condition {
  attribute: string;
  op: Operator;
  value: AttributeValue | AttributeValue[];
}

export interface TargetingRule {
  id: string;
  priority: number; // lower runs first
  conditions: Condition[]; // all must match
  serve: boolean;
}

export interface FlagDefinition {
  key: string;
  environments: Record<string, boolean>;
  rollout?: Record<string, number>; // L2: percent (0-100) per environment
  rules?: TargetingRule[]; // L3
}

export type EvaluationReason = 'UNKNOWN_FLAG' | 'KILLED' | 'ENV_OFF' | 'RULE_MATCH' | 'ROLLOUT_IN' | 'ROLLOUT_OUT' | 'ON';

export interface Evaluation {
  enabled: boolean;
  reason: EvaluationReason;
  ruleId?: string;
}

/**
 * Stable bucket in [0, 100) with two decimals: first 4 bytes of sha256("flagKey:userId"),
 * read as a big-endian unsigned int, modulo 10000, divided by 100.
 * Salting with the flag key makes different flags pick different users.
 */
export function bucket(flagKey: string, userId: string): number {
  const n = createHash('sha256').update(`${flagKey}:${userId}`).digest().readUInt32BE(0);
  return (n % 10_000) / 100;
}

export class FeatureFlags {
  private readonly flags = new Map<string, FlagDefinition>();
  private readonly killed = new Set<string>();

  define(flag: FlagDefinition): void {
    for (const [env, pct] of Object.entries(flag.rollout ?? {})) {
      if (typeof pct !== 'number' || Number.isNaN(pct) || pct < 0 || pct > 100) {
        throw new RangeError(`rollout for ${env} must be between 0 and 100`);
      }
    }
    const ids = new Set<string>();
    for (const r of flag.rules ?? []) {
      if (ids.has(r.id)) throw new Error(`duplicate rule id ${r.id}`);
      ids.add(r.id);
    }
    // Copy and pre-sort rules; the sort is stable, so equal priorities keep their order.
    const rules = [...(flag.rules ?? [])].sort((a, b) => a.priority - b.priority);
    this.flags.set(flag.key, { ...flag, environments: { ...flag.environments }, rollout: { ...flag.rollout }, rules });
  }

  isEnabled(key: string, ctx: EvalContext): boolean {
    return this.evaluate(key, ctx).enabled;
  }

  evaluate(key: string, ctx: EvalContext): Evaluation {
    const flag = this.flags.get(key);
    if (!flag) return { enabled: false, reason: 'UNKNOWN_FLAG' };
    if (this.killed.has(key)) return { enabled: false, reason: 'KILLED' };
    if (flag.environments[ctx.env] !== true) return { enabled: false, reason: 'ENV_OFF' };

    for (const rule of flag.rules ?? []) {
      if (rule.conditions.every((c) => conditionMatches(c, ctx))) {
        return { enabled: rule.serve, reason: 'RULE_MATCH', ruleId: rule.id };
      }
    }

    const pct = flag.rollout?.[ctx.env];
    if (pct === undefined) return { enabled: true, reason: 'ON' };
    // Without a user id we can't bucket consistently, so only a 100% rollout lets it through.
    const inRollout = ctx.userId === undefined ? pct >= 100 : bucket(key, ctx.userId) < pct;
    return { enabled: inRollout, reason: inRollout ? 'ROLLOUT_IN' : 'ROLLOUT_OUT' };
  }

  /** Kill switch: forces the flag off everywhere. Survives later define() calls. */
  kill(key: string): void {
    if (!this.flags.has(key)) throw new Error(`unknown flag ${key}`);
    this.killed.add(key);
  }

  revive(key: string): void {
    this.killed.delete(key);
  }
}

function conditionMatches(c: Condition, ctx: EvalContext): boolean {
  const actual = c.attribute === 'userId' ? ctx.userId : ctx.attributes?.[c.attribute];
  if (actual === undefined) return false; // missing data never matches, whatever the operator
  switch (c.op) {
    case 'eq':
      return actual === c.value;
    case 'neq':
      return actual !== c.value;
    case 'in':
      return Array.isArray(c.value) && c.value.includes(actual);
    case 'notIn':
      return Array.isArray(c.value) && !c.value.includes(actual);
    default:
      return false;
  }
}
