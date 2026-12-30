export type Paise = number;

export interface Plan {
  id: string;
  name: string;
  /** Price for one monthly cycle, in paise. */
  monthlyPrice: Paise;
}

export const DEFAULT_PLANS: Plan[] = [
  { id: 'basic', name: 'Basic', monthlyPrice: 29_900 },
  { id: 'pro', name: 'Pro', monthlyPrice: 99_900 },
  { id: 'team', name: 'Team', monthlyPrice: 2_49_900 },
];

export class PlanCatalog {
  private readonly byId = new Map<string, Plan>();

  constructor(plans: Plan[] = DEFAULT_PLANS) {
    for (const p of plans) this.byId.set(p.id, p);
  }

  get(id: string): Plan {
    const plan = this.byId.get(id);
    if (!plan) throw new Error(`unknown plan ${id}`);
    return plan;
  }
}
