export type TierName = 'free' | 'pro' | 'enterprise';

export interface Tier {
  name: TierName;
  /** Requests allowed per window. */
  limit: number;
  windowMs: number;
}

export const DEFAULT_TIERS: Record<TierName, Tier> = {
  free: { name: 'free', limit: 10, windowMs: 60_000 },
  pro: { name: 'pro', limit: 100, windowMs: 60_000 },
  enterprise: { name: 'enterprise', limit: 50, windowMs: 1_000 },
};

export class UnknownApiKeyError extends Error {
  override name = 'UnknownApiKeyError';
}

/** Which tier each API key is on. In production this is a database table with a short cache in front. */
export class KeyDirectory {
  private readonly tierByKey = new Map<string, TierName>();

  constructor(private readonly tiers: Record<TierName, Tier> = DEFAULT_TIERS) {}

  register(apiKey: string, tier: TierName): void {
    this.tierByKey.set(apiKey, tier);
  }

  revoke(apiKey: string): void {
    this.tierByKey.delete(apiKey);
  }

  tierFor(apiKey: string): Tier {
    const name = this.tierByKey.get(apiKey);
    if (!name) throw new UnknownApiKeyError('unknown API key');
    return this.tiers[name];
  }
}
