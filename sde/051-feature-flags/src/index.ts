// Write your solution here. The tests import from this file.
// Keep the exported names and signatures; change everything else freely.

export type AttributeValue = string | number | boolean;

export interface EvalContext {
  env: string;
  userId?: string; // L2
  attributes?: Record<string, AttributeValue>; // L3
}

// ---------- L3 types ----------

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

/** L2: stable bucket in [0, 100). See the README for the exact formula. */
export function bucket(flagKey: string, userId: string): number {
  throw new Error('TODO');
}

export class FeatureFlags {
  define(flag: FlagDefinition): void {
    throw new Error('TODO');
  }

  isEnabled(key: string, ctx: EvalContext): boolean {
    throw new Error('TODO');
  }

  // L3
  evaluate(key: string, ctx: EvalContext): Evaluation {
    throw new Error('TODO');
  }

  kill(key: string): void {
    throw new Error('TODO');
  }

  revive(key: string): void {
    throw new Error('TODO');
  }
}
